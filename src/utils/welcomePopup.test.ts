import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WELCOME_POPUP_SETTINGS,
  VisitorStorageAdapter,
  getActivePublicPopupSlides,
  recordWelcomePopupDismissal,
  reorderPopupSlides,
  shouldShowWelcomePopupForVisitor,
  validateAnnouncementCtaLink,
  validateAnnouncementPayload,
} from './welcomePopup';
import { WelcomePopupAnnouncement, WelcomePopupSettings } from '../types';

function createMemoryStorage(): VisitorStorageAdapter {
  const session = new Map<string, string>();
  const local = new Map<string, string>();
  return {
    getSessionItem: (k) => session.get(k) ?? null,
    setSessionItem: (k, v) => session.set(k, v),
    getLocalItem: (k) => local.get(k) ?? null,
    setLocalItem: (k, v) => local.set(k, v),
  };
}

function makeSlide(overrides: Partial<WelcomePopupAnnouncement> = {}): WelcomePopupAnnouncement {
  return {
    id: overrides.id || 'ann-1',
    title: 'Test Offer',
    categoryTag: 'Latest Offers',
    mainHeading: 'Factory Direct Commercial Kitchen Offer',
    subheading: 'AISI 304 Grade Equipment',
    detailedMessage: 'Special seasonal pricing on hotel kitchen setups.',
    offerTitle: 'Monsoon Kitchen Sale',
    discountDetails: 'Up to 15% Off Turnkey Packages',
    ctaText: 'Explore Offers',
    ctaActionType: 'view',
    ctaDestination: 'catalog',
    whatsappCtaEnabled: true,
    useSingleImage: true,
    desktopImage: {
      url: '/src/assets/images/popup_commercial_kitchen_offer_1796551076242.jpg',
      actualWidth: 1200,
      actualHeight: 896,
      aspectRatio: '4:3',
      fileSizeBytes: 210000,
      fileType: 'JPG',
      objectPosition: '50% 50%',
      fitMode: 'cover',
    },
    status: 'Published',
    sortOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'Super Admin',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'Super Admin',
    versions: [],
    ...overrides,
  };
}

test('validateAnnouncementCtaLink blocks javascript:, data:, and malformed external URLs', () => {
  assert.equal(validateAnnouncementCtaLink('external', 'javascript:alert(1)').valid, false);
  assert.equal(validateAnnouncementCtaLink('external', 'data:text/html,<h1>x</h1>').valid, false);
  assert.equal(validateAnnouncementCtaLink('external', 'ftp://example.com').valid, false);
  assert.equal(validateAnnouncementCtaLink('external', 'not-a-url').valid, false);
  assert.equal(validateAnnouncementCtaLink('external', 'https://kitchkraft.in/offers').valid, true);
  assert.equal(validateAnnouncementCtaLink('view', 'industrial-machinery').valid, true);
  assert.equal(validateAnnouncementCtaLink('view', 'evil-script').valid, false);
  assert.equal(validateAnnouncementCtaLink('whatsapp', 'Hello KitchKraft').valid, true);
});

test('validateAnnouncementPayload rejects missing fields, unsafe links, and inverted offer dates', () => {
  const bad = validateAnnouncementPayload({
    mainHeading: '',
    detailedMessage: '',
    desktopImageUrl: 'javascript:alert(1)',
    offerStartDate: '2026-12-20',
    offerExpiryDate: '2026-12-01',
    ctaText: 'Visit',
    ctaActionType: 'external',
    ctaDestination: 'javascript:void(0)',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 4);

  const good = validateAnnouncementPayload({
    mainHeading: 'नया औद्योगिक आइसक्रीम प्लांट ऑफर',
    detailedMessage: 'फैक्ट्री रेट पर 304 स्टेनलेस स्टील मशीनरी।',
    desktopImageUrl: '/src/assets/images/popup_ice_cream_plant_launch_1796551075013.jpg',
    offerStartDate: '2026-01-01',
    offerExpiryDate: '2026-12-31',
    ctaText: 'अभी देखें',
    ctaActionType: 'view',
    ctaDestination: 'ice-cream-machine',
  });
  assert.equal(good.valid, true);
  assert.equal(good.errors.length, 0);
});

test('getActivePublicPopupSlides excludes Draft, Unpublished, Archived, and expired slides and sorts by sortOrder', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');
  const slides = [
    makeSlide({ id: 'expired', status: 'Published', offerExpiryDate: '2026-06-01', sortOrder: 1 }),
    makeSlide({ id: 'draft', status: 'Draft', sortOrder: 2 }),
    makeSlide({ id: 'second', status: 'Published', offerExpiryDate: '2026-12-31', sortOrder: 4 }),
    makeSlide({ id: 'first', status: 'Published', offerStartDate: '2026-06-01', sortOrder: 2 }),
    makeSlide({ id: 'future', status: 'Published', offerStartDate: '2026-07-01', sortOrder: 3 }),
  ];

  const active = getActivePublicPopupSlides(slides, DEFAULT_WELCOME_POPUP_SETTINGS, now);
  assert.deepEqual(
    active.map((s) => s.id),
    ['first', 'second']
  );

  // Disabled globally -> returns empty array
  const disabledSettings: WelcomePopupSettings = { ...DEFAULT_WELCOME_POPUP_SETTINGS, enabled: false };
  assert.equal(getActivePublicPopupSlides(slides, disabledSettings, now).length, 0);
});

