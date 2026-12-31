import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Filter,
  Image as ImageIcon,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCheck,
  Wrench,
  X,
  XCircle,
  IndianRupee,
  Bell,
  History,
  ArrowLeft,
  Lock,
} from "lucide-react";
import {
  UserSession,
  ComplaintSettings,
  ComplaintSettingsChangeEntry,
} from "../../types";
import { api } from "../../utils/api";
import { hasEmployeePermission } from "../../utils/erpRbac";
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_STATUS_LABELS,
  COMPLAINT_STATUS_ORDER,
  getComplaintStatusBadgeClass,
  getComplaintStatusBucket,
  DEFAULT_COMPLAINT_CATEGORIES,
} from "../../utils/complaintRules";

interface ComplaintsSuiteProps {
  currentUser: UserSession;
  onBanner: (text: string, type?: "success" | "error" | "info") => void;
  /** Incremented when a realtime complaint/refund event arrives. */
  syncTick?: number;
  initialSection?: "complaints" | "settings";
}

const BUCKETS: Array<{ key: string; label: string }> = [
  { key: "all", label: "All Complaints" },
  { key: "new", label: "New Complaints" },
  { key: "pending-verification", label: "Pending Verification" },
  { key: "under-review", label: "Under Review" },
  { key: "exchange", label: "Exchange Requested / Approved" },
  { key: "service", label: "Service Requested / Approved" },
  { key: "refund", label: "Refund Requested / Approved" },
  { key: "awaiting-accounts", label: "Awaiting Accounts" },
  { key: "awaiting-customer", label: "Awaiting Customer Update" },
  { key: "resolved", label: "Resolved" },
  { key: "rejected-closed", label: "Rejected / Closed" },
];

function fmt(dt?: string): string {
  if (!dt) return "—";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return dt;
  return d.toLocaleString("en-GB");
}

