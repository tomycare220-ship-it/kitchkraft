import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HeadingAnimationPageKey } from '../../types';
import { useHeadingAnimationSettings } from '../../contexts/HeadingAnimationContext';
import {
  CanonicalHeadingEffect,
  ResolvedHeadingAnimationConfig,
  computeCharDelayMs,
  resolveHeadingAnimationForSection,
  tokenizeHeadingWords,
  tokenizeSubtitleWords,
} from '../../utils/headingAnimation';

export interface CinematicHeadingSegment {
  text: string;
  className?: string;
}

export interface CinematicHeadingProps {
  pageKey: HeadingAnimationPageKey;
  /** Optional section key from CINEMATIC_SECTION_REGISTRY for independent section-level style & admin control */
  sectionKey?: string;
  /** Optional fallback effect if section isn't overridden in admin */
  fallbackEffect?: CanonicalHeadingEffect;
  /** Plain text heading OR structured segments to preserve inline color/weight spans */
  text?: string;
  segments?: CinematicHeadingSegment[];
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'div' | 'span';
  /** Surface tone behind text so metallic sweep & glow stay subtle and high-contrast */
  tone?: 'dark' | 'light';
  className?: string;
  /** Stagger index (0, 1, 2...) so multiple headings in a section animate sequentially rather than simultaneously */
  staggerIndex?: number;
  /** Override whether automatic repeating cycle runs while visible (defaults to global setting) */
  repeat?: boolean;
  /** Optional stable key to replay only on genuine route/category transitions */
  animationKey?: string | number;
  /** Optional live preview override used by Super Admin settings preview */
  overrideConfig?: ResolvedHeadingAnimationConfig;
  'data-testid'?: string;
}

export interface CinematicSubtitleProps {
  pageKey: HeadingAnimationPageKey;
  sectionKey?: string;
  text: string;
  as?: 'p' | 'div';
  tone?: 'dark' | 'light';
  className?: string;
  staggerIndex?: number;
  animationKey?: string | number;
  overrideConfig?: ResolvedHeadingAnimationConfig;
  'data-testid'?: string;
}

function buildSheenColor(hex: string, tone: 'dark' | 'light', sweepIntensity: number): string {
  const factor = Math.max(0.15, Math.min(1, sweepIntensity / 100));
  const clean = (hex || '#07834B').replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return tone === 'dark'
        ? `rgba(${Math.min(255, r + 95)}, ${Math.min(255, g + 95)}, ${Math.min(255, b + 95)}, ${(0.38 * factor).toFixed(2)})`
        : `rgba(${r}, ${g}, ${b}, ${(0.26 * factor).toFixed(2)})`;
    }
  }
  return tone === 'dark'
    ? `rgba(255, 255, 255, ${(0.34 * factor).toFixed(2)})`
    : `rgba(7, 131, 75, ${(0.22 * factor).toFixed(2)})`;
}

