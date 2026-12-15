import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  LayoutGrid,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Sun,
  Undo2,
} from 'lucide-react';
import {
  DigitalDateFormat,
  DigitalHeaderAlignment,
  DigitalHeaderElementKey,
  DigitalHeaderSettings,
  DigitalHeaderSpacing,
  WebsiteSettings,
  WebsiteThemeMode,
} from '../../types';
import {
  COMPANY_TIMEZONE_OPTIONS,
  DEFAULT_DIGITAL_HEADER_SETTINGS,
  normalizeDigitalHeaderSettings,
  validateAndSanitizeDigitalHeaderSettings,
} from '../../utils/digitalHeader';
import { api } from '../../utils/api';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { DigitalHeaderBar } from '../layout/DigitalHeaderBar';

interface DigitalHeaderSettingsPanelProps {
  settings: WebsiteSettings;
  announcementText?: string;
  onSettingsUpdated: (nextSettings: WebsiteSettings) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const ELEMENT_LABELS: Record<DigitalHeaderElementKey, string> = {
  email: 'Company Email ID',
  themeToggle: 'Dark Theme Toggle Button',
  clock: 'Live Digital Clock',
  date: 'Live Digital Date',
};

const LED_GREEN_PRESETS = [
  { hex: '#22ff88', label: 'Neon LED Green' },
  { hex: '#10b981', label: 'KitchKraft Emerald' },
  { hex: '#4ade80', label: 'Bright Mint LED' },
  { hex: '#00ff9d', label: 'Cyber Jade' },
];

export const DigitalHeaderSettingsPanel: React.FC<DigitalHeaderSettingsPanelProps> = ({
  settings,
  announcementText,
  onSettingsUpdated,
  onNotify,
}) => {
  const initialNormalized = useMemo(
    () => normalizeDigitalHeaderSettings(settings.digitalHeader),
    [settings.digitalHeader]
  );

  const [draft, setDraft] = useState<DigitalHeaderSettings>(initialNormalized);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(initialNormalized));
  const [previewTheme, setPreviewTheme] = useState<WebsiteThemeMode>(initialNormalized.defaultTheme);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync if settings.digitalHeader changed externally when not dirty
  const isDirty = useMemo(() => JSON.stringify(draft) !== savedSnapshot, [draft, savedSnapshot]);
  useUnsavedChanges(isDirty);

  useEffect(() => {
    const incoming = normalizeDigitalHeaderSettings(settings.digitalHeader);
    const incomingStr = JSON.stringify(incoming);
    if (!isDirty && incomingStr !== savedSnapshot) {
      setDraft(incoming);
      setSavedSnapshot(incomingStr);
    }
  }, [settings.digitalHeader, isDirty, savedSnapshot]);

  const updateField = useCallback(
    <K extends keyof DigitalHeaderSettings>(key: K, value: DigitalHeaderSettings[K]) => {
      setDraft((prev) => ({ ...prev, [key]: value }));
      setErrorMsg(null);
      setSuccessMsg(null);
    },
    []
  );

