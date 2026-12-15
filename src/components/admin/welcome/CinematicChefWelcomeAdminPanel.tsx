import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Box,
  CheckCircle2,
  Eye,
  Flag,
  History,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  ChefUniformAppearance,
  ChefWelcomeCameraMovement,
  ChefWelcomeCharacterConfig,
  ChefWelcomeConfig,
  ChefWelcomeDisplayFrequency,
  ChefWelcomeEntryAnimation,
  ChefWelcomeManagerState,
  ChefWelcomeModelMode,
  ChefWelcomeSceneTransition,
  ChefWelcomeTextDirection,
  ChefWelcomeVoiceType,
  UserSession,
  WebsiteSettings,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  createDefaultChefWelcomeConfig,
  DEFAULT_FEMALE_CHEF_STUDIO_URL,
  DEFAULT_MALE_CHEF_STUDIO_URL,
  DEFAULT_STAGE_BACKDROP_URL,
} from '../../../utils/chefWelcomeConfig';
import { OFFICIAL_LOGO_URL, resolveLogoUrl } from '../../../utils/companyProfile';
import { hasEmployeePermission } from '../../../utils/erpRbac';
import { CinematicChefWelcomeIntro } from '../../welcome/CinematicChefWelcomeIntro';

interface CinematicChefWelcomeAdminPanelProps {
  currentUser: UserSession;
  settings: WebsiteSettings;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onPublishedChange?: (config: ChefWelcomeConfig) => void;
}

