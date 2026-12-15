import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DIGITAL_HEADER_SETTINGS } from './digitalHeader';
import {
  parseThemeAttribute,
  resolveInitialThemeMode,
  resolveSyncedThemeMode,
} from './themeSync';

test('parseThemeAttribute recognizes valid data-theme values only', () => {
  assert.equal(parseThemeAttribute('dark'), 'dark');
  assert.equal(parseThemeAttribute('light'), 'light');
  assert.equal(parseThemeAttribute(null), null);
  assert.equal(parseThemeAttribute('auto'), null);
});

test('resolveInitialThemeMode honors <html data-theme="dark"> before server settings hydrate (no light flash)', () => {
  const mode = resolveInitialThemeMode({
    htmlDataTheme: 'dark',
    savedUserPref: null,
    snapshot: null,
    normalized: { ...DEFAULT_DIGITAL_HEADER_SETTINGS, defaultTheme: 'light' },
    hasServerSettings: false,
  });
  assert.equal(mode, 'dark');
});

test('resolveSyncedThemeMode checks <html data-theme> before falling back to unhydrated light default', () => {
  // Simulates initial mount where inline script set <html data-theme="dark">
  // while /api/settings has not returned yet (hasServerSettings = false)
  const mode = resolveSyncedThemeMode({
    htmlDataTheme: 'dark',
    userPref: null,
    normalized: { ...DEFAULT_DIGITAL_HEADER_SETTINGS, defaultTheme: 'light' },
    hasServerSettings: false,
  });
  assert.equal(mode, 'dark');
});

test('resolveSyncedThemeMode enforces Super Admin locked theme once server settings hydrate', () => {
  const lockedLight = resolveSyncedThemeMode({
    htmlDataTheme: 'dark',
    userPref: 'dark',
    normalized: {
      ...DEFAULT_DIGITAL_HEADER_SETTINGS,
      allowUserThemeSwitch: false,
      defaultTheme: 'light',
    },
    hasServerSettings: true,
  });
  assert.equal(lockedLight, 'light');

  const userDarkAllowed = resolveSyncedThemeMode({
    htmlDataTheme: 'light',
    userPref: 'dark',
    normalized: {
      ...DEFAULT_DIGITAL_HEADER_SETTINGS,
      allowUserThemeSwitch: true,
      defaultTheme: 'light',
    },
    hasServerSettings: true,
  });
  assert.equal(userDarkAllowed, 'dark');
});