  const moveElement = (index: number, delta: -1 | 1) => {
    setDraft((prev) => {
      const nextOrder = [...prev.elementOrder];
      const target = index + delta;
      if (target < 0 || target >= nextOrder.length) return prev;
      [nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]];
      return { ...prev, elementOrder: nextOrder };
    });
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSave = async () => {
    const validation = validateAndSanitizeDigitalHeaderSettings(draft, DEFAULT_DIGITAL_HEADER_SETTINGS);
    if (!validation.valid) {
      const msg = validation.errors.join(' ');
      setErrorMsg(msg);
      onNotify(msg, 'error');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.updateDigitalHeaderSettings(validation.sanitized);
      const saved = normalizeDigitalHeaderSettings(res.digitalHeader);
      setDraft(saved);
      setSavedSnapshot(JSON.stringify(saved));
      onSettingsUpdated(res.settings);
      const msg = 'Digital Header, Live Clock, Date & Theme settings saved and published live.';
      setSuccessMsg(msg);
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Digital Header settings. Your edits were preserved.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setResetting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.resetDigitalHeaderSettings();
      const restored = normalizeDigitalHeaderSettings(res.digitalHeader);
      setDraft(restored);
      setSavedSnapshot(JSON.stringify(restored));
      setPreviewTheme(restored.defaultTheme);
      onSettingsUpdated(res.settings);
      const msg = 'Restored official KitchKraft default Digital Header & Theme settings.';
      setSuccessMsg(msg);
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to restore default settings.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleDiscard = () => {
    try {
      const prev = JSON.parse(savedSnapshot) as DigitalHeaderSettings;
      setDraft(prev);
      setErrorMsg(null);
      setSuccessMsg(null);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5 text-xs" data-testid="digital-header-settings-panel">
      {/* Top Action Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#07834B]" />
            <span>Global Header — Digital Clock, Date &amp; Theme Settings</span>
            {isDirty && (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                Unsaved Changes
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Control the topmost header bar elements, real-time LED digital clock &amp; date, cinematic 3D effects, and website-wide Light / Dark Theme behavior.
          </p>
          {draft.updatedAt && (
            <p className="text-[11px] text-slate-400 mt-1">
              Last published {new Date(draft.updatedAt).toLocaleString()} by{' '}
              <strong className="text-slate-600">{draft.updatedBy || 'Super Admin'}</strong>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving || resetting}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          )}
          <button
            type="button"
            data-testid="digital-header-reset-btn"
            onClick={() => void handleRestoreDefaults()}
            disabled={saving || resetting}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            <span>Restore Default Settings</span>
          </button>
          <button
            type="button"
            data-testid="digital-header-save-btn"
            onClick={() => void handleSave()}
            disabled={saving || resetting}
            className="px-4 py-2 rounded-xl bg-[#07834B] hover:bg-[#05683B] text-white font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {/* Status Messages */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && !errorMsg && (
        <div
          role="status"
          data-testid="digital-header-save-success"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* LIVE PREVIEW BEFORE PUBLISH */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#07834B]" />
              <span>Live Preview Before Publish</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Changes below preview immediately in real time. Click <strong>Save Changes</strong> to publish live across KitchKraft.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  previewViewport === 'desktop' ? 'bg-[#0F294D] text-white' : 'text-slate-600'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  previewViewport === 'mobile' ? 'bg-[#0F294D] text-white' : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPreviewTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {previewTheme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Preview Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Preview Dark</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Preview Stage Frame */}
        <div
          className={`mx-auto rounded-xl border border-slate-300 overflow-hidden shadow-inner transition-all ${
            previewViewport === 'mobile' ? 'max-w-[390px]' : 'w-full'
          }`}
        >
          <DigitalHeaderBar
            email={settings.email}
            gstin={settings.gstin}
            announcementText={announcementText}
            overrideSettings={draft}
            overrideTheme={previewTheme}
            onOverrideToggleTheme={() => setPreviewTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            isPreview
          />

          {/* Live Theme Palette Preview Card */}
          <div
            className="kk-preserve-light p-4 transition-colors"
            style={{
              backgroundColor: previewTheme === 'dark' ? draft.darkBackgroundColor : '#f8fafc',
              color: previewTheme === 'dark' ? draft.darkTextColor : '#0f172a',
              transitionDuration: `${draft.themeTransitionMs}ms`,
            }}
          >
            <div
              className="rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: previewTheme === 'dark' ? draft.darkSurfaceColor : '#ffffff',
                borderColor: previewTheme === 'dark' ? draft.darkBorderColor : '#e2e8f0',
              }}
            >
              <div>
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: previewTheme === 'dark' ? draft.darkAccentColor : '#07834B' }}
                >
                  Live {previewTheme === 'dark' ? 'Dark' : 'Light'} Theme Surface Preview
                </div>
                <div className="text-sm font-extrabold mt-0.5">
                  KitchKraft Commercial Kitchen &amp; Industrial Machinery
                </div>
                <p className="text-[11px] opacity-75 mt-0.5">
                  Previewing card contrast, border color, typography legibility, and accent highlight.
                </p>
              </div>
              <span
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white shrink-0 text-center"
                style={{ backgroundColor: previewTheme === 'dark' ? draft.darkAccentColor : '#07834B' }}
              >
                Request Quotation
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION A: HEADER ELEMENTS & LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <LayoutGrid className="w-4 h-4 text-[#0F294D]" />
            <span>A. Header Elements, Order &amp; Alignment</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                ['showEmail', 'Show Company Email ID'],
                ['showThemeToggle', 'Show Dark Theme Toggle'],
                ['showClock', 'Show Live Digital Clock'],
                ['showDate', 'Show Live Digital Date'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer"
              >
                <span className="font-semibold text-slate-800">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(draft[field])}
                  onChange={(e) => updateField(field, e.target.checked)}
                  className="w-4 h-4 accent-[#07834B] cursor-pointer"
                />
              </label>
            ))}
          </div>

