import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Star,
  ShieldCheck,
  Loader2,
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  MessageSquare,
} from "lucide-react";
import type { ProductReview, UserSession } from "../../types";
import { api } from "../../utils/api";
import {
  PRODUCT_REVIEW_STATUSES,
  PRODUCT_REVIEW_TEXT_MAX,
  PRODUCT_REVIEW_TEXT_MIN,
  PRODUCT_REVIEW_TITLE_MAX,
} from "../../utils/brandsAndReviews";

interface ProductReviewsSectionProps {
  productId: string;
  productName: string;
  currentUser?: UserSession | null;
  autoOpenForm?: boolean;
  onRequestLogin?: () => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image."));
    reader.readAsDataURL(file);
  });
}

type SortKey = "newest" | "highest" | "lowest";

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  productId,
  productName,
  currentUser,
  autoOpenForm = false,
  onRequestLogin,
}) => {
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [sort, setSort] = useState<SortKey>("newest");

  const [formOpen, setFormOpen] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [images, setImages] = useState<
    Array<{ url: string; fileName?: string }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reviewEligible, setReviewEligible] = useState(false);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [ownReview, setOwnReview] = useState<ProductReview | null>(null);

  const isCustomer = currentUser?.role === "customer";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getProductReviews(productId);
      setReviews(data.reviews || []);
      setAverageRating(data.averageRating || 0);
      setReviewCount(data.reviewCount || 0);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isCustomer) {
      setReviewEligible(false);
      setOwnReview(null);
      return;
    }
    setEligibilityLoading(true);
    api.getReviewEligibility(productId)
      .then((data) => setReviewEligible(data.eligible))
      .catch(() => setReviewEligible(false))
      .finally(() => setEligibilityLoading(false));
    api.getMyProductReviews()
      .then((items) => setOwnReview(items.find((item) => item.productId === productId && !item.deleted) || null))
      .catch(() => setOwnReview(null));
  }, [productId, isCustomer, currentUser?.id]);

  useEffect(() => {
    if (autoOpenForm && isCustomer && reviewEligible) {
      setFormOpen(true);
    } else if (autoOpenForm && !isCustomer) {
      onRequestLogin?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenForm, isCustomer, reviewEligible]);

  const sortedReviews = useMemo(() => {
    const copy = [...reviews];
    if (sort === "newest")
      copy.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    if (sort === "highest") copy.sort((a, b) => b.rating - a.rating);
    if (sort === "lowest") copy.sort((a, b) => a.rating - b.rating);
    return copy;
  }, [reviews, sort]);

  const myReview = ownReview;

  const handleWriteReviewClick = () => {
    if (!isCustomer) {
      onRequestLogin?.();
      return;
    }
    if (myReview) {
      // Edit existing review
      setEditingReviewId(myReview.id);
      setRating(myReview.rating);
      setTitle(myReview.title || "");
      setText(myReview.reviewText);
      setImages(
        myReview.images.map((i) => ({ url: i.url, fileName: i.fileName })),
      );
      setFormError(null);
      setFormOpen(true);
      return;
    }
    setEditingReviewId(null);
    setRating(5);
    setTitle("");
    setText("");
    setImages([]);
    setFormError(null);
    setFormOpen(true);
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setFormError(null);
    try {
      const remaining = 4 - images.length;
      const list = Array.from(files).slice(0, Math.max(0, remaining));
      const uploaded: Array<{ url: string; fileName?: string }> = [];
      for (const file of list) {
        const dataBase64 = await readFileAsBase64(file);
        const res = await api.uploadReviewImage({
          fileName: file.name,
          dataBase64,
        });
        uploaded.push({ url: res.url, fileName: res.fileName });
      }
      setImages((prev) => [...prev, ...uploaded]);
    } catch (err: any) {
      setFormError(err?.message || "Could not upload image.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    const trimmed = text.trim();
    if (trimmed.length < PRODUCT_REVIEW_TEXT_MIN) {
      setFormError(
        `Review text must be at least ${PRODUCT_REVIEW_TEXT_MIN} characters.`,
      );
      return;
    }
    if (trimmed.length > PRODUCT_REVIEW_TEXT_MAX) {
      setFormError(
        `Review text must be ${PRODUCT_REVIEW_TEXT_MAX} characters or fewer.`,
      );
      return;
    }
    setSubmitting(true);
    try {
      if (editingReviewId) {
        await api.updateMyProductReview(editingReviewId, {
          rating,
          title: title.trim(),
          reviewText: trimmed,
          images,
        });
        setSuccessMsg("Your review has been updated and sent for moderation.");
      } else {
        await api.submitProductReview(productId, {
          rating,
          title: title.trim(),
          reviewText: trimmed,
          images,
        });
        setSuccessMsg(
          "Thank you! Your review has been submitted and will appear once approved.",
        );
      }
      setFormOpen(false);
      setEditingReviewId(null);
      await load();
      setTimeout(() => setSuccessMsg(null), 6000);
    } catch (err: any) {
      setFormError(err?.message || "Could not submit your review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="px-5 sm:px-6 py-5 border-t border-slate-200"
      data-testid="product-reviews-section"
    >
      {reviewCount > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Product",
              name: productName,
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: averageRating,
                reviewCount,
                bestRating: 5,
                worstRating: 1,
              },
              review: reviews.slice(0, 10).map((r) => ({
                "@type": "Review",
                author: { "@type": "Person", name: r.displayName },
                datePublished: r.createdAt,
                name: r.title || undefined,
                reviewBody: r.reviewText,
                reviewRating: {
                  "@type": "Rating",
                  ratingValue: r.rating,
                  bestRating: 5,
                  worstRating: 1,
                },
              })),
            }),
          }}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide">
            Customer Reviews
          </h2>
          {reviewCount > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-amber-500 font-bold">
                {"★".repeat(Math.round(averageRating))}
              </span>
              <span className="text-slate-300">
                {"★".repeat(5 - Math.round(averageRating))}
              </span>
              <span className="text-xs font-bold text-slate-800 tabular-nums">
                {averageRating.toFixed(1)}
              </span>
              <span className="text-[11px] text-slate-500">
                ({reviewCount} review{reviewCount === 1 ? "" : "s"})
              </span>
            </div>
          )}
        </div>
        {isCustomer && (reviewEligible || myReview) && (
          <button
            type="button"
            data-testid="write-product-review-btn"
            onClick={handleWriteReviewClick}
            disabled={eligibilityLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2D5C] hover:bg-[#082246] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {myReview ? "Edit Your Review" : "Write a Product Review"}
          </button>
        )}
      </div>

      {successMsg && (
        <div className="mb-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Review form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
          data-testid="product-review-form"
        >
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-900">
              {editingReviewId ? "Edit Your Review" : "Write a Product Review"}
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setFormError(null);
              }}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Product
            </label>
            <div className="px-3 py-2 rounded-lg bg-white border border-slate-200 font-semibold text-slate-800">
              {productName}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Your Rating *
            </label>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  className="p-0.5 cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 ${n <= rating ? "text-amber-500 fill-amber-500" : "text-slate-300"}`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-bold text-slate-700">
                {rating}/5
              </span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Review Title (optional)
            </label>
            <input
              type="text"
              maxLength={PRODUCT_REVIEW_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summarize your experience"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Your Review *
            </label>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Tell others about the quality, performance and service… (min ${PRODUCT_REVIEW_TEXT_MIN} characters)`}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="text-[10px] text-slate-400 text-right mt-0.5">
              {text.trim().length}/{PRODUCT_REVIEW_TEXT_MAX}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Add Photos (optional, up to 4 — PNG/JPG/WebP &lt; 5MB)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {images.map((img, i) => (
                <div
                  key={i}
                  className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200"
                >
                  <img
                    src={img.url}
                    alt="Review"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((_, idx) => idx !== i))
                    }
                    className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded-full p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {images.length < 4 && (
                <label className="w-16 h-16 rounded-lg border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 cursor-pointer hover:border-slate-400">
                  {uploading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ImagePlus className="w-5 h-5" />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleImageUpload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          {formError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />{" "}
              <span>{formError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setFormError(null);
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="submit-product-review-btn"
              className="px-4 py-2 rounded-lg bg-[#07834B] hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {editingReviewId ? "Update Review" : "Submit Review"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-slate-500 text-xs">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading reviews...
        </div>
      ) : sortedReviews.length === 0 ? (
        <div className="py-6 text-center text-slate-500 text-xs">
          No published reviews yet. Be the first to write a review for this
          product.
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 mb-3 text-xs">
            <span className="font-semibold text-slate-600">Sort by:</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="px-2 py-1.5 border border-slate-300 rounded-lg font-semibold"
            >
              <option value="newest">Newest</option>
              <option value="highest">Highest Rating</option>
              <option value="lowest">Lowest Rating</option>
            </select>
          </div>

          <div className="space-y-3">
            {sortedReviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-xl border border-slate-200 bg-white"
                data-testid={`product-review-${rev.id}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {rev.displayName}
                    </span>
                    {rev.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        <ShieldCheck className="w-3 h-3" /> Verified Purchase
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 mb-1.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${i < rev.rating ? "text-amber-500 fill-amber-500" : "text-slate-200 fill-slate-200"}`}
                    />
                  ))}
                </div>
                {rev.title && (
                  <div className="font-bold text-slate-800 text-xs mb-1">
                    {rev.title}
                  </div>
                )}
                <p className="text-slate-700 text-xs leading-relaxed whitespace-pre-line">
                  {rev.reviewText}
                </p>
                {rev.images && rev.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {rev.images.map((img) => (
                      <img
                        key={img.id}
                        src={img.url}
                        alt="Customer review"
                        className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                        loading="lazy"
                      />
                    ))}
                  </div>
                )}
                {rev.adminResponse && (
                  <div className="mt-3 p-3 rounded-lg bg-slate-50 border-l-4 border-[#0B2D5C]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B2D5C] mb-1">
                      <MessageSquare className="w-3.5 h-3.5" /> Kitchkraft
                      Official Response
                    </div>
                    <p className="text-slate-700 text-xs leading-relaxed whitespace-pre-line">
                      {rev.adminResponse.text}
                    </p>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {new Date(
                        rev.adminResponse.respondedAt,
                      ).toLocaleDateString("en-IN")}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
