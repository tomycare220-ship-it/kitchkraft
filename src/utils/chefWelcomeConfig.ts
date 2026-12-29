import {
  ChefUniformAppearance,
  ChefWelcomeAnimationConfig,
  ChefWelcomeAudioConfig,
  ChefWelcomeCameraMovement,
  ChefWelcomeCharacterConfig,
  ChefWelcomeConfig,
  ChefWelcomeDisplayFrequency,
  ChefWelcomeEntryAnimation,
  ChefWelcomeFlagConfig,
  ChefWelcomeFrequencyConfig,
  ChefWelcomeManagerState,
  ChefWelcomeModelMode,
  ChefWelcomeSceneTransition,
  ChefWelcomeTextConfig,
  ChefWelcomeTextDirection,
  ChefWelcomeVoiceType,
} from '../types';
import { OFFICIAL_LOGO_URL } from './companyProfile';

// Optimized WebP variants (≈10× smaller than the JPEG masters): 606 KB→39 KB, 557 KB→28 KB, 742 KB→76 KB.
// Originals stay next to them as .jpg files.
export const DEFAULT_MALE_CHEF_STUDIO_URL = '/images/welcome/chef-male-studio.webp';
export const DEFAULT_FEMALE_CHEF_STUDIO_URL = '/images/welcome/chef-female-studio.webp';
export const DEFAULT_STAGE_BACKDROP_URL = '/images/welcome/stage-backdrop.webp';

export const CHEF_WELCOME_STORAGE_KEYS = {
  SESSION_SHOWN: 'kk_chef_welcome_session_shown_v1',
  LAST_SHOWN_AT: 'kk_chef_welcome_last_shown_at_v1',
  VISIT_COUNT: 'kk_chef_welcome_visit_count_v1',
  VISITOR_MUTED: 'kk_chef_welcome_visitor_muted_v1',
} as const;

const VALID_MODEL_MODES: ChefWelcomeModelMode[] = ['studio_realistic', 'glb_3d'];
const VALID_UNIFORMS: ChefUniformAppearance[] = ['classic_white', 'emerald_piping', 'ivory_gold'];
const VALID_FONTS: ChefWelcomeTextConfig['fontFamily'][] = [
  'Playfair Display',
  'Cinzel',
  'Montserrat',
  'Inter',
];
const VALID_WEIGHTS: ChefWelcomeTextConfig['fontWeight'][] = [600, 700, 800, 900];
const VALID_TEXT_DIRECTIONS: ChefWelcomeTextDirection[] = ['forward', 'rise', 'expand'];
const VALID_VOICE_TYPES: ChefWelcomeVoiceType[] = ['female', 'male', 'duet', 'uploaded'];
const VALID_ENTRY_ANIMATIONS: ChefWelcomeEntryAnimation[] = [
  'fade_glide',
  'cinematic_zoom',
  'curtain_reveal',
];
const VALID_CAMERA_MOVEMENTS: ChefWelcomeCameraMovement[] = [
  'subtle_push',
  'pan_sweep',
  'static',
];
const VALID_TRANSITIONS: ChefWelcomeSceneTransition[] = [
  'fade',
  'curtain_lift',
  'zoom_dissolve',
];
const VALID_FREQUENCIES: ChefWelcomeDisplayFrequency[] = [
  'every_visit',
  'once_per_session',
  'once_per_day',
  'first_time_only',
  'disable_returning',
];

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  const str = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(str) || /^#[0-9a-fA-F]{3}$/.test(str)) {
    return str;
  }
  return fallback;
}

export function sanitizeChefWelcomeAssetUrl(raw: unknown, fallback = ''): string {
  const str = String(raw ?? '').trim();
  if (!str) return fallback;
  const lower = str.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/html') ||
    lower.startsWith('data:image/svg')
  ) {
    return fallback;
  }
  if (str.includes('..')) {
    return fallback;
  }
  if (
    str.startsWith('/') ||
    str.startsWith('https://') ||
    str.startsWith('http://')
  ) {
    return str;
  }
  return fallback;
}

function sanitizeEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  const val = String(raw || '').trim() as T;
  return allowed.includes(val) ? val : fallback;
}

export function createDefaultChefWelcomeConfig(logoUrl?: string): ChefWelcomeConfig {
  const resolvedLogo = sanitizeChefWelcomeAssetUrl(logoUrl, OFFICIAL_LOGO_URL) || OFFICIAL_LOGO_URL;
  return {
    enabled: true,
    maleChef: {
      enabled: true,
      label: 'Executive Male Chef',
      modelMode: 'studio_realistic',
      studioImageUrl: DEFAULT_MALE_CHEF_STUDIO_URL,
      model3dUrl: '',
      modelFileName: undefined,
      positionX: -2.75,
      positionY: -0.1,
      depthZ: 0.0,
      scale: 1.0,
      lightingIntensity: 1.15,
      uniformAppearance: 'emerald_piping',
    },
    femaleChef: {
      enabled: true,
      label: 'Executive Female Chef',
      modelMode: 'studio_realistic',
      studioImageUrl: DEFAULT_FEMALE_CHEF_STUDIO_URL,
      model3dUrl: '',
      modelFileName: undefined,
      positionX: 2.75,
      positionY: -0.1,
      depthZ: 0.0,
      scale: 1.0,
      lightingIntensity: 1.15,
      uniformAppearance: 'emerald_piping',
    },
    flag: {
      animationEnabled: true,
      fabricTextureUrl: '',
      fabricBaseColor: '#F8FAFC',
      fabricAccentColor: '#07834B',
      logoUrl: resolvedLogo,
      useOriginalCompanyLogo: true,
      logoScale: 1.0,
      logoOffsetX: 0,
      logoOffsetY: 0,
      flagWidth: 3.75,
      flagHeight: 2.15,
      poleHeight: 3.6,
      poleOffsetX: 1.9,
      poleColor: '#C9A24D',
      waveSpeed: 1.0,
      waveIntensity: 0.72,
      tricolourBorderEnabled: true,
      tricolourBorderThickness: 1.0,
      lightSweepEnabled: true,
      borderAnimationEnabled: true,
      lightGlowIntensity: 65,
      lightAnimationSpeed: 1.0,
    },
    welcomeText: {
      text: 'Welcome to KitchKraft',
      fontFamily: 'Playfair Display',
      fontSizePx: 54,
      fontWeight: 800,
      textColor: '#07834B',
      depth3d: 70,
      direction: 'forward',
      animationSpeed: 1.0,
      glowIntensity: 60,
      positionY: 20,
      displayDurationSec: 3.6,
    },
    audio: {
      enabled: true,
      voiceType: 'female',
      audioUrl: '',
      audioFileName: undefined,
      speechText: 'Welcome to KitchKraft.',
      volume: 0.85,
      syncDelayMs: 1200,
    },
    animation: {
      introDurationSec: 6.8,
      chefEntryAnimation: 'fade_glide',
      flagWaveSpeed: 1.0,
      textRevealSpeed: 1.0,
      depth3dIntensity: 75,
      lightingIntensity: 1.15,
      cameraMovement: 'subtle_push',
      sceneTransition: 'fade',
      backgroundColor: '#07172F',
      backgroundImageUrl: DEFAULT_STAGE_BACKDROP_URL,
      backgroundDimOpacity: 0.56,
      repeatEnabled: false,
      skipButtonVisible: true,
    },
    frequency: {
      displayFrequency: 'once_per_session',
      showReplayButton: true,
    },
  };
}

