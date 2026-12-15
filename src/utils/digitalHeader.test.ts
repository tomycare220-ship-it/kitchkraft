import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIGITAL_HEADER_SETTINGS,
  formatLiveClockParts,
  formatLiveDateParts,
  getVisibleOrderedHeaderElements,
  hexToRgba,
  normalizeDigitalHeaderSettings,
  normalizeElementOrder,
  resolveEffectiveTheme,
  validateAndSanitizeDigitalHeaderSettings,
} from './digitalHeader';

test('formatLiveClockParts formats 24h time with seconds in company timezone (Asia/Kolkata)', () => {
  // 2026-12-07T06:58:45Z === 12:28:45 IST (UTC+5:30)
  const sample = new Date('2026-12-07T06:58:45.000Z');
  const res = formatLiveClockParts(sample, {
    clockFormat: '24h',
    clockShowSeconds: true,
    timezoneMode: 'company_timezone',
    companyTimezone: 'Asia/Kolkata',
  });
  assert.equal(res.hours, '12');
  assert.equal(res.minutes, '28');
  assert.equal(res.seconds, '45');
  assert.equal(res.period, '');
  assert.equal(res.fullText, '12 : 28 : 45');
});

test('formatLiveClockParts supports 12-hour format and hiding seconds', () => {
  // 2026-12-07T15:05:09Z === 20:35:09 IST === 08:35 PM IST
  const sample = new Date('2026-12-07T15:05:09.000Z');
  const withSeconds = formatLiveClockParts(sample, {
    clockFormat: '12h',
    clockShowSeconds: true,
    timezoneMode: 'company_timezone',
    companyTimezone: 'Asia/Kolkata',
  });
  assert.equal(withSeconds.hours, '08');
  assert.equal(withSeconds.minutes, '35');
  assert.equal(withSeconds.seconds, '09');
  assert.equal(withSeconds.period, 'PM');
  assert.equal(withSeconds.fullText, '08 : 35 : 09 PM');

  const withoutSeconds = formatLiveClockParts(sample, {
    clockFormat: '12h',
    clockShowSeconds: false,
    timezoneMode: 'company_timezone',
    companyTimezone: 'Asia/Kolkata',
  });
  assert.equal(withoutSeconds.fullText, '08 : 35 PM');
});

test('formatLiveDateParts formats DD / MM / YYYY and optional weekday accurately across timezones', () => {
  // 2026-12-07T20:00:00Z is Monday 07/12/2026 in UTC, and Tuesday 08/12/2026 01:30 in IST
  const sample = new Date('2026-12-07T20:00:00.000Z');
  const utcDate = formatLiveDateParts(sample, {
    dateFormat: 'DD/MM/YYYY',
    dateShowWeekday: false,
    timezoneMode: 'company_timezone',
    companyTimezone: 'UTC',
  });
  assert.equal(utcDate.dateText, '07 / 12 / 2026');
  assert.equal(utcDate.fullText, '07 / 12 / 2026');

  const istDateWithDay = formatLiveDateParts(sample, {
    dateFormat: 'DD/MM/YYYY',
    dateShowWeekday: true,
    timezoneMode: 'company_timezone',
    companyTimezone: 'Asia/Kolkata',
  });
  assert.equal(istDateWithDay.dateText, '08 / 12 / 2026');
  assert.equal(istDateWithDay.weekday, 'TUE');
  assert.equal(istDateWithDay.fullText, 'TUE, 08 / 12 / 2026');

  const mmmFormat = formatLiveDateParts(sample, {
    dateFormat: 'MMM DD, YYYY',
    dateShowWeekday: false,
    timezoneMode: 'company_timezone',
    companyTimezone: 'UTC',
  });
  assert.equal(mmmFormat.fullText, 'DEC 07, 2026');
});

test('resolveEffectiveTheme respects user preference when enabled, and enforces admin default when disabled', () => {
  assert.equal(
    resolveEffectiveTheme({ defaultTheme: 'light', allowUserThemeSwitch: true }, 'dark'),
    'dark'
  );
  assert.equal(
    resolveEffectiveTheme({ defaultTheme: 'dark', allowUserThemeSwitch: true }, null),
    'dark'
  );
  assert.equal(
    resolveEffectiveTheme({ defaultTheme: 'light', allowUserThemeSwitch: false }, 'dark'),
    'light'
  );
  assert.equal(
    resolveEffectiveTheme({ defaultTheme: 'dark', allowUserThemeSwitch: false }, 'light'),
    'dark'
  );
});

test('normalizeElementOrder deduplicates and preserves all 4 header element keys', () => {
  assert.deepEqual(normalizeElementOrder(['clock', 'date', 'clock']), [
    'clock',
    'date',
    'email',
    'themeToggle',
  ]);
  assert.deepEqual(normalizeElementOrder(undefined), ['email', 'themeToggle', 'clock', 'date']);
});

test('getVisibleOrderedHeaderElements filters hidden elements while keeping custom order', () => {
  const visible = getVisibleOrderedHeaderElements({
    showEmail: true,
    showThemeToggle: false,
    showClock: true,
    showDate: true,
    elementOrder: ['date', 'themeToggle', 'clock', 'email'],
  });
  assert.deepEqual(visible, ['date', 'clock', 'email']);
});

test('validateAndSanitizeDigitalHeaderSettings catches invalid hex colors and invalid timezone', () => {
  const bad = validateAndSanitizeDigitalHeaderSettings({
    clockColor: 'not-a-color',
    companyTimezone: 'Invalid/Nowhere',
    clockFontSizePx: 99,
    clockGlowIntensity: 150,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('Clock color')));
  assert.ok(bad.errors.some((e) => e.includes('Company timezone')));
  // Sanitized values remain safely clamped to bounds
  assert.equal(bad.sanitized.clockFontSizePx, 20);
  assert.equal(bad.sanitized.clockGlowIntensity, 100);
  assert.equal(bad.sanitized.companyTimezone, DEFAULT_DIGITAL_HEADER_SETTINGS.companyTimezone);
});

test('normalizeDigitalHeaderSettings merges partial settings cleanly and hexToRgba converts properly', () => {
  const merged = normalizeDigitalHeaderSettings({
    clockFormat: '12h',
    dateShowWeekday: true,
    defaultTheme: 'dark',
  });
  assert.equal(merged.clockFormat, '12h');
  assert.equal(merged.dateShowWeekday, true);
  assert.equal(merged.defaultTheme, 'dark');
  assert.equal(merged.showClock, true);
  assert.equal(hexToRgba('#22ff88', 0.5), 'rgba(34, 255, 136, 0.5)');
  assert.equal(hexToRgba('#0f8', 0.4), 'rgba(0, 255, 136, 0.4)');
});
