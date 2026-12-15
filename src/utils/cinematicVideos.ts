import type {
  CinematicVideoDisplaySettings,
  CinematicVideoItem,
  CinematicVideoMediaMeta,
  CinematicVideoOverlayStyle,
  CinematicVideoPageConfig,
  CinematicVideoPageKey,
  CinematicVideoPublicPagePayload,
} from '../types';

export interface CinematicPageDefinition {
  pageKey: CinematicVideoPageKey;
  pageLabel: string;
  pageCategory: 'primary' | 'expandable';
  subjectHints: string[];
  heroPreviewHeading: string;
  heroPreviewSubheading: string;
  heroPreviewPrimaryCta: string;
  heroPreviewSecondaryCta?: string;
}

export const CINEMATIC_VIDEO_PAGES: CinematicPageDefinition[] = [
  {
    pageKey: 'home',
    pageLabel: 'Home Page',
    pageCategory: 'primary',
    subjectHints: [
      'Commercial kitchen equipment manufacturing',
      'Stainless steel kitchen equipment fabrication',
      'Hotel & restaurant cooking lines',
      'Industrial kitchen & canteen setups',
    ],
    heroPreviewHeading: 'Engineered Commercial Kitchen Equipment Krafting Your Needs.',
    heroPreviewSubheading:
      'KitchKraft Industries manufactures heavy-duty cooking ranges, industrial refrigeration, bakery systems, and custom turnkey stainless steel kitchen layouts across India.',
    heroPreviewPrimaryCta: 'Browse Equipment Catalog',
    heroPreviewSecondaryCta: 'Request Custom Layout Quote',
  },
  {
    pageKey: 'ice-cream-machine',
    pageLabel: 'Ice Cream Machinery',
    pageCategory: 'primary',
    subjectHints: [
      'Ice cream production machinery',
      'Commercial & industrial batch/continuous freezers',
      'Pasteurization, homogenization & aging tanks',
      'Complete turnkey ice cream plant lines',
    ],
    heroPreviewHeading: 'Commercial Ice Cream Plant & Production Machinery',
    heroPreviewSubheading:
      'Complete turnkey small-scale parlour and medium-scale industrial ice cream production machinery built in hygienic AISI 304 food-grade stainless steel.',
    heroPreviewPrimaryCta: 'Request Complete Plant Quote',
    heroPreviewSecondaryCta: 'Explore Machines',
  },
  {
    pageKey: 'industrial-machinery',
    pageLabel: 'Industrial Machinery',
    pageCategory: 'primary',
    subjectHints: [
      'Industrial food processing machinery',
      'Pulverizers & commercial flour mills',
      'Automated packaging & cattle feed machinery',
      'Precision stainless steel fabrication workshops',
    ],
    heroPreviewHeading: 'Industrial Machinery',
    heroPreviewSubheading:
      'Explore Industrial Machinery for Food Processing, Packaging, Manufacturing and Commercial Applications.',
    heroPreviewPrimaryCta: 'Request Factory Quote',
    heroPreviewSecondaryCta: 'Explore Categories',
  },
  {
    pageKey: 'about',
    pageLabel: 'About Us',
    pageCategory: 'expandable',
    subjectHints: ['Factory floor operations', 'CNC laser cutting & TIG welding', 'ISO certified quality team'],
    heroPreviewHeading: 'About KitchKraft Industries Pvt. Ltd.',
    heroPreviewSubheading:
      'Designing, manufacturing, and delivering turnkey commercial kitchens and industrial machinery across India.',
    heroPreviewPrimaryCta: 'Explore Our Products',
    heroPreviewSecondaryCta: 'Schedule Facility Visit',
  },
  {
    pageKey: 'products',
    pageLabel: 'Products Catalog',
    pageCategory: 'expandable',
    subjectHints: ['Cooking ranges & refrigeration showcase', 'Stainless steel bakery & display counters'],
    heroPreviewHeading: 'Cooking & Commercial Equipment',
    heroPreviewSubheading:
      'Factory-direct AISI 304 commercial kitchen equipment, heavy-duty burners, refrigeration, and turnkey lines.',
    heroPreviewPrimaryCta: 'Request Bulk Quote',
  },
  {
    pageKey: '3d-showroom',
    pageLabel: '3D Showroom',
    pageCategory: 'expandable',
    subjectHints: ['Interactive 3D kitchen walkthroughs', 'CAD blueprint & modular layout visualization'],
    heroPreviewHeading: 'Interactive 3D Commercial Kitchen Showroom',
    heroPreviewSubheading:
      'Inspect true-to-scale stainless steel kitchen equipment and design your custom commercial layout in 3D.',
    heroPreviewPrimaryCta: 'Launch 3D Planner',
  },
  {
    pageKey: 'contact',
    pageLabel: 'Contact Us',
    pageCategory: 'expandable',
    subjectHints: ['Manufacturing unit aerial & reception', 'Engineering consultation & dispatch hub'],
    heroPreviewHeading: 'Connect with KitchKraft Industries Pvt. Ltd.',
    heroPreviewSubheading:
      'Our commercial kitchen consultants and industrial machinery engineers are ready to assist with turnkey blueprints and nationwide dispatch.',
    heroPreviewPrimaryCta: 'Send Enquiry',
  },
];

