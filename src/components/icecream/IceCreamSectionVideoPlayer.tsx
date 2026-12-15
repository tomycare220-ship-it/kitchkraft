import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Film,
  Image as ImageIcon,
} from 'lucide-react';
import { IceCreamSectionVideoConfig } from '../../types';
import {
  formatVideoDuration,
  formatVideoFileSize,
  ICE_CREAM_VIDEO_SLOT_META,
} from '../../utils/iceCreamPageConfig';

interface IceCreamSectionVideoPlayerProps {
  video: IceCreamSectionVideoConfig;
  sectionLabel: string;
  compactPreview?: boolean;
}

function getAspectRatioClass(ratio: IceCreamSectionVideoConfig['aspectRatio']): string {
  if (ratio === '4:3') return 'aspect-[4/3]';
  if (ratio === '21:9') return 'aspect-[21/9]';
  return 'aspect-video';
}

export const IceCreamSectionVideoPlayer: React.FC<IceCreamSectionVideoPlayerProps> = ({
  video,
  sectionLabel,
  compactPreview = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [inView, setInView] = useState(false);
  const [hasLoadedMedia, setHasLoadedMedia] = useState(compactPreview);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(video.autoplay ? true : video.muted);
  const [embedActive, setEmbedActive] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Sync mute state if config changes in Admin preview
  useEffect(() => {
    setIsMuted(video.autoplay ? true : video.muted);
    setVideoFailed(false);
    setPosterFailed(false);
    setEmbedActive(false);
  }, [video.autoplay, video.muted, video.videoUrl, video.embedUrl, video.desktopPosterUrl, video.mobilePosterUrl]);

  // Track mobile viewport & prefers-reduced-motion cleanly
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mobileMq = window.matchMedia('(max-width: 767px)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateFlags = () => {
      setIsMobileViewport(mobileMq.matches);
      setPrefersReducedMotion(motionMq.matches);
    };
    updateFlags();
    mobileMq.addEventListener?.('change', updateFlags);
    motionMq.addEventListener?.('change', updateFlags);
    return () => {
      mobileMq.removeEventListener?.('change', updateFlags);
      motionMq.removeEventListener?.('change', updateFlags);
    };
  }, []);

  // Lazy-load near viewport and auto-pause when scrolled off-screen
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      setHasLoadedMedia(true);
      return;
    }

    const lazyObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasLoadedMedia(true);
        }
      },
      { rootMargin: '260px 0px' }
    );
    lazyObs.observe(el);

    const visibilityObs = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.25);
        setInView(visible);
        const vid = videoRef.current;
        if (!vid) return;
        if (!visible && !vid.paused) {
          vid.pause();
        } else if (visible && video.autoplay && !prefersReducedMotion && !videoFailed) {
          vid.muted = true;
          setIsMuted(true);
          vid.play().catch(() => {});
        }
      },
      { threshold: [0, 0.25, 0.5] }
    );
    visibilityObs.observe(el);

    return () => {
      lazyObs.disconnect();
      visibilityObs.disconnect();
    };
  }, [video.autoplay, prefersReducedMotion, videoFailed]);

  const fallbackPoster = ICE_CREAM_VIDEO_SLOT_META[video.slotKey]?.defaultPoster || '/images/icecream/mix-pasteurizer.jpg';
  const activePoster =
    (isMobileViewport && video.mobilePosterUrl ? video.mobilePosterUrl : video.desktopPosterUrl) ||
    fallbackPoster;

  const hasUploadedVideo =
    video.enabled && video.sourceType === 'uploaded' && Boolean(video.videoUrl) && !videoFailed;
  const hasEmbedVideo =
    video.enabled && video.sourceType === 'embed' && Boolean(video.embedUrl);

  const aspectClass = getAspectRatioClass(video.aspectRatio);

  const animationClasses =
    prefersReducedMotion || video.animationIntensity === 'none'
      ? ''
      : video.animationIntensity === 'cinematic'
      ? 'transition-transform duration-500 ease-out group-hover:scale-[1.03]'
      : 'transition-transform duration-300 ease-out group-hover:scale-[1.015]';

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const handleToggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextMuted = !vid.muted;
    vid.muted = nextMuted;
    setIsMuted(nextMuted);
  };

  const handleFullscreen = () => {
    const target = videoRef.current || containerRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid={`ice-cream-video-card-${video.slotKey}`}
      className={`group rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden shadow-[0_18px_40px_-18px_rgba(11,45,92,0.32)] ${
        prefersReducedMotion ? '' : 'transition-shadow duration-300 hover:shadow-[0_24px_48px_-16px_rgba(11,45,92,0.42)]'
      }`}
    >
      {/* Cinematic Media Frame */}
      <div className={`relative w-full ${aspectClass} bg-[#0B2D5C] overflow-hidden`}>
        {hasUploadedVideo ? (
          <>
            <video
              ref={videoRef}
              src={hasLoadedMedia ? video.videoUrl : undefined}
              poster={posterFailed ? undefined : activePoster}
              muted={video.autoplay ? true : isMuted}
              loop={video.loop}
              playsInline
              preload="metadata"
              controls={video.controls}
              aria-label={video.title || `${sectionLabel} machinery video`}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onError={() => setVideoFailed(true)}
              className={`w-full h-full object-cover ${animationClasses}`}
            />

            {/* Subtle top/bottom gradient scrim when paused */}
            {!isPlaying && (
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B2D5C]/80 via-[#0B2D5C]/15 to-transparent" />
            )}

            {/* Center Play Button Overlay when paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={`Play ${video.title || sectionLabel}`}
                data-testid={`ice-cream-video-play-${video.slotKey}`}
                className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[#07834B]/95 hover:bg-[#066d3e] text-white shadow-xl flex items-center justify-center transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
              >
                <Play className="w-6 h-6 ml-0.5 fill-current" />
              </button>
            )}

            {/* Clean Quick Controls Overlay (when custom overlay controls are helpful) */}
            <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 opacity-95">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? `Pause ${video.title || sectionLabel}` : `Play ${video.title || sectionLabel}`}
                className="w-9 h-9 rounded-lg bg-[#0B2D5C]/80 hover:bg-[#0B2D5C] text-white backdrop-blur-xs border border-white/15 flex items-center justify-center cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className="w-9 h-9 rounded-lg bg-[#0B2D5C]/80 hover:bg-[#0B2D5C] text-white backdrop-blur-xs border border-white/15 flex items-center justify-center cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="View video in full screen"
                className="w-9 h-9 rounded-lg bg-[#0B2D5C]/80 hover:bg-[#0B2D5C] text-white backdrop-blur-xs border border-white/15 flex items-center justify-center cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : hasEmbedVideo ? (
          embedActive ? (
            <iframe
              src={video.embedUrl}
              title={video.title || `${sectionLabel} machinery showcase`}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="w-full h-full border-0"
            />
          ) : (
            <div className="relative w-full h-full">
              {!posterFailed ? (
                <img
                  src={activePoster}
                  alt={video.title || `${sectionLabel} video preview`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterFailed(true)}
                  className={`w-full h-full object-cover ${animationClasses}`}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0B2D5C] to-slate-900 flex items-center justify-center text-slate-300">
                  <Film className="w-10 h-10 opacity-70" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B2D5C]/80 via-[#0B2D5C]/25 to-transparent" />
              <button
                type="button"
                onClick={() => setEmbedActive(true)}
                aria-label={`Play embedded video: ${video.title || sectionLabel}`}
                data-testid={`ice-cream-video-embed-play-${video.slotKey}`}
                className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[#07834B]/95 hover:bg-[#066d3e] text-white shadow-xl flex items-center justify-center transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
              >
                <Play className="w-6 h-6 ml-0.5 fill-current" />
              </button>
            </div>
          )
        ) : (
          /* Clean Industrial Poster Fallback (no broken video player when no video is uploaded) */
          <div
            className="relative w-full h-full"
            data-testid={`ice-cream-video-poster-fallback-${video.slotKey}`}
          >
            {!posterFailed ? (
              <img
                src={activePoster}
                alt={video.title || `${sectionLabel} machinery visual`}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setPosterFailed(true)}
                className={`w-full h-full object-cover ${animationClasses}`}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0B2D5C] via-slate-900 to-[#064E3B] flex flex-col items-center justify-center p-6 text-center text-white">
                <ImageIcon className="w-9 h-9 text-emerald-300 mb-2 opacity-85" />
                <span className="text-xs font-semibold tracking-wide text-slate-200">
                  {video.title || sectionLabel}
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B2D5C]/75 via-[#0B2D5C]/10 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 text-[11px] text-slate-200">
              <span className="font-semibold tracking-wide">
                KitchKraft Industrial Showcase
              </span>
              <span className="font-mono text-emerald-300 tabular-nums">
                {video.aspectRatio}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Caption & Clean Metadata Bar */}
      {(video.title || video.shortDescription) && (
        <div className="px-4 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0B2D5C] dark:text-white leading-snug">
              {video.title || sectionLabel}
            </h3>
            {hasUploadedVideo && (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                {video.format && <span>{video.format}</span>}
                {video.durationSec ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatVideoDuration(video.durationSec)}</span>
                  </>
                ) : null}
                {video.fileSizeBytes && compactPreview ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatVideoFileSize(video.fileSizeBytes)}</span>
                  </>
                ) : null}
              </div>
            )}
            {hasEmbedVideo && video.embedProvider && (
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize shrink-0">
                {video.embedProvider}
              </span>
            )}
          </div>
          {video.shortDescription && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {video.shortDescription}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
