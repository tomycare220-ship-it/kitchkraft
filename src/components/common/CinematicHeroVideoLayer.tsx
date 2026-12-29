import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CinematicVideoPageKey, CinematicVideoPublicPagePayload } from '../../types';
import { api } from '../../utils/api';
import {
  buildCinematicOverlayBackground,
  buildCinematicVideoFilterStyle,
  resolveCinematicPlayback,
  sanitizeCinematicMediaUrl,
} from '../../utils/cinematicVideos';

// Lightweight per-page memory cache so navigating between pages is instant and Home Page never fetches other pages' videos
const pagePayloadCache = new Map<CinematicVideoPageKey, CinematicVideoPublicPagePayload>();
const CACHE_UPDATE_EVENT = 'kitchkraft:cinematic-video-updated';

export function invalidateCinematicVideoCache(pageKey?: CinematicVideoPageKey): void {
  if (pageKey) {
    pagePayloadCache.delete(pageKey);
  } else {
    pagePayloadCache.clear();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CACHE_UPDATE_EVENT, { detail: { pageKey } }));
  }
}

interface CinematicHeroVideoLayerProps {
  pageKey: CinematicVideoPageKey;
  /** Optional override payload (used inside Admin Live Preview without hitting the API) */
  previewPayload?: CinematicVideoPublicPagePayload | null;
  /** Optional forced viewport simulation for Admin Preview */
  forceMobile?: boolean;
  /** Called whenever active playback status changes (true when video or poster renders) */
  onActiveChange?: (isActive: boolean) => void;
  className?: string;
}

const OBJECT_POS_MAP: Record<string, string> = {
  center: 'center center',
  top: 'center top',
  bottom: 'center bottom',
  left: 'left center',
  right: 'right center',
};

