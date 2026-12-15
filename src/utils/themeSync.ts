import { DigitalHeaderSettings } from '../types';

export type ThemeMode = 'light' | 'dark';

export interface ThemeSnapshotCache {
  mode: ThemeMode;
  defaultTheme: ThemeMode;
  allowUserThemeSwitch: boolean;
  darkVars: {
    bg: string;
    surface: string;
    text: string;
    border: string;
    accent: string;
  };
}

export function parseThemeAttribute(raw: string | null | undefined): ThemeMode | null {
  if (raw === 'dark' || raw === 'light') return raw;
  return null;
}

/**
 * Resolves the initial theme mode for ThemeProvider before first render.
 * Checks the DOM `data-theme` attribute on `<html>` first so React hydrates
 * with the exact theme already painted by the inline pre-paint script,
 * preventing any initial light-to-dark flicker.
 */
export function resolveInitialThemeMode(params: {
  htmlDataTheme: ThemeMode | null;
  htmlHasDarkClass?: boolean;
  savedUserPref: ThemeMode | null;
  snapshot: ThemeSnapshotCache | null;
  normalized: DigitalHeaderSettings;
  hasServerSettings: boolean;
}): ThemeMode {
  const {
    htmlDataTheme,
    htmlHasDarkClass = false,
    savedUserPref,
    snapshot,
    normalized,
    hasServerSettings,
  } = params;

  // 1. Honor explicit `data-theme` already applied on <html> before React mounted
  if (htmlDataTheme && !hasServerSettings) {
    return htmlDataTheme;
  }

  // 2. If server settings have already arrived and lock theme switching, enforce default
  if (hasServerSettings && !normalized.allowUserThemeSwitch) {
    return normalized.defaultTheme;
  }

  // 3. Before server settings arrive, honor locked snapshot if present
  if (!hasServerSettings && snapshot && snapshot.allowUserThemeSwitch === false) {
    return snapshot.defaultTheme === 'dark' ? 'dark' : 'light';
  }

  // 4. Honor saved explicit user preference
  if (savedUserPref) {
    return savedUserPref;
  }

  // 5. Honor DOM `data-theme` attribute if present
  if (htmlDataTheme) {
    return htmlDataTheme;
  }

  // 6. Honor cached snapshot mode or dark class
  if (snapshot && (snapshot.mode === 'dark' || snapshot.mode === 'light')) {
    return snapshot.mode;
  }
  if (htmlHasDarkClass) {
    return 'dark';
  }

  return normalized.defaultTheme;
}

/**
 * Resolves the synchronized theme mode inside ThemeProvider's effect.
 * Checks `htmlDataTheme` BEFORE setting state so an unhydrated default ('light')
 * never briefly overwrites an already-painted `data-theme="dark"` on `<html>`.
 */
export function resolveSyncedThemeMode(params: {
  htmlDataTheme: ThemeMode | null;
  userPref: ThemeMode | null;
  normalized: DigitalHeaderSettings;
  hasServerSettings: boolean;
}): ThemeMode {
  const { htmlDataTheme, userPref, normalized, hasServerSettings } = params;

  // Before server settings arrive, check <html data-theme> before falling back to defaults
  if (!hasServerSettings) {
    if (userPref) {
      return userPref;
    }
    if (htmlDataTheme) {
      return htmlDataTheme;
    }
    return normalized.defaultTheme;
  }

  // Once server settings have hydrated, enforce Super Admin policy
  if (!normalized.allowUserThemeSwitch) {
    return normalized.defaultTheme;
  }

  if (userPref) {
    return userPref;
  }

  return normalized.defaultTheme;
}
