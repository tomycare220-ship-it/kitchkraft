import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CINEMATIC_DISPLAY_SETTINGS,
  buildCinematicOverlayBackground,
  buildCinematicVideoFilterStyle,
  checkCinematicVideoDeleteSafety,
  computeVideoAspectRatio,
  resolveCinematicPlayback,
  sanitizeCinematicMediaUrl,
  validateCinematicVideoMetadata,
} from './cinematicVideos';
import { hasEmployeePermission } from './erpRbac';
import type { CinematicVideoItem, CinematicVideoPageConfig } from '../types';

function makeSampleVideo(overrides: Partial<CinematicVideoItem> = {}): CinematicVideoItem {
  return {
    id: 'vid-home-1',
    title: 'Commercial Kitchen Hero',
    desktopVideo: {
      url: '/api/uploads/cinematic-videos/kitchkraft-home-commercial-kitchen.mp4',
      fileName: 'kitchkraft-home-commercial-kitchen.mp4',
      mimeType: 'video/mp4',
      format: 'MP4',
      width: 1920,
      height: 1080,
      aspectRatio: '16:9',
      durationSec: 12,
      fps: 24,
      fileSizeBytes: 2440547,
      optimized: true,
    },
    mobileVideo: null,
    posterUrl: '/api/uploads/cinematic-videos/kitchkraft-home-hero-poster.jpg',
    display: { ...DEFAULT_CINEMATIC_DISPLAY_SETTINGS },
    priority: 1,
    status: 'published',
    scheduleEnabled: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    updatedBy: 'Super Admin',
    ...overrides,
  };
}

test('validateCinematicVideoMetadata accepts recommended 3840x2160 12s 24fps MP4 and flags mismatches', () => {
  const good = validateCinematicVideoMetadata(
    {
      format: 'MP4',
      width: 3840,
      height: 2160,
      durationSec: 12,
      fps: 24,
      fileSizeBytes: 2.5 * 1024 * 1024,
    },
    'desktop'
  );
  assert.equal(good.isValidFormat, true);
  assert.equal(good.matchesRecommendedResolution, true);
  assert.equal(good.matchesRecommendedDuration, true);
  assert.equal(good.matchesRecommendedFps, true);
  assert.equal(good.warnings.length, 0);

  const portraitOnDesktop = validateCinematicVideoMetadata(
    {
      format: 'MP4',
      width: 720,
      height: 1280,
      durationSec: 35,
      fps: 60,
      fileSizeBytes: 60 * 1024 * 1024,
    },
    'desktop'
  );
  assert.equal(portraitOnDesktop.matchesRecommendedResolution, false);
  assert.equal(portraitOnDesktop.matchesRecommendedDuration, false);
  assert.equal(portraitOnDesktop.isWithinRecommendedSize, false);
  assert.ok(portraitOnDesktop.warnings.length >= 3);
});

