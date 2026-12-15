import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Play,
  Save,
  RotateCcw,
  Monitor,
  Smartphone,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
  Layers,
  Eye,
  Compass,
} from 'lucide-react';
import {
  HeadingAnimationDirection,
  HeadingAnimationEffect,
  HeadingAnimationPageKey,
  HeadingAnimationPageOverride,
  HeadingAnimationSectionOverride,
  HeadingAnimationSettings,
  LogoAnimationSettings,
  LogoAnimationStyle,
  PublishedWebsiteBundle,
} from '../../types';
import {
  CINEMATIC_EFFECT_CATALOG,
  CINEMATIC_SECTION_REGISTRY,
  DEFAULT_HEADING_ANIMATION_SETTINGS,
  DEFAULT_LOGO_ANIMATION_SETTINGS,
  HEADING_ANIMATION_PAGES,
  LOGO_ANIMATION_STYLES,
  canonicalizeHeadingEffect,
  normalizeHeadingAnimationSettings,
  resolveHeadingAnimationForPage,
  resolveHeadingAnimationForSection,
} from '../../utils/headingAnimation';
import { api } from '../../utils/api';
import { CinematicHeading, CinematicSubtitle } from '../common/CinematicPageHeader';
import { CinematicLogo3D } from '../common/CinematicLogo3D';

