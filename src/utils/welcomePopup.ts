import {
  WelcomePopupAnnouncement,
  WelcomePopupCategoryTag,
  WelcomePopupCtaActionType,
  WelcomePopupSettings,
} from '../types';

export const ANNOUNCEMENT_CATEGORY_OPTIONS: WelcomePopupCategoryTag[] = [
  'Latest Offers',
  'Special Discounts',
  'New Product Launch',
  'New Machinery Launch',
  'Festival Offers',
  'Commercial Kitchen Equipment Offers',
  'Restaurant & Hotel Kitchen Setup Offers',
  'Industrial Canteen Setup',
  'Food Truck Launch',
  'New Theme Restaurant Projects',
  'Dealer / Distributor Recruitment',
  'Important Company Announcements',
  'Latest Projects and Achievements',
  'Exhibition and Event Announcements',
];

export const POPUP_TARGET_PAGE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'home', label: 'Home Page' },
  { id: 'catalog', label: 'Products Catalog' },
  { id: 'ice-cream-machine', label: 'Ice Cream Machine' },
  { id: 'industrial-machinery', label: 'Industrial Machinery' },
  { id: '3d-showcase', label: '3D Showroom' },
  { id: 'about', label: 'About Us' },
  { id: 'projects', label: 'Commercial Projects' },
  { id: 'contact', label: 'Contact Us' },
];

export const POPUP_POSTER_GUIDELINES = {
  desktop: {
    recommendedWidth: 900,
    recommendedHeight: 700,
    aspectRatio: '4:3',
    maxFileSizeKB: 450,
    label: 'Desktop Popup Poster (900 × 700 px · 4:3)',
  },
  mobile: {
    recommendedWidth: 750,
    recommendedHeight: 900,
    aspectRatio: '5:6',
    maxFileSizeKB: 350,
    label: 'Mobile Popup Poster (750 × 900 px · 5:6)',
  },
} as const;

export const DEFAULT_WELCOME_POPUP_SETTINGS: WelcomePopupSettings = {
  // NOTE: `enabled` is the Super Admin campaign switch, not the auto-open trigger.
  // Auto-open on page load is disabled globally (see shouldShowWelcomePopupForVisitor:
  // opts.allowAutoOpen defaults to false) so the hero paints immediately. Use the
  // footer "Announcement" button or ?previewWelcomePopup=1 to open it manually.
  enabled: true,
  autoplay: true,
  imageAnimationEnabled: true,
  cinematic3dEnabled: true,
  colorLightingEnabled: true,
  backgroundBlurEnabled: true,
  backgroundOverlayEnabled: true,
  widthPreset: 'medium',
  customWidthPx: 860,
  customHeightPx: 490,
  position: 'center',
  entranceAnimation: 'cinematic-zoom',
  slideTransitionSpeedMs: 650,
  frequency: 'once_per_session',
  repeatIntervalHours: 12,
  displayDelayMs: 900,
  autoCloseSeconds: 0,
  slideDurationMs: 5500,
  campaignStartDate: '',
  campaignEndDate: '',
  targetScope: 'all_pages',
  targetPages: ['home', 'catalog', 'ice-cream-machine', 'industrial-machinery'],
  showOnDesktop: true,
  showOnMobile: true,
  updatedAt: '2026-03-01T10:00:00.000Z',
  updatedBy: 'Super Admin',
};

const ALLOWED_INTERNAL_VIEWS = new Set([
  'home',
  'about',
  'catalog',
  'ice-cream-machine',
  'industrial-machinery',
  '3d-showcase',
  '3d-planner',
  'projects',
  'contact',
]);

const UNSAFE_PROTOCOL_RE = /^\s*(javascript|vbscript|data|file):/i;

export function validateAnnouncementCtaLink(
  actionType: WelcomePopupCtaActionType,
  destination: string
): { valid: boolean; normalizedDestination: string; error?: string } {
  const raw = String(destination || '').trim();

  if (actionType === 'offer_details') {
    return { valid: true, normalizedDestination: raw || 'offer-details' };
  }

  if (actionType === 'contact') {
    return { valid: true, normalizedDestination: 'contact' };
  }

  if (actionType === 'whatsapp') {
    if (!raw) {
      return { valid: true, normalizedDestination: 'whatsapp' };
    }
    if (UNSAFE_PROTOCOL_RE.test(raw)) {
      return { valid: false, normalizedDestination: '', error: 'Unsafe link protocol is blocked.' };
    }
    return { valid: true, normalizedDestination: raw };
  }

  if (actionType === 'view') {
    const clean = raw || 'catalog';
    if (!ALLOWED_INTERNAL_VIEWS.has(clean)) {
      return {
        valid: false,
        normalizedDestination: '',
        error: 'Select a valid KitchKraft website page destination.',
      };
    }
    return { valid: true, normalizedDestination: clean };
  }

  if (actionType === 'category') {
    if (!raw || UNSAFE_PROTOCOL_RE.test(raw) || raw.length > 100) {
      return {
        valid: false,
        normalizedDestination: '',
        error: 'Select a valid product category destination.',
      };
    }
    return { valid: true, normalizedDestination: raw };
  }

  if (actionType === 'product') {
    if (!raw || UNSAFE_PROTOCOL_RE.test(raw) || raw.length > 120) {
      return {
        valid: false,
        normalizedDestination: '',
        error: 'Select a valid product destination.',
      };
    }
    return { valid: true, normalizedDestination: raw };
  }

  // External link validation: strict https/http only
  if (actionType === 'external') {
    if (!raw) {
      return {
        valid: false,
        normalizedDestination: '',
        error: 'External website URL is required (must start with https:// or http://).',
      };
    }
    if (UNSAFE_PROTOCOL_RE.test(raw)) {
      return {
        valid: false,
        normalizedDestination: '',
        error: 'Unsafe link protocol (javascript:, data:, vbscript:) is not allowed.',
      };
    }
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return {
          valid: false,
          normalizedDestination: '',
          error: 'Only https:// or http:// external destinations are permitted.',
        };
      }
      return { valid: true, normalizedDestination: parsed.toString() };
    } catch {
      return {
        valid: false,
        normalizedDestination: '',
        error: 'Please enter a valid full URL starting with https:// or http://.',
      };
    }
  }

  return { valid: false, normalizedDestination: '', error: 'Unsupported CTA action type.' };
}

