import {
  DigitalClockFormat,
  DigitalDateFormat,
  DigitalHeaderAlignment,
  DigitalHeaderElementKey,
  DigitalHeaderSettings,
  DigitalHeaderSpacing,
  DigitalTimezoneMode,
  WebsiteThemeMode,
} from '../types';

export const DIGITAL_HEADER_ELEMENT_KEYS: readonly DigitalHeaderElementKey[] = [
  'email',
  'themeToggle',
  'clock',
  'date',
] as const;

export const COMPANY_TIMEZONE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST — Asia/Kolkata)' },
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (GST — Asia/Dubai)' },
  { value: 'Asia/Singapore', label: 'Singapore Time (SGT — Asia/Singapore)' },
  { value: 'Europe/London', label: 'UK Time (GMT/BST — Europe/London)' },
  { value: 'America/New_York', label: 'US Eastern Time (EST/EDT — America/New_York)' },
  { value: 'America/Los_Angeles', label: 'US Pacific Time (PST/PDT — America/Los_Angeles)' },
  { value: 'Australia/Sydney', label: 'Australian Eastern Time (AEST — Australia/Sydney)' },
];

export const DEFAULT_DIGITAL_HEADER_SETTINGS: DigitalHeaderSettings = {
  // A. Header Elements
  showEmail: true,
  showThemeToggle: true,
  showClock: true,
  showDate: true,
  elementOrder: ['email', 'themeToggle', 'clock', 'date'],
  spacing: 'normal',
  alignment: 'right',

  // B. Clock Settings
  clockShowSeconds: true,
  clockFormat: '24h',
  timezoneMode: 'visitor_local',
  companyTimezone: 'Asia/Kolkata',
  clockFontSizePx: 13,
  clockColor: '#22ff88',
  clockGlowIntensity: 70,
  clockAnimationSpeedSec: 3.2,
  clockBlinkingColon: true,

  // C. Date Settings
  dateFormat: 'DD/MM/YYYY',
  dateShowWeekday: false,
  dateFontSizePx: 13,
  dateColor: '#22ff88',
  dateGlowIntensity: 65,
  dateAnimationSpeedSec: 3.6,

  // D. Theme Settings
  defaultTheme: 'light',
  allowUserThemeSwitch: true,
  darkBackgroundColor: '#0b1120',
  darkSurfaceColor: '#111c30',
  darkTextColor: '#f1f5f9',
  darkBorderColor: '#24344d',
  darkAccentColor: '#10b981',
  themeTransitionMs: 300,

  // E. Cinematic Effects
  enable3DEffect: true,
  enableNeonGlow: true,
  enableMetallicSweep: true,
  enableSoftPulse: true,
  cinematicDurationSec: 4.5,
  cinematicIntensity: 70,
};

export const THEME_STORAGE_KEY = 'kitchkraft_theme_mode';

const HEX_COLOR_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

function clampNumber(val: unknown, fallback: number, min: number, max: number, decimals = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  if (decimals <= 0) return Math.round(clamped);
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function isValidIanaTimezone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function normalizeElementOrder(raw: unknown): DigitalHeaderElementKey[] {
  const seen = new Set<DigitalHeaderElementKey>();
  const out: DigitalHeaderElementKey[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (
        typeof item === 'string' &&
        (DIGITAL_HEADER_ELEMENT_KEYS as readonly string[]).includes(item) &&
        !seen.has(item as DigitalHeaderElementKey)
      ) {
        seen.add(item as DigitalHeaderElementKey);
        out.push(item as DigitalHeaderElementKey);
      }
    }
  }
  for (const key of DIGITAL_HEADER_ELEMENT_KEYS) {
    if (!seen.has(key)) out.push(key);
  }
  return out;
}