function sanitizeCharacter(
  raw: Partial<ChefWelcomeCharacterConfig> | undefined,
  base: ChefWelcomeCharacterConfig
): ChefWelcomeCharacterConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const model3dUrl = sanitizeChefWelcomeAssetUrl(src.model3dUrl, base.model3dUrl);
  const requestedMode = sanitizeEnum(src.modelMode, VALID_MODEL_MODES, base.modelMode);
  const effectiveMode: ChefWelcomeModelMode =
    requestedMode === 'glb_3d' && !model3dUrl ? 'studio_realistic' : requestedMode;

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : base.enabled,
    label: String(src.label ?? base.label).trim().slice(0, 80) || base.label,
    modelMode: effectiveMode,
    studioImageUrl: sanitizeChefWelcomeAssetUrl(src.studioImageUrl, base.studioImageUrl),
    model3dUrl,
    modelFileName: src.modelFileName
      ? String(src.modelFileName).trim().slice(0, 120)
      : model3dUrl
      ? base.modelFileName
      : undefined,
    positionX: Number(clampNumber(src.positionX, base.positionX, -4.5, 4.5).toFixed(2)),
    positionY: Number(clampNumber(src.positionY, base.positionY, -2.0, 2.0).toFixed(2)),
    depthZ: Number(clampNumber(src.depthZ, base.depthZ, -3.0, 3.0).toFixed(2)),
    scale: Number(clampNumber(src.scale, base.scale, 0.6, 1.6).toFixed(2)),
    lightingIntensity: Number(clampNumber(src.lightingIntensity, base.lightingIntensity, 0.4, 2.2).toFixed(2)),
    uniformAppearance: sanitizeEnum(src.uniformAppearance, VALID_UNIFORMS, base.uniformAppearance),
  };
}