test('shouldShowWelcomePopupForVisitor enforces once_per_session, first_visit, interval_hours, device, page targeting, and empty slide guard', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');
  const storage = createMemoryStorage();

  // Never show when no active slides exist
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: DEFAULT_WELCOME_POPUP_SETTINGS,
      activeSlidesCount: 0,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now,
    }),
    false
  );

  // Shows on first visit in session (legacy auto-open opted in), then suppressed after dismissal
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: DEFAULT_WELCOME_POPUP_SETTINGS,
      activeSlidesCount: 2,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now,
      allowAutoOpen: true,
    }),
    true
  );

  recordWelcomePopupDismissal(storage, now);

  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: DEFAULT_WELCOME_POPUP_SETTINGS,
      activeSlidesCount: 2,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now + 5000,
      allowAutoOpen: true,
    }),
    false
  );

  // Interval hours mode re-enables only after configured hours
  const intervalSettings: WelcomePopupSettings = {
    ...DEFAULT_WELCOME_POPUP_SETTINGS,
    frequency: 'interval_hours',
    repeatIntervalHours: 6,
  };
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: intervalSettings,
      activeSlidesCount: 2,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now + 3 * 3600 * 1000,
      allowAutoOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: intervalSettings,
      activeSlidesCount: 2,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now + 7 * 3600 * 1000,
      allowAutoOpen: true,
    }),
    true
  );

  // Device & page targeting
  const desktopHomeOnly: WelcomePopupSettings = {
    ...DEFAULT_WELCOME_POPUP_SETTINGS,
    targetScope: 'selected_pages',
    targetPages: ['home'],
    showOnMobile: false,
  };
  const freshStorage = createMemoryStorage();
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: desktopHomeOnly,
      activeSlidesCount: 1,
      activeView: 'contact',
      isMobileViewport: false,
      storage: freshStorage,
      nowMs: now,
      allowAutoOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: desktopHomeOnly,
      activeSlidesCount: 1,
      activeView: 'home',
      isMobileViewport: true,
      storage: freshStorage,
      nowMs: now,
      allowAutoOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: desktopHomeOnly,
      activeSlidesCount: 1,
      activeView: 'home',
      isMobileViewport: false,
      storage: freshStorage,
      nowMs: now,
      allowAutoOpen: true,
    }),
    true
  );
});

test('instant first-paint policy: the welcome popup never auto-opens without an explicit trigger', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');
  const storage = createMemoryStorage();
  // Default (no allowAutoOpen) → false even with every condition satisfied.
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: DEFAULT_WELCOME_POPUP_SETTINGS,
      activeSlidesCount: 3,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now,
    }),
    false
  );
  // Explicit force (preview / manual) still opens it.
  assert.equal(
    shouldShowWelcomePopupForVisitor({
      settings: DEFAULT_WELCOME_POPUP_SETTINGS,
      activeSlidesCount: 3,
      activeView: 'home',
      isMobileViewport: false,
      storage,
      nowMs: now,
      forceShow: true,
    }),
    true
  );
});

test('reorderPopupSlides moves items cleanly and reassigns sequential sortOrder', () => {
  const list = [
    { id: 'a', sortOrder: 1 },
    { id: 'b', sortOrder: 2 },
    { id: 'c', sortOrder: 3 },
  ];
  const reordered = reorderPopupSlides(list, 2, 0);
  assert.deepEqual(
    reordered.map((x) => `${x.id}:${x.sortOrder}`),
    ['c:1', 'a:2', 'b:3']
  );
});