export function validateAndSanitizeDigitalHeaderSettings(
  raw: Partial<DigitalHeaderSettings> | null | undefined,
  base: DigitalHeaderSettings = DEFAULT_DIGITAL_HEADER_SETTINGS
): { valid: boolean; errors: string[]; sanitized: DigitalHeaderSettings } {
  const errors: string[] = [];
  const input = raw && typeof raw === 'object' ? raw : {};

  // Explicit strict validation checks for user-submitted invalid values
  const colorFields: Array<[keyof DigitalHeaderSettings, string]> = [
    ['clockColor', 'Clock color'],
    ['dateColor', 'Date color'],
    ['darkBackgroundColor', 'Dark theme background color'],
    ['darkSurfaceColor', 'Dark theme surface color'],
    ['darkTextColor', 'Dark theme text color'],
    ['darkBorderColor', 'Dark theme border color'],
    ['darkAccentColor', 'Dark theme accent color'],
  ];

  for (const [field, label] of colorFields) {
    const v = input[field];
    if (v !== undefined && (typeof v !== 'string' || !HEX_COLOR_RE.test(v.trim()))) {
      errors.push(`${label} must be a valid hex color (e.g., #22ff88).`);
    }
  }

  if (input.companyTimezone !== undefined && !isValidIanaTimezone(input.companyTimezone)) {
    errors.push('Company timezone must be a valid IANA timezone (e.g., Asia/Kolkata).');
  }

  const spacing: DigitalHeaderSpacing =
    input.spacing === 'compact' || input.spacing === 'normal' || input.spacing === 'relaxed'
      ? input.spacing
      : base.spacing;

  const alignment: DigitalHeaderAlignment =
    input.alignment === 'right' || input.alignment === 'center' || input.alignment === 'space-between'
      ? input.alignment
      : base.alignment;

  const clockFormat: DigitalClockFormat =
    input.clockFormat === '12h' || input.clockFormat === '24h' ? input.clockFormat : base.clockFormat;

  const timezoneMode: DigitalTimezoneMode =
    input.timezoneMode === 'visitor_local' || input.timezoneMode === 'company_timezone'
      ? input.timezoneMode
      : base.timezoneMode;

  const dateFormat: DigitalDateFormat =
    input.dateFormat === 'DD/MM/YYYY' ||
    input.dateFormat === 'DD-MM-YYYY' ||
    input.dateFormat === 'YYYY-MM-DD' ||
    input.dateFormat === 'MMM DD, YYYY'
      ? input.dateFormat
      : base.dateFormat;

  const defaultTheme: WebsiteThemeMode =
    input.defaultTheme === 'dark' || input.defaultTheme === 'light' ? input.defaultTheme : base.defaultTheme;

  const sanitized: DigitalHeaderSettings = {
    showEmail: typeof input.showEmail === 'boolean' ? input.showEmail : base.showEmail,
    showThemeToggle: typeof input.showThemeToggle === 'boolean' ? input.showThemeToggle : base.showThemeToggle,
    showClock: typeof input.showClock === 'boolean' ? input.showClock : base.showClock,
    showDate: typeof input.showDate === 'boolean' ? input.showDate : base.showDate,
    elementOrder: input.elementOrder ? normalizeElementOrder(input.elementOrder) : normalizeElementOrder(base.elementOrder),
    spacing,
    alignment,

    clockShowSeconds:
      typeof input.clockShowSeconds === 'boolean' ? input.clockShowSeconds : base.clockShowSeconds,
    clockFormat,
    timezoneMode,
    companyTimezone: isValidIanaTimezone(input.companyTimezone)
      ? input.companyTimezone.trim()
      : base.companyTimezone,
    clockFontSizePx: clampNumber(input.clockFontSizePx, base.clockFontSizePx, 10, 20, 0),
    clockColor: sanitizeHexColor(input.clockColor, base.clockColor),
    clockGlowIntensity: clampNumber(input.clockGlowIntensity, base.clockGlowIntensity, 0, 100, 0),
    clockAnimationSpeedSec: clampNumber(input.clockAnimationSpeedSec, base.clockAnimationSpeedSec, 1, 10, 1),
    clockBlinkingColon:
      typeof input.clockBlinkingColon === 'boolean' ? input.clockBlinkingColon : base.clockBlinkingColon,

    dateFormat,
    dateShowWeekday: typeof input.dateShowWeekday === 'boolean' ? input.dateShowWeekday : base.dateShowWeekday,
    dateFontSizePx: clampNumber(input.dateFontSizePx, base.dateFontSizePx, 10, 20, 0),
    dateColor: sanitizeHexColor(input.dateColor, base.dateColor),
    dateGlowIntensity: clampNumber(input.dateGlowIntensity, base.dateGlowIntensity, 0, 100, 0),
    dateAnimationSpeedSec: clampNumber(input.dateAnimationSpeedSec, base.dateAnimationSpeedSec, 1, 10, 1),

    defaultTheme,
    allowUserThemeSwitch:
      typeof input.allowUserThemeSwitch === 'boolean' ? input.allowUserThemeSwitch : base.allowUserThemeSwitch,
    darkBackgroundColor: sanitizeHexColor(input.darkBackgroundColor, base.darkBackgroundColor),
    darkSurfaceColor: sanitizeHexColor(input.darkSurfaceColor, base.darkSurfaceColor),
    darkTextColor: sanitizeHexColor(input.darkTextColor, base.darkTextColor),
    darkBorderColor: sanitizeHexColor(input.darkBorderColor, base.darkBorderColor),
    darkAccentColor: sanitizeHexColor(input.darkAccentColor, base.darkAccentColor),
    themeTransitionMs: clampNumber(input.themeTransitionMs, base.themeTransitionMs, 0, 1000, 0),

    enable3DEffect: typeof input.enable3DEffect === 'boolean' ? input.enable3DEffect : base.enable3DEffect,
    enableNeonGlow: typeof input.enableNeonGlow === 'boolean' ? input.enableNeonGlow : base.enableNeonGlow,
    enableMetallicSweep:
      typeof input.enableMetallicSweep === 'boolean' ? input.enableMetallicSweep : base.enableMetallicSweep,
    enableSoftPulse: typeof input.enableSoftPulse === 'boolean' ? input.enableSoftPulse : base.enableSoftPulse,
    cinematicDurationSec: clampNumber(input.cinematicDurationSec, base.cinematicDurationSec, 1.5, 12, 1),
    cinematicIntensity: clampNumber(input.cinematicIntensity, base.cinematicIntensity, 0, 100, 0),

    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : base.updatedAt,
    updatedBy: typeof input.updatedBy === 'string' ? input.updatedBy : base.updatedBy,
  };

  return { valid: errors.length === 0, errors, sanitized };
}

