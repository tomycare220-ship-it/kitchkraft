import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { DigitalHeaderSettings } from '../types';
import { DEFAULT_DIGITAL_HEADER_SETTINGS, normalizeDigitalHeaderSettings } from '../utils/digitalHeader';
import {
  ThemeMode,
  ThemeSnapshotCache,
  parseThemeAttribute,
  resolveInitialThemeMode,
  resolveSyncedThemeMode,
} from '../utils/themeSync';

export type { ThemeMode };

export const THEME_STORAGE_KEY = 'kitchkraft_theme_mode';
export const THEME_SNAPSHOT_STORAGE_KEY = 'kitchkraft_theme_snapshot_v1';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  canUserToggle: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  headerSettings: DigitalHeaderSettings;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  isDark: false,
  canUserToggle: true,
  setTheme: () => {},
  toggleTheme: () => {},
  headerSettings: DEFAULT_DIGITAL_HEADER_SETTINGS,
});

function readHtmlDataTheme(): ThemeMode | null {
  if (typeof document === 'undefined') return null;
  return parseThemeAttribute(document.documentElement.getAttribute('data-theme'));
}

function readStoredThemePreference(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    // ignore storage errors
  }
  return null;
}

function readStoredThemeSnapshot(): ThemeSnapshotCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(THEME_SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.mode === 'dark' || parsed.mode === 'light')) {
      return parsed as ThemeSnapshotCache;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export const ThemeProvider: React.FC<{
  settings?: Partial<DigitalHeaderSettings> | null;
  children: React.ReactNode;
}> = ({ settings, children }) => {
  const hasServerSettings = Boolean(
    settings && typeof settings === 'object' && Object.keys(settings).length > 0
  );
  const normalized = useMemo(() => normalizeDigitalHeaderSettings(settings), [settings]);

  const [userPref, setUserPref] = useState<ThemeMode | null>(() => readStoredThemePreference());
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const htmlDataTheme = readHtmlDataTheme();
    const htmlHasDarkClass =
      typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    return resolveInitialThemeMode({
      htmlDataTheme,
      htmlHasDarkClass,
      savedUserPref: readStoredThemePreference(),
      snapshot: readStoredThemeSnapshot(),
      normalized,
      hasServerSettings,
    });
  });

  const canUserToggle = normalized.allowUserThemeSwitch;

  // Synchronize effective theme whenever Super Admin settings or user preference change.
  // Always inspects <html data-theme> before setting state so initial load never flickers to light.
  useEffect(() => {
    const htmlDataTheme = readHtmlDataTheme();
    const nextTheme = resolveSyncedThemeMode({
      htmlDataTheme,
      userPref,
      normalized,
      hasServerSettings,
    });
    setThemeState((prev) => (prev === nextTheme ? prev : nextTheme));
  }, [hasServerSettings, normalized, normalized.allowUserThemeSwitch, normalized.defaultTheme, userPref]);

  // Synchronously apply dark class, data-theme, colorScheme, and Super Admin CSS variables before paint
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const effectiveMode: ThemeMode = theme;

    root.classList.toggle('dark', effectiveMode === 'dark');
    root.setAttribute('data-theme', effectiveMode);
    root.style.colorScheme = effectiveMode;

    root.style.setProperty('--kk-dark-bg', normalized.darkBackgroundColor);
    root.style.setProperty('--kk-dark-surface', normalized.darkSurfaceColor);
    root.style.setProperty('--kk-dark-text', normalized.darkTextColor);
    root.style.setProperty('--kk-dark-border', normalized.darkBorderColor);
    root.style.setProperty('--kk-dark-accent', normalized.darkAccentColor);
    root.style.setProperty('--kk-theme-transition', `${normalized.themeTransitionMs}ms`);

    // Cache synchronized snapshot so the inline pre-paint script in index.html paints identically on next load.
    // Before server settings hydrate, preserve cached Super Admin policy fields to avoid clobbering defaultTheme.
    try {
      const existingSnapshot = readStoredThemeSnapshot();
      const snapshot: ThemeSnapshotCache = {
        mode: effectiveMode,
        defaultTheme: hasServerSettings
          ? normalized.defaultTheme
          : existingSnapshot?.defaultTheme ?? normalized.defaultTheme,
        allowUserThemeSwitch: hasServerSettings
          ? normalized.allowUserThemeSwitch
          : existingSnapshot?.allowUserThemeSwitch ?? normalized.allowUserThemeSwitch,
        darkVars: {
          bg: normalized.darkBackgroundColor,
          surface: normalized.darkSurfaceColor,
          text: normalized.darkTextColor,
          border: normalized.darkBorderColor,
          accent: normalized.darkAccentColor,
        },
      };
      window.localStorage.setItem(THEME_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage errors
    }
  }, [theme, normalized, hasServerSettings]);

  // Re-enable smooth theme transitions cleanly after initial paint completes
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        document.documentElement.classList.remove('kk-no-theme-transition');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, []);

  // Sync theme across browser tabs if changed in another tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === THEME_STORAGE_KEY) {
        if (ev.newValue === 'dark' || ev.newValue === 'light') {
          setUserPref(ev.newValue);
          if (canUserToggle) {
            setThemeState(ev.newValue);
          }
        } else if (ev.newValue === null) {
          setUserPref(null);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [canUserToggle]);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      if (!canUserToggle) return;
      setUserPref(next);
      setThemeState(next);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
    },
    [canUserToggle]
  );

  const toggleTheme = useCallback(() => {
    if (!canUserToggle) return;
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [canUserToggle, setTheme, theme]);

  const effectiveIsDark = theme === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: effectiveIsDark ? 'dark' : 'light',
      isDark: effectiveIsDark,
      canUserToggle,
      setTheme,
      toggleTheme,
      headerSettings: normalized,
    }),
    [effectiveIsDark, canUserToggle, setTheme, toggleTheme, normalized]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
