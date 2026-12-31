import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  IndianRupee,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  RefundRequestRecord,
  UserSession,
  ComplaintSettings,
} from "../../../types";
import { api } from "../../../utils/api";
import { hasEmployeePermission } from "../../../utils/erpRbac";

interface RefundTasksPanelProps {
  currentUser: UserSession;
  onBanner: (text: string, type?: "success" | "error" | "info") => void;
  syncTick?: number;
}

function fmt(dt?: string): string {
  if (!dt) return "—";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return dt;
  return d.toLocaleString("en-GB");
}

export const RefundTasksPanel: React.FC<RefundTasksPanelProps> = ({
  currentUser,
  onBanner,
  syncTick = 0,
}) => {
  const isSuperAdmin =
    currentUser.role === "super_admin" || currentUser.role === "admin";
  const canExecutePerm = hasEmployeePermission(currentUser, "refunds.execute");

  const [tasks, setTasks] = useState<RefundRequestRecord[]>([]);
  const [complaintsById, setComplaintsById] = useState<Record<string, any>>({});
  const [settings, setSettings] = useState<ComplaintSettings | null>(null);
  const [canExecute, setCanExecute] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<RefundRequestRecord | null>(null);
  const [bankRef, setBankRef] = useState("");
  const [remarks, setRemarks] = useState("");
  const [processing, setProcessing] = useState(false);
  const idemKeyRef = React.useRef<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRefundTasks({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        search: search.trim() || undefined,
      });
      setTasks(res.tasks || []);
      setComplaintsById(res.complaints || {});
      setSettings(res.settings);
      setCanExecute(res.canExecute);
    } catch (err: any) {
      setError(err?.message || "Failed to load refund tasks.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    void load();
  }, [load, syncTick]);

  const approvedTasks = useMemo(
    () => tasks.filter((t) => t.approvedBy && t.approvedAt),
    [tasks],
  );

  const openTask = (task: RefundRequestRecord) => {
    setActive(task);
    setBankRef(task.bankRefundReference || "");
    setRemarks(task.approvalNote || "");
    idemKeyRef.current = `refund-${task.id}-${Date.now()}`;
  };

  const handleExecute = async () => {
    if (!active || processing) return;
    setProcessing(true);
    try {
      const res = await api.executeRefundTask(active.id, {
        action: "execute",
        bankRefundReference: bankRef.trim() || undefined,
        remarks: remarks.trim() || undefined,
        idempotencyKey: idemKeyRef.current,
      });
      onBanner(
        `Refund ${res.refundRequest.orderNumber} completed and recorded (Ref: ${res.refundRequest.transactionReference || "—"}).`,
        "success",
      );
      setActive(null);
      await load();
    } catch (err: any) {
      onBanner(err?.message || "Refund execution failed.", "error");
      await load();
    } finally {
      setProcessing(false);
    }
  };

  const handleMarkFailed = async () => {
    if (!active || processing) return;
    setProcessing(true);
    try {
      await api.executeRefundTask(active.id, {
        action: "mark_failed",
        remarks: remarks.trim() || "Manual refund could not be completed.",
      });
      onBanner(
        "Refund marked Failed. It remains pending/failed until resolved.",
        "info",
      );
      setActive(null);
      await load();
    } catch (err: any) {
      onBanner(err?.message || "Could not mark refund failed.", "error");
    } finally {
      setProcessing(false);
    }
  };

  const activeComplaint = active ? complaintsById[active.complaintId] : null;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-[#0B2D5C] flex items-center gap-2">
          <Wallet className="w-4 h-4 text-emerald-700" />
          <span>Refund Payment — Approved Refund Tasks</span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Only refunds approved by Super Admin appear here. The{" "}
          <strong>Refund Payment</strong> button is enabled only after approval
          and only when Accounts refund permission is enabled by Super Admin.
        </p>
        {settings && !settings.accountsRefundButtonEnabled && (
          <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] p-2.5 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Accounts refund execution is currently disabled by Super Admin in
              Order, Complaint &amp; Refund Settings.
            </span>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order, transaction, reason..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="Awaiting Accounts">Awaiting Accounts</option>
          <option value="Processing">Processing</option>
          <option value="Completed">Completed</option>
          <option value="Failed">Failed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-2 rounded-lg bg-[#0B2D5C] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#0B2D5C] text-white text-[11px] uppercase">
              <tr>
                <th className="py-3 px-3">Order / Complaint</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Original Payment</th>
                <th className="py-3 px-3">Invoice</th>
                <th className="py-3 px-3 text-right">Approved Amount</th>
                <th className="py-3 px-3">Approved By</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Loading refund tasks…
                  </td>
                </tr>
              ) : approvedTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No Super Admin approved refund tasks yet. Refunds appear
                    here once approved on a complaint.
                  </td>
                </tr>
              ) : (
                approvedTasks.map((t) => {
                  const c = complaintsById[t.complaintId];
                  const canRun =
                    canExecute &&
                    canExecutePerm &&
                    (t.status === "Awaiting Accounts" ||
                      t.status === "Failed" ||
                      t.status === "Processing");
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-[#0B2D5C]">
                          {t.orderNumber}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {c?.ticketNumber || t.complaintId}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">
                          {c?.customerName || "—"}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {c?.customerEmail || ""}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-700">
                        <div>{t.paymentMethodLabel || "Offline / Manual"}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {t.paymentTransactionNumber || "—"}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {t.originalPaymentMethod || "—"}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                        {t.invoiceNumber || "—"}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-rose-700">
                        ₹
                        {Number(
                          t.approvedAmount || t.requestedAmount || 0,
                        ).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-700">
                        {t.approvedBy || "—"}
                        <div className="text-[10px] text-slate-400">
                          {fmt(t.approvedAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-bold ${
                            t.status === "Completed"
                              ? "text-[#07834B]"
                              : t.status === "Failed"
                                ? "text-rose-700"
                                : t.status === "Cancelled"
                                  ? "text-slate-500"
                                  : "text-amber-700"
                          }`}
                        >
                          {t.status}
                        </span>
                        {t.transactionReference && (
                          <div className="text-[10px] font-mono text-slate-500">
                            {t.transactionReference}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {canRun ? (
                          <button
                            type="button"
                            onClick={() => openTask(t)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <IndianRupee className="w-3.5 h-3.5" />
                            <span>Refund Payment</span>
                          </button>
                        ) : t.status === "Completed" ? (
                          <span className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Completed</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>
                              {!settings?.accountsRefundButtonEnabled
                                ? "Disabled by Super Admin"
                                : "No permission"}
                            </span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {active && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-3 shadow-xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0B2D5C]">
                Refund Payment — Order {active.orderNumber}
              </h4>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-slate-50 rounded-lg p-2">
                <strong>Complaint:</strong>{" "}
                {activeComplaint?.ticketNumber || active.complaintId}
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <strong>Invoice:</strong> {active.invoiceNumber || "—"}
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <strong>Original Payment:</strong>{" "}
                {active.originalPaymentMethod || "Offline / Manual"}
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <strong>Approved Amount:</strong> ₹
                {Number(active.approvedAmount || 0).toLocaleString("en-IN")}
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Approved by <strong>{active.approvedBy}</strong>. Razorpay
                refunds execute through the configured Razorpay Refund API.
                Offline / bank refunds require the actual Bank Refund UTR /
                Reference Number after transfer. The refund is marked Completed
                only after verified confirmation.
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Bank Refund UTR / Reference (required for offline refunds)
              </label>
              <input
                type="text"
                value={bankRef}
                onChange={(e) => setBankRef(e.target.value)}
                placeholder="Enter bank refund UTR after completing the transfer"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Remarks
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleMarkFailed()}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
              >
                Mark Failed
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActive(null)}
                  className="px-3 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleExecute()}
                  className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>{processing ? "Processing…" : "Refund Payment"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RefundTasksPanel;
