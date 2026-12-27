import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { DigitalHeaderElementKey, DigitalHeaderSettings, WebsiteThemeMode } from '../../types';
import { useTheme } from '../../contexts/ThemeContext';
import { toMailtoHref } from '../../utils/companyProfile';
import {
  formatLiveClockParts,
  formatLiveDateParts,
  getVisibleOrderedHeaderElements,
  hexToRgba,
  normalizeDigitalHeaderSettings,
} from '../../utils/digitalHeader';

interface DigitalHeaderBarProps {
  email: string;
  gstin: string;
  announcementText?: string;
  /** Optional override for Super Admin "Preview Before Publish" stage */
  overrideSettings?: DigitalHeaderSettings;
  overrideTheme?: WebsiteThemeMode;
  onOverrideToggleTheme?: () => void;
  isPreview?: boolean;
  /**
   * When true, renders the strip without its own outer dark bar wrapper, so it can be
   * embedded inside the footer's compact information strip (which supplies the surface).
   */
  embedded?: boolean;
}

export const DigitalHeaderBar: React.FC<DigitalHeaderBarProps> = ({
  email,
  gstin,
  announcementText,
  overrideSettings,
  overrideTheme,
  onOverrideToggleTheme,
  isPreview = false,
  embedded = false,
}) => {
  const ctx = useTheme();
  const cfg = useMemo(
    () => normalizeDigitalHeaderSettings(overrideSettings || ctx.headerSettings),
    [overrideSettings, ctx.headerSettings]
  );

  const activeTheme: WebsiteThemeMode = overrideTheme ?? ctx.theme;
  const isDark = activeTheme === 'dark';
  const canToggle = overrideSettings ? cfg.allowUserThemeSwitch : ctx.canUserToggle;
  const handleToggleTheme = onOverrideToggleTheme || ctx.toggleTheme;

  // Dynamic live clock & date ticker (updates every 1 second; never hardcoded)
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const clockParts = useMemo(
    () =>
      formatLiveClockParts(now, {
        clockFormat: cfg.clockFormat,
        clockShowSeconds: cfg.clockShowSeconds,
        timezoneMode: cfg.timezoneMode,
        companyTimezone: cfg.companyTimezone,
      }),
    [now, cfg.clockFormat, cfg.clockShowSeconds, cfg.timezoneMode, cfg.companyTimezone]
  );

  const dateParts = useMemo(
    () =>
      formatLiveDateParts(now, {
        dateFormat: cfg.dateFormat,
        dateShowWeekday: cfg.dateShowWeekday,
        timezoneMode: cfg.timezoneMode,
        companyTimezone: cfg.companyTimezone,
      }),
    [now, cfg.dateFormat, cfg.dateShowWeekday, cfg.timezoneMode, cfg.companyTimezone]
  );

  const orderedElements = useMemo(
    () => getVisibleOrderedHeaderElements(cfg),
    [cfg]
  );

  const gapClass =
    cfg.spacing === 'compact'
      ? 'gap-1.5 sm:gap-2'
      : cfg.spacing === 'relaxed'
      ? 'gap-3 sm:gap-4'
      : 'gap-2 sm:gap-3';

  const alignClass =
    cfg.alignment === 'center'
      ? 'justify-center'
      : cfg.alignment === 'space-between'
      ? 'justify-between flex-1'
      : 'justify-center md:justify-end';

  const intensityScale = Math.max(0, Math.min(1, cfg.cinematicIntensity / 100));

  const buildLedStyle = (
    hexColor: string,
    glowPct: number,
    fontSizePx: number,
    pulseSpeedSec: number
  ): React.CSSProperties => {
    const glowFactor = cfg.enableNeonGlow
      ? (Math.max(0, Math.min(100, glowPct)) / 100) * (0.45 + 0.55 * intensityScale)
      : 0;
    const r1 = Math.round(4 + glowFactor * 6);
    const r2 = Math.round(8 + glowFactor * 14);
    const textShadow = cfg.enableNeonGlow
      ? `0 1px 0 rgba(0, 18, 9, 0.92), 0 0 ${r1}px ${hexToRgba(hexColor, 0.35 + glowFactor * 0.45)}, 0 0 ${r2}px ${hexToRgba(hexColor, 0.16 + glowFactor * 0.32)}`
      : '0 1px 0 rgba(0, 18, 9, 0.85)';

    return {
      ['--kk-led-color' as any]: hexColor,
      ['--kk-led-rim' as any]: hexToRgba(hexColor, 0.18 + glowFactor * 0.25),
      ['--kk-led-glow-soft' as any]: hexToRgba(hexColor, 0.08 + glowFactor * 0.22),
      ['--kk-led-sweep-tint' as any]: hexToRgba(hexColor, 0.14 + intensityScale * 0.18),
      ['--kk-led-panel-glow' as any]: `${Math.round(4 + glowFactor * 12)}px`,
      ['--kk-led-text-shadow' as any]: textShadow,
      ['--kk-led-pulse-dur' as any]: `${pulseSpeedSec}s`,
      ['--kk-cin-sweep-dur' as any]: `${cfg.cinematicDurationSec}s`,
      borderColor: hexToRgba(hexColor, cfg.enableNeonGlow ? 0.26 + glowFactor * 0.3 : 0.22),
      fontSize: `${fontSizePx}px`,
    };
  };

  const clockStyle = useMemo(
    () =>
      buildLedStyle(
        cfg.clockColor,
        cfg.clockGlowIntensity,
        cfg.clockFontSizePx,
        cfg.clockAnimationSpeedSec
      ),
    [
      cfg.clockColor,
      cfg.clockGlowIntensity,
      cfg.clockFontSizePx,
      cfg.clockAnimationSpeedSec,
      cfg.enableNeonGlow,
      cfg.cinematicDurationSec,
      cfg.cinematicIntensity,
    ]
  );

  const dateStyle = useMemo(
    () =>
      buildLedStyle(
        cfg.dateColor,
        cfg.dateGlowIntensity,
        cfg.dateFontSizePx,
        cfg.dateAnimationSpeedSec
      ),
    [
      cfg.dateColor,
      cfg.dateGlowIntensity,
      cfg.dateFontSizePx,
      cfg.dateAnimationSpeedSec,
      cfg.enableNeonGlow,
      cfg.cinematicDurationSec,
      cfg.cinematicIntensity,
    ]
  );

  const ledPanelClasses = [
    'kk-digital-led-panel',
    cfg.enable3DEffect ? 'kk-led-3d' : '',
    cfg.enableMetallicSweep ? 'kk-led-sweep' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const ledDigitClasses = [
    'kk-digital-led-digits',
    cfg.enableSoftPulse ? 'kk-led-pulse' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const renderElement = (key: DigitalHeaderElementKey) => {
    switch (key) {
      case 'email':
        return (
          <a
            key="email"
            href={isPreview ? undefined : toMailtoHref(email)}
            onClick={isPreview ? (e) => e.preventDefault() : undefined}
            data-testid={isPreview ? 'preview-top-header-email' : 'top-header-email'}
            className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-200 hover:text-white transition-colors shrink-0 max-w-full"
          >
            <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className={`font-medium tracking-tight ${embedded ? 'min-w-0 break-all' : ''}`}>{email}</span>
          </a>
        );

      case 'themeToggle':
        if (!canToggle) return null;
        return (
          <button
            key="themeToggle"
            type="button"
            onClick={handleToggleTheme}
            data-testid={isPreview ? 'preview-theme-toggle-btn' : 'top-header-theme-toggle'}
            data-theme-active={activeTheme}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-pressed={isDark}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="kk-theme-toggle-3d shrink-0 max-w-full"
          >
            <span className="kk-theme-toggle-icon" aria-hidden="true">
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-emerald-300" />
              )}
            </span>
            <span className="hidden sm:inline">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        );

      case 'clock':
        return (
          <div
            key="clock"
            data-testid={isPreview ? 'preview-digital-clock' : 'top-header-digital-clock'}
            className={ledPanelClasses}
            style={clockStyle}
            aria-label={`Current time ${clockParts.fullText}`}
            title={
              cfg.timezoneMode === 'company_timezone'
                ? `Live Time (${cfg.companyTimezone})`
                : 'Live Local Time'
            }
          >
            <Clock
              className="w-3 h-3 shrink-0 opacity-85"
              style={{ color: cfg.clockColor }}
              aria-hidden="true"
            />
            <span className={ledDigitClasses} style={{ fontSize: `${cfg.clockFontSizePx}px` }}>
              <span>{clockParts.hours}</span>
              <span
                className={`kk-digital-colon ${cfg.clockBlinkingColon ? 'kk-colon-blink' : ''}`}
                aria-hidden="true"
              >
                :
              </span>
              <span>{clockParts.minutes}</span>
              {cfg.clockShowSeconds && (
                <>
                  <span
                    className={`kk-digital-colon ${cfg.clockBlinkingColon ? 'kk-colon-blink' : ''}`}
                    aria-hidden="true"
                  >
                    :
                  </span>
                  <span>{clockParts.seconds}</span>
                </>
              )}
              {clockParts.period && (
                <span className="ml-1 text-[0.78em] tracking-wider opacity-90">
                  {clockParts.period}
                </span>
              )}
            </span>
          </div>
        );

      case 'date':
        return (
          <div
            key="date"
            data-testid={isPreview ? 'preview-digital-date' : 'top-header-digital-date'}
            className={ledPanelClasses}
            style={dateStyle}
            aria-label={`Current date ${dateParts.fullText}`}
            title={
              cfg.timezoneMode === 'company_timezone'
                ? `Live Date (${cfg.companyTimezone})`
                : 'Live Local Date'
            }
          >
            <Calendar
              className="w-3 h-3 shrink-0 opacity-85"
              style={{ color: cfg.dateColor }}
              aria-hidden="true"
            />
            <span className={ledDigitClasses} style={{ fontSize: `${cfg.dateFontSizePx}px` }}>
              {dateParts.fullText}
            </span>
          </div>
        );

      default:
        return null;
    }
  };

  const stripBody = (
      <div
        className={
          embedded
            ? 'w-full flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 lg:gap-3'
            : 'max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 lg:gap-4'
        }
      >
        {/* Left: Official Manufacturer Info & GSTIN (Desktop & wide tablet) */}
        <div className="hidden xl:flex items-center gap-2.5 min-w-0 shrink">
          <span className="flex items-center gap-1.5 font-medium text-slate-200 truncate">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">
              {announcementText ||
                'Direct Commercial Kitchen Equipment Manufacturer | AISI 304 Food Grade'}
            </span>
          </span>
          <span className="text-slate-600 shrink-0">|</span>
          <span className="text-slate-300 whitespace-nowrap shrink-0">
            GSTIN: <strong className="text-white font-mono">{gstin}</strong>
          </span>
        </div>

        {/* Right (or Responsive Centered Row on Tablet/Mobile): Email + Dark Theme Toggle + Live Digital Clock + Live Digital Date */}
        <div
          className={`flex flex-wrap lg:flex-nowrap items-center ${
            embedded ? 'justify-center md:justify-start' : alignClass
          } ${gapClass} ${embedded ? 'min-w-0 max-w-full' : 'shrink-0'}`}
        >
          {orderedElements.map((key, idx) => {
            const node = renderElement(key);
            if (!node) return null;
            return (
              <React.Fragment key={key}>
                {idx > 0 && key !== 'clock' && key !== 'date' && (
                  <span className="hidden sm:inline text-slate-700 select-none" aria-hidden="true">
                    |
                  </span>
                )}
                {node}
              </React.Fragment>
            );
          })}
        </div>
      </div>
  );

  if (embedded) {
    return (
      <div
        data-testid={isPreview ? 'preview-top-header-bar' : 'top-header-bar'}
        className="w-full text-slate-300 text-xs"
      >
        {stripBody}
      </div>
    );
  }

  return (
    <div
      data-testid={isPreview ? 'preview-top-header-bar' : 'top-header-bar'}
      className="bg-[#091220] text-slate-300 text-xs py-1 px-3 sm:px-4 border-b border-slate-800/90"
    >
      {stripBody}
    </div>
  );
};