export function normalizeDigitalHeaderSettings(
  raw?: Partial<DigitalHeaderSettings> | null
): DigitalHeaderSettings {
  return validateAndSanitizeDigitalHeaderSettings(raw, DEFAULT_DIGITAL_HEADER_SETTINGS).sanitized;
}

export interface FormattedClockParts {
  hours: string;
  minutes: string;
  seconds: string;
  period: string; // 'AM' | 'PM' | ''
  fullText: string; // e.g. "12 : 28 : 45" or "12 : 28 : 45 PM"
}

export function formatLiveClockParts(
  now: Date,
  settings: Pick<
    DigitalHeaderSettings,
    'clockFormat' | 'clockShowSeconds' | 'timezoneMode' | 'companyTimezone'
  >
): FormattedClockParts {
  const timeZone =
    settings.timezoneMode === 'company_timezone' && isValidIanaTimezone(settings.companyTimezone)
      ? settings.companyTimezone
      : undefined;

  const is12h = settings.clockFormat === '12h';
  const formatter = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: is12h ? 'h12' : 'h23',
    ...(timeZone ? { timeZone } : {}),
  });

  const parts = formatter.formatToParts(now);
  const hours = (parts.find((p) => p.type === 'hour')?.value || '00').padStart(2, '0');
  const minutes = (parts.find((p) => p.type === 'minute')?.value || '00').padStart(2, '0');
  const seconds = (parts.find((p) => p.type === 'second')?.value || '00').padStart(2, '0');
  const rawPeriod = parts.find((p) => p.type === 'dayPeriod')?.value || '';
  const period = is12h ? rawPeriod.toUpperCase() : '';

  const core = settings.clockShowSeconds
    ? `${hours} : ${minutes} : ${seconds}`
    : `${hours} : ${minutes}`;

  return {
    hours,
    minutes,
    seconds,
    period,
    fullText: period ? `${core} ${period}` : core,
  };
}

