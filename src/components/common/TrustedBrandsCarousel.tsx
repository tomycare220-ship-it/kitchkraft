import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TrustedBrand, TrustedBrandsDisplaySettings } from "../../types";
import {
  DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS,
  filterPublicBrands,
} from "../../utils/brandsAndReviews";

interface TrustedBrandsCarouselProps {
  brands: TrustedBrand[];
  settings?: TrustedBrandsDisplaySettings | null;
}

/**
 * Home Page "Trusted by Leading Brands" slider.
 * Each brand logo renders inside a 1:1 square 3D box (~1 inch on desktop via responsive sizing).
 * Auto-slides, pauses on hover, supports touch swipe, arrows and dots, respects reduced motion.
 */
export const TrustedBrandsCarousel: React.FC<TrustedBrandsCarouselProps> = ({
  brands,
  settings,
}) => {
  const effective = settings || DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS;
  const visible = useMemo(() => filterPublicBrands(brands || []), [brands]);

  const [perView, setPerView] = useState(5);
  const [index, setIndex] = useState(5);
  const [paused, setPaused] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef(0);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const update = () => {
      if (typeof window === "undefined") return;
      if (window.innerWidth >= 1024) setPerView(5);
      else if (window.innerWidth >= 768) setPerView(4);
      else if (window.innerWidth >= 480) setPerView(3);
      else setPerView(2);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  const shouldLoop = visible.length > perView;
  const leadingClones = shouldLoop ? perView : 0;
  const trackBrands = shouldLoop
    ? [
        ...visible.slice(-perView).map((brand) => ({ brand, key: `leading-${brand.id}` })),
        ...visible.map((brand) => ({ brand, key: `brand-${brand.id}` })),
        ...visible.slice(0, perView).map((brand) => ({ brand, key: `trailing-${brand.id}` })),
      ]
    : visible.map((brand) => ({ brand, key: `brand-${brand.id}` }));

  useEffect(() => {
    setIndex(shouldLoop ? perView : 0);
  }, [perView, shouldLoop, visible.length]);

  useEffect(() => {
    if (!effective.autoplayEnabled || reducedMotion || paused || !shouldLoop)
      return;
    const ms = Math.min(
      15000,
      Math.max(1500, effective.autoplayIntervalMs || 3200),
    );
    const timer = window.setInterval(() => {
      setIndex((prev) =>
        prev >= leadingClones + visible.length - 1
          ? leadingClones + visible.length
          : prev + 1
      );
    }, ms);
    return () => window.clearInterval(timer);
  }, [
    effective.autoplayEnabled,
    effective.autoplayIntervalMs,
    reducedMotion,
    paused,
    shouldLoop,
    leadingClones,
    visible.length,
  ]);

  if (visible.length === 0) return null;

  const goPrev = () => {
    if (!shouldLoop) return;
    setIndex((prev) => {
      if (prev <= leadingClones) {
        return reducedMotion ? leadingClones + visible.length - 1 : leadingClones - 1;
      }
      return prev - 1;
    });
  };
  const goNext = () => {
    if (!shouldLoop) return;
    setIndex((prev) => {
      if (prev >= leadingClones + visible.length - 1) {
        return reducedMotion ? leadingClones : leadingClones + visible.length;
      }
      return prev + 1;
    });
  };

  const handleTrackTransitionEnd = (event: React.TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || !shouldLoop || reducedMotion) return;
    if (index === leadingClones + visible.length) {
      setResetting(true);
      setIndex(leadingClones);
      window.requestAnimationFrame(() => setResetting(false));
    } else if (index === leadingClones - 1) {
      setResetting(true);
      setIndex(leadingClones + visible.length - 1);
      window.requestAnimationFrame(() => setResetting(false));
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchDeltaX.current = 0;
    setPaused(true);
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    touchDeltaX.current = (e.touches[0]?.clientX ?? 0) - touchStartX.current;
  };
  const onTouchEnd = () => {
    const dx = touchDeltaX.current;
    touchStartX.current = null;
    setPaused(false);
    if (Math.abs(dx) < 40) return;
    if (dx < 0) goNext();
    else goPrev();
  };

  const shiftPercent = (index * 100) / perView;
  const selectedStop = shouldLoop
    ? ((index - leadingClones) % visible.length + visible.length) % visible.length
    : 0;
  const totalStops = shouldLoop ? visible.length : 0;

  return (
    <section
      className="py-10 sm:py-12 bg-white border-t border-slate-200/80"
      aria-labelledby="trusted-brands-heading"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      data-testid="trusted-brands-section"
    >
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6">
          <div className="text-center md:text-left">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#07834B] mb-1">
              {effective.sectionSubtitle}
            </p>
            <h2
              id="trusted-brands-heading"
              className="text-xl sm:text-2xl font-extrabold text-[#0B2D5C] tracking-tight"
            >
              {effective.sectionHeading}
            </h2>
          </div>

          {shouldLoop && (
            <div className="flex items-center gap-2 self-center md:self-auto">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous brands"
                className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:border-[#0B2D5C] hover:bg-[#0B2D5C] text-[#0B2D5C] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next brands"
                className="w-9 h-9 rounded-lg bg-[#0B2D5C] hover:bg-[#07834B] text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div
          className="overflow-hidden -mx-2 px-0.5 py-1"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <div
            className="flex transition-transform duration-700 ease-out will-change-transform"
            onTransitionEnd={handleTrackTransitionEnd}
            style={{
              transform: `translateX(-${shiftPercent}%)`,
              transitionDuration: reducedMotion || resetting ? "0ms" : undefined,
            }}
          >
            {trackBrands.map(({ brand, key }) => (
              <div
                key={key}
                className="shrink-0 px-2"
                style={{ width: `${100 / perView}%` }}
              >
                <div className="flex items-center justify-center">
                  <div
                    className="kk-brand-3d-box group relative w-24 h-24 rounded-2xl flex items-center justify-center p-3 cursor-default"
                    title={brand.name}
                    aria-label={brand.name}
                    data-testid={`trusted-brand-box-${brand.id}`}
                  >
                    {!imageErrors[brand.id] ? (
                      <img
                        src={brand.logoUrl}
                        alt={`${brand.name} logo`}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setImageErrors((prev) => ({
                            ...prev,
                            [brand.id]: true,
                          }))
                        }
                        className="max-w-full max-h-full w-full h-full object-contain select-none"
                        draggable={false}
                      />
                    ) : (
                      <span className="text-[11px] font-bold text-slate-500 text-center leading-tight line-clamp-2">
                        {brand.name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {totalStops > 1 && (
          <div
            className="flex items-center justify-center gap-2 mt-5"
            role="tablist"
            aria-label="Brand slides"
          >
            {Array.from({ length: totalStops }).map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === selectedStop}
                aria-label={`Go to brands slide ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  i === selectedStop
                    ? "w-7 bg-[#07834B]"
                    : "w-2 bg-[#0B2D5C]/25 hover:bg-[#0B2D5C]/50"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