export const CINEMATIC_VIDEO_RECOMMENDED_SPECS = {
  desktop: {
    width: 3840,
    height: 2160,
    aspectRatio: '16:9',
    formats: ['MP4', 'WEBM'],
    minDurationSec: 8,
    maxDurationSec: 20,
    minFps: 24,
    maxFps: 30,
    maxRecommendedBytes: 50 * 1024 * 1024, // 50 MB recommended for 4K web playback
    maxUploadBytes: 80 * 1024 * 1024, // 80 MB hard upload limit
  },
  mobile: {
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    formats: ['MP4', 'WEBM'],
    minDurationSec: 8,
    maxDurationSec: 20,
    minFps: 24,
    maxFps: 30,
    maxRecommendedBytes: 10 * 1024 * 1024,
    maxUploadBytes: 60 * 1024 * 1024,
  },
} as const;

export const DEFAULT_CINEMATIC_DISPLAY_SETTINGS: CinematicVideoDisplaySettings = {
  autoplay: true,
  muted: true,
  loop: true,
  playbackSpeed: 1,
  startTimeSec: 0,
  endTimeSec: null,
  overlayStyle: 'gradient-navy',
  overlayColor: '#0B162C',
  overlayOpacity: 58,
  brightness: 88,
  contrast: 106,
  saturation: 104,
  objectPosition: 'center',
  objectFit: 'cover',
  fadeInMs: 650,
  fadeOutMs: 450,
  smoothTransition: true,
  textContrastMode: 'light',
  deviceMode: 'same_all_devices',
};

export function isValidCinematicPageKey(value: string): value is CinematicVideoPageKey {
  return CINEMATIC_VIDEO_PAGES.some((p) => p.pageKey === value);
}

export function getCinematicPageDefinition(pageKey: CinematicVideoPageKey): CinematicPageDefinition {
  return (
    CINEMATIC_VIDEO_PAGES.find((p) => p.pageKey === pageKey) ||
    CINEMATIC_VIDEO_PAGES[0]
  );
}

export function sanitizeCinematicMediaUrl(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^(javascript|vbscript|file|data:text\/html):/i.test(val)) return '';
  if (val.startsWith('/') || /^https?:\/\//i.test(val)) return val;
  if (/^data:(image\/(png|jpeg|jpg|webp|gif)|video\/(mp4|webm));base64,/i.test(val)) return val;
  return '';
}

