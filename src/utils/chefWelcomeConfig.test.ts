import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultChefWelcomeConfig,
  getVisitorWelcomeMutePreference,
  recordChefWelcomeShown,
  sanitizeChefWelcomeAssetUrl,
  sanitizeChefWelcomeConfig,
  setVisitorWelcomeMutePreference,
  shouldShowChefWelcomeIntro,
  StorageLike,
} from './chefWelcomeConfig';
import { OFFICIAL_LOGO_URL } from './companyProfile';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

test('createDefaultChefWelcomeConfig uses studio chefs, official KitchKraft logo, and exact green welcome text', () => {
  const cfg = createDefaultChefWelcomeConfig();
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.maleChef.enabled, true);
  assert.equal(cfg.femaleChef.enabled, true);
  // Optimized WebP studio images (≈10× smaller than the JPEG masters).
  assert.equal(cfg.maleChef.studioImageUrl, '/images/welcome/chef-male-studio.webp');
  assert.equal(cfg.femaleChef.studioImageUrl, '/images/welcome/chef-female-studio.webp');
  assert.equal(cfg.flag.logoUrl, OFFICIAL_LOGO_URL);
  assert.equal(cfg.flag.tricolourBorderEnabled, true);
  assert.equal(cfg.flag.tricolourBorderThickness, 1.0);
  assert.equal(cfg.flag.lightSweepEnabled, true);
  assert.equal(cfg.flag.borderAnimationEnabled, true);
  assert.equal(cfg.flag.lightGlowIntensity, 65);
  assert.equal(cfg.flag.lightAnimationSpeed, 1.0);
  assert.equal(cfg.welcomeText.text, 'Welcome to KitchKraft');
  assert.equal(cfg.welcomeText.textColor, '#07834B');
});

test('sanitizeChefWelcomeConfig blocks XSS URLs, path traversal, and clamps out-of-range numeric values', () => {
  const sanitized = sanitizeChefWelcomeConfig({
    maleChef: {
      ...createDefaultChefWelcomeConfig().maleChef,
      studioImageUrl: 'javascript:alert(1)',
      modelMode: 'glb_3d',
      model3dUrl: '../etc/passwd',
      scale: 99,
      positionX: -99,
    },
    flag: {
      ...createDefaultChefWelcomeConfig().flag,
      useOriginalCompanyLogo: false,
      logoUrl: 'data:image/svg+xml,<svg/>',
      waveSpeed: 50,
      tricolourBorderEnabled: true,
      tricolourBorderThickness: 9.5,
      lightSweepEnabled: false,
      borderAnimationEnabled: true,
      lightGlowIntensity: 250,
      lightAnimationSpeed: 0.05,
    },
    welcomeText: {
      ...createDefaultChefWelcomeConfig().welcomeText,
      textColor: 'not-a-color',
      fontSizePx: 500,
    },
    animation: {
      ...createDefaultChefWelcomeConfig().animation,
      introDurationSec: 2,
    },
  });

  assert.equal(sanitized.maleChef.studioImageUrl, '/images/welcome/chef-male-studio.webp');
  assert.equal(sanitized.maleChef.modelMode, 'studio_realistic');
  assert.equal(sanitized.maleChef.model3dUrl, '');
  assert.equal(sanitized.maleChef.scale, 1.6);
  assert.equal(sanitized.maleChef.positionX, -4.5);
  assert.equal(sanitized.flag.logoUrl, OFFICIAL_LOGO_URL);
  assert.equal(sanitized.flag.waveSpeed, 3.0);
  assert.equal(sanitized.flag.tricolourBorderEnabled, true);
  assert.equal(sanitized.flag.tricolourBorderThickness, 2.0);
  assert.equal(sanitized.flag.lightSweepEnabled, false);
  assert.equal(sanitized.flag.borderAnimationEnabled, true);
  assert.equal(sanitized.flag.lightGlowIntensity, 100);
  assert.equal(sanitized.flag.lightAnimationSpeed, 0.5);
  assert.equal(sanitized.welcomeText.textColor, '#07834B');
  assert.equal(sanitized.welcomeText.fontSizePx, 88);
  assert.equal(sanitized.animation.introDurationSec, 4.5);
  assert.equal(sanitizeChefWelcomeAssetUrl('/api/uploads/chef-welcome/model.glb'), '/api/uploads/chef-welcome/model.glb');
  assert.equal(sanitizeChefWelcomeAssetUrl('vbscript:msgbox(1)', '/fallback.jpg'), '/fallback.jpg');
});

test('shouldShowChefWelcomeIntro honors all 5 display frequencies accurately', () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const base = createDefaultChefWelcomeConfig();
  const t0 = 1_700_000_000_000;

  // Disabled config never shows
  assert.equal(shouldShowChefWelcomeIntro({ ...base, enabled: false }, { local, session, nowMs: t0 }), false);

  // once_per_session shows before recording, hides after
  assert.equal(shouldShowChefWelcomeIntro(base, { local, session, nowMs: t0 }), true);
  recordChefWelcomeShown({ local, session, nowMs: t0 });
  assert.equal(shouldShowChefWelcomeIntro(base, { local, session, nowMs: t0 + 1000 }), false);

  // every_visit always shows even after recording
  assert.equal(
    shouldShowChefWelcomeIntro(
      { ...base, frequency: { ...base.frequency, displayFrequency: 'every_visit' } },
      { local, session, nowMs: t0 + 1000 }
    ),
    true
  );

  // once_per_day hides within 24h, shows after 24h
  const dailyCfg = { ...base, frequency: { ...base.frequency, displayFrequency: 'once_per_day' as const } };
  assert.equal(shouldShowChefWelcomeIntro(dailyCfg, { local, session, nowMs: t0 + 3_600_000 }), false);
  assert.equal(shouldShowChefWelcomeIntro(dailyCfg, { local, session, nowMs: t0 + 25 * 3_600_000 }), true);

  // first_time_only & disable_returning hide after first view
  const firstOnly = { ...base, frequency: { ...base.frequency, displayFrequency: 'first_time_only' as const } };
  const noReturning = { ...base, frequency: { ...base.frequency, displayFrequency: 'disable_returning' as const } };
  assert.equal(shouldShowChefWelcomeIntro(firstOnly, { local, session, nowMs: t0 + 999_999_999 }), false);
  assert.equal(shouldShowChefWelcomeIntro(noReturning, { local, session, nowMs: t0 + 999_999_999 }), false);
});

test('visitor mute preference persists in storage', () => {
  const local = createMemoryStorage();
  assert.equal(getVisitorWelcomeMutePreference(local), false);
  setVisitorWelcomeMutePreference(true, local);
  assert.equal(getVisitorWelcomeMutePreference(local), true);
  setVisitorWelcomeMutePreference(false, local);
  assert.equal(getVisitorWelcomeMutePreference(local), false);
});
