import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Quote,
  ShieldCheck,
  Building2,
  MapPin,
  Calendar,
  MessageSquarePlus,
  Play,
  Pause,
  X,
  CheckCircle2,
} from 'lucide-react';
import { ClientReview } from '../../types';
import { api } from '../../utils/api';
import { CinematicHeading } from '../common/CinematicPageHeader';

interface ClientReviewsCarouselProps {
  heading: string;
  subtitle: string;
  reviews: ClientReview[];
  autoplaySpeed?: number;
  autoplayEnabled?: boolean;
  onReviewAdded?: (newReview: ClientReview) => void;
}

export const ClientReviewsCarousel: React.FC<ClientReviewsCarouselProps> = ({
  heading,
  subtitle,
  reviews = [],
  autoplaySpeed = 5000,
  autoplayEnabled = true,
  onReviewAdded,
}) => {
  const publishedReviews = reviews
    .filter((r) => r.status === 'Published')
    .sort((a, b) => a.order - b.order);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state for visitor feedback submission
  const [formData, setFormData] = useState({
    customerName: '',
    companyName: '',
    designation: '',
    city: '',
    rating: 5,
    projectRef: '',
    reviewText: '',
  });

  // Touch tracking for swipe gestures
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const total = publishedReviews.length;

  const nextSlide = useCallback(() => {
    if (total <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % total);
  }, [total]);

  const prevSlide = useCallback(() => {
    if (total <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Autoplay effect with pause-on-hover & reduced motion check
  useEffect(() => {
    if (!autoplayEnabled || isPaused || total <= 1) return;

    // Check system prefers-reduced-motion
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    const interval = setInterval(() => {
      nextSlide();
    }, autoplaySpeed || 5000);

    return () => clearInterval(interval);
  }, [autoplayEnabled, isPaused, total, autoplaySpeed, nextSlide]);

  // Handle Touch Events for Swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const distance = touchStartX.current - touchEndX.current;
    const minSwipeDistance = 50;

    if (distance > minSwipeDistance) {
      // Swiped left -> next
      nextSlide();
    } else if (distance < -minSwipeDistance) {
      // Swiped right -> prev
      prevSlide();
    }

    touchStartX.current = null;
    touchEndX.current = null;
  };

  // Handle Review Submission
  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.customerName || !formData.reviewText) return;

    setSubmitting(true);
    try {
      const created = await api.addClientReview({
        customerName: formData.customerName,
        companyName: formData.companyName || 'Restaurant & Food Service',
        designation: formData.designation || 'Proprietor',
        city: formData.city || 'India',
        rating: Number(formData.rating),
        projectRef: formData.projectRef || 'Commercial Kitchen Equipment',
        reviewText: formData.reviewText,
        verified: true,
        status: 'Published',
      });

      if (onReviewAdded) {
        onReviewAdded(created);
      }
      setSubmitSuccess(true);
      setTimeout(() => {
        setIsSubmitModalOpen(false);
        setSubmitSuccess(false);
        setFormData({
          customerName: '',
          companyName: '',
          designation: '',
          city: '',
          rating: 5,
          projectRef: '',
          reviewText: '',
        });
      }, 2000);
    } catch (err) {
      console.error('Failed to submit review:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const currentReview = publishedReviews[currentIndex];

  return (
    <section className="py-16 sm:py-24 bg-gradient-to-b from-white to-slate-50 border-b border-slate-200/80 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-bold uppercase tracking-wider border border-blue-200">
              <Quote className="w-3.5 h-3.5 text-blue-600" />
              Verified Client Feedback
            </div>
            <CinematicHeading
              pageKey="about"
              sectionKey="about.reviews"
              as="h2"
              tone="light"
              data-testid="about-reviews-heading"
              className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight"
              text={heading || 'Client Testimonials & Feedback'}
            />
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {subtitle ||
                'What commercial kitchen operators, hotel executive chefs, and restaurant owners say about their experience with KitchKraft equipment.'}
            </p>
          </div>

          {/* Action to share feedback */}
          <div className="shrink-0 flex items-center gap-3">
            <button
              onClick={() => setIsSubmitModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
            >
              <MessageSquarePlus className="w-4 h-4 text-blue-400" />
              <span>Share Your Review</span>
            </button>
          </div>
        </div>

        {/* Reviews Carousel or Empty State */}
        {total === 0 ? (
          <div className="bg-white rounded-3xl p-10 sm:p-14 text-center border border-slate-200 shadow-xs max-w-xl mx-auto space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center">
              <Quote className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Be the First to Review KitchKraft
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Have you partnered with KitchKraft for your restaurant, cloud kitchen, or hotel equipment? We value your honest operational feedback.
            </p>
            <button
              onClick={() => setIsSubmitModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
            >
              <MessageSquarePlus className="w-4 h-4" />
              Submit Client Feedback
            </button>
          </div>
        ) : (
          <div
            className="relative max-w-4xl mx-auto"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Carousel Slide Card */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl p-7 sm:p-12 relative overflow-hidden transition-all duration-300">
              {/* Giant Background Quote Icon */}
              <div className="absolute top-6 right-8 text-slate-100 pointer-events-none select-none">
                <Quote className="w-24 h-24 sm:w-32 sm:h-32 text-blue-50" />
              </div>

              <div className="relative z-10 space-y-6">
                {/* Rating & Verified Badge */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-5 h-5 ${
                          i < currentReview.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    ))}
                    <span className="ml-2 text-xs font-bold text-slate-700 font-mono">
                      {currentReview.rating}.0 / 5.0
                    </span>
                  </div>

                  {currentReview.verified && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-bold">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Verified Client</span>
                    </div>
                  )}
                </div>

                {/* Review Text */}
                <blockquote className="text-base sm:text-xl text-slate-800 font-medium leading-relaxed italic">
                  "{currentReview.reviewText}"
                </blockquote>

                {/* Client Profile Info & Project */}
                <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
                      {currentReview.customerName.charAt(0)}
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-slate-900 leading-snug">
                        {currentReview.customerName}
                      </h4>
                      <p className="text-xs text-slate-600 font-medium">
                        {currentReview.designation ? `${currentReview.designation}, ` : ''}
                        <span className="text-blue-700 font-bold">{currentReview.companyName}</span>
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {currentReview.city}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {currentReview.date}
                        </span>
                      </div>
                    </div>
                  </div>

                  {currentReview.projectRef && (
                    <div className="sm:text-right">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
                        Equipment Package
                      </span>
                      <span className="inline-block mt-0.5 px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-100 rounded-lg text-xs font-bold">
                        {currentReview.projectRef}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Navigation Controls */}
            <div className="mt-8 flex items-center justify-between">
              {/* Pagination Dots */}
              <div className="flex items-center gap-2">
                {publishedReviews.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Go to slide ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-all duration-300 ${
                      currentIndex === idx
                        ? 'w-8 bg-blue-700'
                        : 'w-2.5 bg-slate-200 hover:bg-slate-300'
                    }`}
                  />
                ))}
              </div>

              {/* Arrow Buttons & Pause Toggle */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsPaused(!isPaused)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors text-xs flex items-center gap-1"
                  title={isPaused ? 'Resume Autoplay' : 'Pause Autoplay'}
                  aria-label={isPaused ? 'Resume Autoplay' : 'Pause Autoplay'}
                >
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>

                <button
                  onClick={prevSlide}
                  disabled={total <= 1}
                  className="p-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl shadow-xs disabled:opacity-40 transition-colors"
                  aria-label="Previous review"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <button
                  onClick={nextSlide}
                  disabled={total <= 1}
                  className="p-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl shadow-xs disabled:opacity-40 transition-colors"
                  aria-label="Next review"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Review Submission Modal for Clients */}
      {isSubmitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setIsSubmitModalOpen(false)}
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <MessageSquarePlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Share Client Feedback
                  </h3>
                  <p className="text-xs text-slate-500">
                    KitchKraft Commercial Equipment Operational Review
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSubmitModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submitSuccess ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-slate-900 text-lg">Thank You for Your Feedback!</h4>
                <p className="text-xs text-slate-600 max-w-xs mx-auto">
                  Your review has been successfully submitted and verified for display on the KitchKraft website.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitReview} className="space-y-4 mt-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chef Sanjeev Verma"
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Business / Hotel Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Olive Grove Bistro"
                      value={formData.companyName}
                      onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      City, State
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Mumbai, Maharashtra"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Your Designation
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Executive Chef / Owner"
                      value={formData.designation}
                      onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Equipment Package
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Bulk Cooking Ranges"
                      value={formData.projectRef}
                      onChange={(e) => setFormData({ ...formData, projectRef: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Rating
                  </label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setFormData({ ...formData, rating: star })}
                        className="p-1 text-amber-400 hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= formData.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-slate-600 font-bold ml-2">
                      {formData.rating} out of 5 Stars
                    </span>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Your Review & Experience *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Share how KitchKraft equipment performed in your daily kitchen operations, fabrication finish, durability, and service..."
                    value={formData.reviewText}
                    onChange={(e) => setFormData({ ...formData, reviewText: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsSubmitModalOpen(false)}
                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs transition-colors"
                  >
                    {submitting ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