interface HeadingAnimationSettingsPanelProps {
  initialSettings?: HeadingAnimationSettings | null;
  onSaved: (
    nextSettings: HeadingAnimationSettings,
    publishedBundle?: PublishedWebsiteBundle
  ) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const DIRECTION_OPTIONS: Array<{ value: HeadingAnimationDirection; label: string }> = [
  { value: 'ltr', label: 'Left to Right' },
  { value: 'rtl', label: 'Right to Left' },
  { value: 'up', label: 'Bottom to Top' },
  { value: 'center', label: 'Center Out' },
];

const BRAND_SWATCHES = [
  { hex: '#07834B', label: 'KitchKraft Emerald' },
  { hex: '#0B2D5C', label: 'KitchKraft Navy' },
  { hex: '#FFFFFF', label: 'Pure White' },
  { hex: '#CBD5E1', label: 'Metallic Silver' },
];

const SECTION_FILTER_PAGES: Array<{ key: 'all' | HeadingAnimationPageKey; label: string }> = [
  { key: 'all', label: 'All Sections' },
  { key: 'home', label: 'Home' },
  { key: 'about', label: 'About Us' },
  { key: 'products', label: 'Products' },
  { key: 'industrial-machinery', label: 'Industrial Machinery' },
  { key: 'ice-cream-machine', label: 'Ice Cream Machine' },
  { key: '3d-showroom', label: '3D Showroom' },
  { key: 'contact', label: 'Contact Us' },
  { key: 'footer', label: 'Footer' },
];

export const HeadingAnimationSettingsPanel: React.FC<HeadingAnimationSettingsPanelProps> = ({
  initialSettings,
  onSaved,
  onNotify,
}) => {
  const [draft, setDraft] = useState<HeadingAnimationSettings>(() =>
    normalizeHeadingAnimationSettings(initialSettings)
  );
  const [previewPage, setPreviewPage] = useState<HeadingAnimationPageKey>('home');
  const [previewSectionKey, setPreviewSectionKey] = useState<string>('home.hero');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewSurface, setPreviewSurface] = useState<'dark' | 'light'>('dark');
  const [sectionFilter, setSectionFilter] = useState<'all' | HeadingAnimationPageKey>('all');
  const [replayCounter, setReplayCounter] = useState(1);
  const [logoReplayCounter, setLogoReplayCounter] = useState(1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const previewPageMeta = useMemo(
    () =>
      HEADING_ANIMATION_PAGES.find((p) => p.key === previewPage) || HEADING_ANIMATION_PAGES[0],
    [previewPage]
  );

  const previewSectionMeta = useMemo(
    () => CINEMATIC_SECTION_REGISTRY.find((s) => s.key === previewSectionKey) || null,
    [previewSectionKey]
  );

  const previewResolved = useMemo(
    () =>
      previewSectionMeta
        ? resolveHeadingAnimationForSection(draft, previewSectionMeta.pageKey, previewSectionMeta.key)
        : resolveHeadingAnimationForPage(draft, previewPage),
    [draft, previewPage, previewSectionMeta]
  );

  const logoDraft: LogoAnimationSettings = draft.logoAnimation || DEFAULT_LOGO_ANIMATION_SETTINGS;

  const filteredSections = useMemo(
    () =>
      sectionFilter === 'all'
        ? CINEMATIC_SECTION_REGISTRY
        : CINEMATIC_SECTION_REGISTRY.filter((s) => s.pageKey === sectionFilter),
    [sectionFilter]
  );

  const updateGlobal = (patch: Partial<HeadingAnimationSettings>) => {
    setSavedMsg('');
    setDraft((prev) => ({ ...prev, ...patch }));
    setReplayCounter((c) => c + 1);
  };

  const updateLogoSettings = (patch: Partial<LogoAnimationSettings>) => {
    setSavedMsg('');
    setDraft((prev) => ({
      ...prev,
      logoAnimation: {
        ...(prev.logoAnimation || DEFAULT_LOGO_ANIMATION_SETTINGS),
        ...patch,
      },
    }));
    setLogoReplayCounter((c) => c + 1);
  };

  const updatePageOverride = (
    pageKey: HeadingAnimationPageKey,
    patch: Partial<HeadingAnimationPageOverride>
  ) => {
    setSavedMsg('');
    setDraft((prev) => {
      const existing = prev.pageOverrides?.[pageKey] || { useGlobal: true };
      return {
        ...prev,
        pageOverrides: {
          ...prev.pageOverrides,
          [pageKey]: { ...existing, ...patch },
        },
      };
    });
    if (pageKey === previewPage) {
      setReplayCounter((c) => c + 1);
    }
  };

  const updateSectionOverride = (
    sectionKey: string,
    patch: Partial<HeadingAnimationSectionOverride>
  ) => {
    setSavedMsg('');
    setDraft((prev) => {
      const existing = prev.sectionOverrides?.[sectionKey] || {};
      return {
        ...prev,
        sectionOverrides: {
          ...(prev.sectionOverrides || {}),
          [sectionKey]: { ...existing, ...patch },
        },
      };
    });
    if (sectionKey === previewSectionKey) {
      setReplayCounter((c) => c + 1);
    }
  };

  const clearSectionOverride = (sectionKey: string) => {
    setSavedMsg('');
    setDraft((prev) => {
      const next = { ...(prev.sectionOverrides || {}) };
      delete next[sectionKey];
      return { ...prev, sectionOverrides: next };
    });
    if (sectionKey === previewSectionKey) {
      setReplayCounter((c) => c + 1);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    setSavedMsg('');
    try {
      const res = await api.saveHeadingAnimationSettings(draft);
      const next = normalizeHeadingAnimationSettings(res.headingAnimation);
      setDraft(next);
      setSavedMsg(
        '3D Cinematic Text & Logo Animation settings saved and applied live across all website pages.'
      );
      onSaved(next, res.publishedBundle);
      onNotify?.('3D Cinematic Text & Logo Animation settings saved and published.', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save cinematic animation settings.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setSavedMsg('');
    setDraft({
      ...DEFAULT_HEADING_ANIMATION_SETTINGS,
      logoAnimation: { ...DEFAULT_LOGO_ANIMATION_SETTINGS },
      pageOverrides: {},
      sectionOverrides: {},
    });
    setReplayCounter((c) => c + 1);
    setLogoReplayCounter((c) => c + 1);
  };

  const activeCanonicalEffect = canonicalizeHeadingEffect(draft.effect);

  return (
    <div className="space-y-5 text-xs" data-testid="heading-animation-settings-panel">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#07834B]" />
            <span>Global Design &rarr; Cinematic Text &amp; Logo Animation Manager</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
            Manage global 3D cinematic headings, automatic repeat timing, per-section effects across every website page, and 3D company logo animation. GPU-accelerated, pauses off-screen, and honors user reduced-motion preferences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="reset-heading-animation-btn"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Default Settings</span>
          </button>
          <button
            type="button"
            data-testid="save-heading-animation-btn"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-2 rounded-xl bg-[#0B2D5C] hover:bg-[#092349] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {savedMsg && !errorMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Live Preview Stage (Desktop & Mobile + 3D Logo) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-slate-900">Live Preview</span>
            <select
              value={previewSectionKey}
              onChange={(e) => {
                const nextKey = e.target.value;
                setPreviewSectionKey(nextKey);
                const found = CINEMATIC_SECTION_REGISTRY.find((s) => s.key === nextKey);
                if (found) setPreviewPage(found.pageKey);
                setReplayCounter((c) => c + 1);
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800 font-semibold text-xs max-w-[300px]"
            >
              {CINEMATIC_SECTION_REGISTRY.filter((s) => s.tier !== 'logo').map((sec) => (
                <option key={sec.key} value={sec.key}>
                  {sec.pageLabel} &mdash; {sec.sectionLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer ${
                  previewDevice === 'desktop' ? 'bg-[#0B2D5C] text-white' : 'text-slate-600'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer ${
                  previewDevice === 'mobile' ? 'bg-[#0B2D5C] text-white' : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPreviewSurface('dark')}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer ${
                  previewSurface === 'dark' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark / Video</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewSurface('light')}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer ${
                  previewSurface === 'light' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light Hero</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="replay-heading-preview-btn"
              onClick={() => {
                setReplayCounter((c) => c + 1);
                setLogoReplayCounter((c) => c + 1);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#07834B] hover:bg-[#066d3e] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Replay Animation</span>
            </button>
          </div>
        </div>

        <div className="p-5 bg-slate-100 flex justify-center">
          <div
            className={`w-full rounded-2xl border transition-all duration-300 overflow-hidden ${
              previewDevice === 'mobile' ? 'max-w-[390px] p-6' : 'max-w-4xl p-8 sm:p-10'
            } ${
              previewSurface === 'dark'
                ? 'bg-gradient-to-br from-[#061529] via-[#0B2D5C] to-[#081F3F] border-slate-800 text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <div
                  className={`text-[11px] font-bold uppercase tracking-widest ${
                    previewSurface === 'dark' ? 'text-emerald-400' : 'text-[#07834B]'
                  }`}
                >
                  {previewSectionMeta
                    ? `${previewSectionMeta.pageLabel} • ${previewSectionMeta.sectionLabel}`
                    : `KitchKraft Industries • ${previewPageMeta.label}`}
                </div>
                <div
                  className={`text-[10px] font-mono mt-0.5 ${
                    previewSurface === 'dark' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  Style: {previewResolved.effect} | Duration: {previewResolved.speedMs}ms | Pause:{' '}
                  {(previewResolved.repeatIntervalMs / 1000).toFixed(1)}s | Auto-Repeat:{' '}
                  {previewResolved.repeatingEnabled ? 'ON' : 'OFF'}
                </div>
              </div>
              <CinematicLogo3D
                pageKey={previewPage}
                size="sm"
                variant={previewSurface === 'dark' ? 'white' : 'full'}
                overrideLogoConfig={logoDraft}
                animationKey={logoReplayCounter}
              />
            </div>

            <CinematicHeading
              pageKey={previewPage}
              sectionKey={previewSectionKey}
              as="h2"
              tone={previewSurface}
              animationKey={replayCounter}
              overrideConfig={previewResolved}
              className={`${
                previewDevice === 'mobile' ? 'text-2xl' : 'text-3xl sm:text-4xl'
              } font-black tracking-tight leading-tight ${
                previewSurface === 'dark' ? 'text-white' : 'text-[#0B2D5C]'
              }`}
              text={previewSectionMeta?.sampleText || previewPageMeta.sampleHeading}
            />
            <CinematicSubtitle
              pageKey={previewPage}
              sectionKey={previewSectionKey}
              tone={previewSurface}
              animationKey={replayCounter}
              overrideConfig={previewResolved}
              className={`mt-3 ${
                previewDevice === 'mobile' ? 'text-xs' : 'text-sm sm:text-base'
              } leading-relaxed max-w-2xl ${
                previewSurface === 'dark' ? 'text-slate-300' : 'text-slate-600'
              }`}
              text={previewPageMeta.sampleSubtitle}
            />
          </div>
        </div>
      </div>

      {/* Global Controls + 10 Styles Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h4 className="text-sm font-bold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <SlidersHorizontal className="w-4 h-4 text-[#0B2D5C]" />
            <span>Global 3D Animation Controls &amp; Timing</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">Enable Global Animation</div>
                <div className="text-[10px] text-slate-500">All pages &amp; headings</div>
              </div>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => updateGlobal({ enabled: e.target.checked })}
                className="w-4 h-4 accent-[#07834B]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">Subtitle Animation</div>
                <div className="text-[10px] text-slate-500">Coordinated Line 2 reveal</div>
              </div>
              <input
                type="checkbox"
                checked={draft.subtitleEnabled}
                onChange={(e) => updateGlobal({ subtitleEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#07834B]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">Automatic Repeat Cycle</div>
                <div className="text-[10px] text-slate-500">Replay smoothly after pause</div>
              </div>
              <input
                type="checkbox"
                checked={draft.repeatingEnabled !== false}
                onChange={(e) => updateGlobal({ repeatingEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#07834B]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">Pause Off-Screen</div>
                <div className="text-[10px] text-slate-500">Viewport observer GPU saver</div>
              </div>
              <input
                type="checkbox"
                checked={draft.pauseOffscreen !== false}
                onChange={(e) => updateGlobal({ pauseOffscreen: e.target.checked })}
                className="w-4 h-4 accent-[#07834B]"
              />
            </label>

            <label className="sm:col-span-2 flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-900">Metallic Light Sweep Sheen</div>
                <div className="text-[10px] text-slate-500">
                  Subtle navy/emerald/silver light reflection sweep across headings
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.metallicSweep}
                onChange={(e) => updateGlobal({ metallicSweep: e.target.checked })}
                className="w-4 h-4 accent-[#07834B]"
              />
            </label>
          </div>

          {/* Timing Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>Main Heading Duration</span>
                <span className="font-mono text-[#0B2D5C] font-bold">{draft.speedMs} ms</span>
              </label>
              <input
                type="range"
                min={500}
                max={2500}
                step={50}
                value={draft.speedMs}
                onChange={(e) => updateGlobal({ speedMs: Number(e.target.value) })}
                className="w-full accent-[#0B2D5C]"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0.5s</span>
                <span>Ideal 1.2–2s</span>
                <span>2.5s</span>
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>Secondary Heading Duration</span>
                <span className="font-mono text-[#0B2D5C] font-bold">
                  {draft.secondarySpeedMs || 1050} ms
                </span>
              </label>
              <input
                type="range"
                min={450}
                max={2000}
                step={50}
                value={draft.secondarySpeedMs || 1050}
                onChange={(e) => updateGlobal({ secondarySpeedMs: Number(e.target.value) })}
                className="w-full accent-[#0B2D5C]"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0.45s</span>
                <span>Ideal 0.8–1.5s</span>
                <span>2.0s</span>
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>Repeat Pause Interval</span>
                <span className="font-mono text-[#07834B] font-bold">
                  {((draft.repeatIntervalMs || 5000) / 1000).toFixed(1)} s
                </span>
              </label>
              <input
                type="range"
                min={2500}
                max={12000}
                step={500}
                value={draft.repeatIntervalMs || 5000}
                onChange={(e) => updateGlobal({ repeatIntervalMs: Number(e.target.value) })}
                className="w-full accent-[#07834B]"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>2.5s</span>
                <span>Recommended 4–6s</span>
                <span>12s</span>
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>Subtitle Delay</span>
                <span className="font-mono text-[#0B2D5C] font-bold">{draft.subtitleDelayMs} ms</span>
              </label>
              <input
                type="range"
                min={0}
                max={900}
                step={20}
                value={draft.subtitleDelayMs}
                onChange={(e) => updateGlobal({ subtitleDelayMs: Number(e.target.value) })}
                className="w-full accent-[#0B2D5C]"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0ms</span>
                <span>260ms</span>
                <span>900ms</span>
              </div>
            </div>
          </div>

          {/* 3D Depth, Sweep & Glow Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>3D Depth</span>
                <span className="font-mono text-[#0B2D5C] font-bold">
                  {draft.depthIntensity ?? 58}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.depthIntensity ?? 58}
                onChange={(e) => updateGlobal({ depthIntensity: Number(e.target.value) })}
                className="w-full accent-[#0B2D5C]"
              />
            </div>

            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>Light Sweep</span>
                <span className="font-mono text-[#07834B] font-bold">
                  {draft.lightSweepIntensity ?? 55}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.lightSweepIntensity ?? 55}
                onChange={(e) => updateGlobal({ lightSweepIntensity: Number(e.target.value) })}
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span>Glow Intensity</span>
                <span className="font-mono text-[#07834B] font-bold">
                  {draft.glowIntensity ?? 42}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.glowIntensity ?? 42}
                onChange={(e) => updateGlobal({ glowIntensity: Number(e.target.value) })}
                className="w-full accent-[#07834B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Sliding Direction</label>
              <select
                value={draft.direction}
                onChange={(e) =>
                  updateGlobal({ direction: e.target.value as HeadingAnimationDirection })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold bg-white"
              >
                {DIRECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">
                Highlight / Sweep Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.highlightColor}
                  onChange={(e) => updateGlobal({ highlightColor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {BRAND_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      onClick={() => updateGlobal({ highlightColor: sw.hex })}
                      className={`w-6 h-6 rounded-md border cursor-pointer ${
                        draft.highlightColor.toUpperCase() === sw.hex
                          ? 'ring-2 ring-offset-1 ring-[#0B2D5C] border-slate-900'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* All 10 Animation Styles Selector */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h4 className="text-sm font-bold text-slate-950">
              10 Cinematic 3D Text Animation Styles
            </h4>
            <span className="text-[11px] font-bold text-[#07834B]">Global Default Style</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CINEMATIC_EFFECT_CATALOG.map((opt) => {
              const selected = activeCanonicalEffect === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`style-option-${opt.value}`}
                  onClick={() => updateGlobal({ effect: opt.value })}
                  className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? 'border-[#07834B] bg-emerald-50/70 ring-1 ring-[#07834B]'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="font-bold text-slate-900 text-xs">{opt.label}</div>
                  <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dedicated Company Logo 3D Animation Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#07834B]" />
              <span>Company Logo 3D Animation Settings (Contact Us, Footer &amp; Banners)</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Animates the exact original KitchKraft Industries logo with smooth 3D rotation, studio metallic reflection, and soft navy/emerald glow without modifying artwork or proportions.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              data-testid="toggle-logo-3d-anim"
              checked={logoDraft.enabled}
              onChange={(e) => updateLogoSettings({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#07834B]"
            />
            <span className="font-bold text-slate-900">Enable Logo 3D Animation</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-[#061529] via-[#0B2D5C] to-[#081F3F] p-6 flex flex-col items-center justify-center gap-4 border border-slate-800">
            <CinematicLogo3D
              pageKey="contact"
              sectionKey="contact.logo"
              size="lg"
              variant="white"
              overrideLogoConfig={logoDraft}
              animationKey={logoReplayCounter}
              data-testid="admin-logo-3d-preview"
            />
            <button
              type="button"
              onClick={() => setLogoReplayCounter((c) => c + 1)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] inline-flex items-center gap-1.5 border border-white/15 cursor-pointer"
            >
              <Play className="w-3 h-3 text-emerald-400" />
              <span>Replay Logo 3D</span>
            </button>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LOGO_ANIMATION_STYLES.map((st) => {
                const selected = logoDraft.style === st.value;
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => updateLogoSettings({ style: st.value as LogoAnimationStyle })}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#0B2D5C] bg-blue-50/70 ring-1 ring-[#0B2D5C]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="font-bold text-slate-900 text-xs">{st.label}</div>
                    <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                      {st.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                  <span>Duration</span>
                  <span className="font-mono text-[#0B2D5C] font-bold">
                    {logoDraft.durationMs}ms
                  </span>
                </label>
                <input
                  type="range"
                  min={800}
                  max={3600}
                  step={100}
                  value={logoDraft.durationMs}
                  onChange={(e) => updateLogoSettings({ durationMs: Number(e.target.value) })}
                  className="w-full accent-[#0B2D5C]"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                  <span>Repeat Pause</span>
                  <span className="font-mono text-[#07834B] font-bold">
                    {(logoDraft.repeatIntervalMs / 1000).toFixed(1)}s
                  </span>
                </label>
                <input
                  type="range"
                  min={4000}
                  max={16000}
                  step={500}
                  value={logoDraft.repeatIntervalMs}
                  onChange={(e) =>
                    updateLogoSettings({ repeatIntervalMs: Number(e.target.value) })
                  }
                  className="w-full accent-[#07834B]"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                  <span>3D Depth</span>
                  <span className="font-mono text-[#0B2D5C] font-bold">
                    {logoDraft.depthIntensity}%
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={logoDraft.depthIntensity}
                  onChange={(e) => updateLogoSettings({ depthIntensity: Number(e.target.value) })}
                  className="w-full accent-[#0B2D5C]"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                  <span>Studio Glow</span>
                  <span className="font-mono text-[#07834B] font-bold">
                    {logoDraft.glowIntensity}%
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={logoDraft.glowIntensity}
                  onChange={(e) => updateLogoSettings({ glowIntensity: Number(e.target.value) })}
                  className="w-full accent-[#07834B]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section-Wise Animation Control List */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0B2D5C]" />
              <span>Section-Wise Animation Manager ({CINEMATIC_SECTION_REGISTRY.length} Sections)</span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Enable, disable, or customize any heading section independently across Home, About Us (Work Process, Vision, Mission), Products, Industrial Machinery, Ice Cream Machine, 3D Showroom, Contact Us, and Footer.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SECTION_FILTER_PAGES.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSectionFilter(tab.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  sectionFilter === tab.key
                    ? 'bg-[#0B2D5C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                <th className="py-2 pr-3">Page</th>
                <th className="py-2 px-3">Section</th>
                <th className="py-2 px-3">Enabled</th>
                <th className="py-2 px-3">Animation Style</th>
                <th className="py-2 px-3">Duration (ms)</th>
                <th className="py-2 px-3">Pause (ms)</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSections.map((sec) => {
                const secOv = draft.sectionOverrides?.[sec.key];
                const resolved = resolveHeadingAnimationForSection(draft, sec.pageKey, sec.key);
                const hasCustom = Boolean(secOv && Object.keys(secOv).length > 0);
                const isLogo = sec.tier === 'logo';

                return (
                  <tr key={sec.key} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-3 font-bold text-slate-700 whitespace-nowrap">
                      {sec.pageLabel}
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-bold text-slate-900">{sec.sectionLabel}</div>
                      <div className="text-[10px] font-mono text-slate-400">{sec.key}</div>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={secOv?.enabled !== undefined ? secOv.enabled : resolved.enabled}
                        onChange={(e) =>
                          updateSectionOverride(sec.key, { enabled: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#07834B]"
                      />
                    </td>
                    <td className="py-2 px-3">
                      {isLogo ? (
                        <span className="text-[11px] font-semibold text-blue-700">
                          Uses Logo 3D Style ({logoDraft.style})
                        </span>
                      ) : (
                        <select
                          value={
                            secOv?.effect
                              ? canonicalizeHeadingEffect(secOv.effect)
                              : resolved.effect
                          }
                          onChange={(e) =>
                            updateSectionOverride(sec.key, {
                              effect: e.target.value as HeadingAnimationEffect,
                            })
                          }
                          className="px-2 py-1 border border-slate-300 rounded-md bg-white text-xs"
                        >
                          {CINEMATIC_EFFECT_CATALOG.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.shortLabel}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={450}
                        max={3000}
                        step={50}
                        disabled={isLogo}
                        value={secOv?.durationMs ?? resolved.speedMs}
                        onChange={(e) =>
                          updateSectionOverride(sec.key, { durationMs: Number(e.target.value) })
                        }
                        className="w-20 px-2 py-1 border border-slate-300 rounded-md text-xs font-mono disabled:opacity-40"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={2500}
                        max={16000}
                        step={500}
                        value={secOv?.repeatIntervalMs ?? resolved.repeatIntervalMs}
                        onChange={(e) =>
                          updateSectionOverride(sec.key, {
                            repeatIntervalMs: Number(e.target.value),
                          })
                        }
                        className="w-20 px-2 py-1 border border-slate-300 rounded-md text-xs font-mono"
                      />
                    </td>
                    <td className="py-2 pl-3 text-right whitespace-nowrap space-x-1.5">
                      {!isLogo && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewPage(sec.pageKey);
                            setPreviewSectionKey(sec.key);
                            setReplayCounter((c) => c + 1);
                          }}
                          className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>
                      )}
                      {hasCustom && (
                        <button
                          type="button"
                          onClick={() => clearSectionOverride(sec.key)}
                          className="px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[11px] cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Page Override Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div>
          <h4 className="text-sm font-bold text-slate-950">Per-Page Animation Overrides</h4>
          <p className="text-[11px] text-slate-500">
            By default every page inherits Global Settings and its section defaults. Switch any page to Custom Override to control that page&apos;s headings, repeat cycle, or disable animations for that page entirely.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                <th className="py-2 pr-3">Website Page</th>
                <th className="py-2 px-3">Mode</th>
                <th className="py-2 px-3">Enabled</th>
                <th className="py-2 px-3">Subtitle</th>
                <th className="py-2 px-3">Repeat</th>
                <th className="py-2 px-3">Style</th>
                <th className="py-2 pl-3">Speed (ms)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {HEADING_ANIMATION_PAGES.map((page) => {
                const ov = draft.pageOverrides?.[page.key];
                const isCustom = ov?.useGlobal === false;
                const eff = resolveHeadingAnimationForPage(draft, page.key);

                return (
                  <tr key={page.key} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-bold text-slate-900 whitespace-nowrap">
                      {page.label}
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={isCustom ? 'custom' : 'global'}
                        onChange={(e) => {
                          const nextCustom = e.target.value === 'custom';
                          updatePageOverride(page.key, {
                            useGlobal: !nextCustom,
                            enabled: eff.enabled,
                            subtitleEnabled: eff.subtitleEnabled,
                            repeatingEnabled: eff.repeatingEnabled,
                            effect: eff.effect,
                            speedMs: eff.speedMs,
                            repeatIntervalMs: eff.repeatIntervalMs,
                            subtitleDelayMs: eff.subtitleDelayMs,
                            direction: eff.direction,
                          });
                        }}
                        className="px-2 py-1 border border-slate-300 rounded-md bg-white text-xs font-semibold"
                      >
                        <option value="global">Use Global</option>
                        <option value="custom">Custom Override</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        disabled={!isCustom}
                        checked={eff.enabled}
                        onChange={(e) => updatePageOverride(page.key, { enabled: e.target.checked })}
                        className="w-4 h-4 accent-[#07834B] disabled:opacity-40"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        disabled={!isCustom}
                        checked={eff.subtitleEnabled}
                        onChange={(e) =>
                          updatePageOverride(page.key, { subtitleEnabled: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#07834B] disabled:opacity-40"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        disabled={!isCustom}
                        checked={eff.repeatingEnabled}
                        onChange={(e) =>
                          updatePageOverride(page.key, { repeatingEnabled: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#07834B] disabled:opacity-40"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        disabled={!isCustom}
                        value={eff.effect}
                        onChange={(e) =>
                          updatePageOverride(page.key, {
                            effect: e.target.value as HeadingAnimationEffect,
                          })
                        }
                        className="px-2 py-1 border border-slate-300 rounded-md bg-white text-xs disabled:opacity-50"
                      >
                        {CINEMATIC_EFFECT_CATALOG.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.shortLabel}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pl-3">
                      <input
                        type="number"
                        min={450}
                        max={2500}
                        step={50}
                        disabled={!isCustom}
                        value={eff.speedMs}
                        onChange={(e) =>
                          updatePageOverride(page.key, { speedMs: Number(e.target.value) })
                        }
                        className="w-20 px-2 py-1 border border-slate-300 rounded-md text-xs font-mono disabled:opacity-50"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