export const CinematicHeroVideoLayer: React.FC<CinematicHeroVideoLayerProps> = ({
  pageKey,
  previewPayload,
  forceMobile,
  onActiveChange,
  className = '',
}) => {
  const isPreviewMode = previewPayload !== undefined;
  const [payload, setPayload] = useState<CinematicVideoPublicPagePayload | null>(() =>
    isPreviewMode ? previewPayload || null : pagePayloadCache.get(pageKey) || null
  );
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof forceMobile === 'boolean'
      ? forceMobile
      : typeof window !== 'undefined'
      ? window.innerWidth < 768
      : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [autoplayFailed, setAutoplayFailed] = useState(false);
  // The hero video (often several MB) is only mounted AFTER the page has painted
  // and the browser is idle, on connections that are not data-saver/2G/3G. Until
  // then the instant poster image is shown — this removes the multi-second
  // white/slow first paint caused by the video download competing with JS/CSS.
  const [allowVideoMount, setAllowVideoMount] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isIntersectingRef = useRef<boolean>(true);

  useEffect(() => {
    if (isPreviewMode) {
      setPayload(previewPayload || null);
      setActiveIndex(0);
      setAutoplayFailed(false);
      return;
    }

    let cancelled = false;
    const loadPageConfig = async (bypassCache = false) => {
      if (!bypassCache && pagePayloadCache.has(pageKey)) {
        setPayload(pagePayloadCache.get(pageKey)!);
        return;
      }
      try {
        const fresh = await api.getPublicCinematicVideo(pageKey);
        if (!cancelled) {
          pagePayloadCache.set(pageKey, fresh);
          setPayload(fresh);
          setActiveIndex(0);
          setAutoplayFailed(false);
        }
      } catch {
        // Non-blocking fallback: keep existing page hero styling intact
      }
    };

    loadPageConfig(false);

    const onCacheInvalidated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail?.pageKey || detail.pageKey === pageKey) {
        loadPageConfig(true);
      }
    };
    window.addEventListener(CACHE_UPDATE_EVENT, onCacheInvalidated);
    return () => {
      cancelled = true;
      window.removeEventListener(CACHE_UPDATE_EVENT, onCacheInvalidated);
    };
  }, [pageKey, isPreviewMode, previewPayload]);

  // Defer hero video mounting until after first paint + idle (and skip on slow
  // connections / data-saver) so the poster shows instantly and the video streams in
  // when the page is quiet. Admin previews skip the gate so playback is immediate.
  useEffect(() => {
    if (isPreviewMode) {
      setAllowVideoMount(true);
      return;
    }
    if (typeof window === 'undefined') return;
    // Respect the user's Data Saver preference and very slow connections:
    const conn = (navigator as any).connection;
    const connType = String(conn?.effectiveType || '');
    const saveData = Boolean(conn?.saveData);
    if (saveData || connType === 'slow-2g' || connType === '2g') {
      setAllowVideoMount(false);
      return;
    }
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      // Wait a little after load so the critical hero content paints first.
      const schedule = () => {
        if (cancelled) return;
        setAllowVideoMount(true);
      };
      const idle = (window as any).requestIdleCallback;
      if (typeof idle === 'function') idle(schedule, { timeout: 2500 });
      else window.setTimeout(schedule, 1200);
    };
    const timer = window.setTimeout(start, pageKey === 'home' ? 1500 : 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isPreviewMode, pageKey]);

  // Track responsive mobile viewport unless forced by admin preview
  useEffect(() => {
    if (typeof forceMobile === 'boolean') {
      setIsMobileViewport(forceMobile);
      return;
    }
    const handleResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, [forceMobile]);

  // Track prefers-reduced-motion accessibility preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const resolved = useMemo(
    () =>
      resolveCinematicPlayback(payload, {
        isMobile: isMobileViewport,
        prefersReducedMotion: isPreviewMode ? false : prefersReducedMotion,
      }),
    [payload, isMobileViewport, prefersReducedMotion, isPreviewMode]
  );

  // Notify parent hero section when cinematic layer is active so typography contrast adapts cleanly
  useEffect(() => {
    if (onActiveChange) {
      onActiveChange(resolved.shouldRender);
    }
  }, [resolved.shouldRender, onActiveChange]);

  // Opt-in rotation timer (ONLY runs when explicitly enabled by Super Admin and >1 video exists)
  useEffect(() => {
    if (!resolved.rotationEnabled || resolved.playlist.length <= 1) {
      setActiveIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % resolved.playlist.length);
    }, resolved.rotationIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [resolved.rotationEnabled, resolved.playlist.length, resolved.rotationIntervalSec]);

  const currentItem =
    resolved.playlist[activeIndex % Math.max(1, resolved.playlist.length)] || resolved.activeVideo;

  const currentVideoUrl = useMemo(() => {
    if (!currentItem) return '';
    const dMode = currentItem.display?.deviceMode || 'same_all_devices';
    if (isMobileViewport && dMode === 'separate_desktop_mobile' && currentItem.mobileVideo?.url) {
      return sanitizeCinematicMediaUrl(currentItem.mobileVideo.url);
    }
    return sanitizeCinematicMediaUrl(currentItem.desktopVideo?.url);
  }, [currentItem, isMobileViewport]);

  const configuredPosterUrl = sanitizeCinematicMediaUrl(
    currentItem?.posterUrl || resolved.resolvedPosterUrl
  );
  const mobileHomePosterUrl =
    pageKey === 'home' && isMobileViewport
      ? '/images/cinematic/kitchkraft-home-hero-mobile.jpg'
      : '';
  const currentPosterUrl = mobileHomePosterUrl || configuredPosterUrl;

  // Whether the <video> element should be mounted (mode=video, not failed, after the defer gate).
  const showVideoTag =
    resolved.mode === 'video' && Boolean(currentVideoUrl) && !autoplayFailed && allowVideoMount;

  // Apply playbackRate, start/end clip trimming, and autoplay safely
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showVideoTag || !currentItem || !currentVideoUrl) return;

    setVideoReady(false);
    setAutoplayFailed(false);

    const display = currentItem.display;
    // Browsers only permit reliable background autoplay for muted media. Apply
    // this before calling play() as well as in the rendered video attributes.
    el.muted = Boolean(display.autoplay || display.muted);
    const startSec = Math.max(0, Number(display.startTimeSec) || 0);
    const endSec =
      typeof display.endTimeSec === 'number' && display.endTimeSec > startSec
        ? display.endTimeSec
        : null;

    const handleLoadedMetadata = () => {
      try {
        el.playbackRate = Math.min(1.5, Math.max(0.5, Number(display.playbackSpeed) || 1));
        if (startSec > 0 && (!Number.isFinite(el.duration) || startSec < el.duration)) {
          el.currentTime = startSec;
        }
      } catch {
        // ignore media seek restriction before buffer ready
      }
      if (display.autoplay && isIntersectingRef.current && !document.hidden) {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            setAutoplayFailed(true);
          });
        }
      }
    };

    const handleCanPlay = () => {
      setVideoReady(true);
    };

    const handleTimeUpdate = () => {
      if (endSec !== null && el.currentTime >= endSec) {
        if (display.loop) {
          el.currentTime = startSec;
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      }
    };

    el.addEventListener('loadedmetadata', handleLoadedMetadata);
    el.addEventListener('canplay', handleCanPlay);
    el.addEventListener('timeupdate', handleTimeUpdate);

    // Trigger playback immediately if already loaded
    if (el.readyState >= 1) {
      handleLoadedMetadata();
    }
    if (el.readyState >= 3) {
      setVideoReady(true);
    }

    return () => {
      el.removeEventListener('loadedmetadata', handleLoadedMetadata);
      el.removeEventListener('canplay', handleCanPlay);
      el.removeEventListener('timeupdate', handleTimeUpdate);
    };
  }, [
    showVideoTag,
    allowVideoMount,
    currentVideoUrl,
    resolved.mode,
    currentItem?.id,
    currentItem?.display.autoplay,
    currentItem?.display.loop,
    currentItem?.display.muted,
    currentItem?.display.playbackSpeed,
    currentItem?.display.startTimeSec,
    currentItem?.display.endTimeSec,
  ]);

  // Pause video when scrolled out of viewport or browser tab is hidden to protect performance
  useEffect(() => {
    const container = containerRef.current;
    const el = videoRef.current;
    if (!container || !el || !showVideoTag) return;

    const syncPlayState = () => {
      const shouldPlay =
        isIntersectingRef.current &&
        !document.hidden &&
        Boolean(currentItem?.display.autoplay) &&
        !autoplayFailed;
      if (shouldPlay) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isIntersectingRef.current = entries.some((entry) => entry.isIntersecting);
          syncPlayState();
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    const onVisibilityChange = () => syncPlayState();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [showVideoTag, currentItem?.display.autoplay, autoplayFailed, currentVideoUrl]);

  if (!resolved.shouldRender || !currentItem) {
    return null;
  }

  const display = currentItem.display;
  const filterStyle = buildCinematicVideoFilterStyle(display);
  const overlayBg = buildCinematicOverlayBackground(
    display.overlayStyle,
    display.overlayColor,
    display.overlayOpacity
  );
  const objectPosition = OBJECT_POS_MAP[display.objectPosition] || 'center center';
  const fadeDuration = display.smoothTransition ? `${Math.max(150, display.fadeInMs || 500)}ms` : '0ms';
  return (
    <div
      ref={containerRef}
      data-testid={`cinematic-hero-layer-${pageKey}`}
      data-cinematic-mode={showVideoTag ? 'video' : 'poster'}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden select-none bg-[#0B162C] ${className}`}
    >
      {/* Instant Poster / Fallback Backdrop */}
      {currentPosterUrl && (
        <img
          src={currentPosterUrl}
          alt=""
          onError={(event) => {
            const image = event.currentTarget;
            if (image.dataset.fallbackApplied) {
              image.hidden = true;
              return;
            }
            image.dataset.fallbackApplied = '1';
            if (mobileHomePosterUrl && configuredPosterUrl) {
              image.src = configuredPosterUrl;
              return;
            }
            image.hidden = true;
          }}
          loading="eager"
          decoding="async"
          fetchPriority={pageKey === 'home' ? 'high' : 'auto'}
          className="absolute inset-0 h-full w-full"
          style={{
            objectFit: display.objectFit || 'cover',
            objectPosition,
            filter: filterStyle,
          }}
        />
      )}

      {/* Hardware-Accelerated Streaming Background Video */}
      {showVideoTag && (
        <video
          ref={videoRef}
          key={`${currentItem.id}:${currentVideoUrl}`}
          src={currentVideoUrl}
          poster={currentPosterUrl || undefined}
          autoPlay={display.autoplay}
          muted={Boolean(display.autoplay || display.muted)}
          loop={display.loop && display.endTimeSec === null}
          playsInline
          preload="metadata"
          disablePictureInPicture
          className="absolute inset-0 h-full w-full transition-opacity ease-out"
          style={{
            objectFit: display.objectFit || 'cover',
            objectPosition,
            filter: filterStyle,
            opacity: videoReady ? 1 : 0,
            transitionDuration: fadeDuration,
          }}
        />
      )}

      {/* Configurable Readability Scrim / Gradient Overlay */}
      <div
        className="absolute inset-0"
        style={{
          background: overlayBg,
        }}
      />
    </div>
  );
};
