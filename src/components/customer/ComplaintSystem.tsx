import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Package,
  Send,
  ShieldAlert,
  Truck,
  X,
  XCircle,
  RefreshCw,
  Eye,
} from "lucide-react";
import { Order, OrderComplaintSnapshot } from "../../types";
import { api } from "../../utils/api";
import {
  COMPLAINT_STATUS_LABELS,
  getComplaintStatusBadgeClass,
  resolveCustomerFacingComplaintMessage,
} from "../../utils/complaintRules";

type ComplaintConfig = {
  complaintWindowMinutes: number;
  categories: Array<{ key: string; label: string }>;
  allowedImageFormats: string[];
  maxImagesPerComplaint: number;
  maxImageSizeMb: number;
  exchangeEnabled: boolean;
  serviceEnabled: boolean;
  refundEnabled: boolean;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone: string;
  serverTime: string;
};

interface ComplaintUiProps {
  currentUserEmail: string;
  orders: Order[];
  orderSnapshots: Record<string, OrderComplaintSnapshot>;
  onSnapshotsChanged: () => void;
  onOpenComplaintsHistory?: () => void;
  showBanner: (text: string, type?: "success" | "info" | "error") => void;
}

// ============================================================================
// SERVER-SYNCED CLOCK HOOK — the deadline is computed from the server's delivery
// timestamp, NOT the customer's device clock.
// ============================================================================
export function useServerClock(serverTimeIso?: string): {
  offsetMs: number;
  now: () => number;
} {
  const offsetRef = useRef<number>(0);
  useEffect(() => {
    if (!serverTimeIso) return;
    const parsed = Date.parse(serverTimeIso);
    if (Number.isFinite(parsed)) {
      offsetRef.current = parsed - Date.now();
    }
  }, [serverTimeIso]);
  return {
    offsetMs: offsetRef.current,
    now: () => Date.now() + offsetRef.current,
  };
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function getRemainingMs(
  snapshot: OrderComplaintSnapshot | undefined,
  serverClock: { offsetMs: number },
): { remainingMs: number; expired: boolean; delivered: boolean } {
  if (!snapshot) return { remainingMs: 0, expired: true, delivered: false };
  const rawDelivered = snapshot.deliveredAtIso || snapshot.deliveredAt;
  const deliveredMs = rawDelivered ? Date.parse(rawDelivered) : NaN;
  if (!Number.isFinite(deliveredMs))
    return { remainingMs: 0, expired: true, delivered: false };
  const deadlineMs =
    deliveredMs + Math.max(1, snapshot.windowMinutes || 10) * 60 * 1000;
  const remainingMs = Math.max(
    0,
    deadlineMs - (Date.now() + serverClock.offsetMs),
  );
  return { remainingMs, expired: remainingMs <= 0, delivered: true };
}

// ============================================================================
// COMPLAINT REGISTRATION MODAL
// ============================================================================
interface ComplaintFormModalProps {
  order: Order;
  snapshot: OrderComplaintSnapshot;
  config: ComplaintConfig;
  serverClock: { offsetMs: number };
  onClose: () => void;
  onSubmitted: () => void;
}

export const ComplaintFormModal: React.FC<ComplaintFormModalProps> = ({
  order,
  snapshot,
  config,
  serverClock,
  onClose,
  onSubmitted,
}) => {
  const [category, setCategory] = useState("");
  const [orderItemKey, setOrderItemKey] = useState(() => {
    const first = order.items[0];
    return first ? `${first.productId}:${first.sku}` : "";
  });
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(
    () => getRemainingMs(snapshot, serverClock).remainingMs,
  );
  const idemKeyRef = useRef<string>("");

  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingMs(getRemainingMs(snapshot, serverClock).remainingMs);
    }, 1000);
    return () => clearInterval(timer);
  }, [snapshot, serverClock]);

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allowedExts = config.allowedImageFormats.map((f) => f.toLowerCase());
  const maxBytes = Math.floor(config.maxImageSizeMb * 1024 * 1024);
  const deliveredAt = snapshot.deliveredAtIso || snapshot.deliveredAt;
  const selectedItem =
    order.items.find((i) => `${i.productId}:${i.sku}` === orderItemKey) ||
    order.items[0];

  const handleFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setError(null);
    const accepted: File[] = [];
    for (const file of Array.from(incoming)) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!allowedExts.includes(ext)) {
        setError(
          `"${file.name}" is not allowed. Supported formats: ${allowedExts.join(", ").toUpperCase()}.`,
        );
        continue;
      }
      if (file.size > maxBytes) {
        setError(
          `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(2)} MB — maximum allowed is ${config.maxImageSizeMb} MB.`,
        );
        continue;
      }
      accepted.push(file);
    }
    const nextFiles = [...files, ...accepted];
    if (nextFiles.length > config.maxImagesPerComplaint) {
      setError(
        `You can attach a maximum of ${config.maxImagesPerComplaint} images.`,
      );
      setFiles(nextFiles.slice(0, config.maxImagesPerComplaint));
      return;
    }
    setFiles(nextFiles);
    const nextPreviews = [...previews];
    for (const f of accepted) nextPreviews.push(URL.createObjectURL(f));
    setPreviews(nextPreviews);
  };

  const removeFile = (idx: number) => {
    const nextFiles = files.filter((_, i) => i !== idx);
    const removedPreview = previews[idx];
    if (removedPreview) URL.revokeObjectURL(removedPreview);
    setFiles(nextFiles);
    setPreviews(previews.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!category) {
      setError("Please select a complaint category.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Please describe the issue in at least 10 characters.");
      return;
    }
    if (files.length === 0) {
      setError("Please attach at least one image of the issue.");
      return;
    }
    if (remainingMs <= 0) {
      setError(
        `The ${snapshot.windowMinutes}-minute complaint window has closed for this order.`,
      );
      return;
    }
    if (!idemKeyRef.current) {
      idemKeyRef.current = `cmp-${order.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    setSubmitting(true);
    try {
      const images = await Promise.all(
        files.map(
          (f) =>
            new Promise<{ name: string; dataUrl: string }>(
              (resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () =>
                  resolve({
                    name: f.name,
                    dataUrl: String(reader.result || ""),
                  });
                reader.onerror = () =>
                  reject(new Error(`Could not read ${f.name}`));
                reader.readAsDataURL(f);
              },
            ),
        ),
      );

      const res = await api.submitComplaint({
        orderId: order.id,
        orderItemId: orderItemKey || undefined,
        category,
        message: message.trim(),
        images,
        idempotencyKey: idemKeyRef.current,
      });
      // Only show success after the backend confirms and returns the complaint.
      if (res?.complaint?.ticketNumber) {
        onSubmitted();
      } else {
        throw new Error("The server did not confirm the complaint.");
      }
    } catch (err: any) {
      // Preserve all entered details for retry.
      setError(
        err?.message ||
          "Could not register the complaint. Your details are preserved — please retry.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        data-testid="complaint-form"
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-4"
      >
        <div className="px-5 py-4 bg-[#0B2D5C] text-white flex items-center justify-between">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 mt-0.5 text-amber-300 shrink-0" />
            <div>
              <h3 className="text-sm font-black tracking-tight">
                Register Complaint
              </h3>
              <p className="text-[11px] text-blue-100 mt-0.5">
                Order #{order.orderNumber} •{" "}
                {selectedItem?.name || "Commercial Kitchen Equipment"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer disabled:opacity-50"
            aria-label="Close complaint form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Window countdown */}
          <div
            className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
              remainingMs > 0
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {remainingMs > 0 ? (
                  <>
                    Complaint window closes in{" "}
                    <strong className="font-mono">
                      {formatCountdown(remainingMs)}
                    </strong>{" "}
                    (based on actual recorded delivery time).
                  </>
                ) : (
                  <>
                    The {snapshot.windowMinutes}-minute website complaint window
                    for this order has closed.
                  </>
                )}
              </span>
            </div>
            {deliveredAt && (
              <span className="font-mono text-[10px] whitespace-nowrap hidden sm:inline">
                Delivered: {new Date(deliveredAt).toLocaleString("en-GB")}
              </span>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Order ID (auto-filled)
              </label>
              <input
                type="text"
                value={order.orderNumber}
                readOnly
                data-testid="complaint-order-id"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Product (auto-filled)
              </label>
              {order.items.length > 1 ? (
                <select
                  value={orderItemKey}
                  onChange={(e) => setOrderItemKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-900"
                >
                  {order.items.map((it) => (
                    <option
                      key={`${it.productId}:${it.sku}`}
                      value={`${it.productId}:${it.sku}`}
                    >
                      {it.name} × {it.quantity}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={
                    selectedItem
                      ? `${selectedItem.name} × ${selectedItem.quantity}`
                      : "Commercial Kitchen Equipment"
                  }
                  readOnly
                  data-testid="complaint-product-name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-900"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Complaint Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              data-testid="complaint-category"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
            >
              <option value="">— Select category —</option>
              {config.categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Complaint Message *
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe what happened with the delivered product, damage, missing parts, or service issue..."
              data-testid="complaint-message"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900"
            />
            <div className="text-[10px] text-slate-400 mt-1 text-right">
              {message.trim().length} / 3000 characters
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Complaint Images * ({files.length}/{config.maxImagesPerComplaint})
            </label>
            <p className="text-[11px] text-slate-500 mb-2">
              {config.allowedImageFormats
                .map((f) => f.toUpperCase())
                .join(", ")}{" "}
              • Max {config.maxImageSizeMb} MB per image • Multiple images
              supported
            </p>
            <label
              className={`flex items-center justify-center gap-2 border-2 border-dashed rounded-xl px-4 py-5 cursor-pointer transition-colors ${
                files.length >= config.maxImagesPerComplaint
                  ? "border-slate-200 bg-slate-50 text-slate-400"
                  : "border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-blue-700"
              }`}
            >
              <Camera className="w-5 h-5" />
              <span className="font-semibold">
                {files.length >= config.maxImagesPerComplaint
                  ? "Maximum images attached"
                  : "Add complaint images"}
              </span>
              <input
                type="file"
                multiple
                accept={config.allowedImageFormats
                  .map((f) => `.${f}`)
                  .join(",")}
                className="hidden"
                data-testid="complaint-image-input"
                disabled={
                  files.length >= config.maxImagesPerComplaint || submitting
                }
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>

            {previews.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
                {previews.map((src, idx) => (
                  <div
                    key={`${src}-${idx}`}
                    className="relative group rounded-lg overflow-hidden border border-slate-200"
                  >
                    <img
                      src={src}
                      alt={`Complaint preview ${idx + 1}`}
                      className="w-full h-20 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      disabled={submitting}
                      className="absolute top-1 right-1 bg-slate-900/80 text-white rounded-full p-1 hover:bg-rose-600 cursor-pointer"
                      aria-label="Remove image"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || remainingMs <= 0}
              data-testid="complaint-submit-btn"
              className="px-5 py-2.5 rounded-xl bg-[#0B2D5C] hover:bg-blue-950 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Submitting Complaint…</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Submit Complaint</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[10px] text-slate-400 leading-relaxed">
            This complaint is registered against your order with a unique ticket
            ID. You will see the status and company responses in{" "}
            <strong>My Complaints</strong>. Your statutory consumer rights are
            not affected by this website workflow.
          </p>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// COMPLAINT BUTTON (used inside My Orders rows)
// ============================================================================
export const ComplaintOrderButton: React.FC<{
  order: Order;
  snapshot?: OrderComplaintSnapshot;
  serverClock: { offsetMs: number };
  onOpenForm: (order: Order, snapshot: OrderComplaintSnapshot) => void;
  onLoadSnapshot: (orderId: string) => Promise<OrderComplaintSnapshot | null>;
  onViewComplaint?: (ticketId: string) => void;
}> = ({
  order,
  snapshot,
  serverClock,
  onOpenForm,
  onLoadSnapshot,
  onViewComplaint,
}) => {
  const [localSnapshot, setLocalSnapshot] = useState<
    OrderComplaintSnapshot | undefined
  >(snapshot);
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLocalSnapshot(snapshot);
  }, [snapshot]);

  const effective = localSnapshot || snapshot;

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const delivered =
    order.orderStatus === "Delivered" || order.deliveryStatus === "Delivered";
  if (!delivered) return null;

  const state = getRemainingMs(effective, serverClock);
  const remainingMs = state.remainingMs;

  const isActiveComplaint = (c: { status: string }) =>
    !["resolved", "rejected", "closed"].includes(c.status);

  if (effective?.complaints?.some(isActiveComplaint)) {
    const active = effective.complaints.find(isActiveComplaint)!;
    return (
      <button
        type="button"
        onClick={() => onViewComplaint?.(active.id)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 cursor-pointer"
        title="View your complaint status"
      >
        <FileText className="w-3.5 h-3.5" />
        <span>Complaint {active.ticketNumber}</span>
      </button>
    );
  }

  // Complaints exist (finalized) and window closed → show history button only
  const hasPastComplaints = Boolean(effective?.complaints?.length);
  const canRegister = effective?.canComplain && remainingMs > 0;

  return (
    <div className="flex flex-col items-start gap-1">
      {canRegister && (
        <button
          type="button"
          data-testid={`complaint-btn-${order.id}`}
          onClick={() => effective && onOpenForm(order, effective)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-xs"
          title="Register a complaint within the window"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Register Complaint</span>
          <span className="font-mono text-[10px] bg-white/20 px-1.5 rounded">
            {formatCountdown(remainingMs)}
          </span>
        </button>
      )}

      {hasPastComplaints && (
        <button
          type="button"
          onClick={() =>
            onViewComplaint?.(
              effective!.complaints[effective!.complaints.length - 1].id,
            )
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>View Complaint</span>
        </button>
      )}

      {!canRegister && !hasPastComplaints && !effective && (
        <button
          type="button"
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            const s = await onLoadSnapshot(order.id);
            setLocalSnapshot(s || undefined);
            setLoading(false);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5" />
          )}
          <span>Check Complaint Window</span>
        </button>
      )}

      {effective && !canRegister && !hasPastComplaints && (
        <span
          className="text-[10px] text-slate-400"
          title="The website complaint window closed; statutory rights remain available via Contact Us."
        >
          Complaint window closed
        </span>
      )}
    </div>
  );
};

// ============================================================================
// MY COMPLAINTS SECTION (customer portal)
// ============================================================================
interface MyComplaintsSectionProps {
  currentUserEmail: string;
  onShowBanner: (text: string, type?: "success" | "info" | "error") => void;
}

export const MyComplaintsSection: React.FC<MyComplaintsSectionProps> = ({
  currentUserEmail,
  onShowBanner,
}) => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [config, setConfig] = useState<ComplaintConfig | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMyComplaints();
      setComplaints(Array.isArray(res.complaints) ? res.complaints : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load your complaints.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    api
      .getComplaintConfig()
      .then(setConfig)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserEmail]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await api.getMyComplaint(id);
      if (res?.complaint) {
        setComplaints((prev) => {
          const idx = prev.findIndex((c) => c.id === res.complaint.id);
          if (idx === -1) return [res.complaint, ...prev];
          const next = [...prev];
          next[idx] = res.complaint;
          return next;
        });
      }
    } catch (err: any) {
      onShowBanner(
        err?.message || "Failed to load complaint details.",
        "error",
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const selected = complaints.find((c) => c.id === selectedId) || null;

  if (selected) {
    const responseInfo = resolveCustomerFacingComplaintMessage(selected);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="text-xs font-bold text-[#1e3a8a] hover:underline cursor-pointer"
          >
            ← Back to My Complaints
          </button>
          <span className="text-[11px] text-slate-500 font-mono">
            {selected.ticketNumber}
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Complaint {selected.ticketNumber}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Order {selected.orderNumber} • {selected.productName} •{" "}
                {selected.categoryLabel}
              </p>
            </div>
            <span
              className={`inline-block text-[10px] font-bold px-2.5 py-1 rounded-full border ${getComplaintStatusBadgeClass(
                selected.status,
              )}`}
            >
              {COMPLAINT_STATUS_LABELS[
                selected.status as keyof typeof COMPLAINT_STATUS_LABELS
              ] || selected.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-slate-400 uppercase text-[9px] font-bold">
                Complaint Date
              </div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {new Date(selected.createdAt).toLocaleString("en-GB")}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-slate-400 uppercase text-[9px] font-bold">
                Delivery Time
              </div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {selected.deliveredAt
                  ? new Date(selected.deliveredAt).toLocaleString("en-GB")
                  : "—"}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-slate-400 uppercase text-[9px] font-bold">
                Resolution
              </div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {selected.resolutionType
                  ? `${selected.resolutionType} — ${selected.resolutionStatus || "Pending"}`
                  : "Under review"}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
              Your Complaint Message
            </div>
            <p className="text-xs text-slate-700 whitespace-pre-wrap bg-slate-50 rounded-lg p-3 border border-slate-100">
              {selected.message}
            </p>
          </div>

          {selected.attachments?.length > 0 && (
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5">
                Uploaded Images
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.attachments.map((att: any) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{att.originalFileName}</span>
                    <Eye className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div
            className={`rounded-xl border p-3 ${
              responseInfo.isPending
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-blue-50 border-blue-200 text-blue-900"
            }`}
          >
            <div className="text-[10px] uppercase font-bold opacity-70 mb-1">
              Latest Company Response
            </div>
            <p className="text-xs font-semibold whitespace-pre-wrap">
              {responseInfo.text}
            </p>
            {responseInfo.publishedAt && (
              <div className="text-[10px] opacity-70 mt-1">
                Published{" "}
                {new Date(responseInfo.publishedAt).toLocaleString("en-GB")}
              </div>
            )}
          </div>

          {selected.responseHistory?.length > 1 && (
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
                Response History
              </div>
              <ul className="space-y-1.5">
                {selected.responseHistory
                  .slice()
                  .reverse()
                  .map((r: any, i: number) => (
                    <li
                      key={i}
                      className="text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-100"
                    >
                      <div className="text-slate-700 whitespace-pre-wrap">
                        {r.message}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {r.authorName} ({r.authorRole}) •{" "}
                        {new Date(r.publishedAt).toLocaleString("en-GB")}
                      </div>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {selected.refund && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-[11px] text-indigo-900">
              <div className="font-bold uppercase text-[10px] mb-1">
                Refund Status
              </div>
              <div>
                Status: <strong>{selected.refund.status}</strong> • Approved: ₹
                {Number(selected.refund.approvedAmount || 0).toLocaleString(
                  "en-IN",
                )}
                {selected.refund.reference
                  ? ` • Reference: ${selected.refund.reference}`
                  : ""}
              </div>
            </div>
          )}

          {selected.exchange && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[11px] text-emerald-900">
              <div className="font-bold uppercase text-[10px] mb-1">
                Exchange Status
              </div>
              <div>
                Status: <strong>{selected.exchange.status}</strong>
                {selected.exchange.replacementProductName
                  ? ` • Replacement: ${selected.exchange.replacementProductName}`
                  : ""}
              </div>
            </div>
          )}

          {selected.service && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-sky-900">
              <div className="font-bold uppercase text-[10px] mb-1">
                Service Status
              </div>
              <div>
                Status: <strong>{selected.service.status}</strong> •{" "}
                {selected.service.serviceType}
                {selected.service.technicianTeam
                  ? ` • Team: ${selected.service.technicianTeam}`
                  : ""}
              </div>
              {selected.service.scheduledVisit && (
                <div className="mt-1">
                  Scheduled visit: {selected.service.scheduledVisit}
                </div>
              )}
            </div>
          )}

          {selected.supportTimeline?.length > 0 && (
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
                Resolution History
              </div>
              <ol className="space-y-1.5">
                {selected.supportTimeline.map((h: any, i: number) => (
                  <li key={i} className="text-[11px] flex gap-2">
                    <span className="text-slate-400 font-mono shrink-0">
                      {new Date(h.at).toLocaleDateString("en-GB")}
                    </span>
                    <span className="text-slate-700">
                      <strong className="capitalize">
                        {h.action.replace(/_/g, " ")}
                      </strong>
                      {h.message ? ` — ${h.message}` : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {detailLoading && (
            <div className="text-[10px] text-slate-400">Refreshing…</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {config &&
        (config.grievanceOfficerEmail || config.grievanceOfficerPhone) && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
            <strong className="text-slate-800">Grievance Officer:</strong>{" "}
            {config.grievanceOfficerName}
            {config.grievanceOfficerEmail && (
              <>
                {" "}
                •{" "}
                <a
                  href={`mailto:${config.grievanceOfficerEmail}`}
                  className="text-blue-700 hover:underline"
                >
                  {config.grievanceOfficerEmail}
                </a>
              </>
            )}
            {config.grievanceOfficerPhone && (
              <>
                {" "}
                •{" "}
                <a
                  href={`tel:${config.grievanceOfficerPhone.replace(/[^\d+]/g, "")}`}
                  className="text-blue-700 hover:underline"
                >
                  {config.grievanceOfficerPhone}
                </a>
              </>
            )}
          </div>
        )}

      {loading ? (
        <p className="text-xs text-slate-500 py-10 text-center">
          Loading your complaints…
        </p>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : complaints.length === 0 ? (
        <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-2">
          <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-xs font-bold text-slate-700">
            No Complaints Registered Yet
          </p>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            After your order is marked Delivered, a{" "}
            <strong>Register Complaint</strong> button appears in My Orders for{" "}
            {config?.complaintWindowMinutes ?? 10} minutes. You can also contact
            our grievance desk through the Contact Us page at any time.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => void openDetail(c.id)}
              className="w-full text-left rounded-2xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 p-4 transition-colors cursor-pointer"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] font-black text-[#0B2D5C]">
                    {c.ticketNumber}
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">
                    {c.productName}{" "}
                    <span className="font-normal text-slate-500">
                      • Order {c.orderNumber}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {c.categoryLabel} •{" "}
                    {new Date(c.createdAt).toLocaleString("en-GB")}
                  </div>
                </div>
                <span
                  className={`inline-block text-[10px] font-bold px-2.5 py-1 rounded-full border ${getComplaintStatusBadgeClass(
                    c.status,
                  )}`}
                >
                  {COMPLAINT_STATUS_LABELS[
                    c.status as keyof typeof COMPLAINT_STATUS_LABELS
                  ] || c.status}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-2 line-clamp-2 whitespace-pre-wrap">
                {resolveCustomerFacingComplaintMessage(c).text}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// DELIVERED ORDER DETAILS DRAWER (read-only historical view for customers)
// ============================================================================
export const DeliveredOrderDetailsModal: React.FC<{
  order: Order;
  onClose: () => void;
}> = ({ order, onClose }) => {
  const deliveredAt = order.deliveredAt;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-[#07834B] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-black">
                Delivered Order — Read-only Record
              </h3>
              <p className="text-[11px] text-emerald-100 font-mono">
                {order.orderNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3 text-xs max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-[9px] uppercase font-bold text-slate-400">
                Order Status
              </div>
              <div className="font-bold text-emerald-700 mt-0.5">
                {order.orderStatus}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-[9px] uppercase font-bold text-slate-400">
                Delivery Date &amp; Time
              </div>
              <div className="font-bold text-slate-900 mt-0.5">
                {deliveredAt
                  ? new Date(deliveredAt).toLocaleString("en-GB")
                  : "—"}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-[9px] uppercase font-bold text-slate-400">
                Invoice
              </div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {order.invoiceNumber || "—"}
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5">
              <div className="text-[9px] uppercase font-bold text-slate-400">
                Payment
              </div>
              <div className="font-bold text-slate-900 mt-0.5">
                {order.paymentStatus} • ₹
                {Number(order.netPayable || 0).toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
              Products
            </div>
            <ul className="space-y-1.5">
              {order.items.map((it) => (
                <li
                  key={`${it.productId}:${it.sku}`}
                  className="flex items-center justify-between gap-2 bg-slate-50 rounded-lg p-2.5"
                >
                  <span className="font-semibold text-slate-800">
                    {it.name}{" "}
                    <span className="text-slate-500 font-normal">
                      ({it.sku})
                    </span>
                  </span>
                  <span className="font-mono font-bold text-slate-700 whitespace-nowrap">
                    × {it.quantity}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-[11px] text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              This delivered order is a locked historical record. Normal
              order-processing actions are disabled. Eligible complaints are
              handled through the dedicated Complaint workflow.
            </span>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#0B2D5C] text-white text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
