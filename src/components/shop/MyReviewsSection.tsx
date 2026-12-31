import React, { useEffect, useState } from "react";
import { Star, Loader2, ShieldCheck, MessageSquare } from "lucide-react";
import type { ProductReview } from "../../types";
import { api } from "../../utils/api";

const STATUS_COLOR: Record<string, string> = {
  "Pending Review": "bg-amber-100 text-amber-800",
  Published: "bg-emerald-100 text-emerald-800",
  Rejected: "bg-rose-100 text-rose-800",
  Hidden: "bg-slate-200 text-slate-700",
  "Reported / Under Investigation": "bg-orange-100 text-orange-800",
};

export const MyReviewsSection: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await api.getMyProductReviews();
        setReviews(data);
      } catch (err: any) {
        setError(err?.message || "Could not load your reviews.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-500 text-xs py-10 justify-center">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your reviews...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900">
          My Product Reviews
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          View the status of reviews you have submitted.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {reviews.length === 0 ? (
        <div className="p-8 text-center text-slate-500 text-xs bg-white border border-slate-200 rounded-2xl">
          You haven't submitted any product reviews yet. Open a product page and
          click “Write a Product Review”.
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-slate-200 rounded-2xl p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    {r.productName}
                  </div>
                  <div className="flex items-center gap-1 mt-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${i < r.rating ? "text-amber-500 fill-amber-500" : "text-slate-200 fill-slate-200"}`}
                      />
                    ))}
                    {r.verifiedPurchase && (
                      <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        <ShieldCheck className="w-3 h-3" /> Verified Purchase
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] whitespace-nowrap ${STATUS_COLOR[r.status] || "bg-slate-100 text-slate-700"}`}
                >
                  {r.status}
                </span>
              </div>
              {r.title && (
                <div className="font-semibold text-slate-800 text-xs mt-2">
                  {r.title}
                </div>
              )}
              <p className="text-slate-700 text-xs mt-1 whitespace-pre-line">
                {r.reviewText}
              </p>
              {r.moderationReason &&
                (r.status === "Rejected" || r.status === "Hidden") && (
                  <div className="mt-2 text-[11px] text-rose-600">
                    Moderator reason: {r.moderationReason}
                  </div>
                )}
              {r.adminResponse && (
                <div className="mt-3 p-3 rounded-lg bg-slate-50 border-l-4 border-[#0B2D5C]">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B2D5C] mb-1">
                    <MessageSquare className="w-3.5 h-3.5" /> Kitchkraft
                    Official Response
                  </div>
                  <p className="text-slate-700 text-xs whitespace-pre-line">
                    {r.adminResponse.text}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
