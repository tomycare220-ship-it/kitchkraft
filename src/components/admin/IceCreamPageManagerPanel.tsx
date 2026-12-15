import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  IceCreamAnimationIntensity,
  IceCreamCategoryNavButton,
  IceCreamPageLayoutConfig,
  IceCreamPageManagerState,
  IceCreamSectionContentConfig,
  IceCreamSectionKey,
  IceCreamSectionVideoConfig,
  IceCreamVideoAspectRatio,
  IceCreamVideoPosition,
  IceCreamVideoSourceType,
  Product,
  UserSession,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import { hasEmployeePermission } from '../../utils/erpRbac';
import {
  createDefaultIceCreamPageConfig,
  formatVideoDuration,
  formatVideoFileSize,
  ICE_CREAM_SECTION_KEYS,
  ICE_CREAM_VIDEO_SLOT_META,
  parseAndValidateVideoEmbedUrl,
} from '../../utils/iceCreamPageConfig';
import { IceCreamSectionVideoPlayer } from '../icecream/IceCreamSectionVideoPlayer';
import { IceCreamPlantView } from '../../views/IceCreamPlantView';

interface IceCreamPageManagerPanelProps {
  currentUser: UserSession;
  products: Product[];
  settings: WebsiteSettings;
  onNavigateWebsite: (view?: string) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const MAX_VIDEO_FILE_BYTES = 85 * 1024 * 1024;
const MAX_POSTER_FILE_BYTES = 8 * 1024 * 1024;

const SECTION_ANCHOR_MAP: Record<IceCreamSectionKey, string> = {
  small_scale: '#small-plant',
  medium_scale: '#medium-plant',
  vending_mobile: '#vending-mobile',
};

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function formatDateTime(iso?: string): string {
  if (!iso) return 'Not yet saved';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const IceCreamPageManagerPanel: React.FC<IceCreamPageManagerPanelProps> = ({
  currentUser,
  products,
  settings,
  onNavigateWebsite,
  onNotify,
}) => {
  const canManage = hasEmployeePermission(currentUser, 'cms.ice_cream_page');

  const [state, setState] = useState<IceCreamPageManagerState | null>(null);
  const [draft, setDraft] = useState<IceCreamPageLayoutConfig>(() => createDefaultIceCreamPageConfig());
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'layout' | 'videos'>('layout');
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Per-slot upload states so the 3 video panels are 100% independent
  const [uploadProgress, setUploadProgress] = useState<Record<IceCreamSectionKey, number | null>>({
    small_scale: null,
    medium_scale: null,
    vending_mobile: null,
  });
  const [optimizeOnUpload, setOptimizeOnUpload] = useState<Record<IceCreamSectionKey, boolean>>({
    small_scale: false,
    medium_scale: false,
    vending_mobile: false,
  });
  const [uploadingPosterKey, setUploadingPosterKey] = useState<string | null>(null);
  const [removingSlot, setRemovingSlot] = useState<IceCreamSectionKey | null>(null);
  const [embedErrors, setEmbedErrors] = useState<Record<IceCreamSectionKey, string | null>>({
    small_scale: null,
    medium_scale: null,
    vending_mobile: null,
  });

  // Live preview modal (before publishing)
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  // Drag-and-drop state for reordering machinery sections
  const [draggedSectionKey, setDraggedSectionKey] = useState<IceCreamSectionKey | null>(null);
  const [dragOverSectionKey, setDragOverSectionKey] = useState<IceCreamSectionKey | null>(null);

  const videoInputRefs = useRef<Record<IceCreamSectionKey, HTMLInputElement | null>>({
    small_scale: null,
    medium_scale: null,
    vending_mobile: null,
  });

  const loadConfig = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await api.getAdminIceCreamPageConfig();
      setState(loaded);
      const clonedDraft = deepClone(loaded.draft || createDefaultIceCreamPageConfig());
      setDraft(clonedDraft);
      setSavedSnapshot(JSON.stringify(clonedDraft));
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load Ice Cream Machinery Page Manager configuration.');
    } finally {
      setLoading(false);
    }
  }, [canManage]);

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

  const validateEmbedsBeforeSave = (cfg: IceCreamPageLayoutConfig): boolean => {
    const nextErrors: Record<IceCreamSectionKey, string | null> = {
      small_scale: null,
      medium_scale: null,
      vending_mobile: null,
    };
    let valid = true;

    for (const key of ICE_CREAM_SECTION_KEYS) {
      const vid = cfg.sections[key]?.video;
      const rawEmbed = (vid?.embedUrl || '').trim();
      if (vid && vid.sourceType === 'embed' && rawEmbed) {
        const check = parseAndValidateVideoEmbedUrl(rawEmbed);
        if (!check.valid) {
          nextErrors[key] = check.error || 'Only valid YouTube or Vimeo links are allowed.';
          valid = false;
        }
      }
    }

    setEmbedErrors(nextErrors);
    return valid;
  };

  const handleSave = async (mode: 'draft' | 'publish', overrideDraft?: IceCreamPageLayoutConfig) => {
    const payload = overrideDraft || draft;
    setFeedback(null);

    if (!validateEmbedsBeforeSave(payload)) {
      const msg = 'Please fix invalid YouTube/Vimeo embed URLs before saving.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
      return;
    }

    if (mode === 'draft') setSavingDraft(true);
    else setPublishing(true);

    try {
      const updatedState = await api.saveAdminIceCreamPageConfig(payload, mode);
      setState(updatedState);
      const nextDraft = deepClone(updatedState.draft);
      setDraft(nextDraft);
      setSavedSnapshot(JSON.stringify(nextDraft));
      const msg =
        mode === 'publish'
          ? 'Ice Cream Machinery Page & Videos published live to the website.'
          : 'Draft changes saved securely to the database.';
      setFeedback({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || `Failed to ${mode === 'publish' ? 'publish' : 'save'} changes.`;
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setSavingDraft(false);
      setPublishing(false);
    }
  };

  const handleResetToPublished = () => {
    if (!state?.published) return;
    const restored = deepClone(state.published);
    setDraft(restored);
    setFeedback({
      type: 'success',
      text: 'Draft reverted to the currently published live version. Click Save Draft to persist.',
    });
  };

  // --- Layout Section Helpers ---
  const updateSection = (
    key: IceCreamSectionKey,
    updater: (prev: IceCreamSectionContentConfig) => IceCreamSectionContentConfig
  ) => {
    setDraft((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        [key]: updater(prev.sections[key]),
      },
    }));
  };

  const updateSectionVideo = (
    key: IceCreamSectionKey,
    updater: (prev: IceCreamSectionVideoConfig) => IceCreamSectionVideoConfig
  ) => {
    updateSection(key, (sec) => {
      const nextVideo = updater(sec.video);
      // Enforce autoplay safety: autoplay always requires muted
      if (nextVideo.autoplay && !nextVideo.muted) {
        nextVideo.muted = true;
      }
      return { ...sec, video: nextVideo };
    });
  };

  const moveSectionOrder = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const nextOrder = [...prev.sectionOrder];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= nextOrder.length) return prev;
      const [moved] = nextOrder.splice(index, 1);
      nextOrder.splice(targetIndex, 0, moved);
      return { ...prev, sectionOrder: nextOrder };
    });
  };

  const reorderSectionByKey = (
    sourceKey: IceCreamSectionKey,
    targetKey: IceCreamSectionKey
  ) => {
    if (sourceKey === targetKey) return;
    setDraft((prev) => {
      const nextOrder = [...prev.sectionOrder];
      const sourceIndex = nextOrder.indexOf(sourceKey);
      const targetIndex = nextOrder.indexOf(targetKey);
      if (sourceIndex === -1 || targetIndex === -1) return prev;
      const [moved] = nextOrder.splice(sourceIndex, 1);
      nextOrder.splice(targetIndex, 0, moved);
      return { ...prev, sectionOrder: nextOrder };
    });
  };

  const updateNavButton = (
    buttonId: IceCreamCategoryNavButton['id'],
    patch: Partial<IceCreamCategoryNavButton>
  ) => {
    setDraft((prev) => ({
      ...prev,
      navButtons: prev.navButtons.map((btn) =>
        btn.id === buttonId ? { ...btn, ...patch } : btn
      ),
    }));
  };

  const updateHighlightItem = (key: IceCreamSectionKey, idx: number, value: string) => {
    updateSection(key, (sec) => {
      const next = [...sec.highlights];
      next[idx] = value;
      return { ...sec, highlights: next };
    });
  };

  const addHighlightItem = (key: IceCreamSectionKey) => {
    updateSection(key, (sec) => ({
      ...sec,
      highlights: [...sec.highlights, 'Food-Grade SS 304 Construction & Commissioning Support'],
    }));
  };

  const removeHighlightItem = (key: IceCreamSectionKey, idx: number) => {
    updateSection(key, (sec) => ({
      ...sec,
      highlights: sec.highlights.filter((_, i) => i !== idx),
    }));
  };

  // --- Video Upload / Replace / Remove ---
  const handleUploadSectionVideo = async (slotKey: IceCreamSectionKey, file: File) => {
    setFeedback(null);
    const lowerName = (file.name || '').toLowerCase();
    const validExt = lowerName.endsWith('.mp4') || lowerName.endsWith('.webm');
    const validMime =
      !file.type || file.type === 'video/mp4' || file.type === 'video/webm';

    if (!validExt && !validMime) {
      const msg = 'Unsupported video format. Please upload an MP4 or WEBM video file.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
      return;
    }

    if (file.size > MAX_VIDEO_FILE_BYTES) {
      const msg = 'Video file exceeds the 85 MB maximum upload limit.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
      return;
    }

    setUploadProgress((prev) => ({ ...prev, [slotKey]: 2 }));
    try {
      const uploaded = await api.uploadIceCreamSectionVideo(file, {
        optimize: optimizeOnUpload[slotKey],
        onProgress: (pct) => {
          setUploadProgress((prev) => ({ ...prev, [slotKey]: pct }));
        },
      });

      const nextDraft: IceCreamPageLayoutConfig = {
        ...draft,
        sections: {
          ...draft.sections,
          [slotKey]: {
            ...draft.sections[slotKey],
            video: {
              ...draft.sections[slotKey].video,
              enabled: true,
              sourceType: 'uploaded',
              videoUrl: uploaded.url,
              fileName: uploaded.fileName,
              format: uploaded.format,
              fileSizeBytes: uploaded.fileSizeBytes,
              durationSec: uploaded.durationSec,
              width: uploaded.width,
              height: uploaded.height,
            },
          },
        },
      };

      setDraft(nextDraft);
      // Persist draft automatically after upload so file reference is immediately saved in DB
      await handleSave('draft', nextDraft);
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload video file.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setUploadProgress((prev) => ({ ...prev, [slotKey]: null }));
      if (videoInputRefs.current[slotKey]) {
        videoInputRefs.current[slotKey]!.value = '';
      }
    }
  };

  const handleRemoveSectionVideo = async (slotKey: IceCreamSectionKey) => {
    setRemovingSlot(slotKey);
    setFeedback(null);
    try {
      const updatedState = await api.removeIceCreamSectionVideo(slotKey, 'draft');
      setState(updatedState);
      const nextDraft = deepClone(updatedState.draft);
      setDraft(nextDraft);
      setSavedSnapshot(JSON.stringify(nextDraft));
      const msg = `${ICE_CREAM_VIDEO_SLOT_META[slotKey].label} removed from draft. Click "Publish / Update" to apply live.`;
      setFeedback({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to remove video from this section.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setRemovingSlot(null);
    }
  };

  const handleUploadPosterOrImage = async (
    slotKey: IceCreamSectionKey,
    target: 'desktopPosterUrl' | 'mobilePosterUrl' | 'featuredImageUrl',
    file: File
  ) => {
    setFeedback(null);
    if (file.size > MAX_POSTER_FILE_BYTES) {
      const msg = 'Image exceeds the 8 MB limit. Please upload a JPG, PNG, or WEBP image under 8 MB.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
      return;
    }

    const busyKey = `${slotKey}:${target}`;
    setUploadingPosterKey(busyKey);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadIceCreamSectionPoster(file.name || 'poster.jpg', dataUrl);

      if (target === 'featuredImageUrl') {
        updateSection(slotKey, (sec) => ({ ...sec, featuredImageUrl: uploaded.url }));
      } else {
        updateSectionVideo(slotKey, (vid) => ({ ...vid, [target]: uploaded.url }));
      }

      const msg = 'Image uploaded. Click Save Draft or Publish / Update to store changes.';
      setFeedback({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload image.';
      setFeedback({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setUploadingPosterKey(null);
    }
  };

  if (!canManage) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900">Super Admin Access Required</h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          You do not have permission to modify the Ice Cream Machinery page layout or manage section videos. Contact your Super Admin for access.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-7 h-7 animate-spin text-[#07834B]" />
        <p className="text-sm font-semibold">Loading Ice Cream Machinery Page Manager...</p>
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

  return (
    <div className="space-y-5" data-testid="ice-cream-page-manager-panel">
      {/* Top Control & Publishing Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-[#0B2D5C]">
                Ice Cream Machinery Page Manager
              </h3>
              {isDirty ? (
                <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold">
                  Unsaved Local Edits
                </span>
              ) : hasUnpublishedChanges ? (
                <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-[#0B2D5C] text-[11px] font-bold">
                  Draft Ahead of Live
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-[#066A3C] text-[11px] font-bold">
                  Live &amp; Synced
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Manage page intro, 5-button navigation bar, section ordering, and 3 independent cinematic section videos (Small Scale, Medium Scale, Vending Cart &amp; Mobile Freezer).
            </p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-0.5">
              <span>Last Draft Saved: <strong className="text-slate-700">{formatDateTime(state?.updatedAt)}</strong></span>
              <span>Last Published: <strong className="text-slate-700">{formatDateTime(state?.publishedAt)}</strong></span>
              {state?.updatedBy && (
                <span>Updated By: <strong className="text-slate-700">{state.updatedBy}</strong></span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ice-cream-manager-preview-btn"
              onClick={() => setPreviewOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#0B2D5C]" />
              <span>Preview Before Publishing</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateWebsite('ice-cream-plant')}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Live Page</span>
            </button>

            {hasUnpublishedChanges && (
              <button
                type="button"
                onClick={handleResetToPublished}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Revert to Live</span>
              </button>
            )}

            <button
              type="button"
              data-testid="ice-cream-manager-save-draft-btn"
              disabled={savingDraft || publishing}
              onClick={() => void handleSave('draft')}
              className="px-3.5 py-2 rounded-xl border border-[#0B2D5C] bg-white hover:bg-slate-50 text-[#0B2D5C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {savingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savingDraft ? 'Saving Draft...' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              data-testid="ice-cream-manager-publish-btn"
              disabled={publishing || savingDraft}
              onClick={() => void handleSave('publish')}
              className="px-4 py-2 rounded-xl bg-[#07834B] hover:bg-[#066E3F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{publishing ? 'Publishing...' : 'Publish / Update'}</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation between Page Layout and 3 Independent Video Panels */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            data-testid="ice-cream-tab-layout"
            onClick={() => setActiveTab('layout')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'layout'
                ? 'bg-[#0B2D5C] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>A. Page Layout, Sections &amp; Navigation Buttons</span>
          </button>

          <button
            type="button"
            data-testid="ice-cream-tab-videos"
            onClick={() => setActiveTab('videos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'videos'
                ? 'bg-[#07834B] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Film className="w-4 h-4" />
            <span>B. Video Management (3 Independent Section Videos)</span>
          </button>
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
              className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB A: PAGE LAYOUT, INTRO, BUTTONS & SECTION ORDERING                 */}
      {/* ===================================================================== */}
      {activeTab === 'layout' && (
        <div className="space-y-5">
          {/* 1. Page Introduction */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">1. Page Introduction &amp; Hero Copy</h4>
                <p className="text-xs text-slate-500">
                  Controls the hero badge, headline, sub-headline, and overview shown at the top of the Ice Cream Machinery page.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hero Badge / Kicker</label>
                <input
                  type="text"
                  value={draft.introBadge}
                  onChange={(e) => setDraft({ ...draft, introBadge: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Main Page Heading</label>
                <input
                  type="text"
                  value={draft.introHeading}
                  onChange={(e) => setDraft({ ...draft, introHeading: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Sub-Headline</label>
                <input
                  type="text"
                  value={draft.introSubheadline}
                  onChange={(e) => setDraft({ ...draft, introSubheadline: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Introduction Description</label>
                <textarea
                  rows={3}
                  value={draft.introDescription}
                  onChange={(e) => setDraft({ ...draft, introDescription: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2D5C]"
                />
              </div>
            </div>
          </div>

          {/* 2. Machinery Category Navigation Bar (5-Button Sequence) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  2. Machinery Category Navigation Row (Including &ldquo;Request Complete Plant Setup&rdquo;)
                </h4>
                <p className="text-xs text-slate-500">
                  All 5 buttons appear cleanly in one aligned row on desktop and stack responsively on mobile.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              {draft.navButtons.map((btn, idx) => (
                <div
                  key={btn.id}
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    btn.prominent
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-800">
                      Button {idx + 1} {btn.prominent ? '(Prominent CTA)' : '(Category Scroll)'}
                    </span>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={btn.enabled}
                        onChange={(e) => updateNavButton(btn.id, { enabled: e.target.checked })}
                        className="accent-[#07834B]"
                      />
                      <span>Visible</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Button Label</label>
                      <input
                        type="text"
                        value={btn.label}
                        onChange={(e) => updateNavButton(btn.id, { label: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Action &amp; Destination</label>
                      <div className="flex gap-1.5">
                        <select
                          value={btn.actionType}
                          onChange={(e) =>
                            updateNavButton(btn.id, {
                              actionType: e.target.value as IceCreamCategoryNavButton['actionType'],
                            })
                          }
                          className="px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold"
                        >
                          <option value="anchor">Scroll</option>
                          <option value="quotation">Quote Modal</option>
                          <option value="url">Navigate</option>
                        </select>
                        <input
                          type="text"
                          value={btn.destination}
                          onChange={(e) => updateNavButton(btn.id, { destination: e.target.value })}
                          placeholder="#small-plant or quotation:custom"
                          className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Machinery Sections Ordering, Visibility & Copy */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  3. Machinery Sections — Reorder, Enable/Disable, Headings &amp; Highlights
                </h4>
                <p className="text-xs text-slate-500">
                  Drag &amp; drop section cards (or use Up / Down) to reorder Small Scale, Medium Scale, and Vending / Mobile Freezer sections, toggle visibility, and edit headings, highlights, CTAs, and featured images.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {draft.sectionOrder.map((key, index) => {
                const sec = draft.sections[key];
                const slotMeta = ICE_CREAM_VIDEO_SLOT_META[key];
                if (!sec) return null;
                const isDragging = draggedSectionKey === key;
                const isDragOver = dragOverSectionKey === key && draggedSectionKey !== key;

                return (
                  <div
                    key={key}
                    draggable
                    data-testid={`ice-cream-layout-section-${key}`}
                    onDragStart={(e) => {
                      setDraggedSectionKey(key);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', key);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverSectionKey !== key) setDragOverSectionKey(key);
                    }}
                    onDragLeave={() => {
                      if (dragOverSectionKey === key) setDragOverSectionKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const src = (draggedSectionKey ||
                        e.dataTransfer.getData('text/plain')) as IceCreamSectionKey;
                      if (src && ICE_CREAM_SECTION_KEYS.includes(src) && src !== key) {
                        reorderSectionByKey(src, key);
                      }
                      setDraggedSectionKey(null);
                      setDragOverSectionKey(null);
                    }}
                    onDragEnd={() => {
                      setDraggedSectionKey(null);
                      setDragOverSectionKey(null);
                    }}
                    className={`rounded-2xl border p-4 space-y-4 transition-all ${
                      isDragOver
                        ? 'border-[#07834B] ring-2 ring-[#07834B]/40 bg-emerald-50/40'
                        : sec.enabled
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50 border-slate-200 opacity-75'
                    } ${isDragging ? 'opacity-50 scale-[0.99]' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          data-testid={`ice-cream-drag-handle-${key}`}
                          title="Drag to reorder section"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-500 hover:text-[#07834B] cursor-grab active:cursor-grabbing inline-flex items-center justify-center transition-colors"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <span className="w-7 h-7 rounded-lg bg-[#0B2D5C] text-white text-xs font-extrabold inline-flex items-center justify-center">
                          {index + 1}
                        </span>
                        <div>
                          <h5 className="text-sm font-extrabold text-slate-900">{slotMeta.sectionLabel}</h5>
                          <p className="text-[11px] text-slate-500">
                            Anchor ID: {SECTION_ANCHOR_MAP[key]} • Drag handle or Up/Down to reorder
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveSectionOrder(index, -1)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          title="Move Section Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                          <span>Up</span>
                        </button>
                        <button
                          type="button"
                          disabled={index === draft.sectionOrder.length - 1}
                          onClick={() => moveSectionOrder(index, 1)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          title="Move Section Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                          <span>Down</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSection(key, (s) => ({ ...s, enabled: !s.enabled }))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                            sec.enabled
                              ? 'bg-emerald-100 text-[#066A3C] hover:bg-emerald-200'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          {sec.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          <span>{sec.enabled ? 'Enabled' : 'Hidden'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('videos')}
                          className="px-3 py-1.5 rounded-lg bg-[#0B2D5C]/10 hover:bg-[#0B2D5C]/15 text-[#0B2D5C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Manage Video</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Section Kicker / Label</label>
                        <input
                          type="text"
                          value={sec.kicker}
                          onChange={(e) => updateSection(key, (s) => ({ ...s, kicker: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Section Heading</label>
                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) => updateSection(key, (s) => ({ ...s, heading: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">Section Description</label>
                        <textarea
                          rows={2}
                          value={sec.description}
                          onChange={(e) => updateSection(key, (s) => ({ ...s, description: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">CTA Button Label</label>
                        <input
                          type="text"
                          value={sec.ctaLabel}
                          onChange={(e) => updateSection(key, (s) => ({ ...s, ctaLabel: e.target.value }))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">CTA Destination</label>
                        <input
                          type="text"
                          value={sec.ctaDestination}
                          onChange={(e) => updateSection(key, (s) => ({ ...s, ctaDestination: e.target.value }))}
                          placeholder="quotation:small, quotation:medium, or #vending-carts"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>

                      {/* Featured / Fallback Image */}
                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">Featured / Fallback Image</label>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {sec.featuredImageUrl && (
                            <img
                              src={sec.featuredImageUrl}
                              alt={sec.heading}
                              className="w-16 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                            />
                          )}
                          <input
                            type="text"
                            value={sec.featuredImageUrl}
                            onChange={(e) =>
                              updateSection(key, (s) => ({ ...s, featuredImageUrl: e.target.value }))
                            }
                            className="flex-1 min-w-[200px] px-3 py-2 border border-slate-300 rounded-lg"
                            placeholder="/images/icecream/..."
                          />
                          <label className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold inline-flex items-center gap-1.5 cursor-pointer">
                            {uploadingPosterKey === `${key}:featuredImageUrl` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>Upload Image</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleUploadPosterOrImage(key, 'featuredImageUrl', file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Highlights Bullet List */}
                      <div className="md:col-span-2 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-slate-700">Key Industrial Highlights</label>
                          <button
                            type="button"
                            onClick={() => addHighlightItem(key)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Add Highlight
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {sec.highlights.map((hl, hlIdx) => (
                            <div key={hlIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={hl}
                                onChange={(e) => updateHighlightItem(key, hlIdx, e.target.value)}
                                className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => removeHighlightItem(key, hlIdx)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Remove highlight"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB B: 3 INDEPENDENT VIDEO MANAGEMENT PANELS                          */}
      {/* ===================================================================== */}
      {activeTab === 'videos' && (
        <div className="space-y-6">
          <div className="bg-[#0B2D5C] text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Film className="w-5 h-5 text-emerald-300" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold">Three Strictly Independent Section Videos</h4>
                <p className="text-xs text-slate-200">
                  Each section manages its own video, poster images, playback settings, aspect ratio, and position. Uploading or removing a video in one panel never affects the other two sections.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold bg-white/15 px-3 py-1.5 rounded-lg whitespace-nowrap">
              MP4 / WEBM (Max 85 MB) • YouTube • Vimeo
            </span>
          </div>

          {ICE_CREAM_SECTION_KEYS.map((slotKey, panelIdx) => {
            const section = draft.sections[slotKey];
            const video = section.video;
            const slotMeta = ICE_CREAM_VIDEO_SLOT_META[slotKey];
            const pct = uploadProgress[slotKey];
            const isUploading = pct !== null;
            const embedError = embedErrors[slotKey];
            const hasUploadedFile = video.sourceType === 'uploaded' && Boolean(video.videoUrl);

            return (
              <div
                key={slotKey}
                data-testid={`ice-cream-video-panel-${slotKey}`}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
              >
                {/* Panel Header */}
                <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-xl bg-[#07834B] text-white text-xs font-extrabold inline-flex items-center justify-center shadow-xs">
                      {panelIdx + 1}
                    </span>
                    <div>
                      <h4 className="text-sm font-extrabold text-[#0B2D5C]">
                        {slotMeta.label}
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {slotMeta.sectionLabel} • Slot ID: <code className="font-mono text-slate-700">{slotKey}</code>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      data-testid={`video-enable-toggle-${slotKey}`}
                      onClick={() =>
                        updateSectionVideo(slotKey, (v) => ({ ...v, enabled: !v.enabled }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        video.enabled
                          ? 'bg-emerald-100 text-[#066A3C] border border-emerald-200'
                          : 'bg-slate-200 text-slate-700 border border-slate-300'
                      }`}
                    >
                      {video.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{video.enabled ? 'Video Enabled' : 'Video Disabled'}</span>
                    </button>
                  </div>
                </div>

                {/* Panel Body: Controls Left + Live Video Preview Right */}
                <div className="p-5 grid grid-cols-1 xl:grid-cols-12 gap-6">
                  {/* Left: 7 columns of controls */}
                  <div className="xl:col-span-7 space-y-4 text-xs">
                    {/* Source Selector */}
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">Video Source Mode</label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'uploaded', label: 'Upload MP4 / WEBM', icon: Upload },
                            { id: 'embed', label: 'YouTube / Vimeo', icon: Link2 },
                            { id: 'none', label: 'Poster Image Only', icon: ImageIcon },
                          ] as Array<{ id: IceCreamVideoSourceType; label: string; icon: any }>
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const active = video.sourceType === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                updateSectionVideo(slotKey, (v) => ({ ...v, sourceType: opt.id }))
                              }
                              className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* MP4 / WEBM Upload Block */}
                    {video.sourceType === 'uploaded' && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-800">
                              {hasUploadedFile ? 'Replace or Remove Uploaded Video' : 'Upload Section Video (MP4 / WEBM)'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Validated on the server for real MP4/WEBM headers. Stored persistently in KitchKraft media storage.
                            </p>
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={optimizeOnUpload[slotKey]}
                              onChange={(e) =>
                                setOptimizeOnUpload((prev) => ({
                                  ...prev,
                                  [slotKey]: e.target.checked,
                                }))
                              }
                              className="accent-[#07834B]"
                            />
                            <span>Web fast-start optimize</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            ref={(el) => {
                              videoInputRefs.current[slotKey] = el;
                            }}
                            type="file"
                            accept="video/mp4,video/webm,.mp4,.webm"
                            className="hidden"
                            data-testid={`video-file-input-${slotKey}`}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleUploadSectionVideo(slotKey, file);
                            }}
                          />
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => videoInputRefs.current[slotKey]?.click()}
                            className="px-3.5 py-2 rounded-xl bg-[#07834B] hover:bg-[#066E3F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {isUploading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>{hasUploadedFile ? 'Replace Video' : 'Upload Video'}</span>
                          </button>

                          {(hasUploadedFile || Boolean(video.embedUrl)) && (
                            <button
                              type="button"
                              disabled={removingSlot === slotKey || isUploading}
                              onClick={() => void handleRemoveSectionVideo(slotKey)}
                              className="px-3.5 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {removingSlot === slotKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>Remove Video</span>
                            </button>
                          )}
                        </div>

                        {/* Real Upload Progress Bar */}
                        {isUploading && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold text-[#0B2D5C]">
                              <span>Uploading &amp; verifying video file...</span>
                              <span>{pct}%</span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full bg-[#07834B] transition-all duration-150"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Uploaded Metadata Summary */}
                        {hasUploadedFile && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                            <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-[#066A3C] font-bold">
                              {video.format || 'MP4'}
                            </span>
                            {video.fileName && (
                              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold truncate max-w-[220px]">
                                {video.fileName}
                              </span>
                            )}
                            {video.fileSizeBytes && (
                              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                                {formatVideoFileSize(video.fileSizeBytes)}
                              </span>
                            )}
                            {video.durationSec && (
                              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                                {formatVideoDuration(video.durationSec)}
                              </span>
                            )}
                            {video.width && video.height && (
                              <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                                {video.width}×{video.height}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* YouTube / Vimeo Embed Block */}
                    {video.sourceType === 'embed' && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                        <label className="block font-bold text-slate-800">
                          YouTube or Vimeo URL
                        </label>
                        <input
                          type="url"
                          value={video.embedUrl || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val.trim()) {
                              updateSectionVideo(slotKey, (v) => ({
                                ...v,
                                embedUrl: '',
                                embedProvider: null,
                              }));
                              setEmbedErrors((prev) => ({ ...prev, [slotKey]: null }));
                            } else {
                              const check = parseAndValidateVideoEmbedUrl(val);
                              updateSectionVideo(slotKey, (v) => ({
                                ...v,
                                embedUrl: val,
                                embedProvider: check.valid ? check.provider || null : null,
                              }));
                              setEmbedErrors((prev) => ({
                                ...prev,
                                [slotKey]: check.valid ? null : check.error || 'Invalid video URL.',
                              }));
                            }
                          }}
                          placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                          className={`w-full px-3 py-2 bg-white border rounded-lg ${
                            embedError ? 'border-rose-400' : 'border-slate-300'
                          }`}
                        />
                        {embedError ? (
                          <p className="text-[11px] font-semibold text-rose-700">{embedError}</p>
                        ) : video.embedUrl ? (
                          <p className="text-[11px] font-semibold text-emerald-700">
                            Validated privacy-enhanced embed URL ready.
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500">
                            Paste any official YouTube or Vimeo link. Converted automatically into a safe, privacy-enhanced embed.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Video Title & Description */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">Video Title</label>
                        <input
                          type="text"
                          value={video.title}
                          onChange={(e) =>
                            updateSectionVideo(slotKey, (v) => ({ ...v, title: e.target.value }))
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">Short Video Description</label>
                        <textarea
                          rows={2}
                          value={video.shortDescription}
                          onChange={(e) =>
                            updateSectionVideo(slotKey, (v) => ({ ...v, shortDescription: e.target.value }))
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    {/* Desktop & Mobile Poster Uploads */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 inline-flex items-center gap-1">
                            <Monitor className="w-3.5 h-3.5 text-[#0B2D5C]" />
                            Desktop Poster Image
                          </span>
                          <label className="text-[11px] font-bold text-[#07834B] hover:underline cursor-pointer inline-flex items-center gap-1">
                            {uploadingPosterKey === `${slotKey}:desktopPosterUrl` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            Upload
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadPosterOrImage(slotKey, 'desktopPosterUrl', f);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                        <input
                          type="text"
                          value={video.desktopPosterUrl}
                          onChange={(e) =>
                            updateSectionVideo(slotKey, (v) => ({
                              ...v,
                              desktopPosterUrl: e.target.value,
                            }))
                          }
                          placeholder="/images/icecream/..."
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                        />
                      </div>

                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 inline-flex items-center gap-1">
                            <Smartphone className="w-3.5 h-3.5 text-[#0B2D5C]" />
                            Mobile Poster Image (Optional)
                          </span>
                          <label className="text-[11px] font-bold text-[#07834B] hover:underline cursor-pointer inline-flex items-center gap-1">
                            {uploadingPosterKey === `${slotKey}:mobilePosterUrl` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            Upload
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadPosterOrImage(slotKey, 'mobilePosterUrl', f);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                        <input
                          type="text"
                          value={video.mobilePosterUrl}
                          onChange={(e) =>
                            updateSectionVideo(slotKey, (v) => ({
                              ...v,
                              mobilePosterUrl: e.target.value,
                            }))
                          }
                          placeholder="Defaults to desktop poster if blank"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                        />
                      </div>
                    </div>

                    {/* Playback Toggles & Layout Options */}
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
                      <p className="font-bold text-slate-800">Playback &amp; Cinematic Display Settings</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={video.autoplay}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              updateSectionVideo(slotKey, (v) => ({
                                ...v,
                                autoplay: checked,
                                muted: checked ? true : v.muted,
                              }));
                            }}
                            className="accent-[#07834B]"
                          />
                          <span className="font-semibold text-slate-700">Autoplay</span>
                        </label>

                        <label
                          className={`flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 ${
                            video.autoplay ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                          title={video.autoplay ? 'Muted is required whenever Autoplay is enabled' : ''}
                        >
                          <input
                            type="checkbox"
                            checked={video.autoplay ? true : video.muted}
                            disabled={video.autoplay}
                            onChange={(e) =>
                              updateSectionVideo(slotKey, (v) => ({ ...v, muted: e.target.checked }))
                            }
                            className="accent-[#07834B]"
                          />
                          <span className="font-semibold text-slate-700">Muted</span>
                        </label>

                        <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={video.loop}
                            onChange={(e) =>
                              updateSectionVideo(slotKey, (v) => ({ ...v, loop: e.target.checked }))
                            }
                            className="accent-[#07834B]"
                          />
                          <span className="font-semibold text-slate-700">Loop</span>
                        </label>

                        <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={video.controls}
                            onChange={(e) =>
                              updateSectionVideo(slotKey, (v) => ({ ...v, controls: e.target.checked }))
                            }
                            className="accent-[#07834B]"
                          />
                          <span className="font-semibold text-slate-700">Controls</span>
                        </label>
                      </div>

                      {video.autoplay && (
                        <p className="text-[11px] text-slate-500">
                          Audio stays muted automatically when Autoplay is On, and playback pauses automatically when the section leaves the viewport.
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Aspect Ratio</label>
                          <select
                            value={video.aspectRatio}
                            onChange={(e) =>
                              updateSectionVideo(slotKey, (v) => ({
                                ...v,
                                aspectRatio: e.target.value as IceCreamVideoAspectRatio,
                              }))
                            }
                            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                          >
                            <option value="16:9">16:9 Widescreen</option>
                            <option value="4:3">4:3 Industrial Standard</option>
                            <option value="21:9">21:9 Ultra-Wide Cinematic</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Display Position</label>
                          <select
                            value={video.position}
                            onChange={(e) =>
                              updateSectionVideo(slotKey, (v) => ({
                                ...v,
                                position: e.target.value as IceCreamVideoPosition,
                              }))
                            }
                            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                          >
                            <option value="right">Right Column (Default)</option>
                            <option value="left">Left Column</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Cinematic Animation</label>
                          <select
                            value={video.animationIntensity}
                            onChange={(e) =>
                              updateSectionVideo(slotKey, (v) => ({
                                ...v,
                                animationIntensity: e.target.value as IceCreamAnimationIntensity,
                              }))
                            }
                            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                          >
                            <option value="none">None (Static)</option>
                            <option value="subtle">Subtle Depth</option>
                            <option value="cinematic">Cinematic Industrial</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: 5 columns Live Video Preview */}
                  <div className="xl:col-span-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#07834B]" />
                          Live Section Preview
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {video.position === 'right' ? 'Right Column' : 'Left Column'} • {video.aspectRatio}
                        </span>
                      </div>

                      <IceCreamSectionVideoPlayer
                        video={video}
                        sectionLabel={section.heading}
                        compactPreview
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={savingDraft || publishing}
                        onClick={() => void handleSave('draft')}
                        className="px-3.5 py-2 rounded-xl border border-[#0B2D5C] bg-white hover:bg-slate-50 text-[#0B2D5C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Draft</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingDraft || publishing}
                        onClick={() => void handleSave('publish')}
                        className="px-4 py-2 rounded-xl bg-[#07834B] hover:bg-[#066E3F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Publish / Update</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* FULL-SCREEN LIVE PREVIEW MODAL (PREVIEW CHANGES BEFORE PUBLISHING)    */}
      {/* ===================================================================== */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex flex-col"
          data-testid="ice-cream-preview-modal"
        >
          <div className="bg-[#0B2D5C] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <Layers className="w-5 h-5 text-emerald-300" />
              <div>
                <p className="text-sm font-extrabold">Live Preview — Ice Cream Machinery Page</p>
                <p className="text-[11px] text-slate-200">
                  Previewing your current draft before publishing to live visitors.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewViewport === 'desktop' ? 'bg-white text-[#0B2D5C]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewViewport === 'mobile' ? 'bg-white text-[#0B2D5C]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile
                </button>
              </div>

              <button
                type="button"
                disabled={publishing}
                onClick={async () => {
                  await handleSave('publish');
                  setPreviewOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-[#07834B] hover:bg-[#066E3F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Publish Live</span>
              </button>

              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-slate-200 p-3 sm:p-6">
            <div
              className={`mx-auto bg-white rounded-2xl shadow-2xl overflow-hidden transition-all ${
                previewViewport === 'mobile' ? 'max-w-[390px]' : 'w-full'
              }`}
            >
              <IceCreamPlantView
                products={products}
                settings={settings}
                overridePageConfig={draft}
                onAddToCart={() => {}}
                onViewProductDetails={() => {}}
                onRequestQuote={() => {}}
                onNavigateHome={() => setPreviewOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
