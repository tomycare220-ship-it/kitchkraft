import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
  MessageCircle,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  Product,
  WelcomePopupAnnouncement,
  WelcomePopupPublicBundle,
  WelcomePopupSettings,
} from '../../types';
import {
  createBrowserPopupStorage,
  formatOfferDateDisplay,
  recordWelcomePopupDismissal,
  resolvePopupMaxWidthPx,
  shouldShowWelcomePopupForVisitor,
  validateAnnouncementCtaLink,
} from '../../utils/welcomePopup';

interface PreviewOverrideConfig {
  settings: WelcomePopupSettings;
  slides: WelcomePopupAnnouncement[];
  deviceMode?: 'desktop' | 'mobile';
  initialIndex?: number;
  onClose: () => void;
  previewLabel?: string;
}

interface WelcomePopupModalProps {
  bundle: WelcomePopupPublicBundle | null;
  activeView: string;
  products: Product[];
  whatsappNumber?: string;
  onNavigate: (view: string, categoryId?: string) => void;
  onOpenProduct: (product: Product) => void;
  previewOverride?: PreviewOverrideConfig;
}

function buildWhatsAppDirectUrl(phoneNumber: string, message?: string): string {
  const digits = String(phoneNumber || '919431892187').replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits || '919431892187';
  const text = encodeURIComponent(
    message?.trim() ||
      'Hello KitchKraft Industries, I saw your latest announcement on the website and would like more details.'
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export const WelcomePopupModal: React.FC<WelcomePopupModalProps> = ({
  bundle,
  activeView,
  products,
  whatsappNumber = '919431892187',
  onNavigate,
  onOpenProduct,
  previewOverride,
}) => {
  const isPreview = Boolean(previewOverride);
  const settings = previewOverride?.settings || bundle?.settings || null;
  const slides = useMemo(
    () => (previewOverride ? previewOverride.slides : bundle?.slides || []),
    [previewOverride, bundle?.slides]
  );

  const [isOpen, setIsOpen] = useState<boolean>(isPreview);
  const [activeIndex, setActiveIndex] = useState<number>(previewOverride?.initialIndex || 0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showOfferDetails, setShowOfferDetails] = useState<boolean>(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dismissedInMountRef = useRef<boolean>(false);

  useEffect(() => {
    const onResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Clamp activeIndex if slides change
  useEffect(() => {
    if (slides.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  // Reset offer detail drawer on slide change
  useEffect(() => {
    setShowOfferDetails(false);
  }, [activeIndex]);

  // Sync preview mode
  useEffect(() => {
    if (previewOverride) {
      setIsOpen(true);
      setActiveIndex(Math.min(previewOverride.initialIndex || 0, Math.max(0, slides.length - 1)));
    }
  }, [previewOverride, slides.length]);

  const handleClose = useCallback(() => {
    if (previewOverride) {
      previewOverride.onClose();
      return;
    }
    dismissedInMountRef.current = true;
    const storage = createBrowserPopupStorage();
    recordWelcomePopupDismissal(storage, Date.now());
    setIsOpen(false);
  }, [previewOverride]);

  // NO auto-open on page load. The announcement popup used to auto-display
  // (once_per_session etc.) which blocked the hero first paint. Per the instant
  // first-paint policy, it now opens ONLY when explicitly requested:
  //   • the Super Admin preview (?previewWelcomePopup=1) or Admin preview mode, or
  //   • a manual "Replay" trigger event from the footer/button.
  useEffect(() => {
    if (isPreview) return;
    if (!settings || slides.length === 0) {
      setIsOpen(false);
      return;
    }

    const searchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const explicitPreview = searchParams?.get('previewWelcomePopup') === '1';
    // Respect an explicit manual open requested by the user (Replay button event).
    let manualOpen = false;
    try {
      manualOpen = sessionStorage.getItem('kk_welcome_popup_manual_open') === '1';
      if (manualOpen) sessionStorage.removeItem('kk_welcome_popup_manual_open');
    } catch {
      manualOpen = false;
    }
    if (!explicitPreview && !manualOpen) {
      setIsOpen(false);
      return;
    }

    const timer = window.setTimeout(() => setIsOpen(true), explicitPreview ? 150 : 0);
    return () => window.clearTimeout(timer);
  }, [isPreview, settings, slides.length, activeView, isMobileViewport]);

  // Manual open only: the "Announcement" button in the footer dispatches this event.
  // This is the ONLY way the popup opens outside an explicit preview URL.
  useEffect(() => {
    if (isPreview || !settings || slides.length === 0) return;
    const onOpen = () => {
      dismissedInMountRef.current = false;
      setIsOpen(true);
    };
    window.addEventListener('kk-open-welcome-popup', onOpen);
    return () => window.removeEventListener('kk-open-welcome-popup', onOpen);
  }, [isPreview, settings, slides.length]);

  // Optional auto-close timer
  useEffect(() => {
    if (!isOpen || isPreview || !settings) return;
    const autoCloseSec = Number(settings.autoCloseSeconds || 0);
    if (!autoCloseSec || autoCloseSec <= 0 || isPaused) return;
    const timer = window.setTimeout(() => {
      handleClose();
    }, autoCloseSec * 1000);
    return () => window.clearTimeout(timer);
  }, [isOpen, isPreview, settings, isPaused, handleClose]);

  // Slide autoplay with pause on hover/focus
  useEffect(() => {
    if (!isOpen || !settings || !settings.autoplay || slides.length <= 1 || isPaused || showOfferDetails) {
      return;
    }
    const duration = Math.max(2000, Number(settings.slideDurationMs || 5500));
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, duration);
    return () => window.clearInterval(timer);
  }, [isOpen, settings, slides.length, isPaused, showOfferDetails]);

  // Keyboard navigation + Escape close + focus on open
  useEffect(() => {
    if (!isOpen) return;
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'ArrowRight' && slides.length > 1) {
        setActiveIndex((prev) => (prev + 1) % slides.length);
      } else if (e.key === 'ArrowLeft' && slides.length > 1) {
        setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, slides.length, handleClose]);

  if (!isOpen || !settings || slides.length === 0) return null;

  const currentSlide = slides[Math.min(activeIndex, slides.length - 1)];
  if (!currentSlide) return null;

  const effectiveMobileLayout =
    previewOverride?.deviceMode === 'mobile' || (!previewOverride?.deviceMode && isMobileViewport);

  const selectedImage =
    effectiveMobileLayout && !currentSlide.useSingleImage && currentSlide.mobileImage?.url
      ? currentSlide.mobileImage
      : currentSlide.desktopImage;

  const imageKey = `${currentSlide.id}:${selectedImage.url}`;
  const imageBroken = Boolean(failedImages[imageKey]);

  const maxWidthPx =
    previewOverride?.deviceMode === 'mobile'
      ? 392
      : resolvePopupMaxWidthPx(settings);

  const positionClass =
    settings.position === 'top-center'
      ? 'items-start pt-8 sm:pt-12'
      : settings.position === 'bottom-center'
        ? 'items-end pb-8 sm:pb-12'
        : 'items-center';

  const entranceClass = `kk-welcome-entrance-${settings.entranceAnimation || 'cinematic-zoom'}`;
  const slideSpeedMs = Math.max(250, Math.min(1500, Number(settings.slideTransitionSpeedMs || 550)));

  const ctaValidation = currentSlide.ctaText
    ? validateAnnouncementCtaLink(currentSlide.ctaActionType, currentSlide.ctaDestination)
    : { valid: false, normalizedDestination: '' };

  const handlePrimaryCtaClick = () => {
    if (isPreview) {
      if (currentSlide.ctaActionType === 'offer_details') {
        setShowOfferDetails((prev) => !prev);
      }
      return;
    }

    const action = currentSlide.ctaActionType;
    const dest = ctaValidation.normalizedDestination;

    if (action === 'offer_details') {
      setShowOfferDetails((prev) => !prev);
      return;
    }

    handleClose();

    if (action === 'contact') {
      onNavigate('contact');
      return;
    }

    if (action === 'view') {
      onNavigate(dest || 'catalog');
      return;
    }

    if (action === 'category') {
      onNavigate('catalog', dest);
      return;
    }

    if (action === 'product') {
      const target = products.find((p) => p.id === dest);
      if (target) {
        onOpenProduct(target);
      } else {
        onNavigate('catalog');
      }
    }
  };

  const isDirectExternalLink =
    !isPreview &&
    ctaValidation.valid &&
    (currentSlide.ctaActionType === 'external' || currentSlide.ctaActionType === 'whatsapp');

  const directCtaHref =
    currentSlide.ctaActionType === 'whatsapp'
      ? buildWhatsAppDirectUrl(
          whatsappNumber,
          currentSlide.whatsappMessage || currentSlide.ctaDestination || currentSlide.mainHeading
        )
      : ctaValidation.normalizedDestination;

  const whatsappSecondaryHref = buildWhatsAppDirectUrl(
    whatsappNumber,
    currentSlide.whatsappMessage || `Hello KitchKraft, I am interested in: ${currentSlide.mainHeading}`
  );

  const expiryDisplay = formatOfferDateDisplay(currentSlide.offerExpiryDate);
  const startDisplay = formatOfferDateDisplay(currentSlide.offerStartDate);

  return (
    <div
      className={`kk-welcome-popup-root fixed inset-0 z-[120] flex justify-center overflow-y-auto p-3 sm:p-5 ${positionClass}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kk-welcome-popup-heading"
      data-testid="welcome-popup-modal"
    >
      {/* Subtle dark transparent overlay + optional slight backdrop blur */}
      <div
        className={`kk-welcome-backdrop fixed inset-0 transition-opacity ${
          settings.backgroundOverlayEnabled ? 'bg-[#06152B]/60' : 'bg-transparent'
        } ${settings.backgroundBlurEnabled ? 'backdrop-blur-[5px]' : ''}`}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Popup Dialog Card */}
      <div
        className={`relative z-10 my-auto w-full ${entranceClass}`}
        style={{
          maxWidth: `${maxWidthPx}px`,
          ['--kk-slide-speed' as any]: `${slideSpeedMs}ms`,
        }}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
      >
        {/* Outer Precision Frame with Ambient Brand Color Lighting */}
        <div className="relative max-h-[calc(100dvh-24px)] overflow-y-auto md:overflow-hidden rounded-2xl border border-white/20 bg-white shadow-[0_32px_90px_-18px_rgba(6,20,42,0.72),0_0_0_1px_rgba(255,255,255,0.14)]">
          {/* Preview Banner when triggered from Super Admin */}
          {isPreview && (
            <div className="flex items-center justify-between bg-[#0B2D5C] px-4 py-2 text-xs text-white/90 border-b border-white/10">
              <span className="font-semibold tracking-wide uppercase flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                {previewOverride?.previewLabel ||
                  `Live Popup Preview · ${effectiveMobileLayout ? 'Mobile View' : 'Desktop View'}`}
              </span>
              <span className="text-[11px] text-slate-300 tabular-nums">
                Slide {activeIndex + 1} / {slides.length}
              </span>
            </div>
          )}

          {/* Subtle Top Accent Hairline (Dark Navy -> Emerald -> Champagne Gold) */}
          <div
            className="h-1 w-full"
            style={{
              background:
                'linear-gradient(90deg, #0B2D5C 0%, #07834B 58%, #D4AF37 100%)',
            }}
          />

          {/* Accessible Close (×) Button */}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Close welcome announcement popup"
            data-testid="welcome-popup-close"
            className="absolute right-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/95 text-[#0B2D5C] shadow-md transition-colors hover:bg-[#0B2D5C] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#07834B] focus:ring-offset-2"
            style={{ top: isPreview ? '46px' : '12px' }}
          >
            <X className="h-4 w-4" />
          </button>

          {/* Split Layout: Desktop Side-by-Side | Mobile Stacked (Image Top, Text Below) */}
          <div
            className={
              effectiveMobileLayout
                ? 'flex flex-col'
                : 'grid grid-cols-1 md:grid-cols-12'
            }
            style={
              !effectiveMobileLayout && settings.widthPreset === 'custom' && settings.customHeightPx
                ? { minHeight: `${Math.min(640, Math.max(380, settings.customHeightPx))}px` }
                : undefined
            }
          >
            {/* LEFT / TOP: 3D Cinematic Poster Stage */}
            <div
              className={`kk-welcome-poster-stage relative overflow-hidden bg-[#061832] ${
                effectiveMobileLayout
                  ? 'aspect-[16/10] w-full max-h-[205px]'
                  : 'md:col-span-5 min-h-[250px] md:min-h-[430px]'
              }`}
            >
              {/* Subtle Ambient Brand Color Lighting (2–3 refined gradients) */}
              {settings.colorLightingEnabled && (
                <>
                  <div
                    className="kk-welcome-light-orb-emerald pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full"
                    aria-hidden="true"
                  />
                  <div
                    className="kk-welcome-light-orb-gold pointer-events-none absolute -bottom-16 -right-12 h-64 w-64 rounded-full"
                    aria-hidden="true"
                  />
                </>
              )}

              {/* 3D Floating Poster Frame */}
              <div
                key={`poster-${currentSlide.id}-${activeIndex}`}
                className={`relative h-full w-full p-2.5 sm:p-4 flex items-center justify-center ${
                  settings.cinematic3dEnabled ? 'kk-welcome-poster-3d' : ''
                }`}
              >
                <div className="relative h-full w-full overflow-hidden rounded-xl border border-white/20 bg-[#0B2D5C] shadow-[0_20px_45px_-12px_rgba(0,0,0,0.65)]">
                  {!imageBroken ? (
                    <img
                      src={selectedImage.url}
                      alt={currentSlide.mainHeading}
                      decoding="async"
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [imageKey]: true }))
                      }
                      className={`h-full w-full ${
                        selectedImage.fitMode === 'contain' ? 'object-contain bg-[#061832]' : 'object-cover'
                      } ${settings.imageAnimationEnabled ? 'kk-welcome-poster-kenburns' : ''}`}
                      style={{ objectPosition: selectedImage.objectPosition || '50% 50%' }}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B2D5C] via-[#092347] to-[#061832] p-6 text-center text-white/85">
                      <ImageOff className="mb-2 h-8 w-8 text-[#D4AF37]" />
                      <p className="text-xs font-semibold uppercase tracking-widest text-slate-300">
                        KitchKraft Industries
                      </p>
                    </div>
                  )}

                  {/* Subtle Specular Sheen Sweep */}
                  {settings.colorLightingEnabled && (
                    <div
                      className="kk-welcome-specular-glint pointer-events-none absolute inset-y-0 left-0 w-1/2"
                      aria-hidden="true"
                    />
                  )}

                  {/* Bottom Scrim + Brand Attribution */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#061832]/90 via-[#061832]/35 to-transparent px-3.5 pb-2.5 pt-8">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-200">
                      <span>KitchKraft Industries Pvt. Ltd.</span>
                      {slides.length > 1 && (
                        <span className="tabular-nums text-[#D4AF37]">
                          {String(activeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT / BOTTOM: Editorial Announcement & Offer Stage */}
            <div
              className={`flex flex-col justify-between bg-white ${
                effectiveMobileLayout
                  ? 'p-4'
                  : 'md:col-span-7 p-6 sm:p-7 md:pr-12'
              }`}
            >
              <div
                key={`content-${currentSlide.id}-${activeIndex}`}
                className={`kk-welcome-text-in ${effectiveMobileLayout ? 'space-y-2.5' : 'space-y-3.5'}`}
              >
                {/* Category Kicker (Editorial typography, no pill clutter) */}
                <div className="flex items-center gap-2.5 pr-8">
                  <span className="h-0.5 w-6 bg-[#07834B]" aria-hidden="true" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#07834B]">
                    {currentSlide.categoryTag}
                  </span>
                </div>

                {/* Main Headline */}
                <h2
                  id="kk-welcome-popup-heading"
                  className={`font-bold tracking-tight text-[#0B2D5C] leading-[1.18] ${
                    effectiveMobileLayout ? 'text-lg' : 'text-2xl sm:text-[26px]'
                  }`}
                >
                  {currentSlide.mainHeading}
                </h2>

                {/* Subheading */}
                {currentSlide.subheading && (
                  <p className={`font-medium text-slate-600 leading-snug ${effectiveMobileLayout ? 'text-xs' : 'text-sm'}`}>
                    {currentSlide.subheading}
                  </p>
                )}

                {/* Structured Offer / Discount Spotlight Box */}
                {(currentSlide.offerTitle || currentSlide.discountDetails || expiryDisplay) && (
                  <div className={`rounded-xl border border-[#0B2D5C]/12 bg-[#F4F7FB] ${effectiveMobileLayout ? 'px-3 py-2.5' : 'px-3.5 py-3'}`}>
                    {currentSlide.offerTitle && (
                      <div className="flex items-start gap-2 text-xs font-bold text-[#0B2D5C]">
                        <Tag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#07834B]" />
                        <span>{currentSlide.offerTitle}</span>
                      </div>
                    )}
                    {currentSlide.discountDetails && (
                      <p className="mt-1 text-xs font-medium text-slate-700 leading-relaxed">
                        {currentSlide.discountDetails}
                      </p>
                    )}
                    {(startDisplay || expiryDisplay) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200/80 pt-1.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-[#0B2D5C]" />
                          {expiryDisplay
                            ? `Valid until ${expiryDisplay}`
                            : startDisplay
                              ? `Effective from ${startDisplay}`
                              : ''}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Detailed Message */}
                <p
                  className={`leading-relaxed text-slate-600 ${
                    effectiveMobileLayout ? 'text-xs' : 'text-[13.5px]'
                  } ${showOfferDetails ? '' : effectiveMobileLayout ? 'line-clamp-3' : 'line-clamp-4'}`}
                >
                  {currentSlide.detailedMessage}
                </p>

                {/* Inline Expanded Offer Details (for actionType === 'offer_details') */}
                {showOfferDetails && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-slate-700 space-y-1">
                    <p className="font-bold text-[#0B2D5C]">Offer & Dispatch Terms</p>
                    <p>
                      All factory-direct commercial kitchen setups and industrial machinery include
                      GST billing, heavy-duty AISI 304 fabrication specs, and dedicated installation
                      support from KitchKraft Industries Pvt. Ltd.
                    </p>
                  </div>
                )}
              </div>

              {/* Action Buttons & Multi-Slide Navigation Footer */}
              <div className={effectiveMobileLayout ? 'mt-3.5 space-y-3' : 'mt-5 space-y-4'}>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Primary CTA */}
                  {currentSlide.ctaText && (
                    isDirectExternalLink ? (
                      <a
                        href={directCtaHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleClose}
                        data-testid="welcome-popup-cta"
                        className={`kk-welcome-cta-glow inline-flex items-center justify-center gap-2 rounded-lg bg-[#07834B] font-bold text-white hover:bg-[#066d3e] focus:outline-none focus:ring-2 focus:ring-[#07834B] focus:ring-offset-2 ${
                          effectiveMobileLayout ? 'px-4 py-2 text-xs' : 'px-5 py-2.5 text-sm'
                        }`}
                      >
                        <span>{currentSlide.ctaText}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePrimaryCtaClick}
                        data-testid="welcome-popup-cta"
                        className={`kk-welcome-cta-glow inline-flex items-center justify-center gap-2 rounded-lg bg-[#07834B] font-bold text-white hover:bg-[#066d3e] focus:outline-none focus:ring-2 focus:ring-[#07834B] focus:ring-offset-2 ${
                          effectiveMobileLayout ? 'px-4 py-2 text-xs' : 'px-5 py-2.5 text-sm'
                        }`}
                      >
                        <span>{currentSlide.ctaText}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )
                  )}

                  {/* Optional WhatsApp CTA */}
                  {currentSlide.whatsappCtaEnabled && currentSlide.ctaActionType !== 'whatsapp' && (
                    <a
                      href={whatsappSecondaryHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={isPreview ? (e) => e.preventDefault() : undefined}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0B2D5C]/20 bg-white font-semibold text-[#0B2D5C] transition-colors hover:border-[#07834B] hover:bg-emerald-50/50 hover:text-[#07834B] ${
                        effectiveMobileLayout ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
                      }`}
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#07834B]" />
                      <span>{currentSlide.whatsappCtaText || 'WhatsApp Enquiry'}</span>
                    </a>
                  )}
                </div>

                {/* Multi-Slide Controls (Prev / Next + Progress Indicators) */}
                {slides.length > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="Announcement slides">
                      {slides.map((slide, idx) => {
                        const isCurrent = idx === activeIndex;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            role="tab"
                            aria-selected={isCurrent}
                            aria-label={`View announcement ${idx + 1}: ${slide.title}`}
                            onClick={() => setActiveIndex(idx)}
                            className={`h-2 rounded-full transition-all ${
                              isCurrent
                                ? 'w-7 bg-[#0B2D5C]'
                                : 'w-2.5 bg-[#0B2D5C]/25 hover:bg-[#0B2D5C]/45'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)
                        }
                        aria-label="Previous announcement"
                        data-testid="welcome-popup-prev"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0B2D5C] transition-colors hover:border-[#0B2D5C] hover:bg-[#0B2D5C] hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
                        aria-label="Next announcement"
                        data-testid="welcome-popup-next"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0B2D5C] transition-colors hover:border-[#0B2D5C] hover:bg-[#0B2D5C] hover:text-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