export const ComplaintsSuite: React.FC<ComplaintsSuiteProps> = ({
  currentUser,
  onBanner,
  syncTick = 0,
  initialSection = "complaints",
}) => {
  const canView = hasEmployeePermission(currentUser, "complaints.view");
  const canVerify = hasEmployeePermission(currentUser, "complaints.verify");
  const canApprove = hasEmployeePermission(currentUser, "complaints.approve");
  const canSettings = hasEmployeePermission(currentUser, "complaints.settings");
  const isSuperAdmin =
    currentUser.role === "super_admin" || currentUser.role === "admin";
  const isAccounts = currentUser.role === "accountant" && !isSuperAdmin;
  const isSales = currentUser.role === "sales_manager" && !isSuperAdmin;

  const [section, setSection] = useState<"complaints" | "settings">(
    initialSection,
  );
  const [complaints, setComplaints] = useState<any[]>([]);
  const [settings, setSettings] = useState<ComplaintSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bucket, setBucket] = useState("all");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [staffOptions, setStaffOptions] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminComplaints({
        bucket: bucket === "all" ? undefined : bucket,
        search: search.trim() || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        includeArchived,
      });
      setComplaints(res.complaints || []);
      if (res.settings) setSettings(res.settings);
    } catch (err: any) {
      setError(err?.message || "Failed to load complaints.");
    } finally {
      setLoading(false);
    }
  }, [bucket, search, fromDate, toDate, includeArchived]);

  useEffect(() => {
    if (section === "complaints" && canView) void loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadList, section, canView, syncTick]);

  useEffect(() => {
    if (canView) {
      api
        .getComplaintStaffOptions()
        .then((r) => setStaffOptions(r.employees || []))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canView]);

  const openDetail = useCallback(
    async (id: string) => {
      setSelectedId(id);
      setDetailLoading(true);
      setDetail(null);
      try {
        const res = await api.getAdminComplaint(id);
        setDetail(res);
        if (res.settings) setSettings(res.settings);
      } catch (err: any) {
        onBanner(err?.message || "Failed to load complaint.", "error");
      } finally {
        setDetailLoading(false);
      }
    },
    [onBanner],
  );

  // Realtime refresh: if the currently opened complaint changed, reload its detail
  useEffect(() => {
    if (selectedId && syncTick > 0) {
      api
        .getAdminComplaint(selectedId)
        .then(setDetail)
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncTick]);

  if (!canView) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-600 flex items-center gap-2">
        <Lock className="w-4 h-4 text-rose-600" />
        <span>
          Access restricted: Complaint management requires complaint
          permissions.
        </span>
      </div>
    );
  }

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: complaints.length };
    for (const c of complaints) {
      const b = getComplaintStatusBucket(c.status);
      map[b] = (map[b] || 0) + 1;
    }
    return map;
  }, [complaints]);

  if (selectedId) {
    return (
      <ComplaintDetailView
        currentUser={currentUser}
        complaintId={selectedId}
        data={detail}
        loading={detailLoading}
        staffOptions={staffOptions}
        onBack={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        onRefresh={async () => {
          await openDetail(selectedId);
          await loadList();
        }}
        onBanner={onBanner}
        busy={busy}
        setBusy={setBusy}
        canVerify={canVerify}
        canApprove={canApprove}
        isSuperAdmin={isSuperAdmin}
        isAccounts={isAccounts}
        isSales={isSales}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-[#0B2D5C] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            <span>Customer Complaints &amp; Resolution Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify customer complaints, recommend exchange / service / refund,
            publish responses and track resolution status. Internal notes are
            never shown to customers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canSettings && (
            <button
              type="button"
              onClick={() =>
                setSection(section === "settings" ? "complaints" : "settings")
              }
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>
                {section === "settings"
                  ? "Back to Complaints"
                  : "Order, Complaint & Refund Settings"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadList()}
            className="px-3 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-blue-950 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {section === "settings" && canSettings ? (
        <ComplaintSettingsPanel
          currentUser={currentUser}
          onBanner={onBanner}
          onSaved={(s) => setSettings(s)}
        />
      ) : (
        <>
          {/* Status bucket chips */}
          <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap gap-1.5">
            {BUCKETS.map((b) => {
              const active = bucket === b.key;
              const count = counts[b.key] || 0;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setBucket(b.key)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0B2D5C] text-white"
                      : "bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  <span>{b.label}</span>
                  {b.key !== "all" && count > 0 && (
                    <span
                      className={`px-1.5 rounded-full text-[10px] ${active ? "bg-white/20" : "bg-white border border-slate-200"}`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ticket, order, customer, product, message..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-600">
              <span>To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              <span>Include archived</span>
            </label>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadList()}
                className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#0B2D5C] text-white text-[11px] uppercase">
                  <tr>
                    <th className="py-3 px-3">Ticket / Order</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Product</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Submitted</th>
                    <th className="py-3 px-3">Window</th>
                    <th className="py-3 px-3">Assigned</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-10 text-center text-slate-500"
                      >
                        Loading complaints…
                      </td>
                    </tr>
                  ) : complaints.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-10 text-center text-slate-500"
                      >
                        No complaints match the current filters.
                      </td>
                    </tr>
                  ) : (
                    complaints.map((c) => {
                      const deadline = c.complaintDeadlineAt || "";
                      const withinWindow =
                        deadline && c.createdAt
                          ? Date.parse(c.createdAt) <= Date.parse(deadline)
                          : true;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3">
                            <div className="font-mono font-bold text-[#0B2D5C]">
                              {c.ticketNumber}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              {c.orderNumber}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">
                              {c.customerName}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {c.customerEmail}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {c.customerPhone}
                            </div>
                          </td>
                          <td className="py-3 px-3 max-w-[180px]">
                            <div className="font-semibold text-slate-800 line-clamp-2">
                              {c.productName}
                            </div>
                            {c.quantity ? (
                              <div className="text-[10px] text-slate-500">
                                Qty: {c.quantity}
                              </div>
                            ) : null}
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            {COMPLAINT_CATEGORY_LABELS[
                              c.category as keyof typeof COMPLAINT_CATEGORY_LABELS
                            ] || c.category}
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                            {fmt(c.createdAt)}
                          </td>
                          <td className="py-3 px-3 text-[10px]">
                            {withinWindow ? (
                              <span className="text-emerald-700 font-bold">
                                Within window
                              </span>
                            ) : (
                              <span className="text-rose-700 font-bold">
                                Late
                              </span>
                            )}
                            <div className="text-slate-400 mt-0.5">
                              Delivered {fmt(c.deliveryDate)}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600">
                            {c.assignedSalesManagerName || "—"}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${getComplaintStatusBadgeClass(
                                c.status,
                              )}`}
                            >
                              {COMPLAINT_STATUS_LABELS[
                                c.status as keyof typeof COMPLAINT_STATUS_LABELS
                              ] || c.status}
                            </span>
                            {c.archived && (
                              <div className="text-[9px] text-slate-400 mt-1 font-bold">
                                ARCHIVED
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => void openDetail(c.id)}
                              className="px-2.5 py-1 rounded-md bg-[#0B2D5C] hover:bg-blue-950 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Open</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// ============================================================================
// COMPLAINT DETAIL & WORKFLOW VIEW
// ============================================================================
interface DetailProps {
  currentUser: UserSession;
  complaintId: string;
  data: any | null;
  loading: boolean;
  staffOptions: any[];
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onBanner: (text: string, type?: "success" | "error" | "info") => void;
  busy: string | null;
  setBusy: (v: string | null) => void;
  canVerify: boolean;
  canApprove: boolean;
  isSuperAdmin: boolean;
  isAccounts: boolean;
  isSales: boolean;
}

const ComplaintDetailView: React.FC<DetailProps> = ({
  currentUser,
  complaintId,
  data,
  loading,
  staffOptions,
  onBack,
  onRefresh,
  onBanner,
  busy,
  setBusy,
  canVerify,
  canApprove,
  isSuperAdmin,
  isAccounts,
  isSales,
}) => {
  const complaint = data?.complaint;
  const order = data?.order;
  const invoice = data?.invoice;

  const [internalNote, setInternalNote] = useState("");
  const [customerMessage, setCustomerMessage] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const [assignTeam, setAssignTeam] = useState<
    "sales" | "service" | "accounts" | "admin"
  >("sales");
  const [recommendType, setRecommendType] = useState<
    "exchange" | "service" | "refund"
  >("exchange");
  const [recommendNote, setRecommendNote] = useState("");
  const [approveNote, setApproveNote] = useState("");
  // exchange fields
  const [exReason, setExReason] = useState("");
  const [exOld, setExOld] = useState("");
  const [exReplacementName, setExReplacementName] = useState("");
  const [exReplacementDetails, setExReplacementDetails] = useState("");
  const [exPickup, setExPickup] = useState("");
  const [exDispatch, setExDispatch] = useState("");
  // service fields
  const [svType, setSvType] = useState("On-site Service");
  const [svDescription, setSvDescription] = useState("");
  const [svTeam, setSvTeam] = useState("");
  const [svScheduled, setSvScheduled] = useState("");
  // refund fields
  const [refAmount, setRefAmount] = useState("");
  const [refReason, setRefReason] = useState("");
  // resolution update fields
  const [exStatus, setExStatus] = useState("");
  const [exTracking, setExTracking] = useState("");
  const [svStatus, setSvStatus] = useState("");
  const [svUpdate, setSvUpdate] = useState("");
  const [svCompletion, setSvCompletion] = useState("");
  const [closeNote, setCloseNote] = useState("");

  useEffect(() => {
    if (!complaint) return;
    setExOld(complaint.productName || "");
    setExReplacementName(complaint.productName || "");
    setExReason(complaint.message || "");
    setSvDescription(complaint.message || "");
    setRefAmount(
      complaint.refundRequest?.approvedAmount
        ? String(complaint.refundRequest.approvedAmount)
        : complaint.refundRequest?.requestedAmount
          ? String(complaint.refundRequest.requestedAmount)
          : order?.netPayable
            ? String(order.netPayable)
            : "",
    );
    setRefReason(complaint.message || "");
    setExStatus(complaint.exchangeRecord?.status || "Processing");
    setSvStatus(complaint.serviceRecord?.status || "Processing");
    setExTracking(complaint.exchangeRecord?.replacementTrackingNumber || "");
    setSvCompletion(complaint.serviceRecord?.completionDate || "");
  }, [complaint?.id, complaint?.version]);

  if (loading && !complaint) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
        Loading complaint details…
      </div>
    );
  }

  if (!complaint) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-bold text-[#0B2D5C] inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Complaints
        </button>
        <p className="text-xs text-slate-500">
          Complaint not found or access denied.
        </p>
      </div>
    );
  }

  const isFinal = ["resolved", "rejected", "closed"].includes(complaint.status);
  const expectedVersion = complaint.version;
  const refundReq = complaint.refundRequest;
  const exchange = complaint.exchangeRecord;
  const service = complaint.serviceRecord;

  const run = async (
    key: string,
    fn: () => Promise<any>,
    successMsg: string,
  ) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      onBanner(successMsg, "success");
      await onRefresh();
    } catch (err: any) {
      onBanner(err?.message || "Action failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Complaints</span>
        </button>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="px-3 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-blue-950 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Header card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-[#0B2D5C] font-mono">
                {complaint.ticketNumber}
              </h2>
              <span
                className={`inline-block text-[10px] font-bold px-2.5 py-1 rounded-full border ${getComplaintStatusBadgeClass(
                  complaint.status,
                )}`}
              >
                {COMPLAINT_STATUS_LABELS[
                  complaint.status as keyof typeof COMPLAINT_STATUS_LABELS
                ] || complaint.status}
              </span>
              {complaint.archived && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-600">
                  ARCHIVED
                </span>
              )}
              <span className="text-[10px] font-mono text-slate-400">
                v{complaint.version}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Order{" "}
              <strong className="font-mono">{complaint.orderNumber}</strong> •{" "}
              {complaint.productName}
              {complaint.quantity ? ` × ${complaint.quantity}` : ""}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Customer: <strong>{complaint.customerName}</strong> •{" "}
              {complaint.customerEmail} • {complaint.customerPhone}
            </p>
          </div>
          <div className="text-[11px] text-slate-500 text-right space-y-0.5">
            <div>
              Submitted:{" "}
              <strong className="text-slate-700">
                {fmt(complaint.createdAt)}
              </strong>
            </div>
            <div>
              Delivered:{" "}
              <strong className="text-slate-700">
                {fmt(complaint.deliveryDate)}
              </strong>
            </div>
            <div>
              Deadline:{" "}
              <strong className="text-slate-700">
                {fmt(complaint.complaintDeadlineAt)}
              </strong>
            </div>
          </div>
        </div>

        {/* Order + invoice context */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div className="bg-slate-50 rounded-lg p-2.5">
            <div className="text-[9px] uppercase font-bold text-slate-400">
              Order Status
            </div>
            <div className="font-semibold text-slate-800">
              {order?.orderStatus || "—"}
            </div>
            <div className="text-slate-500 mt-0.5">
              Payment: {order?.paymentStatus || "—"}
            </div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2.5">
            <div className="text-[9px] uppercase font-bold text-slate-400">
              Invoice
            </div>
            <div className="font-mono font-semibold text-slate-800">
              {invoice?.invoiceNumber || order?.invoiceNumber || "—"}
            </div>
            <div className="text-slate-500 mt-0.5">
              Total: ₹
              {Number(
                invoice?.grandTotal ?? order?.netPayable ?? 0,
              ).toLocaleString("en-IN")}
            </div>
          </div>
          <div className="bg-slate-50 rounded-lg p-2.5">
            <div className="text-[9px] uppercase font-bold text-slate-400">
              Assigned Sales Manager
            </div>
            <div className="font-semibold text-slate-800">
              {complaint.assignedSalesManagerName || "Unassigned"}
            </div>
            <div className="text-slate-500 mt-0.5">
              Verifier: {complaint.verificationUserName || "—"}
            </div>
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
            Customer Complaint Message
          </div>
          <p className="text-xs text-slate-700 whitespace-pre-wrap bg-slate-50 rounded-lg p-3 border border-slate-100">
            {complaint.message}
          </p>
          <div className="text-[10px] text-slate-500 mt-1">
            Category:{" "}
            <strong>
              {COMPLAINT_CATEGORY_LABELS[
                complaint.category as keyof typeof COMPLAINT_CATEGORY_LABELS
              ] || complaint.category}
            </strong>
          </div>
        </div>

        {complaint.attachments?.length > 0 && (
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5">
              Complaint Images
            </div>
            <div className="flex flex-wrap gap-2">
              {complaint.attachments.map((att: any) => (
                <a
                  key={att.id}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{att.originalFileName}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Timeline & verification history */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide flex items-center gap-1.5">
            <History className="w-4 h-4" /> Verification &amp; Decision History
          </h3>
          {!complaint.verifications || complaint.verifications.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              No verification records yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {complaint.verifications
                .slice()
                .sort((a: any, b: any) =>
                  String(a.createdAt).localeCompare(String(b.createdAt)),
                )
                .map((v: any) => (
                  <li
                    key={v.id}
                    className="text-[11px] border-l-2 border-blue-200 pl-2.5"
                  >
                    <div className="font-semibold text-slate-800 capitalize">
                      {String(v.action).replace(/_/g, " ")}
                      {v.resolutionType ? ` — ${v.resolutionType}` : ""}
                    </div>
                    {v.note && (
                      <div className="text-slate-600 mt-0.5 whitespace-pre-wrap">
                        {v.note}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {v.actorName} ({v.actorRole}) • {fmt(v.createdAt)}
                    </div>
                  </li>
                ))}
            </ul>
          )}
        </div>

        {/* Internal notes */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide flex items-center gap-1.5">
            <Lock className="w-4 h-4" /> Internal Notes (Never shown to
            customers)
          </h3>
          {!complaint.internalNotes || complaint.internalNotes.length === 0 ? (
            <p className="text-[11px] text-slate-500">No internal notes yet.</p>
          ) : (
            <ul className="space-y-2 max-h-56 overflow-y-auto">
              {complaint.internalNotes
                .slice()
                .reverse()
                .map((n: any) => (
                  <li
                    key={n.id}
                    className="text-[11px] bg-amber-50 border border-amber-200 rounded-lg p-2.5"
                  >
                    <div className="text-slate-800 whitespace-pre-wrap">
                      {n.note}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      {n.authorName} ({n.authorRole}) • {fmt(n.createdAt)}
                    </div>
                  </li>
                ))}
            </ul>
          )}
          {(canVerify || canApprove) && !isAccounts && (
            <div className="pt-1 space-y-2">
              <textarea
                rows={2}
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                placeholder="Add an internal verification note..."
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                disabled={busy === "note" || internalNote.trim().length < 3}
                onClick={() =>
                  void run(
                    "note",
                    async () => {
                      await api.addComplaintInternalNote(
                        complaint.id,
                        internalNote.trim(),
                      );
                      setInternalNote("");
                    },
                    "Internal note saved.",
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>
                  {busy === "note" ? "Saving…" : "Save Internal Note"}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SALES VERIFICATION (Sales Manager / Super Admin) */}
      {!isFinal && !isAccounts && (canVerify || canApprove) && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Verification &amp; Resolution
            Recommendation
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Recommend Resolution
              </label>
              <select
                value={recommendType}
                onChange={(e) => setRecommendType(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="exchange">Exchange</option>
                <option value="service">Service</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Verification Note
              </label>
              <input
                type="text"
                value={recommendNote}
                onChange={(e) => setRecommendNote(e.target.value)}
                placeholder="Why is this resolution recommended?"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {canVerify && (
              <>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void run(
                      "recommend",
                      () =>
                        api.recommendComplaintResolution(complaint.id, {
                          resolutionType: recommendType,
                          note: recommendNote.trim(),
                          expectedVersion,
                        }),
                      `Recommended ${recommendType} and marked for verification.`,
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Recommend {recommendType} &amp; Mark Verified</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy) || !complaint.resolutionType}
                  onClick={() =>
                    void run(
                      "forward",
                      () =>
                        api.forwardComplaintToAdmin(
                          complaint.id,
                          recommendNote.trim(),
                        ),
                      "Complaint forwarded to Super Admin for approval.",
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Forward to Super Admin</span>
                </button>
              </>
            )}
            {canVerify && !isSuperAdmin && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    "review",
                    () =>
                      api.updateComplaintStatus(complaint.id, {
                        status: "under-review",
                        expectedVersion,
                        note: "Sales verification in progress.",
                      }),
                    "Complaint moved to Under Review.",
                  )
                }
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Mark Under Review
              </button>
            )}
          </div>

          {/* Assignment */}
          {canVerify && (
            <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Assign Team Member
                </label>
                <select
                  value={assignTo}
                  onChange={(e) => setAssignTo(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">— Select staff —</option>
                  {staffOptions.map((e: any) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Team
                </label>
                <select
                  value={assignTeam}
                  onChange={(e) => setAssignTeam(e.target.value as any)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="sales">Sales</option>
                  <option value="service">Service</option>
                  <option value="accounts">Accounts</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={Boolean(busy) || !assignTo}
                  onClick={() =>
                    void run(
                      "assign",
                      () =>
                        api.updateComplaintStatus(complaint.id, {
                          assignedToId: assignTo,
                          assignedTeam: assignTeam,
                          note: "Complaint assigned to team member.",
                          expectedVersion,
                        }),
                      "Complaint assigned.",
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Assign</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUPER ADMIN APPROVAL */}
      {!isFinal && canApprove && isSuperAdmin && (
        <div className="bg-white rounded-xl border border-indigo-200 p-4 space-y-3">
          <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Super Admin Approval — Execute
            Resolution
          </h3>
          <p className="text-[11px] text-slate-500">
            Approved resolution:{" "}
            <strong className="uppercase">
              {complaint.resolutionType || "Not recommended yet"}
            </strong>
            {complaint.resolutionType
              ? " — you may approve using the proposed type or select another below."
              : " — select a resolution to approve."}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Resolution Type
              </label>
              <select
                value={recommendType}
                onChange={(e) => setRecommendType(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="exchange">Exchange</option>
                <option value="service">Service</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Approval Note
              </label>
              <input
                type="text"
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                placeholder="Internal approval note / reason"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          {recommendType === "exchange" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-emerald-50/50 border border-emerald-200 rounded-lg p-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Affected Product
                </label>
                <input
                  type="text"
                  value={exOld}
                  onChange={(e) => setExOld(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Exchange Reason
                </label>
                <input
                  type="text"
                  value={exReason}
                  onChange={(e) => setExReason(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Replacement Product Name
                </label>
                <input
                  type="text"
                  value={exReplacementName}
                  onChange={(e) => setExReplacementName(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Replacement Product Details
                </label>
                <input
                  type="text"
                  value={exReplacementDetails}
                  onChange={(e) => setExReplacementDetails(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Pickup Requirements
                </label>
                <input
                  type="text"
                  value={exPickup}
                  onChange={(e) => setExPickup(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Replacement Dispatch
                </label>
                <input
                  type="text"
                  value={exDispatch}
                  onChange={(e) => setExDispatch(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          {recommendType === "service" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-sky-50/50 border border-sky-200 rounded-lg p-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Service Type
                </label>
                <input
                  type="text"
                  value={svType}
                  onChange={(e) => setSvType(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Technician / Team
                </label>
                <input
                  type="text"
                  value={svTeam}
                  onChange={(e) => setSvTeam(e.target.value)}
                  placeholder="KitchKraft Service Team"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Service Description
                </label>
                <textarea
                  rows={2}
                  value={svDescription}
                  onChange={(e) => setSvDescription(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Scheduled Visit
                </label>
                <input
                  type="date"
                  value={svScheduled}
                  onChange={(e) => setSvScheduled(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          {recommendType === "refund" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-indigo-50/50 border border-indigo-200 rounded-lg p-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Approved Refund Amount (INR) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={refAmount}
                  onChange={(e) => setRefAmount(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                />
                <div className="text-[10px] text-slate-500 mt-1">
                  Order payable: ₹
                  {Number(order?.netPayable ?? 0).toLocaleString("en-IN")}.
                  Accounts will execute the refund only after approval.
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Refund Reason
                </label>
                <textarea
                  rows={2}
                  value={refReason}
                  onChange={(e) => setRefReason(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                void run(
                  "approve",
                  () =>
                    api.approveComplaintResolution(complaint.id, {
                      resolutionType: recommendType,
                      note: approveNote.trim(),
                      productName: exOld,
                      exchangeReason: exReason,
                      oldProductDetails: exOld,
                      replacementProductName: exReplacementName,
                      replacementProductDetails: exReplacementDetails,
                      pickupRequirement: exPickup,
                      replacementDispatch: exDispatch,
                      serviceType: svType,
                      serviceDescription: svDescription,
                      technicianTeam: svTeam,
                      scheduledVisit: svScheduled,
                      approvedRefundAmount: Number(refAmount || 0),
                      refundReason: refReason,
                      expectedVersion,
                    }),
                  `Approved ${recommendType} resolution.`,
                )
              }
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Approve {recommendType}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                void run(
                  "return",
                  () =>
                    api.returnComplaintForVerification(
                      complaint.id,
                      approveNote.trim(),
                    ),
                  "Returned complaint to Sales Manager for verification.",
                )
              }
              className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Return for Verification</span>
            </button>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <label className="block font-semibold text-slate-700 text-xs mb-1">
              Reject Complaint (Reason required)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Verified reason for rejection"
                className="flex-1 min-w-[200px] px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                disabled={Boolean(busy) || rejectReason.trim().length < 4}
                onClick={() =>
                  void run(
                    "reject",
                    () =>
                      api.rejectComplaint(complaint.id, rejectReason.trim()),
                    "Complaint rejected and customer notified.",
                  )
                }
                className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Complaint</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXCHANGE WORKFLOW */}
      {exchange && (
        <div className="bg-white rounded-xl border border-emerald-200 p-4 space-y-3">
          <h3 className="text-xs font-black text-emerald-800 uppercase tracking-wide flex items-center gap-1.5">
            <Truck className="w-4 h-4" /> Exchange Workflow — {exchange.status}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            <div className="bg-emerald-50 rounded-lg p-2.5">
              <strong>Product:</strong> {exchange.productName}
            </div>
            <div className="bg-emerald-50 rounded-lg p-2.5">
              <strong>Reason:</strong> {exchange.reason}
            </div>
            <div className="bg-emerald-50 rounded-lg p-2.5">
              <strong>Old Product:</strong> {exchange.oldProductDetails || "—"}
            </div>
            <div className="bg-emerald-50 rounded-lg p-2.5">
              <strong>Replacement:</strong> {exchange.replacementProductName}{" "}
              {exchange.replacementProductDetails
                ? `— ${exchange.replacementProductDetails}`
                : ""}
            </div>
            <div className="bg-emerald-50 rounded-lg p-2.5">
              <strong>Pickup:</strong> {exchange.pickupRequirement || "—"}
            </div>
            <div className="bg-emerald-50 rounded-lg p-2.5">
              <strong>Dispatch:</strong> {exchange.replacementDispatch || "—"}{" "}
              {exchange.replacementTrackingNumber
                ? `(${exchange.replacementTrackingNumber})`
                : ""}
            </div>
          </div>
          {!isFinal && (canVerify || canApprove) && (
            <div className="flex flex-wrap items-end gap-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Exchange Status
                </label>
                <select
                  value={exStatus}
                  onChange={(e) => setExStatus(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Approved">Approved</option>
                  <option value="Processing">Processing</option>
                  <option value="Awaiting Action">Awaiting Action</option>
                  <option value="Completed">Completed</option>
                  <option value="Customer Notified">Customer Notified</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Replacement Tracking #
                </label>
                <input
                  type="text"
                  value={exTracking}
                  onChange={(e) => setExTracking(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    "exchange",
                    () =>
                      api.updateComplaintExchange(complaint.id, {
                        status: exStatus,
                        replacementTrackingNumber: exTracking.trim(),
                        note: "Exchange status updated by staff.",
                      }),
                    `Exchange updated to ${exStatus}.`,
                  )
                }
                className="px-3 py-2 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Update Exchange
              </button>
            </div>
          )}
        </div>
      )}

      {/* SERVICE WORKFLOW */}
      {service && (
        <div className="bg-white rounded-xl border border-sky-200 p-4 space-y-3">
          <h3 className="text-xs font-black text-sky-800 uppercase tracking-wide flex items-center gap-1.5">
            <Wrench className="w-4 h-4" /> Service Workflow — {service.status}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            <div className="bg-sky-50 rounded-lg p-2.5">
              <strong>Type:</strong> {service.serviceType}
            </div>
            <div className="bg-sky-50 rounded-lg p-2.5">
              <strong>Team:</strong> {service.technicianTeam || "—"}
            </div>
            <div className="bg-sky-50 rounded-lg p-2.5 sm:col-span-2">
              <strong>Description:</strong> {service.description}
            </div>
            <div className="bg-sky-50 rounded-lg p-2.5">
              <strong>Scheduled Visit:</strong> {service.scheduledVisit || "—"}
            </div>
            <div className="bg-sky-50 rounded-lg p-2.5">
              <strong>Completion Date:</strong> {service.completionDate || "—"}
            </div>
          </div>
          {service.customerVisibleUpdates?.length > 0 && (
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
                Customer-Visible Updates
              </div>
              <ul className="space-y-1">
                {service.customerVisibleUpdates.map((u: any, i: number) => (
                  <li key={i} className="text-[11px] bg-slate-50 rounded p-2">
                    {u.message}{" "}
                    <span className="text-slate-400">
                      — {u.author}, {fmt(u.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!isFinal && (canVerify || canApprove) && (
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Service Status
                  </label>
                  <select
                    value={svStatus}
                    onChange={(e) => setSvStatus(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Approved">Approved</option>
                    <option value="Processing">Processing</option>
                    <option value="Awaiting Action">Awaiting Action</option>
                    <option value="Completed">Completed</option>
                    <option value="Customer Notified">Customer Notified</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Completion Date
                  </label>
                  <input
                    type="date"
                    value={svCompletion}
                    onChange={(e) => setSvCompletion(e.target.value)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <input
                type="text"
                value={svUpdate}
                onChange={(e) => setSvUpdate(e.target.value)}
                placeholder="Customer-visible service update (optional)"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    "service",
                    () =>
                      api.updateComplaintService(complaint.id, {
                        status: svStatus,
                        completionDate: svCompletion,
                        customerVisibleUpdate: svUpdate.trim() || undefined,
                        note: "Service status updated by staff.",
                      }),
                    `Service updated to ${svStatus}.`,
                  )
                }
                className="px-3 py-2 rounded-lg bg-sky-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Update Service
              </button>
            </div>
          )}
        </div>
      )}

      {/* REFUND WORKFLOW STATUS */}
      {refundReq && (
        <div className="bg-white rounded-xl border border-indigo-200 p-4 space-y-2">
          <h3 className="text-xs font-black text-indigo-800 uppercase tracking-wide flex items-center gap-1.5">
            <IndianRupee className="w-4 h-4" /> Refund Workflow —{" "}
            {refundReq.status}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            <div className="bg-indigo-50 rounded-lg p-2.5">
              <strong>Approved Amount:</strong> ₹
              {Number(
                refundReq.approvedAmount || refundReq.requestedAmount || 0,
              ).toLocaleString("en-IN")}
            </div>
            <div className="bg-indigo-50 rounded-lg p-2.5">
              <strong>Reason:</strong> {refundReq.reason}
            </div>
            <div className="bg-indigo-50 rounded-lg p-2.5">
              <strong>Approved By:</strong> {refundReq.approvedBy || "—"}{" "}
              {refundReq.approvedAt ? `on ${fmt(refundReq.approvedAt)}` : ""}
            </div>
            <div className="bg-indigo-50 rounded-lg p-2.5">
              <strong>Original Payment:</strong>{" "}
              {refundReq.originalPaymentMethod || "—"}
            </div>
            <div className="bg-indigo-50 rounded-lg p-2.5">
              <strong>Reference:</strong>{" "}
              {refundReq.gatewayRefundId ||
                refundReq.bankRefundReference ||
                "—"}
            </div>
            <div className="bg-indigo-50 rounded-lg p-2.5">
              <strong>Executed By:</strong>{" "}
              {refundReq.executedBy || "Pending Accounts"}{" "}
              {refundReq.executedAt ? `on ${fmt(refundReq.executedAt)}` : ""}
            </div>
          </div>
          {refundReq.failureReason && (
            <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">
              Failure: {refundReq.failureReason}
            </div>
          )}
          {refundReq.status === "Awaiting Accounts" && (
            <div className="text-[11px] text-indigo-700">
              This approved refund is visible in the Accounts{" "}
              <strong>Refund Payment</strong> section for execution.
            </div>
          )}
        </div>
      )}

      {/* CUSTOMER-FACING RESPONSE (separate from internal notes) */}
      {!isAccounts && canApprove && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4" /> Customer Response Message
            (published to customer)
          </h3>
          {complaint.latestCustomerResponse && (
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 text-[11px] text-blue-900">
              <div className="font-semibold">Latest published response:</div>
              <div className="mt-0.5 whitespace-pre-wrap">
                {complaint.latestCustomerResponse.message}
              </div>
              <div className="text-[10px] opacity-70 mt-1">
                {complaint.latestCustomerResponse.authorName} (
                {complaint.latestCustomerResponse.authorRole}) •{" "}
                {fmt(complaint.latestCustomerResponse.publishedAt)}
              </div>
            </div>
          )}
          <textarea
            rows={3}
            value={customerMessage}
            onChange={(e) => setCustomerMessage(e.target.value)}
            placeholder="e.g. Exchange approved. Your replacement product is being processed."
            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busy) || customerMessage.trim().length < 4}
              onClick={() =>
                void run(
                  "response",
                  async () => {
                    await api.publishComplaintCustomerResponse(
                      complaint.id,
                      customerMessage.trim(),
                    );
                    setCustomerMessage("");
                  },
                  "Customer response published.",
                )
              }
              className="px-3 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Publish Customer Response</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || isFinal}
              onClick={() =>
                void run(
                  "close",
                  () =>
                    api.closeComplaint(complaint.id, {
                      note: closeNote.trim(),
                    }),
                  "Complaint closed.",
                )
              }
              className="px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Close Complaint</span>
            </button>
            {isFinal && !complaint.archived && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    "archive",
                    () =>
                      api.archiveComplaint(
                        complaint.id,
                        "Archived after final resolution",
                      ),
                    "Complaint archived. Evidence and communications preserved.",
                  )
                }
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
              </button>
            )}
          </div>
          <input
            type="text"
            value={closeNote}
            onChange={(e) => setCloseNote(e.target.value)}
            placeholder="Closure note (optional)"
            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>
      )}

      {/* NOTIFICATIONS */}
      {complaint.notifications?.length > 0 && !isAccounts && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide flex items-center gap-1.5">
            <Bell className="w-4 h-4" /> Customer Notifications
          </h3>
          <ul className="space-y-1.5">
            {complaint.notifications.slice(0, 20).map((n: any) => (
              <li
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 rounded-lg p-2"
              >
                <div>
                  <span className="font-semibold text-slate-800">
                    {n.event}
                  </span>
                  <span className="text-slate-500">
                    {" "}
                    • {n.channel} → {n.customerEmail}
                  </span>
                  <span
                    className={`ml-2 font-bold ${
                      n.status === "Sent"
                        ? "text-emerald-700"
                        : n.status === "Failed"
                          ? "text-rose-700"
                          : "text-slate-500"
                    }`}
                  >
                    {n.status}
                  </span>
                  {n.errorMessage && (
                    <div className="text-[10px] text-rose-600">
                      {n.errorMessage}
                    </div>
                  )}
                </div>
                {n.channel === "email" && n.status !== "Sent" && (
                  <button
                    type="button"
                    disabled={busy === `retry-${n.id}`}
                    onClick={() =>
                      void run(
                        `retry-${n.id}`,
                        () => api.retryComplaintNotification(n.id),
                        "Notification retry attempted.",
                      )
                    }
                    className="px-2 py-1 rounded bg-white border border-slate-300 text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Retry
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// ORDER, COMPLAINT & REFUND SETTINGS (Super Admin)
// ============================================================================
interface SettingsPanelProps {
  currentUser: UserSession;
  onBanner: (text: string, type?: "success" | "error" | "info") => void;
  onSaved: (s: ComplaintSettings) => void;
}

const ComplaintSettingsPanel: React.FC<SettingsPanelProps> = ({
  currentUser,
  onBanner,
  onSaved,
}) => {
  const [settings, setSettings] = useState<ComplaintSettings | null>(null);
  const [history, setHistory] = useState<ComplaintSettingsChangeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getComplaintSettings();
      setSettings(res.settings);
      setHistory(res.history || []);
    } catch (err: any) {
      onBanner(err?.message || "Failed to load settings.", "error");
    } finally {
      setLoading(false);
    }
  }, [onBanner]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading || !settings) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
        Loading settings…
      </div>
    );
  }

  const update = (patch: Partial<ComplaintSettings>) =>
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));

  const toggleCategory = (key: string) => {
    if (!settings) return;
    update({
      complaintCategories: settings.complaintCategories.map((c) =>
        c.key === key ? { ...c, enabled: !c.enabled } : c,
      ),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.updateComplaintSettings(settings);
      setSettings(res.settings);
      setHistory(res.history || []);
      onSaved(res.settings);
      onBanner("Order, Complaint & Refund settings saved.", "success");
    } catch (err: any) {
      onBanner(err?.message || "Failed to save settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 text-xs">
        <h3 className="text-sm font-black text-[#0B2D5C]">
          Order, Complaint &amp; Refund Settings
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Complaint Submission Window (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={1440}
              value={settings.complaintWindowMinutes}
              onChange={(e) =>
                update({ complaintWindowMinutes: Number(e.target.value) })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Default 10 minutes after actual delivery timestamp (server clock).
            </p>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Max Images per Complaint
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={settings.maxImagesPerComplaint}
              onChange={(e) =>
                update({ maxImagesPerComplaint: Number(e.target.value) })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Max Image Size (MB)
            </label>
            <input
              type="number"
              min={0.5}
              max={25}
              step="0.5"
              value={settings.maxImageSizeMb}
              onChange={(e) =>
                update({ maxImageSizeMb: Number(e.target.value) })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Escalation / Reminder (hours)
            </label>
            <input
              type="number"
              min={1}
              max={240}
              value={settings.escalationReminderHours}
              onChange={(e) =>
                update({ escalationReminderHours: Number(e.target.value) })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Grievance Officer Name
            </label>
            <input
              type="text"
              value={settings.grievanceOfficerName}
              onChange={(e) => update({ grievanceOfficerName: e.target.value })}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Grievance Officer Email
            </label>
            <input
              type="email"
              value={settings.grievanceOfficerEmail}
              onChange={(e) =>
                update({ grievanceOfficerEmail: e.target.value })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Grievance Officer Phone
            </label>
            <input
              type="text"
              value={settings.grievanceOfficerPhone}
              onChange={(e) =>
                update({ grievanceOfficerPhone: e.target.value })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
        </div>

        <div>
          <div className="font-semibold text-slate-700 mb-1.5">
            Permitted Image Formats
          </div>
          <div className="flex flex-wrap gap-2">
            {["jpg", "jpeg", "png", "webp"].map((f) => {
              const enabled = settings.allowedImageFormats.includes(f);
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    const next = enabled
                      ? settings.allowedImageFormats.filter((x) => x !== f)
                      : [...settings.allowedImageFormats, f];
                    if (next.length === 0) return;
                    update({ allowedImageFormats: next });
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    enabled
                      ? "bg-[#0B2D5C] text-white border-[#0B2D5C]"
                      : "bg-white text-slate-600 border-slate-300"
                  }`}
                >
                  {f.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="font-semibold text-slate-700 mb-1.5">
            Complaint Categories
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {DEFAULT_COMPLAINT_CATEGORIES.map((cat) => {
              const found = settings.complaintCategories.find(
                (c) => c.key === cat.key,
              );
              const enabled = found ? found.enabled : true;
              return (
                <label
                  key={cat.key}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleCategory(cat.key)}
                  />
                  <span className="font-semibold text-slate-700">
                    {cat.label}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            {
              key: "autoAssignSalesManager",
              label: "Auto-assign Sales Manager on complaint registration",
            },
            {
              key: "notifySuperAdmin",
              label: "Notify Super Admin on new complaint",
            },
            {
              key: "notifySalesManager",
              label: "Notify Sales Manager on new complaint",
            },
            { key: "exchangeEnabled", label: "Exchange resolutions enabled" },
            { key: "serviceEnabled", label: "Service resolutions enabled" },
            { key: "refundEnabled", label: "Refund resolutions enabled" },
            {
              key: "accountsRefundButtonEnabled",
              label:
                'Accounts "Refund Payment" button enabled (approved refunds only)',
            },
          ].map((row) => (
            <label
              key={row.key}
              className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean((settings as any)[row.key])}
                onChange={(e) => update({ [row.key]: e.target.checked } as any)}
              />
              <span className="font-semibold text-slate-700">{row.label}</span>
            </label>
          ))}
        </div>

        <div className="border-t border-slate-100 pt-3">
          <div className="font-semibold text-slate-700 mb-1.5">
            Record Deletion &amp; Archive Permissions
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.deletionPermissions.softDeleteEnabled}
                onChange={(e) =>
                  update({
                    deletionPermissions: {
                      ...settings.deletionPermissions,
                      softDeleteEnabled: e.target.checked,
                    },
                  })
                }
              />
              <span>Soft delete enabled for ordinary records</span>
            </label>
            <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.deletionPermissions.allowStaffArchive}
                onChange={(e) =>
                  update({
                    deletionPermissions: {
                      ...settings.deletionPermissions,
                      allowStaffArchive: e.target.checked,
                    },
                  })
                }
              />
              <span>Allow staff archive of eligible records</span>
            </label>
            <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  settings.customerDeletionPermissions.allowCustomerHideOrders
                }
                onChange={(e) =>
                  update({
                    customerDeletionPermissions: {
                      ...settings.customerDeletionPermissions,
                      allowCustomerHideOrders: e.target.checked,
                    },
                  })
                }
              />
              <span>
                Customers may archive/hide orders in their history (record
                preserved)
              </span>
            </label>
            <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  settings.customerDeletionPermissions
                    .allowCustomerDeleteAddresses
                }
                onChange={(e) =>
                  update({
                    customerDeletionPermissions: {
                      ...settings.customerDeletionPermissions,
                      allowCustomerDeleteAddresses: e.target.checked,
                    },
                  })
                }
              />
              <span>
                Customers may delete saved addresses (personal record)
              </span>
            </label>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-2.5 rounded-lg bg-[#0B2D5C] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? "Saving…" : "Save Settings"}</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <h3 className="text-xs font-black text-[#0B2D5C] uppercase tracking-wide mb-2">
          Settings Change History
        </h3>
        {history.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            No settings changes recorded yet.
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-72 overflow-y-auto">
            {history.map((h) => (
              <li key={h.id} className="text-[11px] bg-slate-50 rounded-lg p-2">
                <div className="font-semibold text-slate-800">
                  {h.actorName} ({h.actorRole}) — {fmt(h.at)}
                </div>
                <div className="text-slate-600">
                  {h.changes.length === 0
                    ? "Saved without effective changes"
                    : h.changes
                        .map((c) => `${c.field}: ${c.before} → ${c.after}`)
                        .join("; ")}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default ComplaintsSuite;
