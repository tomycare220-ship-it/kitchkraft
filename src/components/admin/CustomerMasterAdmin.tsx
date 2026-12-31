import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Users,
  Eye,
  Edit,
  RotateCcw,
  History,
  X,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Heart,
  RefreshCw,
  MapPin,
  ShieldCheck,
  UserCheck,
  Trash2,
  Upload,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { api } from "../../utils/api";
import type { CustomerAccount, CustomerAccountStatus } from "../../types";
import { RecordHistoryDrawer } from "./records/RecordHistoryDrawer";
import { useUnsavedChanges } from "../../hooks/useUnsavedChanges";
import { UnsavedChangesDialog } from "../common/UnsavedChangesDialog";
import { INDIAN_STATES } from "../../utils/erpRbac";

type AdminCustomerRow = Omit<CustomerAccount, "passwordHash"> & {
  ordersCount: number;
  invoicesCount: number;
  quotationsCount: number;
  totalOrderValue: number;
  effectiveStatus?: CustomerAccountStatus;
  lastActivityAt?: string;
};

interface CustomerMasterAdminProps {
  canOpenWishlistAnalytics?: boolean;
  onOpenWishlistAnalytics?: () => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
  /** Whether the viewer can edit customer info (customers.manage). */
  canEdit?: boolean;
  /** Whether the viewer is Super Admin (status / delete / archive). */
  isSuperAdmin?: boolean;
}

const STATUS_OPTIONS: CustomerAccountStatus[] = [
  "Active",
  "Inactive",
  "Suspended",
  "Pending Verification",
  "Deleted / Archived",
];

const STATUS_STYLE: Record<CustomerAccountStatus, string> = {
  Active: "bg-emerald-100 text-emerald-800",
  Inactive: "bg-slate-200 text-slate-700",
  Suspended: "bg-rose-100 text-rose-800",
  "Pending Verification": "bg-amber-100 text-amber-800",
  "Deleted / Archived": "bg-amber-100 text-amber-800",
};

const CATEGORY_OPTIONS: Array<
  NonNullable<CustomerAccount["customerCategory"]>
> = ["Retail", "B2B", "Wholesale", "Hotel / Restaurant", "Dealer", "Other"];

const PAGE_SIZE = 12;

interface EditForm {
  id: string;
  // Personal
  name: string;
  altPhone: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  // Business
  companyName: string;
  businessType: string;
  gstin: string;
  panNumber: string;
  businessAddress: string;
  billingAddress: string;
  shippingAddress: string;
  state: string;
  district: string;
  city: string;
  pinCode: string;
  // Account
  customerCategory: string;
  notes: string;
  status: CustomerAccountStatus;
  reason: string;
}

function toEditForm(c: AdminCustomerRow): EditForm {
  return {
    id: c.id,
    name: c.name || "",
    altPhone: c.altPhone || "",
    email: c.email || "",
    phone: c.phone || "",
    dateOfBirth: c.dateOfBirth || "",
    companyName: c.companyName || "",
    businessType: c.businessType || "",
    gstin: c.gstin || "",
    panNumber: c.panNumber || "",
    businessAddress: c.businessAddress || "",
    billingAddress: c.billingAddress || "",
    shippingAddress: c.shippingAddress || "",
    state: c.state || "",
    district: c.district || "",
    city: c.city || "",
    pinCode: c.pinCode || "",
    customerCategory: c.customerCategory || "",
    notes: c.notes || "",
    status: (c.effectiveStatus ||
      (c.archived
        ? "Deleted / Archived"
        : c.isActive === false
          ? "Inactive"
          : "Active")) as CustomerAccountStatus,
    reason: "",
  };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read selected file."));
    reader.readAsDataURL(file);
  });
}

