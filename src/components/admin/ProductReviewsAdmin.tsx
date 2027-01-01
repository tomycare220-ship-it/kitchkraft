import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Star,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  RefreshCw,
  Eye,
  Search,
  ShieldCheck,
  MessageSquare,
  RotateCcw,
  X,
} from "lucide-react";
import { api } from "../../utils/api";
import type { ProductReview, ProductReviewStatus } from "../../types";
import { PRODUCT_REVIEW_STATUSES } from "../../utils/brandsAndReviews";

interface ProductReviewsAdminProps {
  onNotify?: (message: string, type?: "success" | "error") => void;
}

export const ProductReviewsAdmin: React.FC<ProductReviewsAdminProps> = ({
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [summary, setSummary] = useState<{
    total: number;
    pending: number;
    published: number;
    rejected: number;
    hidden: number;
    reported: number;
    productWise: Array<{
      productId: string;
      productName: string;
      count: number;
    }>;
  }>({
    total: 0,
    pending: 0,
    published: 0,
    rejected: 0,
    hidden: 0,
    reported: 0,
    productWise: [],
  });
  const [permissions, setPermissions] = useState({
    canModerate: false,
    canRespond: false,
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ProductReviewStatus>(
    "ALL",
  );
  const [verifiedFilter, setVerifiedFilter] = useState<
    "ALL" | "verified" | "unverified"
  >("ALL");
  const [ratingFilter, setRatingFilter] = useState<
    "ALL" | "1" | "2" | "3" | "4" | "5"
  >("ALL");

  const [selected, setSelected] = useState<ProductReview | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<ProductReview | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ProductReview | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [editTarget, setEditTarget] = useState<ProductReview | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editText, setEditText] = useState("");
  const [editRating, setEditRating] = useState(5);
  const [editReason, setEditReason] = useState("");

  const [responseText, setResponseText] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminProductReviews({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        verified: verifiedFilter === "ALL" ? undefined : verifiedFilter,
        rating: ratingFilter === "ALL" ? undefined : Number(ratingFilter),
        search: search.trim() || undefined,
      });
      setReviews(data.reviews || []);
      setSummary(data.summary);
      setPermissions(
        data.permissions || { canModerate: false, canRespond: false },
      );
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Could not load reviews.",
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, verifiedFilter, ratingFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const doAction = async (
    review: ProductReview,
    action:
      | "publish"
      | "reject"
      | "hide"
      | "unhide"
      | "report"
      | "delete"
      | "restore"
      | "respond"
      | "edit",
    payload: { reason?: string; responseText?: string; rating?: number; title?: string; reviewText?: string } = {},
  ) => {
    setBusyId(review.id);
    setFeedback(null);
    try {
      const updated = await api.moderateProductReview(
        review.id,
        action,
        payload,
      );
      setFeedback({ type: "success", text: `Review ${action} succeeded.` });
      onNotify?.(`Review ${action} succeeded.`, "success");
      setSelected((prev) => (prev && prev.id === updated.id ? updated : prev));
      await load();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Action failed." });
    } finally {
      setBusyId(null);
    }
  };

  const openReview = (r: ProductReview) => {
    setSelected(r);
    setResponseText(r.adminResponse?.text || "");
  };

  const openEditReview = (r: ProductReview) => {
    setEditTarget(r);
    setEditTitle(r.title || "");
    setEditText(r.reviewText);
    setEditRating(r.rating);
    setEditReason("");
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#0F294D]" />
            <span>Customer Product Reviews</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Moderate genuine customer product reviews. Never alter customer
            ratings/reviews; remove only for policy violations with a recorded
            reason.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3.5 py-2 rounded-xl bg-[#0F294D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: "Total", value: summary.total, cls: "text-slate-950" },
          { label: "Pending", value: summary.pending, cls: "text-amber-700" },
          {
            label: "Published",
            value: summary.published,
            cls: "text-emerald-700",
          },
          { label: "Rejected", value: summary.rejected, cls: "text-rose-700" },
          { label: "Hidden", value: summary.hidden, cls: "text-slate-600" },
          {
            label: "Reported",
            value: summary.reported,
            cls: "text-orange-700",
          },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white border border-slate-200 rounded-xl p-3.5"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {k.label}
            </div>
            <div
              className={`text-xl font-black font-mono tabular-nums ${k.cls}`}
            >
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border font-semibold flex items-center justify-between gap-2 ${feedback.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product, product ID or customer…"
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-2 border border-slate-300 rounded-lg font-semibold"
        >
          <option value="ALL">All Statuses</option>
          {PRODUCT_REVIEW_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value as any)}
          className="px-3 py-2 border border-slate-300 rounded-lg font-semibold"
        >
          <option value="ALL">Verified &amp; Unverified</option>
          <option value="verified">Verified Purchase Only</option>
          <option value="unverified">Unverified Only</option>
        </select>
        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value as any)}
          className="px-3 py-2 border border-slate-300 rounded-lg font-semibold"
        >
          <option value="ALL">All Ratings</option>
          {[5, 4, 3, 2, 1].map((r) => (
            <option key={r} value={String(r)}>
              {r} Star
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading reviews...
          </div>
        ) : reviews.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            No reviews match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[900px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Rating</th>
                  <th className="py-3 px-3">Review</th>
                  <th className="py-3 px-3 text-center">Verified</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviews.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 max-w-[160px] truncate">
                        {r.productName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {r.productId}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">
                        {r.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.customerEmail}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="text-amber-500 font-bold">
                        {"★".repeat(r.rating)}
                      </span>
                      <span className="text-slate-300">
                        {"★".repeat(5 - r.rating)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[240px] truncate">
                      {r.title ? `${r.title} — ` : ""}
                      {r.reviewText}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {r.verifiedPurchase ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> Verified
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${r.status === "Published" ? "bg-emerald-100 text-emerald-800" : r.status === "Rejected" ? "bg-rose-100 text-rose-800" : r.status === "Hidden" ? "bg-slate-200 text-slate-700" : r.status === "Reported / Under Investigation" ? "bg-orange-100 text-orange-800" : "bg-amber-100 text-amber-800"}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-500 font-mono whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleDateString("en-IN")}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openReview(r)}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold cursor-pointer"
                      >
                        <Eye className="w-3 h-3 inline" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View + moderate modal */}
      {selected && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 flex items-start justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs my-6"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950">
                  Review — {selected.productName}
                </h3>
                <div className="text-[11px] text-slate-500 font-mono">
                  Product ID: {selected.productId} · Review ID: {selected.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center gap-2">
                <strong>{selected.displayName}</strong>
                <span className="text-slate-400">•</span>
                <span className="text-amber-500 font-bold">
                  {"★".repeat(selected.rating)}
                </span>
                {selected.verifiedPurchase && (
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Verified Purchase
                  </span>
                )}
              </div>
              {selected.title && (
                <div className="font-bold text-slate-800">{selected.title}</div>
              )}
              <p className="text-slate-700 whitespace-pre-line">
                {selected.reviewText}
              </p>
              {selected.images && selected.images.length > 0 && (
                <div className="flex gap-2 pt-1">
                  {selected.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.url}
                      alt="Review"
                      className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                    />
                  ))}
                </div>
              )}
              <div className="text-[11px] text-slate-500">
                Customer: {selected.customerName} ({selected.customerEmail}) ·
                Submitted {new Date(selected.createdAt).toLocaleString("en-IN")}
              </div>
            </div>

            {/* Moderation actions */}
            {permissions.canModerate ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEditReview(selected)}
                  className="px-3 py-2 rounded-lg bg-white text-slate-700 border border-slate-300 font-bold cursor-pointer"
                >
                  Edit Review
                </button>
                {selected.status !== "Published" && (
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => void doAction(selected, "publish")}
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Publish
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => {
                    setRejectTarget(selected);
                    setRejectReason("");
                  }}
                  className="px-3 py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Reject
                </button>
                {selected.status !== "Hidden" ? (
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() =>
                      void doAction(selected, "hide", {
                        reason: "Hidden from public display",
                      })
                    }
                    className="px-3 py-2 rounded-lg bg-slate-600 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Hide
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => void doAction(selected, "unhide")}
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Unhide
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => {
                    setDeleteTarget(selected);
                    setDeleteReason("");
                  }}
                  className="px-3 py-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5 inline" /> Delete
                </button>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                You have view/respond access only. Moderation requires Super
                Admin authorization.
              </div>
            )}

            {/* Admin response */}
            {(permissions.canRespond || permissions.canModerate) && (
              <div className="space-y-2">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" /> Kitchkraft Official
                  Response
                </div>
                <textarea
                  rows={3}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Write a professional reply to the customer…"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      busyId === selected.id || responseText.trim().length < 2
                    }
                    onClick={() =>
                      void doAction(selected, "respond", { responseText })
                    }
                    className="px-3.5 py-2 rounded-lg bg-[#0F294D] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {selected.adminResponse
                      ? "Update Response"
                      : "Save & Publish Response"}
                  </button>
                  {selected.adminResponse && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const u = await api.deleteProductReviewResponse(
                            selected.id,
                          );
                          setSelected(u);
                          setResponseText("");
                          await load();
                          setFeedback({
                            type: "success",
                            text: "Admin response deleted.",
                          });
                        } catch (err: any) {
                          setFeedback({
                            type: "error",
                            text: err?.message || "Failed.",
                          });
                        }
                      }}
                      className="px-3 py-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                    >
                      Delete Response
                    </button>
                  )}
                </div>
                {selected.adminResponse && (
                  <div className="text-[11px] text-slate-500">
                    Last response by {selected.adminResponse.respondedBy} (
                    {selected.adminResponse.respondedByRole}) on{" "}
                    {new Date(
                      selected.adminResponse.respondedAt,
                    ).toLocaleString("en-IN")}
                  </div>
                )}
              </div>
            )}

            {/* Moderation history */}
            {selected.moderationHistory &&
              selected.moderationHistory.length > 0 && (
                <div>
                  <div className="font-bold text-slate-800 mb-1.5">
                    Moderation / Action History
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {[...selected.moderationHistory].reverse().map((h, i) => (
                      <div
                        key={i}
                        className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                      >
                        <strong>{h.action}</strong> by {h.by} ({h.role}) —{" "}
                        {new Date(h.at).toLocaleString("en-IN")}
                        {h.reason && (
                          <div className="text-slate-600">
                            Reason: {h.reason}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      )}

      {/* Admin edit modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setEditTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl border border-slate-200 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-950">Edit Customer Review</h3>
            <p className="text-slate-600">
              Material edits are recorded in version history. The customer is not shown an edited star rating as a new original score.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Rating</label>
              <select
                value={editRating}
                onChange={(e) => setEditRating(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              >
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} Star</option>)}
              </select>
            </div>
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Review title"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <textarea
              rows={5}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              placeholder="Review text"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="Required reason for editing…"
              className="w-full px-3 py-2 border border-amber-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={editReason.trim().length < 3 || editText.trim().length < 15}
                onClick={() => {
                  const target = editTarget;
                  setEditTarget(null);
                  void doAction(target, "edit", {
                    rating: editRating,
                    title: editTitle,
                    reviewText: editText,
                    reason: editReason,
                  });
                }}
                className="px-4 py-2 bg-amber-600 text-white font-bold rounded-lg cursor-pointer disabled:opacity-50"
              >
                Save Moderated Edit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-3 shadow-2xl border border-slate-200 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-950">Reject Review</h3>
            <p className="text-slate-600">
              Record a genuine policy-violation reason. Reviews must not be
              rejected merely for being negative.
            </p>
            <textarea
              rows={2}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason (policy violation, spam, abuse…)"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectReason.trim().length < 3}
                onClick={() => {
                  const t = rejectTarget;
                  setRejectTarget(null);
                  void doAction(t, "reject", { reason: rejectReason });
                }}
                className="px-4 py-2 bg-rose-600 text-white font-bold rounded-lg cursor-pointer disabled:opacity-50"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-3 shadow-2xl border border-slate-200 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-950">
              Delete Review (Soft Delete)
            </h3>
            <p className="text-slate-600">
              This hides the review from the website and preserves the original
              internally. Provide a documented reason.
            </p>
            <textarea
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Reason for removal…"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteReason.trim().length < 3}
                onClick={() => {
                  const t = deleteTarget;
                  setDeleteTarget(null);
                  void doAction(t, "delete", { reason: deleteReason });
                }}
                className="px-4 py-2 bg-rose-600 text-white font-bold rounded-lg cursor-pointer disabled:opacity-50"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
