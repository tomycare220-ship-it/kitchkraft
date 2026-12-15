import React, { useMemo } from 'react';
import { HeadingAnimationPageKey, LogoAnimationSettings } from '../../types';
import { useHeadingAnimationSettings } from '../../contexts/HeadingAnimationContext';
import { resolveLogoAnimationForSection } from '../../utils/headingAnimation';
import { Logo } from '../brand/Logo';
import { useViewportRepeatCycle } from './CinematicPageHeader';

interface CinematicLogo3DProps {
  pageKey: HeadingAnimationPageKey;
  sectionKey?: string;
  size?: 'sm' | 'md' | 'header' | 'lg' | 'xl';
  variant?: 'full' | 'icon' | 'white';
  className?: string;
  overrideLogoConfig?: LogoAnimationSettings;
  animationKey?: string | number;
  'data-testid'?: string;
}

/**
 * Wraps the exact original KitchKraft <Logo /> with GPU-friendly 3D rotation / tilt,
 * subtle metallic reflection, and soft KitchKraft navy/emerald glow.
 * Pauses cleanly off-screen, repeats after the configured 8–10s interval, and never alters
 * the logo artwork, colours, text, or proportions.
 */
export const CinematicLogo3D: React.FC<CinematicLogo3DProps> = ({
  pageKey,
  sectionKey,
  size = 'lg',
  variant = 'full',
  className = '',
  overrideLogoConfig,
  animationKey,
  'data-testid': testId,
}) => {
  const globalSettings = useHeadingAnimationSettings();
  const resolved = useMemo(() => {
    if (overrideLogoConfig) {
      return {
        ...overrideLogoConfig,
        pauseOffscreen: true,
        highlightColor: globalSettings.highlightColor || '#07834B',
      };
    }
    return resolveLogoAnimationForSection(globalSettings, pageKey, sectionKey);
  }, [overrideLogoConfig, globalSettings, pageKey, sectionKey]);

  const { ref, isVisible, hasEntered, cycle, reducedMotion } = useViewportRepeatCycle({
    enabled: resolved.enabled,
    repeatingEnabled: true,
    pauseOffscreen: resolved.pauseOffscreen,
    durationMs: resolved.durationMs,
    repeatIntervalMs: resolved.repeatIntervalMs,
    staggerDelayMs: 120,
    resetKey: `${pageKey}-${sectionKey || 'logo'}-${resolved.style}-${animationKey ?? 's'}`,
  });

  if (!resolved.enabled || reducedMotion) {
    return (
      <div
        ref={ref as any}
        className={`inline-flex items-center justify-center ${className}`}
        data-testid={testId}
        data-logo-anim="disabled"
      >
        <Logo size={size} variant={variant} />
      </div>
    );
  }

  const perspectivePx = Math.round(1150 - Math.min(450, (resolved.depthIntensity ?? 60) * 3.5));
  const tiltDeg = Math.round(6 + ((resolved.depthIntensity ?? 60) / 100) * 16);
  const glowPx = Math.round(6 + ((resolved.glowIntensity ?? 45) / 100) * 16);
  const glowAlpha = Number((0.12 + ((resolved.glowIntensity ?? 45) / 100) * 0.34).toFixed(2));

  const cssVars = {
    '--kk-logo-perspective': `${perspectivePx}px`,
    '--kk-logo-dur': `${resolved.durationMs}ms`,
    '--kk-logo-tilt': `${tiltDeg}deg`,
    '--kk-logo-glow-px': `${glowPx}px`,
    '--kk-logo-glow-alpha': String(glowAlpha),
  } as React.CSSProperties;

  return (
    <div
      ref={ref as any}
      className={`kk-cin-logo-stage ${className}`}
      style={cssVars}
      data-testid={testId}
      data-logo-anim={resolved.style}
      data-cinematic-section={sectionKey || `${pageKey}.logo`}
      data-cinematic-cycle={String(cycle)}
      data-cinematic-visible={isVisible ? 'true' : 'false'}
    >
      <div
        key={hasEntered ? `${resolved.style}-${animationKey ?? 's'}-c${cycle}` : 'logo-idle'}
        className={`kk-cin-logo-actor kk-cin-logo-style-${resolved.style}`}
      >
        <Logo size={size} variant={variant} />
      </div>
    </div>
  );
};
