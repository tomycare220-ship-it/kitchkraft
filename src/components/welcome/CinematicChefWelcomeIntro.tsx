import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChefWelcomeConfig } from '../../types';
import {
  getVisitorWelcomeMutePreference,
  recordChefWelcomeShown,
  setVisitorWelcomeMutePreference,
} from '../../utils/chefWelcomeConfig';
import { OFFICIAL_LOGO_URL } from '../../utils/companyProfile';

// Three.js + WebGL welcome stage is loaded on demand (only when the overlay is actually
// opened) so the main bundle and first paint are not held back by ~600 KB of 3D code.
const CinematicChefWelcomeCanvas = lazy(() =>
  import('./CinematicChefWelcomeCanvas').then((m) => ({ default: m.CinematicChefWelcomeCanvas }))
);

interface CinematicChefWelcomeIntroProps {
  config: ChefWelcomeConfig;
  companyLogoUrl?: string;
  isOpen: boolean;
  onComplete: () => void;
  embeddedPreview?: boolean;
  previewViewport?: 'desktop' | 'mobile';
}

export const CinematicChefWelcomeIntro: React.FC<CinematicChefWelcomeIntroProps> = ({
  config,
  companyLogoUrl,
  isOpen,
  onComplete,
  embeddedPreview = false,
  previewViewport = 'desktop',
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() =>
    embeddedPreview ? false : getVisitorWelcomeMutePreference()
  );
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // Show the lightweight studio-photo stage instantly, then upgrade to the WebGL
  // canvas after the intro has painted — so the 900 KB Three.js chunk never delays
  // the first frame of the welcome experience.
  const [enableWebglCanvas, setEnableWebglCanvas] = useState(!!embeddedPreview);

  const handleWebglUnavailable = useCallback(() => {
    setWebglUnavailable(true);
  }, []);

  const progressRef = useRef(0);
  const isPausedRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const voiceTriggeredRef = useRef(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const completedRef = useRef(false);

  const totalDurationMs = Math.max(4500, Math.round((config.animation.introDurationSec || 6.8) * 1000));
  const syncDelayMs = Math.max(0, config.audio.syncDelayMs || 1450);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, []);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  const stopVoicePlayback = useCallback(() => {
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
  }, []);

  const triggerWelcomeVoice = useCallback(
    async (userInitiated = false) => {
      if (!config.audio.enabled) return;
      if (isMuted && !userInitiated) return;

      stopVoicePlayback();
      setAutoplayBlocked(false);

      // 1. Uploaded MP3/WAV/OGG/WEBM welcome audio
      if (config.audio.voiceType === 'uploaded' && config.audio.audioUrl) {
        try {
          const audio = new Audio(config.audio.audioUrl);
          audio.volume = Math.max(0, Math.min(1, config.audio.volume));
          audioElRef.current = audio;
          audio.onplay = () => setIsSpeaking(true);
          audio.onended = () => setIsSpeaking(false);
          audio.onerror = () => setIsSpeaking(false);
          await audio.play();
          return;
        } catch {
          if (!userInitiated) {
            setAutoplayBlocked(true);
          }
          setIsSpeaking(false);
          return;
        }
      }

      // 2. Built-in Web Speech API ("Welcome to KitchKraft.")
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const text = (config.audio.speechText || config.welcomeText.text || 'Welcome to KitchKraft.').trim();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.volume = Math.max(0, Math.min(1, config.audio.volume));
          utterance.rate = 0.94;
          utterance.pitch =
            config.audio.voiceType === 'male'
              ? 0.88
              : config.audio.voiceType === 'female'
              ? 1.08
              : 1.0;

          const voices = window.speechSynthesis.getVoices?.() || [];
          const englishVoices = voices.filter((v) => /^en/i.test(v.lang));
          const preferred =
            englishVoices.find((v) =>
              config.audio.voiceType === 'male'
                ? /male|rishi|daniel|david|alex/i.test(v.name)
                : /female|veena|samantha|victoria|karen|zira|google uk english female/i.test(v.name)
            ) ||
            englishVoices.find((v) => /en-IN/i.test(v.lang)) ||
            englishVoices[0];

          if (preferred) {
            utterance.voice = preferred;
          }

          let started = false;
          utterance.onstart = () => {
            started = true;
            setIsSpeaking(true);
          };
          utterance.onend = () => {
            setIsSpeaking(false);
          };
          utterance.onerror = () => {
            setIsSpeaking(false);
            if (!userInitiated) {
              setAutoplayBlocked(true);
            }
          };

          window.speechSynthesis.speak(utterance);

          // Simulate subtle mouth movement window even if headless/muted browser suppresses Web Speech audio
          window.setTimeout(() => {
            if (!started && !userInitiated) {
              setAutoplayBlocked(true);
              setIsSpeaking(true);
              window.setTimeout(() => setIsSpeaking(false), 2100);
            }
          }, 350);
        } catch {
          if (!userInitiated) setAutoplayBlocked(true);
        }
      } else {
        // Graceful visual mouth cadence window if SpeechSynthesis API is absent
        setIsSpeaking(true);
        globalThis.setTimeout(() => setIsSpeaking(false), 2100);
      }
    },
    [config.audio, config.welcomeText.text, isMuted, stopVoicePlayback]
  );

  const handleFinishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopVoicePlayback();
    if (!embeddedPreview) {
      recordChefWelcomeShown();
    }
    setIsExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 520);
  }, [embeddedPreview, onComplete, stopVoicePlayback]);

  const handleReplay = useCallback(() => {
    completedRef.current = false;
    voiceTriggeredRef.current = false;
    setIsExiting(false);
    setElapsedMs(0);
    progressRef.current = 0;
    setIsPaused(false);
    stopVoicePlayback();
  }, [stopVoicePlayback]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!embeddedPreview) {
      setVisitorWelcomeMutePreference(nextMuted);
    }
    if (nextMuted) {
      stopVoicePlayback();
      setAutoplayBlocked(false);
    } else {
      setAutoplayBlocked(false);
      void triggerWelcomeVoice(true);
    }
  };

  const handleEnableSoundClick = () => {
    setIsMuted(false);
    if (!embeddedPreview) {
      setVisitorWelcomeMutePreference(false);
    }
    setAutoplayBlocked(false);
    void triggerWelcomeVoice(true);
  };

  // Reset state cleanly whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      stopVoicePlayback();
      return;
    }
    completedRef.current = false;
    voiceTriggeredRef.current = false;
    setElapsedMs(0);
    progressRef.current = 0;
    setIsExiting(false);
    setIsPaused(false);
    setAutoplayBlocked(false);
  }, [isOpen, stopVoicePlayback]);

  // Upgrade from the instant static studio stage to the WebGL canvas shortly after open.
  useEffect(() => {
    if (!isOpen) return;
    if (embeddedPreview) {
      setEnableWebglCanvas(true);
      return;
    }
    const timer = window.setTimeout(() => setEnableWebglCanvas(true), 1400);
    return () => window.clearTimeout(timer);
  }, [isOpen, embeddedPreview]);

  // Escape key to Skip Intro cleanly
  useEffect(() => {
    if (!isOpen || embeddedPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && config.animation.skipButtonVisible) {
        handleFinishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, embeddedPreview, config.animation.skipButtonVisible, handleFinishIntro]);

  // Timeline clock driving chefs -> flag -> voice + 3D green Welcome text -> smooth exit
  useEffect(() => {
    if (!isOpen || isExiting) return;

    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - last));
      last = now;

      if (!isPausedRef.current) {
        setElapsedMs((prev) => {
          const next = prev + dt;
          const p = Math.min(1, next / totalDurationMs);
          progressRef.current = p;

          if (!voiceTriggeredRef.current && next >= syncDelayMs) {
            voiceTriggeredRef.current = true;
            if (!isMuted && config.audio.enabled) {
              void triggerWelcomeVoice(false);
            } else {
              // Subtle visual speaking window even when muted so chefs warmly greet
              setIsSpeaking(true);
              window.setTimeout(() => setIsSpeaking(false), 2100);
            }
          }

          if (next >= totalDurationMs) {
            if (config.animation.repeatEnabled || embeddedPreview) {
              voiceTriggeredRef.current = false;
              progressRef.current = 0;
              return 0;
            }
            handleFinishIntro();
            return totalDurationMs;
          }
          return next;
        });
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [
    isOpen,
    isExiting,
    totalDurationMs,
    syncDelayMs,
    isMuted,
    config.audio.enabled,
    config.animation.repeatEnabled,
    embeddedPreview,
    triggerWelcomeVoice,
    handleFinishIntro,
  ]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => stopVoicePlayback();
  }, [stopVoicePlayback]);

  // Compute 3D Welcome Text Animation Progress (0 -> 1)
  const textPhaseProgress = useMemo(() => {
    if (reducedMotion) return 1;
    const speed = Math.max(0.5, config.welcomeText.animationSpeed || 1);
    const revealDurationMs = Math.max(550, 1150 / speed);
    const raw = (elapsedMs - syncDelayMs) / revealDurationMs;
    if (raw <= 0) return 0;
    const clamped = Math.min(1, raw);
    // Smooth cubic ease-out
    return 1 - Math.pow(1 - clamped, 3);
  }, [elapsedMs, syncDelayMs, config.welcomeText.animationSpeed, reducedMotion]);

  const textTransformStyle = useMemo<React.CSSProperties>(() => {
    const depthPx = Math.round(((config.welcomeText.depth3d ?? 70) / 100) * 320);
    const t = textPhaseProgress;
    let transform = 'translate3d(0, 0, 0) scale(1)';

    if (config.welcomeText.direction === 'forward') {
      const z = -depthPx * (1 - t) + 28 * t;
      const sc = 0.62 + t * 0.38;
      transform = `perspective(1050px) translate3d(0, ${(1 - t) * 18}px, ${z.toFixed(1)}px) scale(${sc.toFixed(3)})`;
    } else if (config.welcomeText.direction === 'rise') {
      const y = (1 - t) * 68;
      const rotX = (1 - t) * 28;
      transform = `perspective(1050px) translate3d(0, ${y.toFixed(1)}px, 0) rotateX(${rotX.toFixed(1)}deg) scale(${(0.86 + t * 0.14).toFixed(3)})`;
    } else {
      const sc = 0.55 + t * 0.45;
      transform = `perspective(1050px) scale(${sc.toFixed(3)})`;
    }

    const glowAlpha = Math.max(0, Math.min(0.85, (config.welcomeText.glowIntensity ?? 60) / 100));
    const color = config.welcomeText.textColor || '#07834B';
    const isCompactPreview = embeddedPreview && previewViewport === 'mobile';
    const basePx = config.welcomeText.fontSizePx || 54;
    const fontSize = isCompactPreview
      ? `${Math.max(22, Math.round(basePx * 0.52))}px`
      : `clamp(${Math.max(24, Math.round(basePx * 0.52))}px, 4.6vw, ${basePx}px)`;

    return {
      opacity: t,
      transform,
      fontFamily: `'${config.welcomeText.fontFamily || 'Playfair Display'}', Georgia, serif`,
      fontSize,
      fontWeight: config.welcomeText.fontWeight || 800,
      color,
      textShadow: [
        '0 1px 0 rgba(255, 255, 255, 0.45)',
        '0 4px 12px rgba(4, 15, 32, 0.85)',
        `0 0 ${Math.round(14 + glowAlpha * 28)}px rgba(7, 131, 75, ${glowAlpha.toFixed(2)})`,
      ].join(', '),
      letterSpacing: '0.02em',
      transition: 'opacity 120ms linear',
    };
  }, [config.welcomeText, textPhaseProgress, embeddedPreview, previewViewport]);

  const exitTransitionClass = useMemo(() => {
    if (!isExiting) return 'opacity-100 scale-100 translate-y-0';
    if (config.animation.sceneTransition === 'curtain_lift') {
      return 'opacity-0 -translate-y-12';
    }
    if (config.animation.sceneTransition === 'zoom_dissolve') {
      return 'opacity-0 scale-105';
    }
    return 'opacity-0';
  }, [isExiting, config.animation.sceneTransition]);

  if (!isOpen) return null;

  const progressPct = Math.min(100, Math.round((elapsedMs / totalDurationMs) * 100));
  const resolvedLogo = config.flag.useOriginalCompanyLogo
    ? companyLogoUrl || OFFICIAL_LOGO_URL
    : config.flag.logoUrl || companyLogoUrl || OFFICIAL_LOGO_URL;

  const containerPositionClass = embeddedPreview
    ? 'relative w-full h-full overflow-hidden rounded-2xl'
    : 'fixed inset-0 z-[130] w-screen h-screen overflow-hidden';

  return (
    <div
      role="dialog"
      aria-modal={!embeddedPreview}
      aria-label="KitchKraft 3D Cinematic Chef Welcome Introduction"
      data-testid="chef-welcome-intro-overlay"
      className={`${containerPositionClass} select-none transition-all duration-500 ease-out ${exitTransitionClass}`}
      style={{ backgroundColor: config.animation.backgroundColor || '#07172F' }}
    >
      {/* Background Hospitality Stage Image & Ambient Studio Vignette */}
      {config.animation.backgroundImageUrl && (
        <img
          src={config.animation.backgroundImageUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      )}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse 75% 65% at 50% 42%, rgba(7, 23, 47, ${Math.max(
            0.1,
            (config.animation.backgroundDimOpacity ?? 0.56) * 0.55
          )}) 0%, rgba(5, 16, 36, ${Math.min(
            0.94,
            (config.animation.backgroundDimOpacity ?? 0.56) + 0.28
          )}) 100%)`,
        }}
      />

      {/* Subtle Top Hospitality Brand Ribbon */}
      <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-[#07172F]/85 border border-white/15 pointer-events-auto">
          <img
            src={resolvedLogo}
            alt="KitchKraft Industries"
            className="h-6 w-auto object-contain bg-white rounded px-1.5 py-0.5"
          />
          <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-emerald-300 hidden sm:inline">
            KitchKraft Industries Pvt. Ltd.
          </span>
        </div>

        {config.animation.skipButtonVisible && (
          <button
            type="button"
            data-testid="chef-welcome-top-skip-btn"
            onClick={handleFinishIntro}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#07172F]/88 hover:bg-[#0B2D5C] text-white border border-white/20 text-xs font-bold tracking-wide transition-colors cursor-pointer"
          >
            <span>Skip Intro</span>
            <SkipForward className="w-3.5 h-3.5 text-emerald-300" />
          </button>
        )}
      </div>

      {/* Main 3D WebGL Stage OR Static Studio Photographic Fallback */}
      <div className="absolute inset-0 z-10">
        {(enableWebglCanvas || embeddedPreview) && !webglUnavailable && !reducedMotion ? (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center">
                <div className="w-9 h-9 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin" aria-label="Loading 3D stage" />
              </div>
            }
          >
            <CinematicChefWelcomeCanvas
              config={config}
              companyLogoUrl={companyLogoUrl}
              progressRef={progressRef}
              isPausedRef={isPausedRef}
              isSpeakingRef={isSpeakingRef}
              reducedMotion={reducedMotion}
              onWebglUnavailable={handleWebglUnavailable}
            />
          </Suspense>
        ) : (
          /* High-Fidelity Static Studio Fallback for Reduced Motion or Non-WebGL Browsers */
          <div
            data-testid="chef-welcome-static-fallback"
            className="w-full h-full flex items-center justify-center px-4 pb-16 pt-12"
          >
            <div className="max-w-5xl w-full flex items-center justify-center gap-2 sm:gap-5">
              {config.maleChef.enabled && (
                <img
                  src={config.maleChef.studioImageUrl}
                  alt="KitchKraft Executive Male Chef"
                  className="w-[26%] sm:w-[27%] max-h-[58vh] object-contain rounded-2xl shadow-2xl"
                />
              )}
              <div
                className="w-[46%] sm:w-[44%] relative rounded-lg shadow-2xl overflow-hidden bg-white"
                style={{
                  padding: config.flag.tricolourBorderEnabled !== false
                    ? `${Math.max(6, Math.round(10 * (config.flag.tricolourBorderThickness ?? 1)))}px`
                    : '0px',
                  background: config.flag.tricolourBorderEnabled !== false ? '#FFFFFF' : undefined,
                }}
              >
                {config.flag.tricolourBorderEnabled !== false && (
                  <>
                    {/* Top Saffron */}
                    <div
                      className="absolute top-0 left-0 right-0 pointer-events-none"
                      style={{
                        height: `${Math.max(6, Math.round(10 * (config.flag.tricolourBorderThickness ?? 1)))}px`,
                        background: 'linear-gradient(180deg, #FFA64D 0%, #FF9933 65%, #E07D1C 100%)',
                      }}
                    />
                    {/* Bottom Green */}
                    <div
                      className="absolute bottom-0 left-0 right-0 pointer-events-none"
                      style={{
                        height: `${Math.max(6, Math.round(10 * (config.flag.tricolourBorderThickness ?? 1)))}px`,
                        background: 'linear-gradient(180deg, #1CA311 0%, #138808 65%, #0E6B06 100%)',
                      }}
                    />
                    {/* Right White */}
                    <div
                      className="absolute top-0 bottom-0 right-0 pointer-events-none border-l border-amber-400/50"
                      style={{
                        width: `${Math.max(6, Math.round(10 * (config.flag.tricolourBorderThickness ?? 1)))}px`,
                        background: 'linear-gradient(90deg, #EDF2F7 0%, #FFFFFF 45%, #E2E8F0 100%)',
                      }}
                    />
                    {/* Left Coordinated Tricolour */}
                    <div
                      className="absolute top-0 bottom-0 left-0 pointer-events-none"
                      style={{
                        width: `${Math.max(6, Math.round(10 * (config.flag.tricolourBorderThickness ?? 1)))}px`,
                        background:
                          'linear-gradient(180deg, #FF9933 0%, #FF9933 33.3%, #FFFFFF 33.3%, #FFFFFF 66.6%, #138808 66.6%, #138808 100%)',
                      }}
                    />
                  </>
                )}
                <div className="relative z-10 w-full h-full bg-white border border-amber-400/70 px-4 py-7 sm:py-11 flex items-center justify-center">
                  <img
                    src={resolvedLogo}
                    alt="KitchKraft Logo"
                    className="max-h-28 sm:max-h-40 w-auto object-contain"
                    style={{
                      transform: `translate(${Math.round((config.flag.logoOffsetX || 0) * 120)}px, ${Math.round(
                        (config.flag.logoOffsetY || 0) * 80
                      )}px) scale(${config.flag.logoScale || 1})`,
                    }}
                  />
                </div>
              </div>
              {config.femaleChef.enabled && (
                <img
                  src={config.femaleChef.studioImageUrl}
                  alt="KitchKraft Executive Female Chef"
                  className="w-[26%] sm:w-[27%] max-h-[58vh] object-contain rounded-2xl shadow-2xl"
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3D Perspective Emerging Welcome Typography ("Welcome to KitchKraft") */}
      <div
        className="absolute inset-x-0 z-20 flex flex-col items-center justify-center pointer-events-none px-4 text-center"
        style={{
          top: `${54 + (config.welcomeText.positionY ?? 16)}%`,
          transform: 'translateY(-50%)',
        }}
      >
        <div
          data-testid="chef-welcome-3d-text"
          className="px-6 py-2.5 rounded-2xl bg-[#051226]/72 border border-emerald-400/30 shadow-2xl"
          style={{
            opacity: textPhaseProgress > 0.04 ? 1 : 0,
            transition: 'opacity 280ms ease-out',
          }}
        >
          <h1 style={textTransformStyle} className="leading-tight tracking-tight">
            {config.welcomeText.text || 'Welcome to KitchKraft'}
          </h1>
          <p className="mt-1 text-[11px] sm:text-xs font-semibold tracking-[0.18em] uppercase text-slate-200">
            ISO 9001:2015 Commercial Kitchen &amp; Ice Cream Machinery Manufacturer
          </p>
        </div>
      </div>

      {/* Sleek Non-Obstructive Visitor Control Dock (Solid dark navy — zero backdrop-blur over WebGL) */}
      <div className="absolute bottom-4 inset-x-0 z-30 flex justify-center px-3 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-[#07172F]/92 border border-white/15 shadow-2xl overflow-hidden">
          {/* Thin emerald progress bar */}
          <div className="h-1 w-full bg-white/10">
            <div
              className="h-full bg-[#07834B] transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
            <div className="flex items-center gap-2">
              {autoplayBlocked && config.audio.enabled ? (
                <button
                  type="button"
                  data-testid="chef-welcome-enable-sound-btn"
                  onClick={handleEnableSoundClick}
                  className="px-3 py-1.5 rounded-xl bg-[#07834B] hover:bg-[#066B3D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Enable Sound</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="chef-welcome-mute-toggle-btn"
                  onClick={handleToggleMute}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title={isMuted ? 'Unmute welcome voice' : 'Mute welcome voice'}
                >
                  {isMuted ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-amber-300" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Sound On</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                data-testid="chef-welcome-pause-toggle-btn"
                onClick={() => {
                  const next = !isPaused;
                  setIsPaused(next);
                  if (next && audioElRef.current) {
                    audioElRef.current.pause();
                  } else if (!next && audioElRef.current && !isMuted) {
                    void audioElRef.current.play().catch(() => undefined);
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-slate-200" />
                    <span>Pause</span>
                  </>
                )}
              </button>

              {embeddedPreview && (
                <button
                  type="button"
                  onClick={handleReplay}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-300" />
                  <span>Replay</span>
                </button>
              )}
            </div>

            {config.animation.skipButtonVisible && (
              <button
                type="button"
                data-testid="chef-welcome-skip-btn"
                onClick={handleFinishIntro}
                className="px-3.5 py-1.5 rounded-xl bg-[#07834B] hover:bg-[#066B3D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{embeddedPreview ? 'Close Preview' : 'Enter Website'}</span>
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