export function validateAnnouncementImageUrl(url: string): { valid: boolean; error?: string } {
  const clean = String(url || '').trim();
  if (!clean) return { valid: false, error: 'A popup poster image is required.' };
  if (UNSAFE_PROTOCOL_RE.test(clean)) {
    return { valid: false, error: 'Unsafe image URL protocol is not allowed.' };
  }
  if (
    clean.startsWith('/') ||
    clean.startsWith('https://') ||
    clean.startsWith('http://')
  ) {
    return { valid: true };
  }
  return { valid: false, error: 'Image URL must be an uploaded asset path or valid http(s) URL.' };
}

export function validateAnnouncementPayload(input: {
  title?: string;
  mainHeading?: string;
  detailedMessage?: string;
  offerStartDate?: string;
  offerExpiryDate?: string;
  ctaText?: string;
  ctaActionType?: WelcomePopupCtaActionType;
  ctaDestination?: string;
  desktopImageUrl?: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!String(input.mainHeading || '').trim()) {
    errors.push('Main Heading is required.');
  }
  if (!String(input.detailedMessage || '').trim()) {
    errors.push('Detailed announcement message is required.');
  }

  const imgCheck = validateAnnouncementImageUrl(input.desktopImageUrl || '');
  if (!imgCheck.valid && imgCheck.error) {
    errors.push(imgCheck.error);
  }

  if (input.ctaText && input.ctaText.trim()) {
    const linkCheck = validateAnnouncementCtaLink(
      input.ctaActionType || 'view',
      input.ctaDestination || ''
    );
    if (!linkCheck.valid && linkCheck.error) {
      errors.push(linkCheck.error);
    }
  }

  if (input.offerStartDate && input.offerExpiryDate) {
    const startMs = parseDateBoundaryMs(input.offerStartDate, 'start');
    const endMs = parseDateBoundaryMs(input.offerExpiryDate, 'end');
    if (startMs !== null && endMs !== null && startMs > endMs) {
      errors.push('Offer Expiry Date cannot be earlier than Offer Start Date.');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function parseDateBoundaryMs(
  dateStr?: string | null,
  boundary: 'start' | 'end' = 'start'
): number | null {
  const clean = String(dateStr || '').trim();
  if (!clean) return null;
  // Support YYYY-MM-DD cleanly across timezones
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const suffix = boundary === 'end' ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    const ms = Date.parse(`${clean}${suffix}`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(clean);
  return Number.isFinite(ms) ? ms : null;
}

export function isWithinDateWindow(
  startDate?: string | null,
  endDate?: string | null,
  nowMs: number = Date.now()
): boolean {
  const startMs = parseDateBoundaryMs(startDate, 'start');
  if (startMs !== null && nowMs < startMs) return false;
  const endMs = parseDateBoundaryMs(endDate, 'end');
  if (endMs !== null && nowMs > endMs) return false;
  return true;
}

export function isAnnouncementExpired(
  announcement: Pick<WelcomePopupAnnouncement, 'offerExpiryDate'>,
  nowMs: number = Date.now()
): boolean {
  const endMs = parseDateBoundaryMs(announcement.offerExpiryDate, 'end');
  return endMs !== null && nowMs > endMs;
}

export function getActivePublicPopupSlides(
  announcements: WelcomePopupAnnouncement[],
  settings: WelcomePopupSettings,
  nowMs: number = Date.now()
): WelcomePopupAnnouncement[] {
  if (!settings.enabled) return [];
  if (!isWithinDateWindow(settings.campaignStartDate, settings.campaignEndDate, nowMs)) {
    return [];
  }
  return announcements
    .filter((item) => {
      if (item.status !== 'Published') return false;
      if (!isWithinDateWindow(item.offerStartDate, item.offerExpiryDate, nowMs)) return false;
      if (!item.mainHeading?.trim()) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export interface VisitorStorageAdapter {
  getSessionItem: (key: string) => string | null;
  setSessionItem: (key: string, value: string) => void;
  getLocalItem: (key: string) => string | null;
  setLocalItem: (key: string, value: string) => void;
}

export const POPUP_STORAGE_KEYS = {
  sessionDismissed: 'kk_welcome_popup_session_seen_v1',
  firstVisitSeen: 'kk_welcome_popup_first_visit_seen_v1',
  lastDismissedAt: 'kk_welcome_popup_last_seen_at_v1',
} as const;

export function createBrowserPopupStorage(): VisitorStorageAdapter {
  return {
    getSessionItem: (key) => {
      try {
        return window.sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setSessionItem: (key, value) => {
      try {
        window.sessionStorage.setItem(key, value);
      } catch {
        // ignore storage restrictions
      }
    },
    getLocalItem: (key) => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setLocalItem: (key, value) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // ignore storage restrictions
      }
    },
  };
}

export function shouldShowWelcomePopupForVisitor(params: {
  settings: WelcomePopupSettings;
  activeSlidesCount: number;
  activeView: string;
  isMobileViewport: boolean;
  storage: VisitorStorageAdapter;
  nowMs?: number;
  forceShow?: boolean;
  /**
   * Global instant-first-paint policy: the announcement popup must NOT auto-open on
   * page load. It only opens from an explicit user action (footer Announcement button,
   * "Replay", or ?previewWelcomePopup=1). Callers that want the legacy auto-open can
   * pass allowAutoOpen: true.
   */
  allowAutoOpen?: boolean;
}): boolean {
  const {
    settings,
    activeSlidesCount,
    activeView,
    isMobileViewport,
    storage,
    nowMs = Date.now(),
    forceShow = false,
    allowAutoOpen = false,
  } = params;

  if (activeSlidesCount <= 0) return false;
  if (forceShow) return true;
  if (!allowAutoOpen) return false;
  if (!settings.enabled) return false;
  if (!isWithinDateWindow(settings.campaignStartDate, settings.campaignEndDate, nowMs)) {
    return false;
  }

  // Never interrupt admin, staff, checkout, payment, or invoice verification flows
  if (
    activeView === 'admin' ||
    activeView === 'staff-portal' ||
    activeView === 'checkout' ||
    activeView === 'payment'
  ) {
    return false;
  }

  // Device targeting
  if (isMobileViewport && !settings.showOnMobile) return false;
  if (!isMobileViewport && !settings.showOnDesktop) return false;

  // Page targeting
  if (settings.targetScope === 'selected_pages') {
    const allowed = settings.targetPages || [];
    if (!allowed.includes(activeView)) return false;
  }

  // Frequency controls
  if (settings.frequency === 'every_visit') {
    return !storage.getSessionItem(POPUP_STORAGE_KEYS.sessionDismissed);
  }

  if (settings.frequency === 'once_per_session') {
    return !storage.getSessionItem(POPUP_STORAGE_KEYS.sessionDismissed);
  }

  if (settings.frequency === 'first_visit') {
    return !storage.getLocalItem(POPUP_STORAGE_KEYS.firstVisitSeen);
  }

  if (settings.frequency === 'interval_hours') {
    const lastRaw = storage.getLocalItem(POPUP_STORAGE_KEYS.lastDismissedAt);
    if (!lastRaw) return true;
    const lastMs = Number(lastRaw);
    if (!Number.isFinite(lastMs)) return true;
    const intervalMs = Math.max(1, Number(settings.repeatIntervalHours || 12)) * 3600 * 1000;
    return nowMs - lastMs >= intervalMs;
  }

  return true;
}

export function recordWelcomePopupDismissal(
  storage: VisitorStorageAdapter,
  nowMs: number = Date.now()
): void {
  storage.setSessionItem(POPUP_STORAGE_KEYS.sessionDismissed, String(nowMs));
  storage.setLocalItem(POPUP_STORAGE_KEYS.firstVisitSeen, String(nowMs));
  storage.setLocalItem(POPUP_STORAGE_KEYS.lastDismissedAt, String(nowMs));
}

export function reorderPopupSlides<T extends { id: string; sortOrder: number }>(
  slides: T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slides.length ||
    toIndex >= slides.length ||
    fromIndex === toIndex
  ) {
    return slides;
  }
  const next = [...slides];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
}

export function resolvePopupMaxWidthPx(settings: WelcomePopupSettings): number {
  if (settings.widthPreset === 'compact') return 720;
  if (settings.widthPreset === 'wide') return 980;
  if (settings.widthPreset === 'custom') {
    return Math.min(1060, Math.max(540, Number(settings.customWidthPx || 860)));
  }
  return 860; // medium
}

export function formatOfferDateDisplay(dateStr?: string): string {
  if (!dateStr) return '';
  const ms = parseDateBoundaryMs(dateStr, 'start');
  if (ms === null) return dateStr;
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