export const CustomerMasterAdmin: React.FC<CustomerMasterAdminProps> = ({
  canOpenWishlistAnalytics,
  onOpenWishlistAnalytics,
  onNotify,
  canEdit = true,
  isSuperAdmin = false,
}) => {
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | CustomerAccountStatus
  >("ALL");
  const [page, setPage] = useState(1);

  const [viewCustomer, setViewCustomer] = useState<AdminCustomerRow | null>(
    null,
  );
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [editInitial, setEditInitial] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminCustomerRow | null>(
    null,
  );
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [statusTarget, setStatusTarget] = useState<{
    row: AdminCustomerRow;
    status: CustomerAccountStatus;
  } | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [statusUpdating, setStatusUpdating] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<AdminCustomerRow | null>(
    null,
  );

  const photoInputRef = useRef<HTMLInputElement>(null);

  const isEditDirty = Boolean(
    editForm && JSON.stringify(editForm) !== editInitial,
  );
  const unsavedGuard = useUnsavedChanges(isEditDirty);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminCustomers();
      setCustomers(data);
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not load customer directory.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const statusOf = (c: AdminCustomerRow): CustomerAccountStatus =>
    (c.effectiveStatus ||
      (c.archived
        ? "Deleted / Archived"
        : c.isActive === false
          ? "Inactive"
          : "Active")) as CustomerAccountStatus;

  const kpis = useMemo(() => {
    const total = customers.length;
    const active = customers.filter((c) => statusOf(c) === "Active").length;
    const suspended = customers.filter(
      (c) => statusOf(c) === "Suspended",
    ).length;
    const archived = customers.filter(
      (c) => statusOf(c) === "Deleted / Archived",
    ).length;
    const totalOrderValue = customers.reduce(
      (s, c) => s + Number(c.totalOrderValue || 0),
      0,
    );
    return { total, active, suspended, archived, totalOrderValue };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter !== "ALL" && statusOf(c) !== statusFilter) return false;
      if (!q) return true;
      const hay =
        `${c.name} ${c.companyName || ""} ${c.email} ${c.phone || ""} ${c.altPhone || ""} ${c.gstin || ""} ${c.id}`.toLowerCase();
      return hay.includes(q);
    });
  }, [customers, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const openEdit = (c: AdminCustomerRow) => {
    const form = toEditForm(c);
    setEditForm(form);
    setEditInitial(JSON.stringify(form));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const statusChanged =
        editForm.status !==
        (customers.find((c) => c.id === editForm.id)?.effectiveStatus ||
          "Active");
      // Save profile fields first
      await api.updateAdminCustomer(editForm.id, {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        altPhone: editForm.altPhone.trim(),
        dateOfBirth: editForm.dateOfBirth.trim(),
        companyName: editForm.companyName.trim(),
        businessType: editForm.businessType.trim(),
        gstin: editForm.gstin.trim().toUpperCase(),
        panNumber: editForm.panNumber.trim().toUpperCase(),
        businessAddress: editForm.businessAddress.trim(),
        billingAddress: editForm.billingAddress.trim(),
        shippingAddress: editForm.shippingAddress.trim(),
        state: editForm.state.trim(),
        district: editForm.district.trim(),
        city: editForm.city.trim(),
        pinCode: editForm.pinCode.trim(),
        customerCategory: (editForm.customerCategory || undefined) as any,
        notes: editForm.notes.trim(),
        reason: editForm.reason.trim() || undefined,
      } as any);
      // Apply status change separately (Super Admin only; server enforces)
      if (editForm.status !== "Active" && !isSuperAdmin) {
        // Non-super-admin cannot change status via the status endpoint; profile fields still saved.
      } else if (statusChanged || editForm.status === "Active") {
        const currentRow = customers.find((c) => c.id === editForm.id);
        const currentStatus = currentRow ? statusOf(currentRow) : "Active";
        if (editForm.status !== currentStatus) {
          await api.setAdminCustomerStatus(
            editForm.id,
            editForm.status,
            editForm.reason.trim() || "Updated via Customer Profile",
          );
        }
      }
      const label = editForm.name;
      setEditForm(null);
      setEditInitial("");
      const msg = `Saved Successfully — Customer profile "${label}" updated.`;
      setFeedback({ type: "success", text: msg });
      onNotify?.(msg, "success");
      await loadCustomers();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not update customer profile.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file || !editForm) return;
    setUploadingPhoto(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      await api.uploadAdminUserProfilePhoto(editForm.id, {
        fileName: file.name,
        dataBase64,
        mimeType: file.type || "image/jpeg",
      });
      const msg = "Profile photo updated successfully.";
      setFeedback({ type: "success", text: msg });
      onNotify?.(msg, "success");
      await loadCustomers();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not upload profile photo.",
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const requestStatusChange = (
    row: AdminCustomerRow,
    status: CustomerAccountStatus,
  ) => {
    setStatusTarget({ row, status });
    setStatusReason("");
  };

  const confirmStatusChange = async () => {
    if (!statusTarget) return;
    setStatusUpdating(true);
    try {
      await api.setAdminCustomerStatus(
        statusTarget.row.id,
        statusTarget.status,
        statusReason.trim() || undefined,
      );
      const msg = `Customer "${statusTarget.row.name}" set to ${statusTarget.status}.`;
      setFeedback({ type: "success", text: msg });
      onNotify?.(msg, "success");
      setStatusTarget(null);
      setStatusReason("");
      await loadCustomers();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not update account status.",
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setFeedback({
        type: "error",
        text: "Type DELETE to confirm archiving of this customer account.",
      });
      return;
    }
    setDeleting(true);
    try {
      await api.archiveAdminCustomer(
        deleteTarget.id,
        deleteReason.trim() || "Archived via Customer Register",
      );
      const msg = `Customer "${deleteTarget.name}" archived/deleted (soft delete). Orders, invoices, quotations and payments remain intact.`;
      setFeedback({ type: "success", text: msg });
      onNotify?.(msg, "success");
      setDeleteTarget(null);
      setDeleteReason("");
      setDeleteConfirmText("");
      await loadCustomers();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not archive customer.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (cust: AdminCustomerRow) => {
    setFeedback(null);
    try {
      await api.restoreAdminCustomer(cust.id);
      const msg = `Customer "${cust.name}" restored to Active.`;
      setFeedback({ type: "success", text: msg });
      onNotify?.(msg, "success");
      await loadCustomers();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not restore customer.",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-slate-900 flex items-center gap-2 tracking-tight">
              <Users className="w-5 h-5 text-[#0B2D5C]" />
              Customer Register
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Search, view, edit complete profiles, manage account status,
              archive safely and inspect full audit history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canOpenWishlistAnalytics && onOpenWishlistAnalytics && (
              <button
                type="button"
                onClick={onOpenWishlistAnalytics}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 text-rose-600" />
                Wishlist &amp; Compare Analytics
              </button>
            )}
            <button
              type="button"
              onClick={loadCustomers}
              className="px-3.5 py-2 bg-[#0B2D5C] hover:bg-[#082246] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Register
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              Total Customers
            </div>
            <div className="text-xl font-black text-slate-950 font-mono tabular-nums mt-0.5">
              {kpis.total}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              Active
            </div>
            <div className="text-xl font-black text-[#07834B] font-mono tabular-nums mt-0.5">
              {kpis.active}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              Suspended
            </div>
            <div className="text-xl font-black text-rose-700 font-mono tabular-nums mt-0.5">
              {kpis.suspended}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              Archived
            </div>
            <div className="text-xl font-black text-amber-700 font-mono tabular-nums mt-0.5">
              {kpis.archived}
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile number, email, customer ID, company or GSTIN…"
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
        >
          <option value="ALL">All Account Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setSearch("");
            setStatusFilter("ALL");
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-50 cursor-pointer"
        >
          Clear Filters
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[1180px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-3 px-3">Customer ID</th>
                <th className="py-3 px-3">Customer Name</th>
                <th className="py-3 px-3">Mobile</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Company / Business</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Registered</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Total Orders</th>
                <th className="py-3 px-3 text-right">Purchase Amount</th>
                <th className="py-3 px-3">Last Activity</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-[#0B2D5C]" />
                    Loading customer register...
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-400">
                    No customers match the current search or filter.
                  </td>
                </tr>
              ) : (
                pageItems.map((cust) => {
                  const st = statusOf(cust);
                  return (
                    <tr key={cust.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {cust.id}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {cust.name}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {cust.phone || "—"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-[190px] truncate">
                        {cust.email}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-[160px] truncate">
                        {cust.companyName || "—"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {cust.customerCategory ||
                          (cust.companyName ? "B2B" : "Retail")}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                        {cust.createdAt
                          ? new Date(cust.createdAt).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[11px] whitespace-nowrap ${STATUS_STYLE[st]}`}
                        >
                          {st}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700">
                        {cust.ordersCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        ₹
                        {Number(cust.totalOrderValue || 0).toLocaleString(
                          "en-IN",
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                        {cust.lastActivityAt
                          ? new Date(cust.lastActivityAt).toLocaleDateString(
                              "en-IN",
                            )
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewCustomer(cust)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                            title="View Profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(cust)}
                              className="p-1.5 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded cursor-pointer"
                              title="Edit Profile"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setHistoryTarget(cust)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                            title="Activity History"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          {isSuperAdmin && st === "Deleted / Archived" ? (
                            <button
                              type="button"
                              onClick={() => handleRestore(cust)}
                              className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer"
                              title="Restore Account"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          ) : isSuperAdmin ? (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cust)}
                              className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded cursor-pointer"
                              title="Delete / Archive Customer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-xs text-slate-600">
          <span>
            Showing{" "}
            {pageItems.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
            {(safePage - 1) * PAGE_SIZE + pageItems.length} of {filtered.length}{" "}
            customers
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="p-1.5 rounded border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="p-1.5 rounded border border-slate-300 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ===================== VIEW PROFILE MODAL ===================== */}
      {viewCustomer && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewCustomer(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0B2D5C] text-white flex items-center justify-between sticky top-0">
              <div className="flex items-center gap-3">
                {viewCustomer.profilePhotoUrl ? (
                  <img
                    src={viewCustomer.profilePhotoUrl}
                    alt={viewCustomer.name}
                    className="w-10 h-10 rounded-full object-cover border border-white/30"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center font-bold">
                    {viewCustomer.name?.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-sm font-bold">
                    Customer Profile — {viewCustomer.name}
                  </h3>
                  <div className="text-[11px] text-slate-300 font-mono">
                    ID: {viewCustomer.id}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewCustomer(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[11px] ${STATUS_STYLE[statusOf(viewCustomer)]}`}
                >
                  {statusOf(viewCustomer)}
                </span>
                {viewCustomer.statusReason && (
                  <span className="text-[11px] text-slate-500">
                    Reason: {viewCustomer.statusReason}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Field label="Full Name" value={viewCustomer.name} />
                <Field label="Email" value={viewCustomer.email} />
                <Field label="Mobile" value={viewCustomer.phone} mono />
                <Field
                  label="Alternate Mobile"
                  value={viewCustomer.altPhone}
                  mono
                />
                <Field label="Date of Birth" value={viewCustomer.dateOfBirth} />
                <Field
                  label="Customer Category"
                  value={viewCustomer.customerCategory}
                />
                <Field
                  label="Company / Firm"
                  value={viewCustomer.companyName}
                />
                <Field
                  label="Business Type"
                  value={viewCustomer.businessType}
                />
                <Field label="GST Number" value={viewCustomer.gstin} mono />
                <Field label="PAN Number" value={viewCustomer.panNumber} mono />
                <Field label="State" value={viewCustomer.state} />
                <Field label="District" value={viewCustomer.district} />
                <Field label="City" value={viewCustomer.city} />
                <Field label="PIN Code" value={viewCustomer.pinCode} mono />
                <Field
                  label="Registered"
                  value={
                    viewCustomer.createdAt
                      ? new Date(viewCustomer.createdAt).toLocaleString("en-IN")
                      : ""
                  }
                />
              </div>

              {(viewCustomer.businessAddress ||
                viewCustomer.billingAddress ||
                viewCustomer.shippingAddress) && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-700">
                    Business &amp; Addresses
                  </div>
                  {viewCustomer.businessAddress && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <strong>Business:</strong> {viewCustomer.businessAddress}
                    </div>
                  )}
                  {viewCustomer.billingAddress && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <strong>Billing:</strong> {viewCustomer.billingAddress}
                    </div>
                  )}
                  {viewCustomer.shippingAddress && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <strong>Shipping:</strong> {viewCustomer.shippingAddress}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">
                    Orders
                  </div>
                  <div className="font-mono font-black text-slate-900 text-sm">
                    {viewCustomer.ordersCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">
                    GST Invoices
                  </div>
                  <div className="font-mono font-black text-slate-900 text-sm">
                    {viewCustomer.invoicesCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">
                    Quotations
                  </div>
                  <div className="font-mono font-black text-slate-900 text-sm">
                    {viewCustomer.quotationsCount}
                  </div>
                </div>
              </div>

              {viewCustomer.addresses && viewCustomer.addresses.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-700 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0B2D5C]" />
                    Saved Addresses ({viewCustomer.addresses.length})
                  </div>
                  {viewCustomer.addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <div className="font-bold text-slate-900">
                        {addr.label} — {addr.fullName}
                      </div>
                      <div className="text-slate-600">
                        {addr.street}, {addr.city}, {addr.state} -{" "}
                        {addr.pinCode}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {viewCustomer.notes && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-700 mb-1">
                    Administrative Notes
                  </div>
                  <p className="text-slate-600">{viewCustomer.notes}</p>
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 sticky bottom-0">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const row = viewCustomer;
                    setViewCustomer(null);
                    openEdit(row);
                  }}
                  className="px-3.5 py-2 bg-[#0B2D5C] text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  Edit Profile
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewCustomer(null)}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-800 font-bold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== EDIT PROFILE MODAL ===================== */}
      {editForm && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/60 flex items-start justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs my-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">
                Edit Customer Profile — {editForm.name}
              </h3>
              <button
                type="button"
                onClick={() =>
                  unsavedGuard.requestLeave(() => setEditForm(null))
                }
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Photo */}
            <div className="flex items-center gap-4">
              {(() => {
                const row = customers.find((c) => c.id === editForm.id);
                return row?.profilePhotoUrl ? (
                  <img
                    src={row.profilePhotoUrl}
                    alt="Profile"
                    className="w-14 h-14 rounded-full object-cover border border-slate-300"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-500 font-bold">
                    {editForm.name?.slice(0, 1).toUpperCase()}
                  </div>
                );
              })()}
              <div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file) void handlePhotoUpload(file);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload / Change Profile Photo
                </button>
                <p className="text-[11px] text-slate-500 mt-1">
                  PNG/JPG/WebP. Saved immediately to the customer account.
                </p>
              </div>
            </div>

            {/* Personal */}
            <div>
              <div className="font-bold text-slate-800 mb-2">
                Personal Information
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <FormField label="Full Name *">
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm({ ...editForm, name: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="Mobile Number">
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) =>
                      setEditForm({ ...editForm, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </FormField>
                <FormField label="Alternate Mobile Number">
                  <input
                    type="tel"
                    value={editForm.altPhone}
                    onChange={(e) =>
                      setEditForm({ ...editForm, altPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </FormField>
                <FormField label="Email Address *">
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) =>
                      setEditForm({ ...editForm, email: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="Date of Birth">
                  <input
                    type="date"
                    value={editForm.dateOfBirth}
                    onChange={(e) =>
                      setEditForm({ ...editForm, dateOfBirth: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
              </div>
            </div>

            {/* Business */}
            <div>
              <div className="font-bold text-slate-800 mb-2">
                Business Information
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <FormField label="Company / Firm Name">
                  <input
                    type="text"
                    value={editForm.companyName}
                    onChange={(e) =>
                      setEditForm({ ...editForm, companyName: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="Business Type">
                  <input
                    type="text"
                    value={editForm.businessType}
                    onChange={(e) =>
                      setEditForm({ ...editForm, businessType: e.target.value })
                    }
                    placeholder="e.g. Restaurant, Hotel, Dealer"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="GST Number">
                  <input
                    type="text"
                    value={editForm.gstin}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        gstin: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                    maxLength={15}
                  />
                </FormField>
                <FormField label="PAN Number">
                  <input
                    type="text"
                    value={editForm.panNumber}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        panNumber: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                    maxLength={10}
                  />
                </FormField>
                <FormField label="State">
                  <select
                    value={editForm.state}
                    onChange={(e) =>
                      setEditForm({ ...editForm, state: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="">Select State</option>
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="District">
                  <input
                    type="text"
                    value={editForm.district}
                    onChange={(e) =>
                      setEditForm({ ...editForm, district: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="City">
                  <input
                    type="text"
                    value={editForm.city}
                    onChange={(e) =>
                      setEditForm({ ...editForm, city: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="PIN Code">
                  <input
                    type="text"
                    value={editForm.pinCode}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        pinCode: e.target.value
                          .replace(/[^0-9]/g, "")
                          .slice(0, 6),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    maxLength={6}
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
                <FormField label="Business Address">
                  <textarea
                    rows={2}
                    value={editForm.businessAddress}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        businessAddress: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="Billing Address">
                  <textarea
                    rows={2}
                    value={editForm.billingAddress}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        billingAddress: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
                <FormField label="Shipping Address">
                  <textarea
                    rows={2}
                    value={editForm.shippingAddress}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        shippingAddress: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
              </div>
            </div>

            {/* Account */}
            <div>
              <div className="font-bold text-slate-800 mb-2">
                Account Information
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <FormField label="Customer Category">
                  <select
                    value={editForm.customerCategory}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        customerCategory: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Category</option>
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Account Status (Super Admin only)">
                  <select
                    value={editForm.status}
                    disabled={!isSuperAdmin}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        status: e.target.value as CustomerAccountStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Reason for Change (audit)">
                  <input
                    type="text"
                    value={editForm.reason}
                    onChange={(e) =>
                      setEditForm({ ...editForm, reason: e.target.value })
                    }
                    placeholder="e.g. Customer corrected phone number"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </FormField>
              </div>
              <FormField label="Administrative Notes" className="mt-3">
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) =>
                    setEditForm({ ...editForm, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </FormField>
            </div>

            <p className="text-[11px] text-slate-500">
              Passwords are never displayed or editable here. To reset a
              customer password, use the secure password-reset flow.
            </p>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() =>
                  unsavedGuard.requestLeave(() => setEditForm(null))
                }
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================== DELETE / ARCHIVE CONFIRM MODAL ===================== */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-950">
                  Delete / Archive Customer Account
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  This action uses a soft delete (archive) by default.
                </p>
              </div>
            </div>
            <div className="p-5 space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <strong>Customer Name:</strong> {deleteTarget.name}
                </div>
                <div>
                  <strong>Customer ID:</strong>{" "}
                  <span className="font-mono">{deleteTarget.id}</span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
                <strong>Consequences:</strong>
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  <li>
                    The customer can no longer log in and will see an
                    account-deactivated message.
                  </li>
                  <li>
                    The account is archived (soft deleted) and can be restored
                    by a Super Admin.
                  </li>
                  <li>
                    Historical orders, GST invoices, quotations and payment
                    records are preserved for legal/tax retention.
                  </li>
                </ul>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Reason for deletion (audit log)
                </label>
                <textarea
                  rows={2}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="e.g. Duplicate account / customer requested account closure"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Type DELETE to confirm *
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full px-3 py-2 border border-rose-300 rounded-lg font-mono uppercase tracking-widest"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  deleteConfirmText.trim().toUpperCase() !== "DELETE"
                }
                onClick={() => void confirmDelete()}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Confirm Archive / Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== STATUS CHANGE MODAL ===================== */}
      {statusTarget && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !statusUpdating && setStatusTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">
                Change Account Status — {statusTarget.row.name}
              </h3>
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() =>
                      setStatusTarget({ ...statusTarget, status: s })
                    }
                    className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                      statusTarget.status === s
                        ? "bg-[#0B2D5C] text-white border-[#0B2D5C]"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Reason (audit log)
                </label>
                <textarea
                  rows={2}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => setStatusTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => void confirmStatusChange()}
                className="px-4 py-2 bg-[#0B2D5C] text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {statusUpdating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
                Apply Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Audit History Drawer */}
      <RecordHistoryDrawer
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        entityType="customer"
        entityId={historyTarget?.id || ""}
        recordLabel={historyTarget?.name || ""}
      />

      <UnsavedChangesDialog
        isOpen={unsavedGuard.promptOpen}
        saving={unsavedGuard.savingBeforeLeave}
        onDiscard={unsavedGuard.confirmDiscard}
        onContinueEditing={unsavedGuard.cancelLeave}
      />
    </div>
  );
};

// Small presentational helpers
const Field: React.FC<{ label: string; value?: string; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => (
  <div>
    <span className="text-slate-500 block text-[10px] uppercase tracking-wide">
      {label}
    </span>
    <strong className={`text-slate-900 ${mono ? "font-mono" : ""}`}>
      {value || "—"}
    </strong>
  </div>
);

const FormField: React.FC<{
  label: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, children, className }) => (
  <div className={className}>
    <label className="block font-semibold text-slate-700 mb-1">{label}</label>
    {children}
  </div>
);