export interface FormattedDateParts {
  weekday: string;
  dateText: string; // e.g. "07 / 12 / 2026"
  fullText: string; // e.g. "MON, 07 / 12 / 2026" or "07 / 12 / 2026"
}

const MONTH_SHORT_NAMES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

export function formatLiveDateParts(
  now: Date,
  settings: Pick<
    DigitalHeaderSettings,
    'dateFormat' | 'dateShowWeekday' | 'timezoneMode' | 'companyTimezone'
  >
): FormattedDateParts {
  const timeZone =
    settings.timezoneMode === 'company_timezone' && isValidIanaTimezone(settings.companyTimezone)
      ? settings.companyTimezone
      : undefined;

  const formatter = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  });

  const parts = formatter.formatToParts(now);
  const day = (parts.find((p) => p.type === 'day')?.value || '01').padStart(2, '0');
  const monthNum = (parts.find((p) => p.type === 'month')?.value || '01').padStart(2, '0');
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const weekday = (parts.find((p) => p.type === 'weekday')?.value || '').toUpperCase();

  let dateText: string;
  switch (settings.dateFormat) {
    case 'DD-MM-YYYY':
      dateText = `${day} - ${monthNum} - ${year}`;
      break;
    case 'YYYY-MM-DD':
      dateText = `${year} - ${monthNum} - ${day}`;
      break;
    case 'MMM DD, YYYY': {
      const mIdx = Math.max(0, Math.min(11, Number(monthNum) - 1));
      dateText = `${MONTH_SHORT_NAMES[mIdx]} ${day}, ${year}`;
      break;
    }
    case 'DD/MM/YYYY':
    default:
      dateText = `${day} / ${monthNum} / ${year}`;
      break;
  }

  return {
    weekday,
    dateText,
    fullText: settings.dateShowWeekday && weekday ? `${weekday}, ${dateText}` : dateText,
  };
}

export function resolveEffectiveTheme(
  settings: Pick<DigitalHeaderSettings, 'defaultTheme' | 'allowUserThemeSwitch'>,
  storedUserPreference: string | null | undefined
): WebsiteThemeMode {
  if (!settings.allowUserThemeSwitch) {
    return settings.defaultTheme === 'dark' ? 'dark' : 'light';
  }
  if (storedUserPreference === 'dark' || storedUserPreference === 'light') {
    return storedUserPreference;
  }
  return settings.defaultTheme === 'dark' ? 'dark' : 'light';
}

export function getVisibleOrderedHeaderElements(
  settings: Pick<
    DigitalHeaderSettings,
    'showEmail' | 'showThemeToggle' | 'showClock' | 'showDate' | 'elementOrder'
  >
): DigitalHeaderElementKey[] {
  const order = normalizeElementOrder(settings.elementOrder);
  return order.filter((key) => {
    if (key === 'email') return settings.showEmail;
    if (key === 'themeToggle') return settings.showThemeToggle;
    if (key === 'clock') return settings.showClock;
    if (key === 'date') return settings.showDate;
    return false;
  });
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return `rgba(34, 255, 136, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return `rgba(34, 255, 136, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}