export function sanitizeChefWelcomeConfig(
  raw: Partial<ChefWelcomeConfig> | null | undefined,
  fallback?: ChefWelcomeConfig
): ChefWelcomeConfig {
  const base = fallback || createDefaultChefWelcomeConfig();
  if (!raw || typeof raw !== 'object') {
    return JSON.parse(JSON.stringify(base));
  }

  const rawFlag: Partial<ChefWelcomeFlagConfig> =
    raw.flag && typeof raw.flag === 'object' ? raw.flag : {};
  const useOriginalCompanyLogo =
    typeof rawFlag.useOriginalCompanyLogo === 'boolean'
      ? rawFlag.useOriginalCompanyLogo
      : base.flag.useOriginalCompanyLogo;

  const flag: ChefWelcomeFlagConfig = {
    animationEnabled:
      typeof rawFlag.animationEnabled === 'boolean'
        ? rawFlag.animationEnabled
        : base.flag.animationEnabled,
    fabricTextureUrl: sanitizeChefWelcomeAssetUrl(rawFlag.fabricTextureUrl, ''),
    fabricBaseColor: sanitizeHexColor(rawFlag.fabricBaseColor, base.flag.fabricBaseColor),
    fabricAccentColor: sanitizeHexColor(rawFlag.fabricAccentColor, base.flag.fabricAccentColor),
    logoUrl: useOriginalCompanyLogo
      ? OFFICIAL_LOGO_URL
      : sanitizeChefWelcomeAssetUrl(rawFlag.logoUrl, base.flag.logoUrl) || OFFICIAL_LOGO_URL,
    useOriginalCompanyLogo,
    logoScale: Number(clampNumber(rawFlag.logoScale, base.flag.logoScale, 0.4, 1.6).toFixed(2)),
    logoOffsetX: Number(clampNumber(rawFlag.logoOffsetX, base.flag.logoOffsetX, -0.35, 0.35).toFixed(3)),
    logoOffsetY: Number(clampNumber(rawFlag.logoOffsetY, base.flag.logoOffsetY, -0.35, 0.35).toFixed(3)),
    flagWidth: Number(clampNumber(rawFlag.flagWidth, base.flag.flagWidth, 2.6, 5.4).toFixed(2)),
    flagHeight: Number(clampNumber(rawFlag.flagHeight, base.flag.flagHeight, 1.4, 3.2).toFixed(2)),
    poleHeight: Number(clampNumber(rawFlag.poleHeight, base.flag.poleHeight, 2.6, 5.2).toFixed(2)),
    poleOffsetX: Number(clampNumber(rawFlag.poleOffsetX, base.flag.poleOffsetX, 1.4, 3.0).toFixed(2)),
    poleColor: sanitizeHexColor(rawFlag.poleColor, base.flag.poleColor),
    waveSpeed: Number(clampNumber(rawFlag.waveSpeed, base.flag.waveSpeed, 0.2, 3.0).toFixed(2)),
    waveIntensity: Number(clampNumber(rawFlag.waveIntensity, base.flag.waveIntensity, 0.0, 1.5).toFixed(2)),
    tricolourBorderEnabled:
      typeof rawFlag.tricolourBorderEnabled === 'boolean'
        ? rawFlag.tricolourBorderEnabled
        : base.flag.tricolourBorderEnabled,
    tricolourBorderThickness: Number(
      clampNumber(rawFlag.tricolourBorderThickness, base.flag.tricolourBorderThickness, 0.5, 2.0).toFixed(2)
    ),
    lightSweepEnabled:
      typeof rawFlag.lightSweepEnabled === 'boolean'
        ? rawFlag.lightSweepEnabled
        : base.flag.lightSweepEnabled,
    borderAnimationEnabled:
      typeof rawFlag.borderAnimationEnabled === 'boolean'
        ? rawFlag.borderAnimationEnabled
        : base.flag.borderAnimationEnabled,
    lightGlowIntensity: Math.round(
      clampNumber(rawFlag.lightGlowIntensity, base.flag.lightGlowIntensity, 0, 100)
    ),
    lightAnimationSpeed: Number(
      clampNumber(rawFlag.lightAnimationSpeed, base.flag.lightAnimationSpeed, 0.5, 2.0).toFixed(2)
    ),
  };

  const rawText: Partial<ChefWelcomeTextConfig> =
    raw.welcomeText && typeof raw.welcomeText === 'object' ? raw.welcomeText : {};
  const rawWeight = Number(rawText.fontWeight);
  const fontWeight = VALID_WEIGHTS.includes(rawWeight as any)
    ? (rawWeight as ChefWelcomeTextConfig['fontWeight'])
    : base.welcomeText.fontWeight;

  const welcomeText: ChefWelcomeTextConfig = {
    text: String(rawText.text ?? base.welcomeText.text).trim().slice(0, 120) || 'Welcome to KitchKraft',
    fontFamily: sanitizeEnum(rawText.fontFamily, VALID_FONTS, base.welcomeText.fontFamily),
    fontSizePx: Math.round(clampNumber(rawText.fontSizePx, base.welcomeText.fontSizePx, 28, 88)),
    fontWeight,
    textColor: sanitizeHexColor(rawText.textColor, base.welcomeText.textColor),
    depth3d: Math.round(clampNumber(rawText.depth3d, base.welcomeText.depth3d, 0, 100)),
    direction: sanitizeEnum(rawText.direction, VALID_TEXT_DIRECTIONS, base.welcomeText.direction),
    animationSpeed: Number(clampNumber(rawText.animationSpeed, base.welcomeText.animationSpeed, 0.5, 2.0).toFixed(2)),
    glowIntensity: Math.round(clampNumber(rawText.glowIntensity, base.welcomeText.glowIntensity, 0, 100)),
    positionY: Math.round(clampNumber(rawText.positionY, base.welcomeText.positionY, -35, 35)),
    displayDurationSec: Number(
      clampNumber(rawText.displayDurationSec, base.welcomeText.displayDurationSec, 1.5, 6.0).toFixed(1)
    ),
  };

  const rawAudio: Partial<ChefWelcomeAudioConfig> =
    raw.audio && typeof raw.audio === 'object' ? raw.audio : {};
  const audioUrl = sanitizeChefWelcomeAssetUrl(rawAudio.audioUrl, '');
  const voiceType = sanitizeEnum(rawAudio.voiceType, VALID_VOICE_TYPES, base.audio.voiceType);

  const audio: ChefWelcomeAudioConfig = {
    enabled: typeof rawAudio.enabled === 'boolean' ? rawAudio.enabled : base.audio.enabled,
    voiceType: voiceType === 'uploaded' && !audioUrl ? 'female' : voiceType,
    audioUrl,
    audioFileName: audioUrl
      ? String(rawAudio.audioFileName || base.audio.audioFileName || '').trim().slice(0, 120) || undefined
      : undefined,
    speechText:
      String(rawAudio.speechText ?? base.audio.speechText).trim().slice(0, 180) ||
      'Welcome to KitchKraft.',
    volume: Number(clampNumber(rawAudio.volume, base.audio.volume, 0, 1).toFixed(2)),
    syncDelayMs: Math.round(clampNumber(rawAudio.syncDelayMs, base.audio.syncDelayMs, 0, 3500)),
  };

  const rawAnim: Partial<ChefWelcomeAnimationConfig> =
    raw.animation && typeof raw.animation === 'object' ? raw.animation : {};
  const animation: ChefWelcomeAnimationConfig = {
    introDurationSec: Number(
      clampNumber(rawAnim.introDurationSec, base.animation.introDurationSec, 4.5, 12.0).toFixed(1)
    ),
    chefEntryAnimation: sanitizeEnum(
      rawAnim.chefEntryAnimation,
      VALID_ENTRY_ANIMATIONS,
      base.animation.chefEntryAnimation
    ),
    flagWaveSpeed: Number(
      clampNumber(rawAnim.flagWaveSpeed, base.animation.flagWaveSpeed, 0.2, 3.0).toFixed(2)
    ),
    textRevealSpeed: Number(
      clampNumber(rawAnim.textRevealSpeed, base.animation.textRevealSpeed, 0.5, 2.0).toFixed(2)
    ),
    depth3dIntensity: Math.round(
      clampNumber(rawAnim.depth3dIntensity, base.animation.depth3dIntensity, 0, 100)
    ),
    lightingIntensity: Number(
      clampNumber(rawAnim.lightingIntensity, base.animation.lightingIntensity, 0.4, 2.2).toFixed(2)
    ),
    cameraMovement: sanitizeEnum(
      rawAnim.cameraMovement,
      VALID_CAMERA_MOVEMENTS,
      base.animation.cameraMovement
    ),
    sceneTransition: sanitizeEnum(
      rawAnim.sceneTransition,
      VALID_TRANSITIONS,
      base.animation.sceneTransition
    ),
    backgroundColor: sanitizeHexColor(rawAnim.backgroundColor, base.animation.backgroundColor),
    backgroundImageUrl: sanitizeChefWelcomeAssetUrl(
      rawAnim.backgroundImageUrl,
      base.animation.backgroundImageUrl
    ),
    backgroundDimOpacity: Number(
      clampNumber(rawAnim.backgroundDimOpacity, base.animation.backgroundDimOpacity, 0.15, 0.9).toFixed(2)
    ),
    repeatEnabled:
      typeof rawAnim.repeatEnabled === 'boolean'
        ? rawAnim.repeatEnabled
        : base.animation.repeatEnabled,
    skipButtonVisible:
      typeof rawAnim.skipButtonVisible === 'boolean'
        ? rawAnim.skipButtonVisible
        : base.animation.skipButtonVisible,
  };

  const rawFreq: Partial<ChefWelcomeFrequencyConfig> =
    raw.frequency && typeof raw.frequency === 'object' ? raw.frequency : {};
  const frequency: ChefWelcomeFrequencyConfig = {
    displayFrequency: sanitizeEnum(
      rawFreq.displayFrequency,
      VALID_FREQUENCIES,
      base.frequency.displayFrequency
    ),
    showReplayButton:
      typeof rawFreq.showReplayButton === 'boolean'
        ? rawFreq.showReplayButton
        : base.frequency.showReplayButton,
  };

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    maleChef: sanitizeCharacter(raw.maleChef, base.maleChef),
    femaleChef: sanitizeCharacter(raw.femaleChef, base.femaleChef),
    flag,
    welcomeText,
    audio,
    animation,
    frequency,
  };
}