function buildGlowColor(hex: string, tone: 'dark' | 'light', glowIntensity: number): string {
  const factor = Math.max(0, Math.min(1, glowIntensity / 100));
  const clean = (hex || '#07834B').replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${((tone === 'dark' ? 0.45 : 0.28) * factor).toFixed(2)})`;
    }
  }
  return tone === 'dark'
    ? `rgba(7, 131, 75, ${(0.42 * factor).toFixed(2)})`
    : `rgba(11, 45, 92, ${(0.25 * factor).toFixed(2)})`;
}

/**
 * Viewport visibility + automatic repeating animation cycle hook.
 * - Starts smoothly when the section enters the viewport (never restarts on tiny scroll jitters).
 * - Pauses automatically when scrolled off-screen or when browser tab is hidden.
 * - Repeats cleanly after (durationMs + repeatIntervalMs) while visible.
 * - Respects prefers-reduced-motion: reduce.
 */
export function useViewportRepeatCycle(options: {
  enabled: boolean;
  repeatingEnabled: boolean;
  pauseOffscreen: boolean;
  durationMs: number;
  repeatIntervalMs: number;
  staggerDelayMs: number;
  resetKey?: string | number;
}) {
  const {
    enabled,
    repeatingEnabled,
    pauseOffscreen,
    durationMs,
    repeatIntervalMs,
    staggerDelayMs,
    resetKey,
  } = options;

  const ref = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [hasEntered, setHasEntered] = useState<boolean>(false);
  const [cycle, setCycle] = useState<number>(1);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Reset entrance cycle only on genuine route / category / preview replay change
  useEffect(() => {
    setCycle(1);
  }, [resetKey]);

  // Observe viewport intersection so off-screen sections pause and entering sections trigger cleanly
  useEffect(() => {
    if (!enabled || reducedMotion) {
      setHasEntered(true);
      setIsVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEntered(true);
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setIsVisible(true);
          setHasEntered(true);
        } else if (pauseOffscreen) {
          setIsVisible(false);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, pauseOffscreen, reducedMotion]);

  // Automatic repeating cycle while visible in viewport and tab is active
  useEffect(() => {
    if (!enabled || !repeatingEnabled || reducedMotion || !isVisible || !hasEntered) {
      return;
    }

    const periodMs = Math.max(2600, durationMs + repeatIntervalMs + Math.min(staggerDelayMs, 900));
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setCycle((c) => c + 1);
    }, periodMs);

    return () => window.clearInterval(timer);
  }, [enabled, repeatingEnabled, reducedMotion, isVisible, hasEntered, durationMs, repeatIntervalMs, staggerDelayMs]);

  return {
    ref,
    isVisible,
    hasEntered,
    cycle,
    reducedMotion,
  };
}

export const CinematicHeading: React.FC<CinematicHeadingProps> = ({
  pageKey,
  sectionKey,
  fallbackEffect,
  text,
  segments,
  as = 'h1',
  tone = 'dark',
  className = '',
  staggerIndex = 0,
  repeat,
  animationKey,
  overrideConfig,
  'data-testid': testId,
}) => {
  const globalSettings = useHeadingAnimationSettings();
  const config = useMemo(
    () =>
      overrideConfig ||
      resolveHeadingAnimationForSection(globalSettings, pageKey, sectionKey, fallbackEffect),
    [overrideConfig, globalSettings, pageKey, sectionKey, fallbackEffect]
  );

  const normalizedSegments = useMemo<CinematicHeadingSegment[]>(() => {
    if (segments && segments.length > 0) {
      return segments.filter((s) => typeof s.text === 'string' && s.text.length > 0);
    }
    return text ? [{ text }] : [];
  }, [segments, text]);

  const fullPlainText = useMemo(
    () => normalizedSegments.map((s) => s.text).join(''),
    [normalizedSegments]
  );

  const staggerDelayMs = Math.min(1800, Math.max(0, staggerIndex) * (config.staggerOffsetMs || 380));
  const shouldRepeat = repeat !== undefined ? repeat : config.repeatingEnabled;

  const { ref, isVisible, hasEntered, cycle, reducedMotion } = useViewportRepeatCycle({
    enabled: config.enabled && Boolean(fullPlainText.trim()),
    repeatingEnabled: shouldRepeat,
    pauseOffscreen: config.pauseOffscreen,
    durationMs: config.speedMs,
    repeatIntervalMs: config.repeatIntervalMs,
    staggerDelayMs,
    resetKey: `${pageKey}-${sectionKey || ''}-${config.effect}-${config.direction}-${animationKey ?? 'static'}`,
  });

  // Precompute word & character tokens across all segments preserving inline spans & spacing
  const tokenizedSegments = useMemo(() => {
    let globalCharIndex = 0;
    let globalWordIndex = 0;
    const perSeg = normalizedSegments.map((seg) => {
      const leadingSpace = /^\s/.test(seg.text);
      const trailingSpace = /\s$/.test(seg.text);
      const { words } = tokenizeHeadingWords(seg.text);
      const mappedWords = words.map((w) => {
        const wIdx = globalWordIndex++;
        const chars = w.chars.map((c) => ({
          char: c.char,
          globalIndex: globalCharIndex++,
        }));
        return {
          ...w,
          globalWordIndex: wIdx,
          chars,
        };
      });
      return {
        className: seg.className || '',
        leadingSpace,
        trailingSpace,
        words: mappedWords,
      };
    });
    return { perSeg, totalChars: globalCharIndex, totalWords: globalWordIndex };
  }, [normalizedSegments]);

  const Tag = as;

  // If animation disabled globally / for this section / or empty text, render clean static HTML text
  if (!config.enabled || !fullPlainText.trim()) {
    return (
      <Tag
        ref={ref as any}
        className={className}
        data-testid={testId}
        data-heading-anim="disabled"
        data-cinematic-section={sectionKey}
      >
        {normalizedSegments.map((seg, idx) =>
          seg.className ? (
            <span key={idx} className={seg.className}>
              {seg.text}
            </span>
          ) : (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          )
        )}
      </Tag>
    );
  }

  const effect = config.effect;
  const dirClass = `kk-cin-dir-${config.direction}`;
  const isCharEffect = effect === 'letter_writing';
  const isWordEffect = effect === 'word_reveal';
  const isRepeatCycle = cycle > 1;
  const showMetallicSweep =
    !reducedMotion &&
    hasEntered &&
    config.metallicSweep &&
    config.lightSweepIntensity > 5 &&
    (effect === 'letter_writing' ||
      effect === 'metallic_light_sweep' ||
      effect === '3d_slide_left' ||
      effect === '3d_slide_right' ||
      effect === 'soft_glow_reveal' ||
      isRepeatCycle);

  const depthFactor = Math.max(0.15, Math.min(1.4, (config.depthIntensity ?? 55) / 55));
  const perspectivePx = Math.round(1150 - Math.min(450, (config.depthIntensity ?? 55) * 3.8));
  const depthZPx = Math.round(-22 * depthFactor);
  const rotDeg = Number((12 * depthFactor).toFixed(1));
  const charDuration = Math.max(320, Math.min(680, Math.round(config.speedMs * 0.42)));
  const sheenColor = buildSheenColor(config.highlightColor, tone, config.lightSweepIntensity);
  const glowColor = buildGlowColor(config.highlightColor, tone, config.glowIntensity);
  const glowPx = Math.round(8 + (config.glowIntensity / 100) * 14);
  const sweepOpacity = Number((0.25 + (config.lightSweepIntensity / 100) * 0.58).toFixed(2));
  const sweepDelay =
    (isRepeatCycle ? 120 : staggerDelayMs) + (isCharEffect ? Math.round(config.speedMs * 0.32) : 160);

  const blockEffectClass =
    !isCharEffect && !isWordEffect ? `kk-cin-effect-${effect}` : '';
  const cycleClass = isRepeatCycle ? 'kk-cin-repeat-cycle' : '';

  const cssVars = {
    '--kk-cin-perspective': `${perspectivePx}px`,
    '--kk-cin-depth-z': `${depthZPx}px`,
    '--kk-cin-rot': `${rotDeg}deg`,
    '--kk-cin-dur': `${config.speedMs}ms`,
    '--kk-cin-char-dur': `${charDuration}ms`,
    '--kk-cin-word-dur': `${Math.max(420, Math.round(config.speedMs * 0.55))}ms`,
    '--kk-cin-stagger': `${isRepeatCycle ? 0 : staggerDelayMs}ms`,
    '--kk-cin-sheen-color': sheenColor,
    '--kk-cin-sweep-opacity': String(sweepOpacity),
    '--kk-cin-sweep-dur': `${Math.max(750, Math.min(1350, config.speedMs))}ms`,
    '--kk-cin-sweep-delay': `${sweepDelay}ms`,
    '--kk-cin-glow-color': glowColor,
    '--kk-cin-glow-px': `${glowPx}px`,
  } as React.CSSProperties;

  return (
    <Tag
      ref={ref as any}
      className={`kk-cin-heading-root ${className}`}
      style={cssVars}
      aria-label={fullPlainText}
      data-testid={testId}
      data-heading-anim={effect}
      data-heading-page={pageKey}
      data-cinematic-section={sectionKey || `${pageKey}.heading`}
      data-cinematic-cycle={String(cycle)}
      data-cinematic-visible={isVisible ? 'true' : 'false'}
    >
      <span
        key={
          hasEntered
            ? `${pageKey}-${sectionKey || 'main'}-${effect}-${config.direction}-${animationKey ?? 's'}-c${cycle}`
            : 'pre-enter'
        }
        className={`kk-cin-heading-clip ${dirClass} ${blockEffectClass} ${cycleClass}`}
        aria-hidden="true"
      >
        {isCharEffect ? (
          tokenizedSegments.perSeg.map((seg, sIdx) => (
            <span key={sIdx} className={seg.className}>
              {seg.leadingSpace ? ' ' : null}
              {seg.words.map((word) => (
                <React.Fragment key={word.globalWordIndex}>
                  <span className="kk-cin-word">
                    {word.chars.map((c) => {
                      const delayMs =
                        (isRepeatCycle ? 0 : staggerDelayMs) +
                        computeCharDelayMs(
                          c.globalIndex,
                          tokenizedSegments.totalChars,
                          config.speedMs,
                          config.direction
                        );
                      return (
                        <span
                          key={c.globalIndex}
                          className="kk-cin-char"
                          style={{ '--kk-cin-delay': `${delayMs}ms` } as React.CSSProperties}
                        >
                          {c.char}
                        </span>
                      );
                    })}
                  </span>
                  {word.hasTrailingSpace ? ' ' : null}
                </React.Fragment>
              ))}
              {seg.trailingSpace ? ' ' : null}
            </span>
          ))
        ) : isWordEffect ? (
          tokenizedSegments.perSeg.map((seg, sIdx) => (
            <span key={sIdx} className={seg.className}>
              {seg.leadingSpace ? ' ' : null}
              {seg.words.map((word) => {
                const spread = Math.max(240, Math.min(config.speedMs * 0.62, 880));
                const idxRatio =
                  tokenizedSegments.totalWords <= 1
                    ? 0
                    : word.globalWordIndex / (tokenizedSegments.totalWords - 1);
                const delayMs = (isRepeatCycle ? 0 : staggerDelayMs) + Math.round(idxRatio * spread);
                return (
                  <React.Fragment key={word.globalWordIndex}>
                    <span
                      className="kk-cin-word-item"
                      style={{ '--kk-cin-delay': `${delayMs}ms` } as React.CSSProperties}
                    >
                      {word.word}
                    </span>
                    {word.hasTrailingSpace ? ' ' : null}
                  </React.Fragment>
                );
              })}
              {seg.trailingSpace ? ' ' : null}
            </span>
          ))
        ) : (
          normalizedSegments.map((seg, idx) =>
            seg.className ? (
              <span key={idx} className={seg.className}>
                {seg.text}
              </span>
            ) : (
              <React.Fragment key={idx}>{seg.text}</React.Fragment>
            )
          )
        )}

        {showMetallicSweep && <span className="kk-cin-sweep-sheen" aria-hidden="true" />}
      </span>
    </Tag>
  );
};

export const CinematicSubtitle: React.FC<CinematicSubtitleProps> = ({
  pageKey,
  sectionKey,
  text,
  as = 'p',
  className = '',
  staggerIndex = 0,
  animationKey,
  overrideConfig,
  'data-testid': testId,
}) => {
  const globalSettings = useHeadingAnimationSettings();
  const config = useMemo(
    () => overrideConfig || resolveHeadingAnimationForSection(globalSettings, pageKey, sectionKey),
    [overrideConfig, globalSettings, pageKey, sectionKey]
  );

  const words = useMemo(() => tokenizeSubtitleWords(text), [text]);
  const Tag = as;

  const staggerBase = Math.min(1400, Math.max(0, staggerIndex) * (config.staggerOffsetMs || 380));

  if (!config.enabled || !config.subtitleEnabled || words.length === 0) {
    return (
      <Tag className={className} data-testid={testId} data-subtitle-anim="disabled">
        {text}
      </Tag>
    );
  }

  const useWordStagger = words.length <= 28;
  const subDuration = Math.max(480, Math.min(920, Math.round(config.speedMs * 0.62)));

  if (!useWordStagger) {
    return (
      <Tag
        key={`${pageKey}-${sectionKey || 'sub'}-${config.effect}-${animationKey ?? 'static'}`}
        className={`kk-cin-subtitle-root ${className}`}
        style={
          {
            '--kk-cin-sub-delay': `${staggerBase + config.subtitleDelayMs}ms`,
            '--kk-cin-sub-dur': `${subDuration}ms`,
          } as React.CSSProperties
        }
        data-testid={testId}
        data-subtitle-anim="slide"
      >
        {text}
      </Tag>
    );
  }

  const wordSpread = Math.min(460, words.length * 22);

  return (
    <Tag
      key={`${pageKey}-${sectionKey || 'sub'}-${config.effect}-${animationKey ?? 'static'}`}
      className={className}
      aria-label={text}
      data-testid={testId}
      data-subtitle-anim="word"
    >
      <span aria-hidden="true">
        {words.map((word, idx) => {
          const offset = words.length <= 1 ? 0 : Math.round((idx / (words.length - 1)) * wordSpread);
          const delayMs = staggerBase + config.subtitleDelayMs + offset;
          return (
            <React.Fragment key={idx}>
              <span
                className="kk-cin-sub-word"
                style={{ '--kk-cin-sub-word-delay': `${delayMs}ms` } as React.CSSProperties}
              >
                {word}
              </span>
              {idx < words.length - 1 ? ' ' : null}
            </React.Fragment>
          );
        })}
      </span>
    </Tag>
  );
};
