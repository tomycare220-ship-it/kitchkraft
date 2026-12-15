import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { UserSession, WebsiteSettings, WhatsAppChatSettings } from '../../types';
import { api } from '../../utils/api';
import {
  buildWhatsAppChatUrl,
  buildWhatsAppPrefilledMessage,
  DEFAULT_WHATSAPP_CHAT_SETTINGS,
  normalizeWhatsAppDigits,
  OFFICIAL_WHATSAPP_NUMBER,
  validateAndSanitizeWhatsAppSettings,
} from '../../utils/whatsappChat';
import { FloatingWhatsAppButton, OfficialWhatsAppIcon } from '../common/FloatingWhatsAppButton';

interface WhatsAppSettingsAdminProps {
  currentUser: UserSession;
  settings: WebsiteSettings;
  onSettingsUpdated: (updatedSettings: WebsiteSettings) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const PREVIEW_PAGES = [
  { id: 'home', label: 'Home' },
  { id: 'catalog', label: 'Products' },
  { id: 'ice-cream-machine', label: 'Ice Cream Machine' },
  { id: 'industrial-machinery', label: 'Industrial Machinery' },
  { id: '3d-showcase', label: '3D Showroom' },
  { id: 'contact', label: 'Contact Us' },
] as const;

const SPEED_PRESETS = [
  { label: '1.5s Fast', value: 1.5 },
  { label: '2.0s Default', value: 2 },
  { label: '2.5s Smooth', value: 2.5 },
  { label: '3.0s Calm', value: 3 },
  { label: '4.0s Slow', value: 4 },
] as const;

export const WhatsAppSettingsAdmin: React.FC<WhatsAppSettingsAdminProps> = ({
  currentUser,
  settings,
  onSettingsUpdated,
  onNotify,
}) => {
  const isSuperAdmin =
    currentUser.role === 'super_admin' || currentUser.role === 'admin';

  const savedConfig: WhatsAppChatSettings = useMemo(
    () => ({
      ...DEFAULT_WHATSAPP_CHAT_SETTINGS,
      ...(settings.whatsappChat || {}),
    }),
    [settings.whatsappChat]
  );

  const [draft, setDraft] = useState<WhatsAppChatSettings>(savedConfig);
  const [previewPageId, setPreviewPageId] = useState<string>('catalog');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setDraft(savedConfig);
  }, [savedConfig]);

  const validation = useMemo(
    () => validateAndSanitizeWhatsAppSettings(draft, DEFAULT_WHATSAPP_CHAT_SETTINGS),
    [draft]
  );

  const isDirty = useMemo(
    () =>
      draft.enabled !== savedConfig.enabled ||
      draft.phoneNumber.trim() !== savedConfig.phoneNumber.trim() ||
      draft.defaultMessage.trim() !== savedConfig.defaultMessage.trim() ||
      draft.chatTalkAnimationEnabled !== savedConfig.chatTalkAnimationEnabled ||
      draft.pulseEffectEnabled !== savedConfig.pulseEffectEnabled ||
      Number(draft.animationSpeedSeconds) !== Number(savedConfig.animationSpeedSeconds) ||
      draft.position !== savedConfig.position ||
      Boolean(draft.includePageContext ?? true) !==
        Boolean(savedConfig.includePageContext ?? true),
    [draft, savedConfig]
  );

  const selectedPreviewPage =
    PREVIEW_PAGES.find((p) => p.id === previewPageId) || PREVIEW_PAGES[1];

  const normalizedDigits = normalizeWhatsAppDigits(draft.phoneNumber);
  const previewPrefilledMessage = useMemo(
    () =>
      buildWhatsAppPrefilledMessage({
        baseMessage: draft.defaultMessage,
        pageName: selectedPreviewPage.label,
        pageUrl: 'www.kitchkraft.in',
        includePageContext: draft.includePageContext !== false,
      }),
    [draft.defaultMessage, draft.includePageContext, selectedPreviewPage.label]
  );

  const previewUrl = useMemo(
    () =>
      buildWhatsAppChatUrl({
        phoneNumber: draft.phoneNumber,
        baseMessage: draft.defaultMessage,
        pageName: selectedPreviewPage.label,
        pageUrl: 'www.kitchkraft.in',
        includePageContext: draft.includePageContext !== false,
      }),
    [draft.phoneNumber, draft.defaultMessage, draft.includePageContext, selectedPreviewPage.label]
  );

  const handleSave = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (!isSuperAdmin) {
      setErrorMsg('Only authorized Super Admin accounts can update WhatsApp Live Chat settings.');
      return;
    }
    if (!validation.valid) {
      setErrorMsg(validation.errors.join(' '));
      return;
    }

    setSaving(true);
    try {
      const result = await api.updateWhatsAppSettings(draft);
      onSettingsUpdated(result.settings);
      setDraft(result.whatsappChat);
      const msg = `WhatsApp Live Chat settings saved and applied across all website pages (${result.whatsappChat.phoneNumber}).`;
      setStatusMsg(msg);
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not save WhatsApp Live Chat settings.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (!isSuperAdmin) return;
    setResetting(true);
    try {
      const result = await api.resetWhatsAppSettings();
      onSettingsUpdated(result.settings);
      setDraft(result.whatsappChat);
      setConfirmResetOpen(false);
      const msg = `Reset to default settings (${OFFICIAL_WHATSAPP_NUMBER}).`;
      setStatusMsg(msg);
      onNotify?.(msg, 'info');
    } catch (err: any) {
      const msg = err?.message || 'Could not reset WhatsApp Live Chat settings.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setResetting(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="max-w-3xl bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Super Admin Access Required</h2>
            <p className="text-sm text-slate-600 mt-1">
              Only authorized Super Admin users can configure the global Floating WhatsApp Live Chat settings.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            WhatsApp Chat Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Configure the global floating WhatsApp live chat button displayed across every KitchKraft website page.
          </p>
          {savedConfig.updatedAt && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Last saved by {savedConfig.updatedBy || 'Super Admin'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {new Date(savedConfig.updatedAt).toLocaleString('en-IN')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{savedConfig.phoneNumber}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setConfirmResetOpen((prev) => !prev)}
            disabled={saving || resetting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || resetting || !validation.valid}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#07834B] hover:bg-[#05683B] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Inline Reset Confirmation Bar (No window.confirm) */}
      {confirmResetOpen && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Reset WhatsApp Live Chat to official KitchKraft defaults?</p>
              <p className="text-amber-800 mt-0.5">
                This restores number <span className="font-mono font-semibold">{OFFICIAL_WHATSAPP_NUMBER}</span>, the official welcome enquiry message, 2.0s alternating CHAT TALK animation, pulse glow, and bottom-right placement.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(false)}
              disabled={resetting}
              className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              disabled={resetting}
              className="px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {resetting ? 'Resetting...' : 'Confirm Reset'}
            </button>
          </div>
        </div>
      )}

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && !errorMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Two-Column Settings + Live Preview Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: CONFIGURATION CONTROLS */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {/* 1. Enable / Disable Master Toggle */}
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Enable Floating WhatsApp Button
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Show the floating WhatsApp live chat button globally across every website page for all visitors.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.enabled}
              aria-label="Enable Floating WhatsApp Button"
              onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#07834B] ${
                draft.enabled ? 'bg-[#07834B]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  draft.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* 2. Official WhatsApp Business Number */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="kk-wa-phone-input"
                className="text-sm font-semibold text-slate-900"
              >
                WhatsApp Business Number
              </label>
              <span className="text-xs text-slate-500 font-mono">
                Default: {OFFICIAL_WHATSAPP_NUMBER}
              </span>
            </div>
            <input
              id="kk-wa-phone-input"
              type="tel"
              value={draft.phoneNumber}
              onChange={(e) => setDraft((prev) => ({ ...prev, phoneNumber: e.target.value }))}
              placeholder="+91 9431892187"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#07834B]/30 focus:border-[#07834B]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Click-to-chat endpoint:{' '}
                <span className="font-mono font-medium text-slate-800">
                  https://wa.me/{normalizedDigits}
                </span>
              </span>
              <span>Country code 91 applied automatically</span>
            </div>
          </div>

          {/* 3. Default Welcome Message */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="kk-wa-message-input"
                className="text-sm font-semibold text-slate-900"
              >
                Default Prefilled Welcome Message
              </label>
              <span className="text-xs text-slate-500 tabular-nums">
                {draft.defaultMessage.length} / 600 chars
              </span>
            </div>
            <textarea
              id="kk-wa-message-input"
              rows={3}
              maxLength={600}
              value={draft.defaultMessage}
              onChange={(e) => setDraft((prev) => ({ ...prev, defaultMessage: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#07834B]/30 focus:border-[#07834B]"
            />
            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.includePageContext !== false}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, includePageContext: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#07834B] focus:ring-[#07834B]"
              />
              <span>
                Automatically append current website page name and URL to the prefilled message
              </span>
            </label>
          </div>

          {/* 4 & 5. Animation Toggles */}
          <div className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Animation & Visual Effects</h2>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  CHAT TALK Alternating Animation
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Smoothly alternate between the official WhatsApp logo and the green-and-white CHAT TALK bubble.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.chatTalkAnimationEnabled}
                aria-label="Enable CHAT TALK Alternating Animation"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    chatTalkAnimationEnabled: !prev.chatTalkAnimationEnabled,
                  }))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#07834B] ${
                  draft.chatTalkAnimationEnabled ? 'bg-[#07834B]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    draft.chatTalkAnimationEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  Blinking Glow & Soft Pulse Effect
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Display a subtle emerald halo pulse and cinematic glow shimmer (automatically disabled for reduced-motion visitors).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.pulseEffectEnabled}
                aria-label="Enable Blinking Glow and Pulse Effect"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    pulseEffectEnabled: !prev.pulseEffectEnabled,
                  }))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#07834B] ${
                  draft.pulseEffectEnabled ? 'bg-[#07834B]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    draft.pulseEffectEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 6. Animation Speed */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="kk-wa-speed-range"
                className="text-sm font-semibold text-slate-900"
              >
                Animation Speed (Per State)
              </label>
              <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                {Number(draft.animationSpeedSeconds).toFixed(1)}s per state ·{' '}
                {(Number(draft.animationSpeedSeconds) * 2).toFixed(1)}s full cycle
              </span>
            </div>
            <input
              id="kk-wa-speed-range"
              type="range"
              min={1}
              max={6}
              step={0.5}
              value={draft.animationSpeedSeconds}
              disabled={!draft.chatTalkAnimationEnabled}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  animationSpeedSeconds: Number(e.target.value),
                }))
              }
              className="w-full accent-[#07834B] cursor-pointer disabled:opacity-40"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {SPEED_PRESETS.map((preset) => {
                const active = Number(draft.animationSpeedSeconds) === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    disabled={!draft.chatTalkAnimationEnabled}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, animationSpeedSeconds: preset.value }))
                    }
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      active
                        ? 'bg-[#0B2D5C] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7. Floating Button Position */}
          <div className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Floating Button Position</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    value: 'bottom-right' as const,
                    label: 'Bottom Right (Default)',
                    detail: 'Standard ergonomic thumb & desktop corner',
                  },
                  {
                    value: 'bottom-left' as const,
                    label: 'Bottom Left',
                    detail: 'Alternative left corner alignment',
                  },
                ] as const
              ).map((opt) => {
                const selected = draft.position === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, position: opt.value }))}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#07834B] bg-emerald-50/60 text-slate-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900">{opt.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{opt.detail}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE INTERACTIVE PREVIEW & MESSAGE INSPECTOR */}
        <div className="lg:col-span-5 space-y-5">
          {/* Interactive Live Preview Stage */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Live Button Preview</h2>
                <p className="text-xs text-slate-500">
                  {draft.enabled
                    ? 'Active on all public pages'
                    : 'Currently disabled (hidden on public website)'}
                </p>
              </div>
              {isDirty && (
                <span className="text-xs font-semibold text-amber-700">Unsaved changes</span>
              )}
            </div>

            {/* Simulated KitchKraft Website Viewport */}
            <div className="relative h-[270px] bg-slate-100 overflow-hidden select-none">
              {/* Mini simulated header */}
              <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-extrabold tracking-wide text-[#0B2D5C]">
                  KITCHKRAFT INDUSTRIES PVT. LTD.
                </span>
                <span className="text-[10px] font-mono text-slate-400">www.kitchkraft.in</span>
              </div>
              <div className="bg-[#0B2D5C] border-b-2 border-[#07834B] px-4 py-1.5 flex items-center gap-3 text-[10px] font-semibold text-white/85">
                <span>Home</span>
                <span>Products</span>
                <span>Ice Cream Machine</span>
                <span>3D Showroom</span>
              </div>

              {/* Subtle page wireframe placeholder */}
              <div className="p-4 space-y-2.5 opacity-60 pointer-events-none">
                <div className="h-3.5 w-44 rounded bg-slate-300" />
                <div className="h-2.5 w-64 rounded bg-slate-200" />
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  <div className="h-16 rounded-lg bg-white border border-slate-200" />
                  <div className="h-16 rounded-lg bg-white border border-slate-200" />
                  <div className="h-16 rounded-lg bg-white border border-slate-200" />
                </div>
              </div>

              {/* Disabled Overlay Note */}
              {!draft.enabled && (
                <div className="absolute inset-0 bg-slate-900/10 flex items-center justify-center pointer-events-none">
                  <div className="bg-white/95 border border-slate-200 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs">
                    Button is disabled — toggle Enable above to publish live
                  </div>
                </div>
              )}

              {/* Actual FloatingWhatsAppButton in Preview Mode */}
              <div className={!draft.enabled ? 'opacity-35' : ''}>
                <FloatingWhatsAppButton
                  config={draft}
                  activeView={selectedPreviewPage.id}
                  previewPageName={selectedPreviewPage.label}
                  previewMode
                />
              </div>
            </div>

            {/* Preview Context Page Selector & Test Link */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="kk-wa-preview-page"
                  className="text-xs font-semibold text-slate-700"
                >
                  Simulate Visitor Page:
                </label>
                <select
                  id="kk-wa-preview-page"
                  value={previewPageId}
                  onChange={(e) => setPreviewPageId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:border-[#07834B]"
                >
                  {PREVIEW_PAGES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Prefilled WhatsApp Message Preview
                </p>
                <pre className="text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
                  {previewPrefilledMessage}
                </pre>
              </div>

              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#07834B] bg-white hover:bg-emerald-50 text-[#07834B] text-xs font-semibold transition-colors"
              >
                <OfficialWhatsAppIcon className="w-4 h-4" />
                <span>Test Direct WhatsApp Link</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Direct URL Verification Summary */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-semibold text-slate-900">Generated Direct Chat URL</h3>
            <p className="text-[11px] font-mono text-slate-600 break-all bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              {previewUrl}
            </p>
            <p className="text-[11px] text-slate-500">
              Works directly with WhatsApp Mobile (Android &amp; iOS), WhatsApp Desktop, and WhatsApp Web without requiring customer login.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