test('resolveCinematicPlayback respects reduced motion, mobile policies, and schedule windows', () => {
  const activeVid = makeSampleVideo();
  const pagePayload = {
    pageKey: 'home' as const,
    enabled: true,
    rotationEnabled: false,
    rotationIntervalSec: 12,
    activeVideoId: activeVid.id,
    videos: [activeVid],
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  // Standard desktop
  const desk = resolveCinematicPlayback(pagePayload, { isMobile: false, prefersReducedMotion: false });
  assert.equal(desk.shouldRender, true);
  assert.equal(desk.mode, 'video');
  assert.equal(desk.resolvedVideoUrl, activeVid.desktopVideo.url);

  // Reduced motion shows static poster instead of video
  const reduced = resolveCinematicPlayback(pagePayload, { isMobile: false, prefersReducedMotion: true });
  assert.equal(reduced.shouldRender, true);
  assert.equal(reduced.mode, 'poster_only');
  assert.equal(reduced.resolvedVideoUrl, '');
  assert.equal(reduced.resolvedPosterUrl, activeVid.posterUrl);

  // Disable on mobile hides background video
  const mobileDisabledVid = makeSampleVideo({
    display: { ...DEFAULT_CINEMATIC_DISPLAY_SETTINGS, deviceMode: 'disable_mobile' },
  });
  const mobDisabled = resolveCinematicPlayback(
    { ...pagePayload, videos: [mobileDisabledVid] },
    { isMobile: true }
  );
  assert.equal(mobDisabled.shouldRender, false);
  assert.equal(mobDisabled.mode, 'hidden');

  // Separate mobile video selects mobileVideoUrl on mobile
  const sepVid = makeSampleVideo({
    display: { ...DEFAULT_CINEMATIC_DISPLAY_SETTINGS, deviceMode: 'separate_desktop_mobile' },
    mobileVideo: {
      ...activeVid.desktopVideo,
      url: '/api/uploads/cinematic-videos/mobile-vertical.mp4',
      width: 1080,
      height: 1920,
      aspectRatio: '9:16',
    },
  });
  const mobSep = resolveCinematicPlayback({ ...pagePayload, videos: [sepVid] }, { isMobile: true });
  assert.equal(mobSep.mode, 'video');
  assert.equal(mobSep.resolvedVideoUrl, '/api/uploads/cinematic-videos/mobile-vertical.mp4');

  // Future schedule is not shown before startDate
  const futureVid = makeSampleVideo({
    status: 'scheduled',
    scheduleEnabled: true,
    startDate: '2099-01-01T00:00:00.000Z',
  });
  const futureRes = resolveCinematicPlayback(
    { ...pagePayload, activeVideoId: futureVid.id, videos: [futureVid] },
    { now: new Date('2026-12-07T00:00:00.000Z') }
  );
  assert.equal(futureRes.shouldRender, false);
});

test('rotation is strictly opt-in and never enabled unless Super Admin activates it', () => {
  const v1 = makeSampleVideo({ id: 'v1', priority: 1 });
  const v2 = makeSampleVideo({ id: 'v2', priority: 2 });

  const noRotate = resolveCinematicPlayback({
    pageKey: 'home',
    enabled: true,
    rotationEnabled: false,
    rotationIntervalSec: 10,
    activeVideoId: 'v1',
    videos: [v1, v2],
    updatedAt: '2026-12-01T00:00:00.000Z',
  });
  assert.equal(noRotate.rotationEnabled, false);
  assert.equal(noRotate.playlist.length, 1);

  const withRotate = resolveCinematicPlayback({
    pageKey: 'home',
    enabled: true,
    rotationEnabled: true,
    rotationIntervalSec: 10,
    activeVideoId: 'v1',
    videos: [v1, v2],
    updatedAt: '2026-12-01T00:00:00.000Z',
  });
  assert.equal(withRotate.rotationEnabled, true);
  assert.equal(withRotate.playlist.length, 2);
});

test('deletion safety blocks removing a currently published video without confirmation', () => {
  const v1 = makeSampleVideo({ id: 'v1' });
  const page: CinematicVideoPageConfig = {
    pageKey: 'home',
    pageLabel: 'Home Page',
    pageCategory: 'primary',
    heroPreviewHeading: 'H',
    heroPreviewSubheading: 'S',
    heroPreviewPrimaryCta: 'CTA',
    enabled: true,
    rotationEnabled: false,
    rotationIntervalSec: 12,
    activeVideoId: 'v1',
    videos: [v1],
    publishedSnapshot: {
      enabled: true,
      rotationEnabled: false,
      rotationIntervalSec: 12,
      activeVideoId: 'v1',
      videos: [v1],
      publishedAt: '2026-12-01T00:00:00.000Z',
      publishedBy: 'Super Admin',
    },
    hasUnpublishedDraft: false,
    history: [],
    updatedAt: '2026-12-01T00:00:00.000Z',
    updatedBy: 'Super Admin',
  };

  const blocked = checkCinematicVideoDeleteSafety(page, 'v1', false);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.requiresConfirmation, true);

  const confirmed = checkCinematicVideoDeleteSafety(page, 'v1', true);
  assert.equal(confirmed.allowed, true);
});

test('RBAC restricts cinematic video management to Super Admin by default', () => {
  const superAdmin = { id: '1', name: 'Super Admin', email: 'a@k.in', role: 'super_admin' as const };
  const sales = { id: '2', name: 'Sales Manager', email: 's@k.in', role: 'sales_manager' as const };
  const accounts = { id: '3', name: 'Accounts', email: 'ac@k.in', role: 'accountant' as const };

  assert.equal(hasEmployeePermission(superAdmin, 'cinematic_videos.manage'), true);
  assert.equal(hasEmployeePermission(sales, 'cinematic_videos.view'), false);
  assert.equal(hasEmployeePermission(sales, 'cinematic_videos.manage'), false);
  assert.equal(hasEmployeePermission(accounts, 'cinematic_videos.view'), false);
  assert.equal(hasEmployeePermission(accounts, 'cinematic_videos.manage'), false);

  // Explicit Super Admin grant enables access for another role
  const salesWithGrant = {
    ...sales,
    permissions: ['cinematic_videos.view' as const],
  };
  assert.equal(hasEmployeePermission(salesWithGrant, 'cinematic_videos.view'), true);
  assert.equal(hasEmployeePermission(salesWithGrant, 'cinematic_videos.manage'), false);
});

test('URL sanitizer, aspect ratio, CSS filter, and overlay builders produce safe values', () => {
  assert.equal(sanitizeCinematicMediaUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeCinematicMediaUrl('/api/uploads/cinematic-videos/demo.mp4'), '/api/uploads/cinematic-videos/demo.mp4');
  assert.equal(computeVideoAspectRatio(1920, 1080), '16:9');
  assert.equal(computeVideoAspectRatio(1080, 1920), '9:16');
  assert.equal(buildCinematicVideoFilterStyle(DEFAULT_CINEMATIC_DISPLAY_SETTINGS), 'brightness(88%) contrast(106%) saturate(104%)');
  assert.ok(buildCinematicOverlayBackground('gradient-navy', '#0B162C', 60).includes('linear-gradient'));
  assert.equal(buildCinematicOverlayBackground('none', '#000000', 50), 'transparent');
});