export function computeVideoAspectRatio(width?: number | null, height?: number | null): string {
  if (!width || !height || width <= 0 || height <= 0) return 'Unmeasured';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.round(width), Math.round(height));
  const rw = Math.round(width / d);
  const rh = Math.round(height / d);
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.04) return '16:9';
  if (Math.abs(ratio - 9 / 16) < 0.04) return '9:16';
  if (Math.abs(ratio - 4 / 3) < 0.04) return '4:3';
  if (Math.abs(ratio - 1) < 0.04) return '1:1';
  if (rw > 30 || rh > 30) return `${ratio.toFixed(2)}:1`;
  return `${rw}:${rh}`;
}

export function formatVideoDuration(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return '—';
  }
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

export function formatVideoFileSize(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface VideoSpecValidationResult {
  isValidFormat: boolean;
  matchesRecommendedResolution: boolean;
  matchesRecommendedDuration: boolean;
  matchesRecommendedFps: boolean;
  isWithinRecommendedSize: boolean;
  warnings: string[];
  summary: string;
}

export function validateCinematicVideoMetadata(
  meta: Partial<CinematicVideoMediaMeta>,
  target: 'desktop' | 'mobile' = 'desktop'
): VideoSpecValidationResult {
  const spec = CINEMATIC_VIDEO_RECOMMENDED_SPECS[target];
  const warnings: string[] = [];

  const fmt = String(meta.format || '').toUpperCase();
  const isValidFormat = fmt === 'MP4' || fmt === 'WEBM';
  if (!isValidFormat && fmt) {
    warnings.push(`Unsupported format "${fmt}". Use MP4 or WEBM.`);
  }

  const hasDims = Boolean(meta.width && meta.height && meta.width > 0 && meta.height > 0);
  let matchesRecommendedResolution = false;
  if (hasDims) {
    const w = meta.width as number;
    const h = meta.height as number;
    const ratio = w / h;
    const expectedRatio = spec.width / spec.height;
    const orientationOk = target === 'desktop' ? w >= h : h >= w;
    const recommendedLongEdge = target === 'desktop' ? spec.width : 1280;
    matchesRecommendedResolution =
      orientationOk && Math.abs(ratio - expectedRatio) <= 0.15 && Math.max(w, h) >= recommendedLongEdge;
    if (!orientationOk) {
      warnings.push(
        `Orientation mismatch for ${target}: measured ${w}×${h}px (recommended ${spec.width}×${spec.height}px ${spec.aspectRatio}).`
      );
    } else if (Math.max(w, h) < recommendedLongEdge) {
      warnings.push(
        `Resolution ${w}×${h}px is below 4K (${spec.width}×${spec.height}px recommended).`
      );
    }
  } else {
    warnings.push('Actual video dimensions could not be measured yet.');
  }

  const dur = meta.durationSec;
  const matchesRecommendedDuration =
    typeof dur === 'number' && dur >= spec.minDurationSec && dur <= spec.maxDurationSec;
  if (typeof dur === 'number' && dur > 0) {
    if (dur < spec.minDurationSec) {
      warnings.push(`Duration ${dur.toFixed(1)}s is shorter than recommended ${spec.minDurationSec}–${spec.maxDurationSec}s.`);
    } else if (dur > spec.maxDurationSec) {
      warnings.push(`Duration ${dur.toFixed(1)}s exceeds recommended ${spec.minDurationSec}–${spec.maxDurationSec}s loop length.`);
    }
  }

  const fps = meta.fps;
  const matchesRecommendedFps =
    typeof fps === 'number' && fps >= spec.minFps - 1 && fps <= spec.maxFps + 1;
  if (typeof fps === 'number' && fps > 0 && !matchesRecommendedFps) {
    warnings.push(`Frame rate ${Math.round(fps)} FPS is outside recommended ${spec.minFps}–${spec.maxFps} FPS.`);
  }

  const size = meta.fileSizeBytes;
  const isWithinRecommendedSize =
    typeof size === 'number' && size > 0 && size <= spec.maxRecommendedBytes;
  if (typeof size === 'number' && size > spec.maxRecommendedBytes) {
    warnings.push(
      `File size ${formatVideoFileSize(size)} exceeds recommended ${formatVideoFileSize(spec.maxRecommendedBytes)} for fast web playback.`
    );
  }

  const summary =
    warnings.length === 0
      ? `Optimal ${target} specs (${meta.width}×${meta.height}px · ${formatVideoDuration(dur)} · ${formatVideoFileSize(size)})`
      : warnings[0];

  return {
    isValidFormat,
    matchesRecommendedResolution,
    matchesRecommendedDuration,
    matchesRecommendedFps,
    isWithinRecommendedSize,
    warnings,
    summary,
  };
}

export function isVideoScheduledActive(video: CinematicVideoItem, now: Date = new Date()): boolean {
  if (video.status === 'disabled' || video.status === 'archived' || video.status === 'draft') {
    return false;
  }
  if (!video.scheduleEnabled) {
    return video.status === 'published';
  }
  const nowMs = now.getTime();
  if (video.startDate) {
    const startMs = new Date(video.startDate).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (video.endDate) {
    const endMs = new Date(video.endDate).getTime();
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return video.status === 'published' || video.status === 'scheduled';
}

export interface ResolvedCinematicPlayback {
  shouldRender: boolean;
  mode: 'video' | 'poster_only' | 'hidden';
  reason: string;
  activeVideo: CinematicVideoItem | null;
  playlist: CinematicVideoItem[];
  resolvedVideoUrl: string;
  resolvedPosterUrl: string;
  rotationEnabled: boolean;
  rotationIntervalSec: number;
}

export function resolveCinematicPlayback(
  config: CinematicVideoPublicPagePayload | CinematicVideoPageConfig | null | undefined,
  options: {
    isMobile?: boolean;
    prefersReducedMotion?: boolean;
    now?: Date;
  } = {}
): ResolvedCinematicPlayback {
  const { isMobile = false, prefersReducedMotion = false, now = new Date() } = options;

  if (!config || !config.enabled) {
    return {
      shouldRender: false,
      mode: 'hidden',
      reason: 'Background video disabled for this page',
      activeVideo: null,
      playlist: [],
      resolvedVideoUrl: '',
      resolvedPosterUrl: '',
      rotationEnabled: false,
      rotationIntervalSec: 12,
    };
  }

  const eligible = (config.videos || [])
    .filter((v) => isVideoScheduledActive(v, now) && Boolean(sanitizeCinematicMediaUrl(v.desktopVideo?.url)))
    .sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));

  if (eligible.length === 0) {
    return {
      shouldRender: false,
      mode: 'hidden',
      reason: 'No published or scheduled-active video available',
      activeVideo: null,
      playlist: [],
      resolvedVideoUrl: '',
      resolvedPosterUrl: '',
      rotationEnabled: false,
      rotationIntervalSec: config.rotationIntervalSec || 12,
    };
  }

  const chosen =
    (config.activeVideoId ? eligible.find((v) => v.id === config.activeVideoId) : null) || eligible[0];
  const playlist = config.rotationEnabled && eligible.length > 1 ? eligible : [chosen];

  const deviceMode = chosen.display?.deviceMode || 'same_all_devices';
  const posterUrl = sanitizeCinematicMediaUrl(chosen.posterUrl);
  const desktopUrl = sanitizeCinematicMediaUrl(chosen.desktopVideo?.url);
  const mobileUrl = sanitizeCinematicMediaUrl(chosen.mobileVideo?.url);

  if (isMobile && deviceMode === 'disable_mobile') {
    return {
      shouldRender: false,
      mode: 'hidden',
      reason: 'Background video disabled on mobile devices by admin settings',
      activeVideo: chosen,
      playlist,
      resolvedVideoUrl: '',
      resolvedPosterUrl: posterUrl,
      rotationEnabled: false,
      rotationIntervalSec: config.rotationIntervalSec || 12,
    };
  }

  if (prefersReducedMotion) {
    return {
      shouldRender: Boolean(posterUrl),
      mode: posterUrl ? 'poster_only' : 'hidden',
      reason: 'Reduced motion preference detected — showing static poster',
      activeVideo: chosen,
      playlist: [chosen],
      resolvedVideoUrl: '',
      resolvedPosterUrl: posterUrl,
      rotationEnabled: false,
      rotationIntervalSec: config.rotationIntervalSec || 12,
    };
  }

  if (isMobile && deviceMode === 'static_poster_mobile') {
    return {
      shouldRender: Boolean(posterUrl),
      mode: posterUrl ? 'poster_only' : 'hidden',
      reason: 'Static poster configured for mobile devices',
      activeVideo: chosen,
      playlist: [chosen],
      resolvedVideoUrl: '',
      resolvedPosterUrl: posterUrl,
      rotationEnabled: false,
      rotationIntervalSec: config.rotationIntervalSec || 12,
    };
  }

  const finalVideoUrl =
    isMobile && deviceMode === 'separate_desktop_mobile' && mobileUrl ? mobileUrl : desktopUrl;

  return {
    shouldRender: Boolean(finalVideoUrl || posterUrl),
    mode: finalVideoUrl ? 'video' : 'poster_only',
    reason: finalVideoUrl ? 'Active cinematic background video ready' : 'Fallback to poster image',
    activeVideo: chosen,
    playlist,
    resolvedVideoUrl: finalVideoUrl,
    resolvedPosterUrl: posterUrl,
    rotationEnabled: Boolean(config.rotationEnabled && playlist.length > 1),
    rotationIntervalSec: Math.max(4, Number(config.rotationIntervalSec) || 12),
  };
}

export function buildCinematicVideoFilterStyle(display: CinematicVideoDisplaySettings): string {
  const b = Math.min(150, Math.max(50, Number(display.brightness) || 100));
  const c = Math.min(150, Math.max(50, Number(display.contrast) || 100));
  const s = Math.min(150, Math.max(0, Number(display.saturation) || 100));
  return `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = String(hex || '#0B162C').replace('#', '').trim();
  const a = Math.min(1, Math.max(0, alpha));
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
  }
  return `rgba(11, 22, 44, ${a.toFixed(2)})`;
}

export function buildCinematicOverlayBackground(
  style: CinematicVideoOverlayStyle,
  color: string,
  opacityPct: number
): string {
  const op = Math.min(90, Math.max(0, Number(opacityPct) || 0)) / 100;
  if (style === 'none' || op <= 0) return 'transparent';
  if (style === 'dark') {
    return hexToRgba(color || '#020617', op);
  }
  if (style === 'gradient-bottom') {
    return `linear-gradient(to top, ${hexToRgba(color, Math.min(0.95, op + 0.2))} 0%, ${hexToRgba(
      color,
      op * 0.72
    )} 48%, ${hexToRgba(color, op * 0.35)} 100%)`;
  }
  if (style === 'vignette') {
    return `radial-gradient(ellipse at center, ${hexToRgba(color, op * 0.45)} 0%, ${hexToRgba(
      color,
      Math.min(0.95, op + 0.22)
    )} 100%)`;
  }
  // Default: 'gradient-navy' — left-weighted corporate readability gradient
  return `linear-gradient(115deg, ${hexToRgba(color || '#0B162C', Math.min(0.94, op + 0.18))} 0%, ${hexToRgba(
    color || '#0B162C',
    op * 0.85
  )} 52%, ${hexToRgba(color || '#0B162C', op * 0.52)} 100%)`;
}

export function checkCinematicVideoDeleteSafety(
  page: CinematicVideoPageConfig,
  videoId: string,
  confirmed = false
): { allowed: boolean; requiresConfirmation: boolean; reason?: string } {
  const publishedActive =
    page.publishedSnapshot?.enabled &&
    (page.publishedSnapshot.activeVideoId === videoId ||
      page.publishedSnapshot.videos.some((v) => v.id === videoId && v.status === 'published'));

  if (publishedActive && !confirmed) {
    return {
      allowed: false,
      requiresConfirmation: true,
      reason: `This video is currently live on "${page.pageLabel}". Confirm deletion or replace it before removing.`,
    };
  }
  return { allowed: true, requiresConfirmation: false };
}