          {/* Element Ordering */}
          <div>
            <label className="block font-bold text-slate-700 mb-2">
              Element Display Order (Left to Right)
            </label>
            <div className="space-y-1.5">
              {draft.elementOrder.map((key, idx) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#0F294D] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-slate-800">{ELEMENT_LABELS[key]}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveElement(idx, -1)}
                      aria-label={`Move ${ELEMENT_LABELS[key]} left`}
                      className="p-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.elementOrder.length - 1}
                      onClick={() => moveElement(idx, 1)}
                      aria-label={`Move ${ELEMENT_LABELS[key]} right`}
                      className="p-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Element Spacing</label>
              <select
                value={draft.spacing}
                onChange={(e) => updateField('spacing', e.target.value as DigitalHeaderSpacing)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="compact">Compact</option>
                <option value="normal">Normal (Balanced)</option>
                <option value="relaxed">Relaxed (Wide)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Alignment</label>
              <select
                value={draft.alignment}
                onChange={(e) => updateField('alignment', e.target.value as DigitalHeaderAlignment)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="right">Right Aligned (Default)</option>
                <option value="center">Center Aligned</option>
                <option value="space-between">Space Between</option>
              </select>
            </div>
          </div>
        </div>

        {/* SECTION E: CINEMATIC EFFECTS */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Sparkles className="w-4 h-4 text-[#07834B]" />
            <span>E. Cinematic 3D, Neon Glow &amp; Light Sweep Effects</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                ['enable3DEffect', 'Enable 3D Depth Bezel'],
                ['enableNeonGlow', 'Enable Neon LED Glow'],
                ['enableMetallicSweep', 'Enable Metallic Light Sweep'],
                ['enableSoftPulse', 'Enable Soft Brightness Pulse'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer"
              >
                <span className="font-semibold text-slate-800">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(draft[field])}
                  onChange={(e) => updateField(field, e.target.checked)}
                  className="w-4 h-4 accent-[#07834B] cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Metallic Sweep Cycle Duration</span>
                <span className="font-mono text-[#07834B]">{draft.cinematicDurationSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={1.5}
                max={12}
                step={0.5}
                value={draft.cinematicDurationSec}
                onChange={(e) => updateField('cinematicDurationSec', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Overall Cinematic Glow Intensity</span>
                <span className="font-mono text-[#07834B]">{draft.cinematicIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.cinematicIntensity}
                onChange={(e) => updateField('cinematicIntensity', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
            <strong>Accessibility &amp; Performance:</strong> All LED animations use GPU-accelerated CSS transforms and automatically respect visitor{' '}
            <code className="font-mono text-[10px]">prefers-reduced-motion</code> preferences with zero layout shift (<code className="font-mono text-[10px]">tabular-nums</code>).
          </div>
        </div>
      </div>

      {/* SECTION B & C: CLOCK SETTINGS & DATE SETTINGS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* B. CLOCK SETTINGS */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Clock className="w-4 h-4 text-[#07834B]" />
            <span>B. Live Digital Clock Settings</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Time Format</label>
              <select
                data-testid="digital-clock-format-select"
                value={draft.clockFormat}
                onChange={(e) => updateField('clockFormat', e.target.value as '12h' | '24h')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="24h">24-Hour (e.g., 14 : 28 : 45)</option>
                <option value="12h">12-Hour (e.g., 02 : 28 : 45 PM)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Timezone Mode</label>
              <select
                value={draft.timezoneMode}
                onChange={(e) =>
                  updateField('timezoneMode', e.target.value as 'visitor_local' | 'company_timezone')
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="visitor_local">Visitor Local Timezone</option>
                <option value="company_timezone">Fixed Company Timezone</option>
              </select>
            </div>
          </div>

          {draft.timezoneMode === 'company_timezone' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Company Timezone (IANA)</label>
              <select
                value={draft.companyTimezone}
                onChange={(e) => updateField('companyTimezone', e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                {COMPANY_TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
              <span className="font-semibold text-slate-800">Show Seconds (:SS)</span>
              <input
                type="checkbox"
                checked={draft.clockShowSeconds}
                onChange={(e) => updateField('clockShowSeconds', e.target.checked)}
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
              <span className="font-semibold text-slate-800">Soft Blinking Colon</span>
              <input
                type="checkbox"
                checked={draft.clockBlinkingColon}
                onChange={(e) => updateField('clockBlinkingColon', e.target.checked)}
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </label>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Clock LED Green Color</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={draft.clockColor}
                onChange={(e) => updateField('clockColor', e.target.value)}
                className="w-9 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
              />
              <input
                type="text"
                value={draft.clockColor}
                onChange={(e) => updateField('clockColor', e.target.value)}
                className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
              {LED_GREEN_PRESETS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  title={p.label}
                  onClick={() => updateField('clockColor', p.hex)}
                  className="w-6 h-6 rounded-md border border-slate-300 cursor-pointer shadow-2xs"
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Font Size</span>
                <span className="font-mono">{draft.clockFontSizePx}px</span>
              </div>
              <input
                type="range"
                min={10}
                max={20}
                step={1}
                value={draft.clockFontSizePx}
                onChange={(e) => updateField('clockFontSizePx', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Glow</span>
                <span className="font-mono">{draft.clockGlowIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.clockGlowIntensity}
                onChange={(e) => updateField('clockGlowIntensity', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Pulse Speed</span>
                <span className="font-mono">{draft.clockAnimationSpeedSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={0.2}
                value={draft.clockAnimationSpeedSec}
                onChange={(e) => updateField('clockAnimationSpeedSec', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
          </div>
        </div>

        {/* C. DATE SETTINGS */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Calendar className="w-4 h-4 text-[#07834B]" />
            <span>C. Live Digital Date Settings</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Date Format</label>
              <select
                value={draft.dateFormat}
                onChange={(e) => updateField('dateFormat', e.target.value as DigitalDateFormat)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="DD/MM/YYYY">DD / MM / YYYY (Default)</option>
                <option value="DD-MM-YYYY">DD - MM - YYYY</option>
                <option value="YYYY-MM-DD">YYYY - MM - DD</option>
                <option value="MMM DD, YYYY">MMM DD, YYYY (e.g. DEC 08, 2026)</option>
              </select>
            </div>
            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer self-end h-[38px]">
              <span className="font-semibold text-slate-800">Show Weekday (MON, TUE)</span>
              <input
                type="checkbox"
                data-testid="digital-date-weekday-checkbox"
                checked={draft.dateShowWeekday}
                onChange={(e) => updateField('dateShowWeekday', e.target.checked)}
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </label>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Date LED Green Color</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={draft.dateColor}
                onChange={(e) => updateField('dateColor', e.target.value)}
                className="w-9 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
              />
              <input
                type="text"
                value={draft.dateColor}
                onChange={(e) => updateField('dateColor', e.target.value)}
                className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
              {LED_GREEN_PRESETS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  title={p.label}
                  onClick={() => updateField('dateColor', p.hex)}
                  className="w-6 h-6 rounded-md border border-slate-300 cursor-pointer shadow-2xs"
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Font Size</span>
                <span className="font-mono">{draft.dateFontSizePx}px</span>
              </div>
              <input
                type="range"
                min={10}
                max={20}
                step={1}
                value={draft.dateFontSizePx}
                onChange={(e) => updateField('dateFontSizePx', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Glow</span>
                <span className="font-mono">{draft.dateGlowIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.dateGlowIntensity}
                onChange={(e) => updateField('dateGlowIntensity', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Pulse Speed</span>
                <span className="font-mono">{draft.dateAnimationSpeedSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={0.2}
                value={draft.dateAnimationSpeedSec}
                onChange={(e) => updateField('dateAnimationSpeedSec', Number(e.target.value))}
                className="w-full accent-[#07834B]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION D: GLOBAL THEME SETTINGS */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <Palette className="w-4 h-4 text-[#0F294D]" />
          <span>D. Website-Wide Light / Dark Theme Settings</span>
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Default Website Theme</label>
            <select
              data-testid="digital-default-theme-select"
              value={draft.defaultTheme}
              onChange={(e) => {
                const next = e.target.value as WebsiteThemeMode;
                updateField('defaultTheme', next);
                setPreviewTheme(next);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
            >
              <option value="light">Light Theme (Default)</option>
              <option value="dark">Dark Theme</option>
            </select>
          </div>

          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer self-end h-[38px]">
            <span className="font-semibold text-slate-800">Allow Visitors to Switch Theme</span>
            <input
              type="checkbox"
              checked={draft.allowUserThemeSwitch}
              onChange={(e) => updateField('allowUserThemeSwitch', e.target.checked)}
              className="w-4 h-4 accent-[#07834B] cursor-pointer"
            />
          </label>

          <div>
            <div className="flex justify-between font-bold text-slate-700 mb-1">
              <span>Theme Transition Speed</span>
              <span className="font-mono">{draft.themeTransitionMs}ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={800}
              step={50}
              value={draft.themeTransitionMs}
              onChange={(e) => updateField('themeTransitionMs', Number(e.target.value))}
              className="w-full accent-[#07834B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          {(
            [
              ['darkBackgroundColor', 'Dark Background'],
              ['darkSurfaceColor', 'Dark Card Surface'],
              ['darkTextColor', 'Dark Primary Text'],
              ['darkBorderColor', 'Dark Border Color'],
              ['darkAccentColor', 'Dark Accent Color'],
            ] as const
          ).map(([field, label]) => (
            <div key={field} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60">
              <label className="block font-bold text-slate-700 text-[11px] mb-1.5">{label}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft[field]}
                  onChange={(e) => updateField(field, e.target.value)}
                  className="w-8 h-7 rounded border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                />
                <input
                  type="text"
                  value={draft[field]}
                  onChange={(e) => updateField(field, e.target.value)}
                  className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