type AdminWelcomeTab =
  | 'overview'
  | 'chefs'
  | 'flag'
  | 'text'
  | 'audio'
  | 'animation'
  | 'versions';

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function formatDateTime(iso?: string): string {
  if (!iso) return 'Not saved yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CinematicChefWelcomeAdminPanel: React.FC<CinematicChefWelcomeAdminPanelProps> = ({
  currentUser,
  settings,
  onNotify,
  onPublishedChange,
}) => {
  const canManage = hasEmployeePermission(currentUser, 'cms.chef_welcome');
  const resolvedCompanyLogo = resolveLogoUrl(settings.logoUrl);

  const [state, setState] = useState<ChefWelcomeManagerState | null>(null);
  const [draft, setDraft] = useState<ChefWelcomeConfig>(() =>
    createDefaultChefWelcomeConfig(resolvedCompanyLogo)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminWelcomeTab>('overview');
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [publishNote, setPublishNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Upload progress keyed by field identifier
  const [uploadProgress, setUploadProgress] = useState<Record<string, number | null>>({});

  // Live 3D Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  const loadConfig = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await api.getAdminChefWelcomeConfig();
      setState(loaded);
      const nextDraft = deepClone(
        loaded.draft || createDefaultChefWelcomeConfig(resolvedCompanyLogo)
      );
      setDraft(nextDraft);
      setSavedSnapshot(JSON.stringify(nextDraft));
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load Cinematic Welcome Experience Manager.');
    } finally {
      setLoading(false);
    }
  }, [canManage, resolvedCompanyLogo]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const isDirty = useMemo(() => {
    if (!savedSnapshot) return false;
    return JSON.stringify(draft) !== savedSnapshot;
  }, [draft, savedSnapshot]);

  const hasUnpublishedChanges = useMemo(() => {
    if (!state?.published) return false;
    return JSON.stringify(draft) !== JSON.stringify(state.published);
  }, [draft, state]);

  const handleSave = async (mode: 'draft' | 'publish', overrideDraft?: ChefWelcomeConfig) => {
    const payload = overrideDraft || draft;
    setFeedback(null);
    if (mode === 'draft') setSavingDraft(true);
    else setPublishing(true);

    try {
      const updated = await api.saveAdminChefWelcomeConfig(
        payload,
        mode,
        mode === 'publish' ? publishNote.trim() || undefined : undefined
      );
      setState(updated);
      const nextDraft = deepClone(updated.draft);
      setDraft(nextDraft);
      setSavedSnapshot(JSON.stringify(nextDraft));
      if (mode === 'publish') {
        setPublishNote('');
        onPublishedChange?.(updated.published);
      }
      const msg =
        mode === 'publish'
          ? '3D Cinematic Chef Welcome Experience published live to the website.'
          : 'Draft changes saved securely to the database.';
      setFeedback({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || `Failed to ${mode === 'publish' ? 'publish' : 'save'} welcome experience.`;
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setSavingDraft(false);
      setPublishing(false);
    }
  };

  const handleRestoreVersion = async (versionId: string, mode: 'draft' | 'publish') => {
    setRestoringVersionId(`${versionId}:${mode}`);
    setFeedback(null);
    try {
      const updated = await api.restoreAdminChefWelcomeVersion(versionId, mode);
      setState(updated);
      const nextDraft = deepClone(updated.draft);
      setDraft(nextDraft);
      setSavedSnapshot(JSON.stringify(nextDraft));
      if (mode === 'publish') {
        onPublishedChange?.(updated.published);
      }
      const msg =
        mode === 'publish'
          ? 'Previous version restored and published live.'
          : 'Previous version loaded into draft. Preview and publish when ready.';
      setFeedback({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to restore selected version.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setRestoringVersionId(null);
    }
  };

  const handleUploadAsset = async (
    fieldKey: string,
    kind: 'model' | 'audio' | 'image',
    file: File,
    onUploaded: (asset: { url: string; fileName: string }) => void
  ) => {
    setFeedback(null);
    setUploadProgress((prev) => ({ ...prev, [fieldKey]: 4 }));
    try {
      const uploaded = await api.uploadChefWelcomeAsset(file, kind, (pct) => {
        setUploadProgress((prev) => ({ ...prev, [fieldKey]: pct }));
      });
      onUploaded({ url: uploaded.url, fileName: uploaded.fileName });
      const msg = `Uploaded ${uploaded.fileName}. Click "Save Draft" or "Publish / Update" to persist.`;
      setFeedback({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'File upload failed.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setUploadProgress((prev) => ({ ...prev, [fieldKey]: null }));
    }
  };

  const handleTestWebSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setFeedback({ type: 'error', text: 'Speech synthesis is not supported in this browser.' });
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        draft.audio.speechText || draft.welcomeText.text || 'Welcome to KitchKraft.'
      );
      utterance.volume = draft.audio.volume;
      utterance.rate = 0.94;
      utterance.pitch =
        draft.audio.voiceType === 'male' ? 0.88 : draft.audio.voiceType === 'female' ? 1.08 : 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      setFeedback({ type: 'error', text: 'Unable to trigger browser voice preview.' });
    }
  };

  const updateChef = (
    key: 'maleChef' | 'femaleChef',
    patch: Partial<ChefWelcomeCharacterConfig>
  ) => {
    setDraft((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  if (!canManage) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900">Super Admin Access Required</h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Only authorized Super Admins can manage the 3D Cinematic Chef Welcome Experience, character models, flag branding, and welcome voice audio.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-7 h-7 animate-spin text-[#07834B]" />
        <p className="text-sm font-semibold">Loading Cinematic Welcome Experience Manager...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
        <p className="text-sm font-semibold text-rose-800">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadConfig()}
          className="px-4 py-2 rounded-xl bg-[#0B2D5C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Loading
        </button>
      </div>
    );
  }

  const tabs: Array<{ id: AdminWelcomeTab; label: string; icon: React.ComponentType<any> }> = [
    { id: 'overview', label: 'A. Overview & Frequency', icon: Sparkles },
    { id: 'chefs', label: 'B. Male & Female Chefs', icon: Users },
    { id: 'flag', label: 'C. Flag & Logo Design Settings', icon: Flag },
    { id: 'text', label: 'D. Welcome Text', icon: Type },
    { id: 'audio', label: 'E. Voice & Audio', icon: Volume2 },
    { id: 'animation', label: 'F. Animation & Stage', icon: Sliders },
    { id: 'versions', label: `G. Versions (${state?.versions?.length || 0})`, icon: History },
  ];

  return (
    <div className="space-y-5" data-testid="chef-welcome-admin-panel">
      {/* Top Control & Publishing Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-[#0B2D5C]">
                Cinematic Welcome Experience Manager (3D Chefs &amp; Waving Flag)
              </h3>
              {draft.enabled ? (
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-[#066A3C] text-[11px] font-bold">
                  Intro Enabled
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[11px] font-bold">
                  Intro Disabled
                </span>
              )}
              {isDirty ? (
                <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold">
                  Unsaved Local Edits
                </span>
              ) : hasUnpublishedChanges ? (
                <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-[#0B2D5C] text-[11px] font-bold">
                  Draft Ahead of Live
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-[#07834B] border border-emerald-200 text-[11px] font-bold">
                  Live &amp; Synced
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Control the two realistic hospitality chefs, 3D waving KitchKraft logo flag, emerald 3D &ldquo;Welcome to KitchKraft&rdquo; reveal, synchronized voice audio, timing, and visitor display frequency.
            </p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-0.5">
              <span>Last Draft: <strong className="text-slate-700">{formatDateTime(state?.updatedAt)}</strong></span>
              <span>Published Live: <strong className="text-slate-700">{formatDateTime(state?.publishedAt)}</strong></span>
              {state?.publishedBy && (
                <span>Published By: <strong className="text-slate-700">{state.publishedBy}</strong></span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="chef-welcome-preview-btn"
              onClick={() => setPreviewOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#0B2D5C]" />
              <span>Preview Welcome Intro</span>
            </button>

            {hasUnpublishedChanges && state?.published && (
              <button
                type="button"
                onClick={() => {
                  setDraft(deepClone(state.published));
                  setFeedback({
                    type: 'success',
                    text: 'Draft reverted to currently live published configuration.',
                  });
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Revert to Live</span>
              </button>
            )}

            <button
              type="button"
              data-testid="chef-welcome-save-draft-btn"
              disabled={savingDraft || publishing}
              onClick={() => void handleSave('draft')}
              className="px-3.5 py-2 rounded-xl border border-[#0B2D5C] bg-white hover:bg-slate-50 text-[#0B2D5C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {savingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savingDraft ? 'Saving Draft...' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              data-testid="chef-welcome-publish-btn"
              disabled={publishing || savingDraft}
              onClick={() => void handleSave('publish')}
              className="px-4 py-2 rounded-xl bg-[#07834B] hover:bg-[#066E3F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{publishing ? 'Publishing...' : 'Publish / Update'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`chef-welcome-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#07834B] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
              feedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB A: OVERVIEW, ENABLE/DISABLE & DISPLAY FREQUENCY                   */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-extrabold text-[#0B2D5C] border-b border-slate-100 pb-2.5">
              1. Master Activation &amp; Publish Note
            </h4>
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Enable 3D Cinematic Chef Welcome Introduction
                </p>
                <p className="text-[11px] text-slate-600">
                  Displays the two executive chefs holding the waving KitchKraft logo flag when visitors open the website.
                </p>
              </div>
              <input
                type="checkbox"
                data-testid="chef-welcome-master-toggle"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                className="w-5 h-5 accent-[#07834B] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Show &ldquo;Replay Welcome&rdquo; Button on Website
                </p>
                <p className="text-[11px] text-slate-600">
                  Allows visitors to replay the 3D Chef Welcome experience anytime from the website footer.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.frequency.showReplayButton}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    frequency: { ...draft.frequency, showReplayButton: e.target.checked },
                  })
                }
                className="w-4 h-4 accent-[#07834B] cursor-pointer"
              />
            </label>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Optional Version Note (Recorded in Version History on Publish)
              </label>
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="e.g. Updated festive welcome voice and flag wave speed"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#07834B]"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-extrabold text-[#0B2D5C] border-b border-slate-100 pb-2.5">
              2. Display Frequency Management
            </h4>
            <p className="text-xs text-slate-600">
              Choose how frequently visitors see the 3D Welcome Introduction automatically upon opening the website:
            </p>
            <div className="space-y-2 text-xs">
              {(
                [
                  {
                    value: 'every_visit',
                    title: 'Show on Every Visit',
                    desc: 'Plays every time a visitor loads the homepage.',
                  },
                  {
                    value: 'once_per_session',
                    title: 'Show Once Per Browser Session (Recommended)',
                    desc: 'Plays once per browser tab/session so internal navigation feels instant.',
                  },
                  {
                    value: 'once_per_day',
                    title: 'Show Once Per Day (24 Hours)',
                    desc: 'Greets returning visitors once every 24 hours.',
                  },
                  {
                    value: 'first_time_only',
                    title: 'Show for First-Time Visitors Only',
                    desc: 'Displays only on a visitor’s very first visit from this browser.',
                  },
                  {
                    value: 'disable_returning',
                    title: 'Disable for Returning Visitors',
                    desc: 'Never auto-plays once a visitor has experienced the intro once.',
                  },
                ] as Array<{ value: ChefWelcomeDisplayFrequency; title: string; desc: string }>
              ).map((opt) => {
                const selected = draft.frequency.displayFrequency === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#07834B] bg-emerald-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="chef-welcome-frequency"
                      checked={selected}
                      onChange={() =>
                        setDraft({
                          ...draft,
                          frequency: { ...draft.frequency, displayFrequency: opt.value },
                        })
                      }
                      className="mt-0.5 accent-[#07834B]"
                    />
                    <div>
                      <p className="font-bold text-slate-900">{opt.title}</p>
                      <p className="text-[11px] text-slate-500">{opt.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB B: CHEF CHARACTER MANAGEMENT (MALE LEFT & FEMALE RIGHT)           */}
      {/* ===================================================================== */}
      {activeTab === 'chefs' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {(
            [
              {
                key: 'maleChef' as const,
                title: 'Left Side — Executive Male Chef',
                defaultStudioUrl: DEFAULT_MALE_CHEF_STUDIO_URL,
              },
              {
                key: 'femaleChef' as const,
                title: 'Right Side — Executive Female Chef',
                defaultStudioUrl: DEFAULT_FEMALE_CHEF_STUDIO_URL,
              },
            ]
          ).map(({ key, title, defaultStudioUrl }) => {
            const chef = draft[key];
            const modelPct = uploadProgress[`${key}:model`];
            const imgPct = uploadProgress[`${key}:image`];

            return (
              <div
                key={key}
                data-testid={`chef-config-card-${key}`}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#0B2D5C]">{title}</h4>
                    <p className="text-[11px] text-slate-500">
                      Photorealistic studio hospitality chef or custom uploaded 3D .GLB / .GLTF model
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={chef.enabled}
                      onChange={(e) => updateChef(key, { enabled: e.target.checked })}
                      className="accent-[#07834B]"
                    />
                    <span>{chef.enabled ? 'Enabled' : 'Hidden'}</span>
                  </label>
                </div>

                {/* Preview & Mode Selector */}
                <div className="flex items-start gap-4">
                  <div className="w-24 h-32 rounded-xl overflow-hidden border border-slate-200 bg-[#07172F] shrink-0 flex items-center justify-center">
                    <img
                      src={chef.studioImageUrl || defaultStudioUrl}
                      alt={chef.label}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 space-y-2.5 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Character Rendering Style</label>
                      <select
                        value={chef.modelMode}
                        onChange={(e) =>
                          updateChef(key, { modelMode: e.target.value as ChefWelcomeModelMode })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        <option value="studio_realistic">Photorealistic Studio Hospitality Chef (Default)</option>
                        <option value="glb_3d">Custom Uploaded 3D Character Model (.GLB / .GLTF)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Uniform Appearance Tone</label>
                      <select
                        value={chef.uniformAppearance}
                        onChange={(e) =>
                          updateChef(key, {
                            uniformAppearance: e.target.value as ChefUniformAppearance,
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="emerald_piping">Crisp White + KitchKraft Emerald Trim</option>
                        <option value="classic_white">Classic Pure Executive White</option>
                        <option value="ivory_gold">Warm Ivory &amp; Gold Hospitality Tone</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Upload 3D GLB/GLTF Model */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                      <Box className="w-3.5 h-3.5 text-[#07834B]" />
                      3D Character Model (.GLB / .GLTF, max 25 MB)
                    </span>
                    <label className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] hover:bg-[#09234A] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload / Replace 3D Model</span>
                      <input
                        type="file"
                        accept=".glb,.gltf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUploadAsset(`${key}:model`, 'model', file, (asset) => {
                              updateChef(key, {
                                model3dUrl: asset.url,
                                modelFileName: asset.fileName,
                                modelMode: 'glb_3d',
                              });
                            });
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {modelPct !== null && modelPct !== undefined && (
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#07834B]" style={{ width: `${modelPct}%` }} />
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span className="truncate">
                      {chef.model3dUrl
                        ? `Active 3D File: ${chef.modelFileName || chef.model3dUrl}`
                        : 'No custom .GLB uploaded (using photorealistic studio chef).'}
                    </span>
                    {chef.model3dUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateChef(key, {
                            model3dUrl: '',
                            modelFileName: undefined,
                            modelMode: 'studio_realistic',
                          })
                        }
                        className="text-rose-600 hover:underline font-bold ml-2 cursor-pointer"
                      >
                        Remove 3D
                      </button>
                    )}
                  </div>
                </div>

                {/* Upload Studio Portrait Image */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#07834B]" />
                      Studio Chef Portrait (PNG / JPG / WEBP)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Replace Photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              void handleUploadAsset(`${key}:image`, 'image', file, (asset) => {
                                updateChef(key, {
                                  studioImageUrl: asset.url,
                                  modelMode: 'studio_realistic',
                                });
                              });
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => updateChef(key, { studioImageUrl: defaultStudioUrl })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold cursor-pointer"
                      >
                        Reset Default
                      </button>
                    </div>
                  </div>
                  {imgPct !== null && imgPct !== undefined && (
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#07834B]" style={{ width: `${imgPct}%` }} />
                    </div>
                  )}
                </div>

                {/* Position, Size, Depth, Lighting Sliders */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Position X ({chef.positionX})
                    </label>
                    <input
                      type="range"
                      min={-4.0}
                      max={4.0}
                      step={0.05}
                      value={chef.positionX}
                      onChange={(e) => updateChef(key, { positionX: Number(e.target.value) })}
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Position Y ({chef.positionY})
                    </label>
                    <input
                      type="range"
                      min={-1.5}
                      max={1.5}
                      step={0.05}
                      value={chef.positionY}
                      onChange={(e) => updateChef(key, { positionY: Number(e.target.value) })}
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Depth Z ({chef.depthZ})
                    </label>
                    <input
                      type="range"
                      min={-2.0}
                      max={2.0}
                      step={0.05}
                      value={chef.depthZ}
                      onChange={(e) => updateChef(key, { depthZ: Number(e.target.value) })}
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Scale ({chef.scale.toFixed(2)}x)
                    </label>
                    <input
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.02}
                      value={chef.scale}
                      onChange={(e) => updateChef(key, { scale: Number(e.target.value) })}
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      Character Lighting ({chef.lightingIntensity.toFixed(2)})
                    </label>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={chef.lightingIntensity}
                      onChange={(e) => updateChef(key, { lightingIntensity: Number(e.target.value) })}
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB C: FLAG & LOGO DESIGN SETTINGS (INDIAN TRICOLOUR + 3D LIGHTING)   */}
      {/* ===================================================================== */}
      {activeTab === 'flag' && (
        <div className="space-y-5" data-testid="chef-welcome-flag-settings">
          {/* Live Upgraded Flag Preview Card + Desktop & Mobile 3D Preview Triggers */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-sm font-extrabold text-[#0B2D5C]">
                  Upgraded Flag &amp; Logo Live Preview
                </h4>
                <p className="text-[11px] text-slate-500">
                  Real-time preview of your full-colour KitchKraft logo, 4-sided Indian Tricolour border, and cinematic lighting configuration.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="flag-preview-desktop-btn"
                  onClick={() => {
                    setPreviewViewport('desktop');
                    setPreviewOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] hover:bg-[#09234A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Preview Desktop 3D</span>
                </button>
                <button
                  type="button"
                  data-testid="flag-preview-mobile-btn"
                  onClick={() => {
                    setPreviewViewport('mobile');
                    setPreviewOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#0B2D5C] bg-white hover:bg-slate-50 text-[#0B2D5C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Preview Mobile 3D</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#07172F] p-5 sm:p-7 flex flex-col items-center justify-center relative overflow-hidden">
              <style>{`
                @keyframes kkFlagLogoSweep {
                  0%, 62% { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
                  70% { opacity: var(--kk-sweep-op, 0.55); }
                  90% { opacity: var(--kk-sweep-op, 0.55); }
                  100% { transform: translateX(260%) skewX(-24deg); opacity: 0; }
                }
                @keyframes kkFlagBorderPulse {
                  0%, 100% { opacity: 0.35; }
                  50% { opacity: 1; }
                }
              `}</style>
              {(() => {
                const borderEnabled = draft.flag.tricolourBorderEnabled !== false;
                const borderPx = borderEnabled
                  ? Math.max(8, Math.round(14 * (draft.flag.tricolourBorderThickness ?? 1.0)))
                  : 0;
                const glowRatio = Math.max(0, Math.min(1, (draft.flag.lightGlowIntensity ?? 65) / 100));
                const cycleSec = Number((5.0 / Math.max(0.5, draft.flag.lightAnimationSpeed ?? 1.0)).toFixed(2));
                const previewLogoSrc = draft.flag.useOriginalCompanyLogo
                  ? resolvedCompanyLogo
                  : draft.flag.logoUrl || resolvedCompanyLogo;

                return (
                  <div className="w-full max-w-xl flex items-center justify-center gap-2">
                    {/* Left miniature brass pole */}
                    <div
                      className="w-2.5 h-56 sm:h-64 rounded-full shadow-lg shrink-0"
                      style={{
                        background: `linear-gradient(90deg, #8B6914 0%, ${draft.flag.poleColor || '#C9A24D'} 50%, #7A5C12 100%)`,
                      }}
                    />

                    {/* Upgraded Flag Preview Frame */}
                    <div
                      data-testid="flag-design-live-preview"
                      className="relative flex-1 aspect-[16/9] rounded-md shadow-2xl overflow-hidden bg-white"
                      style={{
                        padding: `${borderPx}px`,
                        boxShadow:
                          borderEnabled && draft.flag.borderAnimationEnabled !== false && glowRatio > 0
                            ? `0 0 ${Math.round(10 + 18 * glowRatio)}px rgba(255, 153, 51, ${(0.22 * glowRatio).toFixed(2)}), 0 12px 32px rgba(0,0,0,0.45)`
                            : '0 12px 32px rgba(0,0,0,0.45)',
                      }}
                    >
                      {borderEnabled && (
                        <>
                          {/* Top Saffron (#FF9933) */}
                          <div
                            className="absolute top-0 left-0 right-0 pointer-events-none"
                            style={{
                              height: `${borderPx}px`,
                              background: 'linear-gradient(180deg, #FFA64D 0%, #FF9933 65%, #E07D1C 100%)',
                              animation:
                                draft.flag.borderAnimationEnabled !== false
                                  ? `kkFlagBorderPulse ${cycleSec}s ease-in-out infinite`
                                  : undefined,
                            }}
                          />
                          {/* Bottom Green (#138808) */}
                          <div
                            className="absolute bottom-0 left-0 right-0 pointer-events-none"
                            style={{
                              height: `${borderPx}px`,
                              background: 'linear-gradient(180deg, #1CA311 0%, #138808 65%, #0E6B06 100%)',
                              animation:
                                draft.flag.borderAnimationEnabled !== false
                                  ? `kkFlagBorderPulse ${cycleSec}s ease-in-out infinite`
                                  : undefined,
                            }}
                          />
                          {/* Right White (#FFFFFF) */}
                          <div
                            className="absolute top-0 bottom-0 right-0 pointer-events-none border-l border-amber-400/50"
                            style={{
                              width: `${borderPx}px`,
                              background: 'linear-gradient(90deg, #EDF2F7 0%, #FFFFFF 45%, #E2E8F0 100%)',
                            }}
                          />
                          {/* Left Coordinated Indian Tricolour */}
                          <div
                            className="absolute top-0 bottom-0 left-0 pointer-events-none"
                            style={{
                              width: `${borderPx}px`,
                              background:
                                'linear-gradient(180deg, #FF9933 0%, #FF9933 33.33%, #FFFFFF 33.33%, #FFFFFF 66.66%, #138808 66.66%, #138808 100%)',
                            }}
                          />
                        </>
                      )}

                      {/* Satin Inner Field + Full-Colour Centred Original Logo */}
                      <div
                        className="relative z-10 w-full h-full flex items-center justify-center overflow-hidden border border-amber-400/75"
                        style={{
                          background: `radial-gradient(circle at 50% 50%, #FFFFFF 0%, #FCFDFF 70%, ${draft.flag.fabricBaseColor || '#F8FAFC'} 100%)`,
                        }}
                      >
                        <img
                          src={previewLogoSrc}
                          alt="KitchKraft Official Full-Colour Logo Preview"
                          className="max-w-[78%] max-h-[82%] object-contain select-none"
                          style={{
                            transform: `translate(${Math.round((draft.flag.logoOffsetX || 0) * 180)}px, ${Math.round(
                              (draft.flag.logoOffsetY || 0) * 110
                            )}px) scale(${draft.flag.logoScale || 1})`,
                            filter:
                              draft.flag.lightSweepEnabled !== false && glowRatio > 0
                                ? `drop-shadow(0 2px ${Math.round(4 + 6 * glowRatio)}px rgba(11, 45, 92, 0.16))`
                                : 'none',
                          }}
                        />

                        {/* Animated 3D Metallic Light Sweep Preview Ribbon */}
                        {draft.flag.lightSweepEnabled !== false && glowRatio > 0 && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={
                              {
                                '--kk-sweep-op': (0.28 + 0.42 * glowRatio).toFixed(2),
                                width: '42%',
                                background:
                                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,250,235,0.68) 50%, rgba(255,255,255,0) 100%)',
                                animation: `kkFlagLogoSweep ${cycleSec}s ease-in-out infinite`,
                              } as React.CSSProperties
                            }
                          />
                        )}
                      </div>
                    </div>

                    {/* Right miniature brass pole */}
                    <div
                      className="w-2.5 h-56 sm:h-64 rounded-full shadow-lg shrink-0"
                      style={{
                        background: `linear-gradient(90deg, #8B6914 0%, ${draft.flag.poleColor || '#C9A24D'} 50%, #7A5C12 100%)`,
                      }}
                    />
                  </div>
                );
              })()}

              <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#FF9933]" />
                  Top Saffron (#FF9933)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-white border border-slate-400" />
                  Right White (#FFFFFF)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#138808]" />
                  Bottom Green (#138808)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs"
                    style={{
                      background:
                        'linear-gradient(180deg, #FF9933 33%, #FFFFFF 33% 66%, #138808 66%)',
                    }}
                  />
                  Left Coordinated Tricolour
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Column 1: Logo & Indian Tricolour Border Controls */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
              <h4 className="text-sm font-extrabold text-[#0B2D5C] border-b border-slate-100 pb-2.5">
                1. Original KitchKraft Brand Logo &amp; Placement
              </h4>

              <div className="flex items-center gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-28 h-20 rounded-lg bg-white border border-slate-200 p-2 flex items-center justify-center shrink-0">
                  <img
                    src={
                      draft.flag.useOriginalCompanyLogo
                        ? resolvedCompanyLogo
                        : draft.flag.logoUrl || resolvedCompanyLogo
                    }
                    alt="Flag Logo Preview"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
                <div className="space-y-2 flex-1">
                  <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.flag.useOriginalCompanyLogo}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: {
                            ...draft.flag,
                            useOriginalCompanyLogo: e.target.checked,
                            logoUrl: e.target.checked ? OFFICIAL_LOGO_URL : draft.flag.logoUrl,
                          },
                        })
                      }
                      className="accent-[#07834B]"
                    />
                    <span>Use Exact Original KitchKraft Company Logo (Full Colour)</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload / Replace Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUploadAsset('flag:logo', 'image', file, (asset) => {
                              setDraft((prev) => ({
                                ...prev,
                                flag: {
                                  ...prev.flag,
                                  useOriginalCompanyLogo: false,
                                  logoUrl: asset.url,
                                },
                              }));
                            });
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          flag: {
                            ...draft.flag,
                            useOriginalCompanyLogo: true,
                            logoUrl: OFFICIAL_LOGO_URL,
                            logoScale: 1.0,
                            logoOffsetX: 0,
                            logoOffsetY: 0,
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-[#066A3C] font-bold cursor-pointer"
                    >
                      Reset Official Logo
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Logo Size ({draft.flag.logoScale.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    data-testid="flag-logo-scale-slider"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={draft.flag.logoScale}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, logoScale: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Centre X ({draft.flag.logoOffsetX})
                  </label>
                  <input
                    type="range"
                    data-testid="flag-logo-offset-x-slider"
                    min={-0.25}
                    max={0.25}
                    step={0.01}
                    value={draft.flag.logoOffsetX}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, logoOffsetX: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Centre Y ({draft.flag.logoOffsetY})
                  </label>
                  <input
                    type="range"
                    data-testid="flag-logo-offset-y-slider"
                    min={-0.25}
                    max={0.25}
                    step={0.01}
                    value={draft.flag.logoOffsetY}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, logoOffsetY: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
              </div>

              {(draft.flag.logoOffsetX !== 0 || draft.flag.logoOffsetY !== 0) && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, logoOffsetX: 0, logoOffsetY: 0 },
                      })
                    }
                    className="text-[11px] font-bold text-[#0B2D5C] hover:underline cursor-pointer"
                  >
                    Snap Logo Back to Exact Centre (0, 0)
                  </button>
                </div>
              )}

              {/* Indian Tricolour Border & 3D Cinematic Lighting Settings */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <h5 className="text-xs font-extrabold text-[#0B2D5C] uppercase tracking-wide">
                  Indian Tricolour Border &amp; 3D Cinematic Lighting
                </h5>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <div>
                    <p className="font-bold text-slate-900">Indian Tricolour 4-Sided Border</p>
                    <p className="text-[11px] text-slate-500">
                      Top Saffron (#FF9933), Right White (#FFFFFF), Bottom Green (#138808), Left Coordinated Tricolour
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="flag-tricolour-border-toggle"
                    checked={draft.flag.tricolourBorderEnabled !== false}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, tricolourBorderEnabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#07834B] cursor-pointer"
                  />
                </label>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tricolour Border Thickness ({(draft.flag.tricolourBorderThickness ?? 1.0).toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    data-testid="flag-tricolour-thickness-slider"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    disabled={draft.flag.tricolourBorderEnabled === false}
                    value={draft.flag.tricolourBorderThickness ?? 1.0}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, tricolourBorderThickness: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B] disabled:opacity-40"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <div>
                      <p className="font-bold text-slate-900">3D Logo Light Sweep</p>
                      <p className="text-[11px] text-slate-500">Metallic highlight &amp; soft pulse</p>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="flag-light-sweep-toggle"
                      checked={draft.flag.lightSweepEnabled !== false}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: { ...draft.flag, lightSweepEnabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-[#07834B] cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <div>
                      <p className="font-bold text-slate-900">Border Light Animation</p>
                      <p className="text-[11px] text-slate-500">Illuminated pulse around all 4 sides</p>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="flag-border-anim-toggle"
                      checked={draft.flag.borderAnimationEnabled !== false}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: { ...draft.flag, borderAnimationEnabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-[#07834B] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Glow Intensity ({draft.flag.lightGlowIntensity ?? 65}%)
                    </label>
                    <input
                      type="range"
                      data-testid="flag-glow-intensity-slider"
                      min={0}
                      max={100}
                      step={5}
                      value={draft.flag.lightGlowIntensity ?? 65}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: { ...draft.flag, lightGlowIntensity: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Light Animation Speed ({(draft.flag.lightAnimationSpeed ?? 1.0).toFixed(2)}x)
                    </label>
                    <input
                      type="range"
                      data-testid="flag-light-speed-slider"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={draft.flag.lightAnimationSpeed ?? 1.0}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: { ...draft.flag, lightAnimationSpeed: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[#07834B]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Column 2: Fabric, Two-Pole Dimensions & 3D Cloth Wave Physics */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h4 className="text-sm font-extrabold text-[#0B2D5C]">
                  2. Satin Fabric, Two-Pole Dimensions &amp; 3D Wave Physics
                </h4>
                <label className="inline-flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.flag.animationEnabled}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, animationEnabled: e.target.checked },
                      })
                    }
                    className="accent-[#07834B]"
                  />
                  <span>Waving Active</span>
                </label>
              </div>

              {/* Fabric Texture Upload & Colours */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Optional Custom Flag Fabric Texture</span>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-bold cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Texture</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUploadAsset('flag:fabric', 'image', file, (asset) => {
                              setDraft((prev) => ({
                                ...prev,
                                flag: { ...prev.flag, fabricTextureUrl: asset.url },
                              }));
                            });
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {draft.flag.fabricTextureUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({ ...draft, flag: { ...draft.flag, fabricTextureUrl: '' } })
                        }
                        className="text-rose-600 font-bold hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Fabric Base</label>
                    <input
                      type="color"
                      value={draft.flag.fabricBaseColor}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: { ...draft.flag, fabricBaseColor: e.target.value },
                        })
                      }
                      className="w-full h-8 rounded cursor-pointer border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Fallback Trim</label>
                    <input
                      type="color"
                      value={draft.flag.fabricAccentColor}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          flag: { ...draft.flag, fabricAccentColor: e.target.value },
                        })
                      }
                      className="w-full h-8 rounded cursor-pointer border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Pole Finish</label>
                    <input
                      type="color"
                      value={draft.flag.poleColor}
                      onChange={(e) =>
                        setDraft({ ...draft, flag: { ...draft.flag, poleColor: e.target.value } })
                      }
                      className="w-full h-8 rounded cursor-pointer border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Flag Width ({draft.flag.flagWidth.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={2.6}
                    max={5.0}
                    step={0.05}
                    value={draft.flag.flagWidth}
                    onChange={(e) => {
                      const w = Number(e.target.value);
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, flagWidth: w, poleOffsetX: Number((w / 2).toFixed(2)) },
                      });
                    }}
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Flag Height ({draft.flag.flagHeight.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={1.4}
                    max={3.0}
                    step={0.05}
                    value={draft.flag.flagHeight}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, flagHeight: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Pole Height ({draft.flag.poleHeight.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={2.8}
                    max={5.0}
                    step={0.05}
                    value={draft.flag.poleHeight}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, poleHeight: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Pole Half-Span X ({draft.flag.poleOffsetX.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={1.4}
                    max={2.8}
                    step={0.05}
                    value={draft.flag.poleOffsetX}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, poleOffsetX: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Waving Speed ({draft.flag.waveSpeed.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min={0.2}
                    max={2.8}
                    step={0.05}
                    value={draft.flag.waveSpeed}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, waveSpeed: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Fabric Breeze Intensity ({draft.flag.waveIntensity.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={0.0}
                    max={1.4}
                    step={0.04}
                    value={draft.flag.waveIntensity}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flag: { ...draft.flag, waveIntensity: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB D: WELCOME TEXT ("Welcome to KitchKraft")                         */}
      {/* ===================================================================== */}
      {activeTab === 'text' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-extrabold text-[#0B2D5C]">
                3D Emerging Welcome Text Configuration
              </h4>
              <p className="text-[11px] text-slate-500">
                Customize the exact greeting emerging forward in 3D perspective depth with KitchKraft Emerald Green styling.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  welcomeText: {
                    ...draft.welcomeText,
                    text: 'Welcome to KitchKraft',
                    textColor: '#07834B',
                  },
                })
              }
              className="px-3 py-1.5 rounded-lg bg-emerald-100 text-[#066A3C] font-bold cursor-pointer"
            >
              Reset Default Brand Green (#07834B)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Welcome Headline Text</label>
              <input
                type="text"
                data-testid="chef-welcome-text-input"
                value={draft.welcomeText.text}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: { ...draft.welcomeText, text: e.target.value },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Text Colour</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.welcomeText.textColor}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      welcomeText: { ...draft.welcomeText, textColor: e.target.value },
                    })
                  }
                  className="w-12 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={draft.welcomeText.textColor}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      welcomeText: { ...draft.welcomeText, textColor: e.target.value },
                    })
                  }
                  className="flex-1 px-2.5 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Font Family</label>
              <select
                value={draft.welcomeText.fontFamily}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: {
                      ...draft.welcomeText,
                      fontFamily: e.target.value as ChefWelcomeConfig['welcomeText']['fontFamily'],
                    },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Playfair Display">Playfair Display (Luxury Serif)</option>
                <option value="Cinzel">Cinzel (Grand Hospitality)</option>
                <option value="Montserrat">Montserrat (Executive Sans)</option>
                <option value="Inter">Inter (Clean Corporate)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Font Weight</label>
              <select
                value={draft.welcomeText.fontWeight}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: {
                      ...draft.welcomeText,
                      fontWeight: Number(e.target.value) as 600 | 700 | 800 | 900,
                    },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value={600}>600 — SemiBold</option>
                <option value={700}>700 — Bold</option>
                <option value={800}>800 — ExtraBold</option>
                <option value={900}>900 — Black</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">3D Emergence Direction</label>
              <select
                value={draft.welcomeText.direction}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: {
                      ...draft.welcomeText,
                      direction: e.target.value as ChefWelcomeTextDirection,
                    },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="forward">Forward 3D Perspective Zoom (Recommended)</option>
                <option value="rise">3D Upward Perspective Tilt</option>
                <option value="expand">Cinematic Center Expand</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Font Size ({draft.welcomeText.fontSizePx}px)
              </label>
              <input
                type="range"
                min={28}
                max={84}
                step={2}
                value={draft.welcomeText.fontSizePx}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: { ...draft.welcomeText, fontSizePx: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                3D Perspective Depth ({draft.welcomeText.depth3d}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.welcomeText.depth3d}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: { ...draft.welcomeText, depth3d: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Emerald Glow Intensity ({draft.welcomeText.glowIntensity}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.welcomeText.glowIntensity}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: { ...draft.welcomeText, glowIntensity: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Reveal Speed ({draft.welcomeText.animationSpeed.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={draft.welcomeText.animationSpeed}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: {
                      ...draft.welcomeText,
                      animationSpeed: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Vertical Position Y ({draft.welcomeText.positionY > 0 ? `+${draft.welcomeText.positionY}` : draft.welcomeText.positionY}%)
              </label>
              <input
                type="range"
                min={-25}
                max={30}
                step={1}
                value={draft.welcomeText.positionY}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: { ...draft.welcomeText, positionY: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Display Duration ({draft.welcomeText.displayDurationSec.toFixed(1)}s)
              </label>
              <input
                type="range"
                min={1.5}
                max={6.0}
                step={0.2}
                value={draft.welcomeText.displayDurationSec}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    welcomeText: {
                      ...draft.welcomeText,
                      displayDurationSec: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB E: VOICE & AUDIO MANAGEMENT                                       */}
      {/* ===================================================================== */}
      {activeTab === 'audio' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-extrabold text-[#0B2D5C]">
                Welcome Voice &amp; Audio Synchronization
              </h4>
              <p className="text-[11px] text-slate-500">
                Upload a custom studio MP3/WAV voiceover or use the natural built-in voice saying &ldquo;Welcome to KitchKraft.&rdquo;
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.audio.enabled}
                onChange={(e) =>
                  setDraft({ ...draft, audio: { ...draft.audio, enabled: e.target.checked } })
                }
                className="accent-[#07834B]"
              />
              <span>Voice Audio Enabled</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Voice Source / Type</label>
                <select
                  value={draft.audio.voiceType}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      audio: { ...draft.audio, voiceType: e.target.value as ChefWelcomeVoiceType },
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="female">Warm Female Hospitality Voice (Built-in)</option>
                  <option value="male">Confident Male Hospitality Voice (Built-in)</option>
                  <option value="duet">Balanced Hospitality Greeting (Built-in)</option>
                  <option value="uploaded">Custom Uploaded Audio Recording (MP3 / WAV / OGG / WEBM)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Spoken Greeting Phrase (Built-in Voice)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draft.audio.speechText}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        audio: { ...draft.audio, speechText: e.target.value },
                      })
                    }
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleTestWebSpeech}
                    className="px-3 py-2 rounded-lg bg-[#0B2D5C] hover:bg-[#09234A] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Test Voice</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Volume ({Math.round(draft.audio.volume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft.audio.volume}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        audio: { ...draft.audio, volume: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Voice &amp; Text Sync Delay ({draft.audio.syncDelayMs} ms)
                  </label>
                  <input
                    type="range"
                    min={300}
                    max={3000}
                    step={50}
                    value={draft.audio.syncDelayMs}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        audio: { ...draft.audio, syncDelayMs: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#07834B]"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-800">Upload Studio Voice File</span>
                <label className="px-3 py-1.5 rounded-lg bg-[#07834B] hover:bg-[#066B3D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload MP3 / WAV</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,.mp3,.wav,.ogg,.webm"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void handleUploadAsset('welcome:audio', 'audio', file, (asset) => {
                          setDraft((prev) => ({
                            ...prev,
                            audio: {
                              ...prev.audio,
                              enabled: true,
                              voiceType: 'uploaded',
                              audioUrl: asset.url,
                              audioFileName: asset.fileName,
                            },
                          }));
                        });
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {uploadProgress['welcome:audio'] !== null &&
                uploadProgress['welcome:audio'] !== undefined && (
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#07834B]"
                      style={{ width: `${uploadProgress['welcome:audio']}%` }}
                    />
                  </div>
                )}

              {draft.audio.audioUrl ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700 truncate">
                      Active Audio: {draft.audio.audioFileName || draft.audio.audioUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          audio: {
                            ...draft.audio,
                            audioUrl: '',
                            audioFileName: undefined,
                            voiceType: 'female',
                          },
                        })
                      }
                      className="text-rose-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                  <audio controls src={draft.audio.audioUrl} className="w-full h-9" />
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  No custom audio uploaded. Supported formats: MP3, WAV, OGG, WEBM (max 15 MB). Browsers that block autoplay automatically display a clean &ldquo;Enable Sound&rdquo; button while visual animations play smoothly.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB F: ANIMATION, CAMERA & STAGE BACKGROUND                           */}
      {/* ===================================================================== */}
      {activeTab === 'animation' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
          <h4 className="text-sm font-extrabold text-[#0B2D5C] border-b border-slate-100 pb-2.5">
            Cinematic Sequence Timing, Camera Motion &amp; Stage Atmosphere
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Total Intro Duration ({draft.animation.introDurationSec.toFixed(1)}s)
              </label>
              <input
                type="range"
                min={4.5}
                max={10.0}
                step={0.1}
                value={draft.animation.introDurationSec}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: { ...draft.animation, introDurationSec: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Chef Entry Animation</label>
              <select
                value={draft.animation.chefEntryAnimation}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: {
                      ...draft.animation,
                      chefEntryAnimation: e.target.value as ChefWelcomeEntryAnimation,
                    },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="fade_glide">Smooth Side Glide &amp; Fade</option>
                <option value="cinematic_zoom">Cinematic Scale Reveal</option>
                <option value="curtain_reveal">Grand Stage Curtain Entrance</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Camera Movement</label>
              <select
                value={draft.animation.cameraMovement}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: {
                      ...draft.animation,
                      cameraMovement: e.target.value as ChefWelcomeCameraMovement,
                    },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="subtle_push">Subtle Cinematic Push-In</option>
                <option value="pan_sweep">Gentle Hospitality Pan Sweep</option>
                <option value="static">Steady Studio Framing</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Homepage Transition Effect</label>
              <select
                value={draft.animation.sceneTransition}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: {
                      ...draft.animation,
                      sceneTransition: e.target.value as ChefWelcomeSceneTransition,
                    },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="fade">Smooth Luxury Dissolve</option>
                <option value="curtain_lift">Upward Curtain Lift</option>
                <option value="zoom_dissolve">Forward Zoom Dissolve</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Master Lighting Intensity ({draft.animation.lightingIntensity.toFixed(2)})
              </label>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={draft.animation.lightingIntensity}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: {
                      ...draft.animation,
                      lightingIntensity: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                3D Depth Intensity ({draft.animation.depth3dIntensity}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draft.animation.depth3dIntensity}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: {
                      ...draft.animation,
                      depth3dIntensity: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-[#07834B]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Stage Background Colour</label>
              <input
                type="color"
                value={draft.animation.backgroundColor}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: { ...draft.animation, backgroundColor: e.target.value },
                  })
                }
                className="w-full h-9 rounded border border-slate-300 cursor-pointer"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Hospitality Stage Backdrop Image
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={draft.animation.backgroundImageUrl}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      animation: { ...draft.animation, backgroundImageUrl: e.target.value },
                    })
                  }
                  className="flex-1 min-w-[200px] px-3 py-2 border border-slate-300 rounded-lg"
                />
                <label className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Backdrop</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void handleUploadAsset('stage:bg', 'image', file, (asset) => {
                          setDraft((prev) => ({
                            ...prev,
                            animation: { ...prev.animation, backgroundImageUrl: asset.url },
                          }));
                        });
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      animation: {
                        ...draft.animation,
                        backgroundImageUrl: DEFAULT_STAGE_BACKDROP_URL,
                      },
                    })
                  }
                  className="px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Default Kitchen Stage
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.animation.skipButtonVisible}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: { ...draft.animation, skipButtonVisible: e.target.checked },
                  })
                }
                className="accent-[#07834B]"
              />
              <span>Show &ldquo;Skip Intro&rdquo; Button (Recommended for UX)</span>
            </label>

            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.animation.repeatEnabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animation: { ...draft.animation, repeatEnabled: e.target.checked },
                  })
                }
                className="accent-[#07834B]"
              />
              <span>Loop Intro Continuously Until Visitor Clicks Enter Website</span>
            </label>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB G: VERSION HISTORY & ROLLBACK                                     */}
      {/* ===================================================================== */}
      {activeTab === 'versions' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h4 className="text-sm font-extrabold text-[#0B2D5C]">
              Published Version History &amp; One-Click Rollback
            </h4>
            <p className="text-xs text-slate-500">
              Every published update creates an immutable snapshot so you can safely restore any previous configuration as a draft or live version.
            </p>
          </div>

          <div className="space-y-2.5">
            {(state?.versions || []).map((ver, idx) => (
              <div
                key={ver.versionId}
                data-testid={`chef-welcome-version-${ver.versionNumber}`}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#0B2D5C] text-white font-bold text-[11px]">
                      v{ver.versionNumber}
                    </span>
                    {idx === 0 && (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-[#066A3C] font-bold text-[10px]">
                        Latest Published
                      </span>
                    )}
                    <span className="font-bold text-slate-900">
                      &ldquo;{ver.snapshot.welcomeText.text}&rdquo;
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {ver.note || 'Published configuration'} • Saved {formatDateTime(ver.savedAt)} by{' '}
                    <strong>{ver.savedBy}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(restoringVersionId)}
                    onClick={() => void handleRestoreVersion(ver.versionId, 'draft')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Load Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(restoringVersionId)}
                    onClick={() => void handleRestoreVersion(ver.versionId, 'publish')}
                    className="px-3 py-1.5 rounded-lg bg-[#07834B] hover:bg-[#066B3D] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Restore Live</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LIVE 3D PREVIEW MODAL (DESKTOP & MOBILE)                              */}
      {/* ===================================================================== */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-[140] bg-slate-950/80 flex items-center justify-center p-4"
          data-testid="chef-welcome-preview-modal"
        >
          <div className="w-full max-w-6xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
            <div className="px-5 py-3.5 bg-[#0B2D5C] text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold">
                  Live 3D Cinematic Chef Welcome Preview (Current Draft)
                </h4>
                <p className="text-[11px] text-slate-200">
                  Previewing your unsaved/draft adjustments before publishing to www.kitchkraft.in
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewViewport === 'desktop'
                      ? 'bg-[#07834B] text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewViewport === 'mobile'
                      ? 'bg-[#07834B] text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                  aria-label="Close Preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-slate-900 p-4 flex items-center justify-center">
              <div
                className={
                  previewViewport === 'mobile'
                    ? 'w-[390px] h-[640px] max-w-full rounded-2xl overflow-hidden shadow-2xl border border-white/15'
                    : 'w-full h-[580px] rounded-2xl overflow-hidden shadow-2xl border border-white/15'
                }
              >
                <CinematicChefWelcomeIntro
                  config={draft}
                  companyLogoUrl={resolvedCompanyLogo}
                  isOpen={previewOpen}
                  onComplete={() => setPreviewOpen(false)}
                  embeddedPreview
                  previewViewport={previewViewport}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