export function createDefaultChefWelcomeManagerState(logoUrl?: string): ChefWelcomeManagerState {
  const initial = createDefaultChefWelcomeConfig(logoUrl);
  const now = new Date().toISOString();
  return {
    draft: JSON.parse(JSON.stringify(initial)),
    published: JSON.parse(JSON.stringify(initial)),
    hasUnpublishedChanges: false,
    versions: [
      {
        versionId: 'v-initial',
        versionNumber: 1,
        savedAt: now,
        savedBy: 'System',
        actorRole: 'super_admin',
        action: 'publish',
        note: 'Initial KitchKraft 3D Cinematic Chef Welcome default configuration',
        snapshot: JSON.parse(JSON.stringify(initial)),
      },
    ],
    updatedAt: now,
    updatedBy: 'System',
    publishedAt: now,
    publishedBy: 'System',
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function shouldShowChefWelcomeIntro(
  config: ChefWelcomeConfig | null | undefined,
  options?: {
    local?: StorageLike | null;
    session?: StorageLike | null;
    nowMs?: number;
  }
): boolean {
  if (!config || !config.enabled) return false;

  const freq = config.frequency?.displayFrequency || 'once_per_session';
  if (freq === 'every_visit') return true;

  const localStore =
    options && 'local' in options
      ? options.local
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  const sessionStore =
    options && 'session' in options
      ? options.session
      : typeof window !== 'undefined'
      ? window.sessionStorage
      : null;

  const nowMs = options?.nowMs ?? Date.now();

  try {
    if (freq === 'once_per_session') {
      return sessionStore?.getItem(CHEF_WELCOME_STORAGE_KEYS.SESSION_SHOWN) !== '1';
    }

    if (freq === 'once_per_day') {
      const lastRaw = localStore?.getItem(CHEF_WELCOME_STORAGE_KEYS.LAST_SHOWN_AT);
      if (!lastRaw) return true;
      const lastMs = Number(lastRaw);
      if (!Number.isFinite(lastMs)) return true;
      return nowMs - lastMs >= 24 * 60 * 60 * 1000;
    }

    if (freq === 'first_time_only' || freq === 'disable_returning') {
      const count = Number(localStore?.getItem(CHEF_WELCOME_STORAGE_KEYS.VISIT_COUNT) || '0');
      return count < 1;
    }
  } catch {
    return true;
  }

  return true;
}

export function recordChefWelcomeShown(options?: {
  local?: StorageLike | null;
  session?: StorageLike | null;
  nowMs?: number;
}): void {
  const localStore =
    options && 'local' in options
      ? options.local
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  const sessionStore =
    options && 'session' in options
      ? options.session
      : typeof window !== 'undefined'
      ? window.sessionStorage
      : null;
  const nowMs = options?.nowMs ?? Date.now();

  try {
    sessionStore?.setItem(CHEF_WELCOME_STORAGE_KEYS.SESSION_SHOWN, '1');
    localStore?.setItem(CHEF_WELCOME_STORAGE_KEYS.LAST_SHOWN_AT, String(nowMs));
    const prevCount = Number(localStore?.getItem(CHEF_WELCOME_STORAGE_KEYS.VISIT_COUNT) || '0');
    localStore?.setItem(
      CHEF_WELCOME_STORAGE_KEYS.VISIT_COUNT,
      String((Number.isFinite(prevCount) ? prevCount : 0) + 1)
    );
  } catch {
    // Ignore storage quota errors in private browsing modes
  }
}

export function getVisitorWelcomeMutePreference(local?: StorageLike | null): boolean {
  const store =
    local !== undefined
      ? local
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  try {
    return store?.getItem(CHEF_WELCOME_STORAGE_KEYS.VISITOR_MUTED) === '1';
  } catch {
    return false;
  }
}

export function setVisitorWelcomeMutePreference(muted: boolean, local?: StorageLike | null): void {
  const store =
    local !== undefined
      ? local
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  try {
    store?.setItem(CHEF_WELCOME_STORAGE_KEYS.VISITOR_MUTED, muted ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}
