import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Quote,
  ShieldCheck,
  Star,
  Building2,
  Calendar,
} from 'lucide-react';
import { ClientTestimonial, TestimonialsDisplaySettings } from '../../types';
import {
  DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS,
  filterPublicHomepageTestimonials,
} from '../../utils/testimonials';

interface TestimonialCardProps {
  item: ClientTestimonial;
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'KK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const TestimonialCard: React.FC<TestimonialCardProps> = ({ item }) => {
  const [photoError, setPhotoError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const safeRating = Math.min(5, Math.max(1, Math.round(Number(item.rating) || 5)));

  return (
    <article
      className="h-full bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-[#0B2D5C]/25 transition-all duration-300 flex flex-col justify-between p-5 relative overflow-hidden"
      data-testid={`testimonial-card-${item.id}`}
    >
      {/* Subtle top corporate accent bar */}
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#0B2D5C] via-[#0B2D5C] to-[#07834B]" />

      <div>
        {/* Rating row + Verified Client badge (ONLY when verified === true) */}
        <div className="flex items-center justify-between gap-3 mb-3 pt-1">
          <div className="flex items-center gap-1" aria-label={`Rated ${safeRating} out of 5 stars`}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Star
                key={idx}
                className={`w-4 h-4 ${
                  idx < safeRating
                    ? 'text-amber-500 fill-amber-500'
                    : 'text-slate-200 fill-slate-200'
                }`}
              />
            ))}
            <span className="ml-1.5 text-xs font-bold text-[#0B2D5C] tabular-nums">
              {safeRating}.0
            </span>
          </div>

          {item.verified === true && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#07834B] tracking-tight shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-[#07834B] shrink-0" />
              Verified Client
            </span>
          )}
        </div>

        {/* Review Quote */}
        <div className="relative mb-3">
          <Quote className="w-5 h-5 text-[#0B2D5C]/12 mb-1.5" aria-hidden="true" />
          <p className="text-sm text-slate-700 leading-relaxed font-normal line-clamp-4">
            &ldquo;{item.reviewText}&rdquo;
          </p>
        </div>
      </div>

      {/* Footer: Client identity, Company Logo, Category & Location */}
      <div className="pt-3 border-t border-slate-100 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {item.clientPhotoUrl && !photoError ? (
              <img
                src={item.clientPhotoUrl}
                alt={item.clientName}
                onError={() => setPhotoError(true)}
                className="w-11 h-11 rounded-full object-cover border-2 border-[#0B2D5C]/15 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0 tracking-wide">
                {getInitials(item.clientName)}
              </div>
            )}

            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0B2D5C] leading-snug truncate">
                {item.clientName}
              </h3>
              {item.designation && (
                <p className="text-xs text-slate-600 truncate leading-snug">{item.designation}</p>
              )}
              <p className="text-xs font-semibold text-slate-800 truncate leading-snug flex items-center gap-1 mt-0.5">
                <Building2 className="w-3 h-3 text-[#07834B] shrink-0" />
                <span className="truncate">{item.companyName}</span>
              </p>
            </div>
          </div>

          {item.companyLogoUrl && !logoError && (
            <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 p-1.5 flex items-center justify-center shrink-0">
              <img
                src={item.companyLogoUrl}
                alt={`${item.companyName} logo`}
                onError={() => setLogoError(true)}
                className="max-w-full max-h-full object-contain"
              />
            </div>
          )}
        </div>

        {/* Clean metadata row using dot separators (zero pills) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 pt-1">
          <span className="font-semibold text-[#0B2D5C]/80">{item.industryCategory}</span>
          <span aria-hidden="true">&middot;</span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3 h-3 text-[#07834B] shrink-0" />
            <span>{item.location}</span>
          </span>
          {item.reviewDate && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{item.reviewDate}</span>
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

interface VerifiedClientsTestimonialsCarouselProps {
  testimonials: ClientTestimonial[];
  settings?: TestimonialsDisplaySettings | null;
}

export const VerifiedClientsTestimonialsCarousel: React.FC<
  VerifiedClientsTestimonialsCarouselProps
> = ({ testimonials, settings }) => {
  const effectiveSettings = settings || DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS;

  // Strictly show ONLY published testimonials enabled for homepage
  const visibleItems = useMemo(
    () => filterPublicHomepageTestimonials(testimonials || [], effectiveSettings),
    [testimonials, effectiveSettings]
  );

  const [cardsPerView, setCardsPerView] = useState(3);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Responsive breakpoint listener (3 desktop / 2 tablet / 1 mobile)
  useEffect(() => {
    const updateCardsPerView = () => {
      if (typeof window === 'undefined') return;
      if (window.innerWidth >= 1024) setCardsPerView(3);
      else if (window.innerWidth >= 768) setCardsPerView(2);
      else setCardsPerView(1);
    };
    updateCardsPerView();
    window.addEventListener('resize', updateCardsPerView);
    return () => window.removeEventListener('resize', updateCardsPerView);
  }, []);

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const maxIndex = Math.max(0, visibleItems.length - cardsPerView);

  // Keep index in bounds when viewport or item count changes
  useEffect(() => {
    setCurrentIndex((prev) => Math.min(prev, maxIndex));
  }, [maxIndex]);

  // Smooth auto-sliding interval
  useEffect(() => {
    if (
      !effectiveSettings.autoplayEnabled ||
      prefersReducedMotion ||
      isPaused ||
      maxIndex <= 0
    ) {
      return;
    }
    const intervalMs = Math.min(15000, Math.max(2500, effectiveSettings.autoplayIntervalMs || 5000));
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    effectiveSettings.autoplayEnabled,
    effectiveSettings.autoplayIntervalMs,
    prefersReducedMotion,
    isPaused,
    maxIndex,
  ]);

  // Touch swipe refs (mobile) — declared BEFORE the early return so the hook order is
  // identical on every render (otherwise React throws error #310 when the list
  // transitions between empty and non-empty).
  const touchStartX = React.useRef<number | null>(null);
  const touchDeltaX = React.useRef<number>(0);

  if (visibleItems.length === 0) {
    return null;
  }

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  const totalStops = maxIndex + 1;
  const shiftPercent = (currentIndex * 100) / cardsPerView;

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchDeltaX.current = 0;
    setIsPaused(true);
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    touchDeltaX.current = (e.touches[0]?.clientX ?? 0) - touchStartX.current;
  };
  const onTouchEnd = () => {
    const dx = touchDeltaX.current;
    touchStartX.current = null;
    setIsPaused(false);
    if (Math.abs(dx) < 40) return;
    if (dx < 0) handleNext();
    else handlePrev();
  };

  return (
    <section
      className="py-8 sm:py-10 bg-slate-50/80 border-t border-slate-200/80"
      aria-labelledby="verified-clients-heading"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      <div className="max-w-7xl mx-auto px-4">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5 sm:mb-6">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#07834B] mb-1">
              {effectiveSettings.sectionSubtitle || 'Client Testimonials'}
            </p>
            <h2
              id="verified-clients-heading"
              className="text-xl sm:text-2xl font-extrabold text-[#0B2D5C] tracking-tight"
            >
              {effectiveSettings.sectionHeading || 'Verified Hospitality & Industrial Clients'}
            </h2>
          </div>

          {maxIndex > 0 && (
            <div className="flex items-center gap-2 self-start md:self-auto">
              <span className="text-[11px] font-mono font-semibold text-slate-500 mr-1 tabular-nums">
                {currentIndex + 1} / {totalStops}
              </span>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous client testimonials"
                className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:border-[#0B2D5C] hover:bg-[#0B2D5C] text-[#0B2D5C] hover:text-white flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next client testimonials"
                className="w-9 h-9 rounded-lg bg-[#0B2D5C] hover:bg-[#07834B] text-white flex items-center justify-center transition-colors shadow-xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Sliding Carousel Track */}
        <div
          className="overflow-hidden -mx-2.5 px-0.5 py-1 kk-swipe-track"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{
              transform: `translateX(-${shiftPercent}%)`,
              transitionDuration: prefersReducedMotion ? '0ms' : undefined,
            }}
          >
            {visibleItems.map((item) => (
              <div
                key={item.id}
                className="shrink-0 px-2.5"
                style={{ width: `${100 / cardsPerView}%` }}
              >
                <TestimonialCard item={item} />
              </div>
            ))}
          </div>
        </div>

        {/* Minimal pagination indicators */}
        {totalStops > 1 && (
          <div className="flex items-center justify-center gap-2 mt-5" role="tablist" aria-label="Testimonial slides">
            {Array.from({ length: totalStops }).map((_, idx) => {
              const active = idx === currentIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    active
                      ? 'w-7 bg-[#07834B]'
                      : 'w-2 bg-[#0B2D5C]/25 hover:bg-[#0B2D5C]/50'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
