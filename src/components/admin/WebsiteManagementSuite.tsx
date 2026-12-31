import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AdminWebsiteBundle,
  Category,
  Product,
  PublishedWebsiteBundle,
  StockMovementRecord,
  UserSession,
  WebsiteChangeHistoryEntry,
  WebsiteCmsSectionContent,
  WebsiteContactFormFieldConfig,
  WebsiteGlobalSettings,
  WebsitePageContent,
  WebsitePageKey,
  WebsitePageRecord,
  WebsitePageSection,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import { WEBSITE_PAGE_KEYS, WEBSITE_PAGE_META, isValidWebsitePageKey } from '../../utils/websitePages';
import { hasEmployeePermission } from '../../utils/erpRbac';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { HeadingAnimationSettingsPanel } from './HeadingAnimationSettingsPanel';
import { DigitalHeaderSettingsPanel } from './DigitalHeaderSettingsPanel';
import { DashboardDesignSettingsPanel } from './DashboardDesignSettingsPanel';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';
import { ProductManagementSuite } from './ProductManagementSuite';
import { AboutUsManagement } from './AboutUsManagement';
import { IceCreamMachineryAdmin } from './IceCreamMachineryAdmin';
import { IceCreamPageManagerPanel } from './IceCreamPageManagerPanel';
import { IndustrialMachineryAdmin } from './IndustrialMachineryAdmin';
import { Showroom3DAdmin } from './Showroom3DAdmin';
import { InquiryEmailSettingsPanel } from './InquiryEmailSettingsPanel';
import { FooterManagementPanel } from './FooterManagementPanel';

export type WebsiteSuiteSection =
  | WebsitePageKey
  | 'global'
  | 'footer'
  | 'history';

export type GlobalDesignSubTab = 'identity' | 'digital-header' | 'heading-animation' | 'dashboard-design';

interface WebsiteManagementSuiteProps {
  section: WebsiteSuiteSection;
  initialGlobalSubTab?: GlobalDesignSubTab;
  currentUser: UserSession;
  products: Product[];
  categories: Category[];
  stockMovements: StockMovementRecord[];
  settings: WebsiteSettings;
  onRefreshAll: () => Promise<void>;
  onSettingsUpdated: (settings: WebsiteSettings) => void;
  onCmsPublished?: (cms: WebsiteCmsSectionContent) => void;
  onWebsiteBundlePublished?: (bundle: PublishedWebsiteBundle) => void;
  onCategoriesUpdated?: (cats: Category[]) => void;
  onNavigateWebsite: (view?: string) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const FONT_OPTIONS = [
  'Inter, system-ui, sans-serif',
  'Plus Jakarta Sans, Inter, sans-serif',
  'DM Sans, Inter, sans-serif',
  'Manrope, Inter, sans-serif',
  'Roboto, system-ui, sans-serif',
];

const SECTION_TYPE_OPTIONS: Array<{ value: WebsitePageSection['sectionType']; label: string }> = [
  { value: 'content', label: 'Rich Content Block' },
  { value: 'banner', label: 'Promotional / Hero Banner' },
  { value: 'commercial_kitchen', label: 'Commercial Kitchen Equipment' },
  { value: 'industrial_setup', label: 'Industrial Setup Showcase' },
  { value: 'restaurant_interior', label: 'Restaurant Interior Showcase' },
  { value: 'services', label: 'Services & Capabilities' },
  { value: 'testimonials', label: 'Customer Testimonials' },
  { value: 'work_process', label: 'Work Process / Steps' },
  { value: 'gallery', label: 'Photo / Factory Gallery' },
  { value: 'plant_setup', label: 'Plant Setup / Turnkey Line' },
  { value: 'custom', label: 'Custom Section' },
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

export const WebsiteManagementSuite: React.FC<WebsiteManagementSuiteProps> = ({
  section,
  initialGlobalSubTab,
  currentUser,
  products,
  categories,
  stockMovements,
  settings,
  onRefreshAll,
  onSettingsUpdated,
  onCmsPublished,
  onWebsiteBundlePublished,
  onCategoriesUpdated,
  onNavigateWebsite,
  onNotify,
}) => {
  const [bundle, setBundle] = useState<AdminWebsiteBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Page editor draft state
  const [draft, setDraft] = useState<WebsitePageContent | null>(null);
  const [savedDraftSnapshot, setSavedDraftSnapshot] = useState<string>('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [lastConfirmMsg, setLastConfirmMsg] = useState<string | null>(null);

  // Global settings draft state
  const [globalDraft, setGlobalDraft] = useState<WebsiteGlobalSettings | null>(null);
  const [savedGlobalSnapshot, setSavedGlobalSnapshot] = useState<string>('');
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [globalSubTab, setGlobalSubTab] = useState<GlobalDesignSubTab>(initialGlobalSubTab || 'identity');

  useEffect(() => {
    if (section === 'global' && initialGlobalSubTab) {
      setGlobalSubTab(initialGlobalSubTab);
    }
  }, [section, initialGlobalSubTab]);

  // Sub-tabs for pages that also embed specialized live managers
  const [pageSubTab, setPageSubTab] = useState<'page-manager' | 'editor' | 'manager' | 'categories'>(
    section === 'ice-cream-machine' ? 'page-manager' : 'editor'
  );

  // Change History filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyTargetFilter, setHistoryTargetFilter] = useState<string>('all');
  const [restoringRevId, setRestoringRevId] = useState<string | null>(null);

  const isPageSection = isValidWebsitePageKey(section);
  const activePageKey: WebsitePageKey | null = isPageSection ? section : null;

  // Reset sub-tab whenever admin switches sidebar module
  useEffect(() => {
    setPageSubTab(section === 'ice-cream-machine' ? 'page-manager' : 'editor');
    setInlineError(null);
    setLastConfirmMsg(null);
  }, [section]);

  const loadBundle = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.getAdminWebsiteBundle();
      setBundle(data);
      if (isValidWebsitePageKey(section) && data.pages[section]) {
        const cloned = deepClone(data.pages[section].draft);
        setDraft(cloned);
        setSavedDraftSnapshot(JSON.stringify(cloned));
      }
      if (data.globalSettings) {
        const clonedGlobal = deepClone(data.globalSettings);
        setGlobalDraft(clonedGlobal);
        setSavedGlobalSnapshot(JSON.stringify(clonedGlobal));
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load Website Management data.');
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

  // Sync local draft when switching pageKey while bundle is already loaded
  const prevSectionRef = useRef<WebsiteSuiteSection>(section);
  useEffect(() => {
    if (prevSectionRef.current !== section && bundle) {
      prevSectionRef.current = section;
      if (isValidWebsitePageKey(section) && bundle.pages[section]) {
        const cloned = deepClone(bundle.pages[section].draft);
        setDraft(cloned);
        setSavedDraftSnapshot(JSON.stringify(cloned));
      } else if (section === 'global' && bundle.globalSettings) {
        const clonedGlobal = deepClone(bundle.globalSettings);
        setGlobalDraft(clonedGlobal);
        setSavedGlobalSnapshot(JSON.stringify(clonedGlobal));
      }
    }
  }, [section, bundle]);

  const isPageDirty = useMemo(() => {
    if (!isPageSection || !draft) return false;
    return JSON.stringify(draft) !== savedDraftSnapshot;
  }, [isPageSection, draft, savedDraftSnapshot]);

  const isGlobalDirty = useMemo(() => {
    if (section !== 'global' || !globalDraft) return false;
    return JSON.stringify(globalDraft) !== savedGlobalSnapshot;
  }, [section, globalDraft, savedGlobalSnapshot]);

  const isDirty = isPageDirty || isGlobalDirty;

  // Save draft helper
  const handleSaveDraft = useCallback(async (): Promise<boolean> => {
    if (!activePageKey || !draft) return false;
    setSavingDraft(true);
    setInlineError(null);
    setLastConfirmMsg(null);
    try {
      const res = await api.saveWebsitePageDraft(activePageKey, draft);
      const savedDraft = deepClone(res.page.draft);
      setDraft(savedDraft);
      setSavedDraftSnapshot(JSON.stringify(savedDraft));
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              pages: { ...prev.pages, [activePageKey]: res.page },
            }
          : prev
      );
      const msg = `${WEBSITE_PAGE_META[activePageKey].label} draft saved to database (not yet published live).`;
      setLastConfirmMsg(msg);
      onNotify(msg, 'success');
      return true;
    } catch (err: any) {
      const msg = err?.message || 'Failed to save draft. Your edits are preserved.';
      setInlineError(msg);
      onNotify(msg, 'error');
      return false;
    } finally {
      setSavingDraft(false);
    }
  }, [activePageKey, draft, onNotify]);

  // Publish changes helper
  const handlePublishPage = useCallback(async (): Promise<boolean> => {
    if (!activePageKey || !draft) return false;
    setPublishing(true);
    setInlineError(null);
    setLastConfirmMsg(null);
    try {
      const res = await api.publishWebsitePage(activePageKey, draft);
      const savedDraft = deepClone(res.page.draft);
      setDraft(savedDraft);
      setSavedDraftSnapshot(JSON.stringify(savedDraft));
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              pages: { ...prev.pages, [activePageKey]: res.page },
            }
          : prev
      );
      if (res.publishedBundle) {
        onWebsiteBundlePublished?.(res.publishedBundle);
      }
      if (res.settings) {
        onSettingsUpdated(res.settings);
      }
      if (res.websiteCms) {
        onCmsPublished?.(res.websiteCms);
      }
      const msg = `${WEBSITE_PAGE_META[activePageKey].label} published to the live website.`;
      setLastConfirmMsg(msg);
      onNotify(msg, 'success');
      setPreviewOpen(false);
      return true;
    } catch (err: any) {
      const msg = err?.message || 'Failed to publish page. Your unsaved edits are preserved.';
      setInlineError(msg);
      onNotify(msg, 'error');
      return false;
    } finally {
      setPublishing(false);
    }
  }, [activePageKey, draft, onCmsPublished, onNotify, onSettingsUpdated, onWebsiteBundlePublished]);

  // Toggle published / unpublished visibility
  const handleTogglePublishedStatus = async () => {
    if (!activePageKey || !bundle?.pages[activePageKey]) return;
    const currentStatus = bundle.pages[activePageKey].isPublished;
    setTogglingStatus(true);
    setInlineError(null);
    try {
      const res = await api.setWebsitePageStatus(activePageKey, !currentStatus);
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              pages: { ...prev.pages, [activePageKey]: res.page },
            }
          : prev
      );
      if (res.publishedBundle) {
        onWebsiteBundlePublished?.(res.publishedBundle);
      }
      onNotify(
        `${WEBSITE_PAGE_META[activePageKey].label} is now ${!currentStatus ? 'Published' : 'Unpublished'}.`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || 'Could not update page publication status.';
      setInlineError(msg);
      onNotify(msg, 'error');
    } finally {
      setTogglingStatus(false);
    }
  };

  // Save global settings
  const handleSaveGlobalSettings = useCallback(async (): Promise<boolean> => {
    if (!globalDraft) return false;
    setSavingGlobal(true);
    setInlineError(null);
    setLastConfirmMsg(null);
    try {
      const res = await api.saveWebsiteGlobalSettings(globalDraft);
      const saved = deepClone(res.globalSettings);
      setGlobalDraft(saved);
      setSavedGlobalSnapshot(JSON.stringify(saved));
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              globalSettings: saved,
            }
          : prev
      );
      if (res.settings) {
        onSettingsUpdated(res.settings);
      }
      if (res.publishedBundle) {
        onWebsiteBundlePublished?.(res.publishedBundle);
      }
      const msg = 'Website Global Settings saved and applied across Header, Footer, and Theme.';
      setLastConfirmMsg(msg);
      onNotify(msg, 'success');
      return true;
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Website Global Settings.';
      setInlineError(msg);
      onNotify(msg, 'error');
      return false;
    } finally {
      setSavingGlobal(false);
    }
  }, [globalDraft, onNotify, onSettingsUpdated, onWebsiteBundlePublished]);

  const unsavedGuard = useUnsavedChanges(
    isDirty,
    section === 'global' ? handleSaveGlobalSettings : handleSaveDraft
  );

  // Media uploader helper (image or video)
  const uploadWebsiteMediaFile = async (
    file: File | null,
    kind: 'image' | 'video',
    uploadSlotKey: string,
    onSuccessUrl: (url: string) => void
  ) => {
    if (!file) return;
    setUploadingKey(uploadSlotKey);
    setInlineError(null);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await api.uploadWebsiteMedia({
        fileName: file.name,
        dataBase64,
        kind,
      });
      onSuccessUrl(res.url);
      onNotify(
        `${kind === 'video' ? 'Video' : 'Image'} "${res.fileName}" uploaded. Save Draft or Publish Changes to apply.`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || `Failed to upload ${kind}.`;
      setInlineError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploadingKey(null);
    }
  };

  // Page section mutations
  const addCustomSection = () => {
    if (!draft) return;
    const newSec: WebsitePageSection = {
      id: `sec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sectionType: 'content',
      title: 'New Section Title',
      subtitle: '',
      body: 'Write section content here...',
      imageUrl: '',
      videoUrl: '',
      buttonText: '',
      buttonLink: '',
      enabled: true,
      order: draft.sections.length,
    };
    setDraft({ ...draft, sections: [...draft.sections, newSec] });
  };

  const updateSection = (secId: string, patch: Partial<WebsitePageSection>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      sections: draft.sections.map((s) => (s.id === secId ? { ...s, ...patch } : s)),
    });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.sections.length) return;
    const copy = [...draft.sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setDraft({
      ...draft,
      sections: copy.map((s, i) => ({ ...s, order: i })),
    });
  };

  const deleteSection = (secId: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      sections: draft.sections
        .filter((s) => s.id !== secId)
        .map((s, i) => ({ ...s, order: i })),
    });
  };

  // Restore revision from history
  const handleRestoreRevision = async (
    pageKey: WebsitePageKey,
    revisionId: string,
    publishImmediately: boolean
  ) => {
    setRestoringRevId(`${pageKey}:${revisionId}`);
    try {
      const res = await api.restoreWebsitePageRevision(pageKey, revisionId, publishImmediately);
      if (res.publishedBundle) {
        onWebsiteBundlePublished?.(res.publishedBundle);
      }
      await loadBundle();
      onNotify(
        publishImmediately
          ? `Restored & published previous version of ${WEBSITE_PAGE_META[pageKey].label}.`
          : `Restored previous version into ${WEBSITE_PAGE_META[pageKey].label} Draft.`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Could not restore revision.', 'error');
    } finally {
      setRestoringRevId(null);
    }
  };

  const activePageRecord: WebsitePageRecord | null =
    activePageKey && bundle?.pages[activePageKey] ? bundle.pages[activePageKey] : null;

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);

  // Filtered Change History
  const filteredHistory = useMemo(() => {
    const list: WebsiteChangeHistoryEntry[] = bundle?.history || [];
    const q = historySearch.trim().toLowerCase();
    return list.filter((h) => {
      if (historyTargetFilter !== 'all' && h.targetKey !== historyTargetFilter) return false;
      if (q) {
        const hay = `${h.actorName} ${h.actorRole} ${h.targetLabel} ${h.action} ${h.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bundle?.history, historySearch, historyTargetFilter]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 flex items-center justify-center gap-3 text-sm text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-[#0F294D]" />
        <span>Loading Website Management workspace...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-rose-800 text-sm font-medium">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{loadError}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadBundle()}
          className="px-3.5 py-2 rounded-xl bg-white border border-rose-300 text-rose-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* PART A: PAGE-WISE EDITOR (ALL 7 MAIN WEBSITE PAGES)               */}
      {/* ================================================================= */}
      {isPageSection && activePageKey && draft && activePageRecord && (
        <>
          {/* Sticky Universal Page Control Header */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-[#0F294D]" />
                    <span>{WEBSITE_PAGE_META[activePageKey].label} Management</span>
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                      activePageRecord.isPublished
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {activePageRecord.isPublished ? 'Published Live' : 'Unpublished'}
                  </span>
                  {activePageRecord.hasUnpublishedChanges && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold border bg-blue-50 text-blue-800 border-blue-200">
                      Draft Ahead of Live
                    </span>
                  )}
                  {isPageDirty && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold border bg-orange-50 text-orange-800 border-orange-200">
                      Unsaved Edits
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {WEBSITE_PAGE_META[activePageKey].description}
                </p>
                {activePageRecord.lastPublishedAt && (
                  <div className="text-[11px] text-slate-400 mt-1 font-mono">
                    Last Published: {new Date(activePageRecord.lastPublishedAt).toLocaleString('en-IN')}
                    {activePageRecord.lastPublishedBy ? ` by ${activePageRecord.lastPublishedBy}` : ''}
                    {activePageRecord.lastSavedDraftAt
                      ? ` · Draft Saved: ${new Date(activePageRecord.lastSavedDraftAt).toLocaleString('en-IN')}`
                      : ''}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    unsavedGuard.requestLeave(() =>
                      onNavigateWebsite(WEBSITE_PAGE_META[activePageKey].viewId)
                    )
                  }
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Live Page</span>
                </button>

                <button
                  type="button"
                  data-testid="web-preview-draft-btn"
                  onClick={() => setPreviewOpen(true)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview Draft</span>
                </button>

                <button
                  type="button"
                  disabled={togglingStatus}
                  onClick={() => void handleTogglePublishedStatus()}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {activePageRecord.isPublished ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Unpublish</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Re-Publish</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="web-save-draft-btn"
                  disabled={savingDraft || publishing}
                  onClick={() => void handleSaveDraft()}
                  className="px-3.5 py-2 rounded-xl border border-[#0F294D] bg-white hover:bg-slate-50 text-[#0F294D] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {savingDraft ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{savingDraft ? 'Saving Draft...' : 'Save Draft'}</span>
                </button>

                <button
                  type="button"
                  data-testid="web-publish-btn"
                  disabled={publishing || savingDraft}
                  onClick={() => void handlePublishPage()}
                  className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs disabled:opacity-50"
                >
                  {publishing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{publishing ? 'Publishing...' : 'Publish Changes'}</span>
                </button>
              </div>
            </div>

            {/* Sub-Tabs for pages with integrated live equipment/catalog managers */}
            {(activePageKey === 'about' ||
              activePageKey === 'products' ||
              activePageKey === 'ice-cream-machine' ||
              activePageKey === 'industrial-machinery' ||
              activePageKey === '3d-showroom') && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                {activePageKey === 'ice-cream-machine' && (
                  <button
                    type="button"
                    data-testid="ice-cream-subtab-page-manager"
                    onClick={() => setPageSubTab('page-manager')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      pageSubTab === 'page-manager'
                        ? 'bg-[#07834B] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Ice Cream Machinery Page Manager (Layout &amp; Videos)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPageSubTab('editor')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    pageSubTab === 'editor'
                      ? 'bg-[#0F294D] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Page Content, Media &amp; Draft/Publish
                </button>
                <button
                  type="button"
                  onClick={() => setPageSubTab('manager')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    pageSubTab === 'manager'
                      ? 'bg-[#0F294D] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {activePageKey === 'about' && 'Certificates, Vision & Live Client Reviews'}
                  {activePageKey === 'products' && 'Live Products Catalog Manager (Synced)'}
                  {activePageKey === 'ice-cream-machine' && 'Ice Cream Machines & Plant Flow Manager'}
                  {activePageKey === 'industrial-machinery' && 'Industrial Machinery Products Manager'}
                  {activePageKey === '3d-showroom' && '3D Equipment Library, Models & Planner'}
                </button>
                {activePageKey === 'products' && (
                  <button
                    type="button"
                    onClick={() => setPageSubTab('categories')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      pageSubTab === 'categories'
                        ? 'bg-[#0F294D] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Categories &amp; Subcategories Manager
                  </button>
                )}
              </div>
            )}

            {inlineError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{inlineError}</span>
              </div>
            )}
            {lastConfirmMsg && !inlineError && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lastConfirmMsg}</span>
              </div>
            )}
          </div>

          {/* Embedded Live Managers when sub-tab !== 'editor' */}
          {pageSubTab === 'manager' && activePageKey === 'about' && (
            <AboutUsManagement currentUser={currentUser} onNavigateWebsite={onNavigateWebsite} />
          )}

          {pageSubTab === 'manager' && activePageKey === 'products' && (
            <ProductManagementSuite
              section="catalog"
              products={products}
              categories={categories}
              stockMovements={stockMovements}
              currentUser={currentUser}
              onRefreshAll={onRefreshAll}
              onCategoriesUpdated={onCategoriesUpdated}
              onPreviewWebsiteCatalog={() => onNavigateWebsite('catalog')}
              onNotify={onNotify}
            />
          )}

          {pageSubTab === 'categories' && activePageKey === 'products' && (
            <ProductManagementSuite
              section="categories"
              products={products}
              categories={categories}
              stockMovements={stockMovements}
              currentUser={currentUser}
              onRefreshAll={onRefreshAll}
              onCategoriesUpdated={onCategoriesUpdated}
              onNotify={onNotify}
            />
          )}

          {pageSubTab === 'page-manager' && activePageKey === 'ice-cream-machine' && (
            <IceCreamPageManagerPanel
              currentUser={currentUser}
              products={products}
              settings={settings}
              onNavigateWebsite={onNavigateWebsite}
              onNotify={onNotify}
            />
          )}

          {pageSubTab === 'manager' && activePageKey === 'ice-cream-machine' && (
            <IceCreamMachineryAdmin
              products={products}
              currentUser={currentUser}
              settings={settings}
              onRefreshProducts={onRefreshAll}
              onNavigateWebsite={onNavigateWebsite}
            />
          )}

          {pageSubTab === 'manager' && activePageKey === 'industrial-machinery' && (
            <IndustrialMachineryAdmin
              products={products}
              currentUser={currentUser}
              settings={settings}
              onRefreshProducts={onRefreshAll}
              onNavigateWebsite={onNavigateWebsite}
            />
          )}

          {pageSubTab === 'manager' && activePageKey === '3d-showroom' && (
            <Showroom3DAdmin
              products={products}
              categories={categories}
              onRefresh={onRefreshAll}
              onSuccess={(m) => onNotify(m, 'success')}
              adminName={currentUser.name}
            />
          )}

          {/* UNIVERSAL PAGE CONTENT EDITOR (sub-tab === 'editor') */}
          {pageSubTab === 'editor' && (
            <div className="space-y-5">
              {/* 1. Hero & Banner Block */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-950">
                    1. Hero Banner, Headlines &amp; Primary Media
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Supports high-resolution images (PNG/JPG/WebP) and hero videos (MP4/WebM)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hero Badge / Eyebrow</label>
                    <input
                      type="text"
                      value={draft.badge || ''}
                      onChange={(e) => setDraft({ ...draft, badge: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      placeholder="e.g. ISO 9001:2015 Certified Manufacturer"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Main Page Headline *</label>
                    <input
                      type="text"
                      data-testid="web-hero-headline-input"
                      value={draft.headline}
                      onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Accent Highlight Text</label>
                    <input
                      type="text"
                      value={draft.highlightText || ''}
                      onChange={(e) => setDraft({ ...draft, highlightText: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Subheadline / Intro Summary</label>
                    <textarea
                      rows={2}
                      value={draft.subheadline}
                      onChange={(e) => setDraft({ ...draft, subheadline: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {/* CTAs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Primary CTA Label</label>
                    <input
                      type="text"
                      value={draft.primaryCtaText || ''}
                      onChange={(e) => setDraft({ ...draft, primaryCtaText: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Primary CTA Target</label>
                    <input
                      type="text"
                      value={draft.primaryCtaLink || ''}
                      onChange={(e) => setDraft({ ...draft, primaryCtaLink: e.target.value })}
                      placeholder="e.g. catalog, contact, showroom-3d, or https://..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Secondary CTA Label</label>
                    <input
                      type="text"
                      value={draft.secondaryCtaText || ''}
                      onChange={(e) => setDraft({ ...draft, secondaryCtaText: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Secondary CTA Target</label>
                    <input
                      type="text"
                      value={draft.secondaryCtaLink || ''}
                      onChange={(e) => setDraft({ ...draft, secondaryCtaLink: e.target.value })}
                      placeholder="e.g. contact or https://..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>

                {/* Hero Banner Image & Video Uploads */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/60">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-[#0F294D]" />
                        <span>Hero Banner Image</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label className="px-2.5 py-1 rounded-lg bg-[#0F294D] text-white font-semibold cursor-pointer inline-flex items-center gap-1">
                          {uploadingKey === 'hero-img' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{draft.heroImageUrl ? 'Replace' : 'Upload Image'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) =>
                              void uploadWebsiteMediaFile(
                                e.target.files?.[0] || null,
                                'image',
                                'hero-img',
                                (url) => setDraft((prev) => (prev ? { ...prev, heroImageUrl: url } : prev))
                              )
                            }
                          />
                        </label>
                        {draft.heroImageUrl && (
                          <button
                            type="button"
                            onClick={() => setDraft({ ...draft, heroImageUrl: '' })}
                            className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={draft.heroImageUrl || ''}
                      onChange={(e) => setDraft({ ...draft, heroImageUrl: e.target.value })}
                      placeholder="Image URL or upload above"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-[11px]"
                    />
                    {draft.heroImageUrl && (
                      <img
                        src={draft.heroImageUrl}
                        alt="Hero preview"
                        className="w-full h-36 object-cover rounded-lg border border-slate-200 bg-white"
                      />
                    )}
                  </div>

                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/60">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <Film className="w-4 h-4 text-[#0F294D]" />
                        <span>Hero Banner Video (Optional MP4 / WebM)</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label className="px-2.5 py-1 rounded-lg bg-[#0F294D] text-white font-semibold cursor-pointer inline-flex items-center gap-1">
                          {uploadingKey === 'hero-video' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{draft.heroVideoUrl ? 'Replace' : 'Upload Video'}</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm"
                            className="hidden"
                            onChange={(e) =>
                              void uploadWebsiteMediaFile(
                                e.target.files?.[0] || null,
                                'video',
                                'hero-video',
                                (url) => setDraft((prev) => (prev ? { ...prev, heroVideoUrl: url } : prev))
                              )
                            }
                          />
                        </label>
                        {draft.heroVideoUrl && (
                          <button
                            type="button"
                            onClick={() => setDraft({ ...draft, heroVideoUrl: '' })}
                            className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={draft.heroVideoUrl || ''}
                      onChange={(e) => setDraft({ ...draft, heroVideoUrl: e.target.value })}
                      placeholder="Video URL (.mp4 / .webm) or upload above"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-[11px]"
                    />
                    {draft.heroVideoUrl && (
                      <video
                        src={draft.heroVideoUrl}
                        controls
                        muted
                        className="w-full h-36 object-cover rounded-lg border border-slate-200 bg-black"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* 2. PAGE-SPECIFIC STRUCTURED SETTINGS */}

              {/* HOME PAGE: Featured Products, Featured Categories, Stats, Testimonials */}
              {activePageKey === 'home' && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
                  <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-3">
                    2. Home Page Featured Categories, Products, Stats &amp; Testimonials
                  </h3>

                  {/* Key Metrics */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">Hero Key Metrics / Stats</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            heroStats: [...(draft.heroStats || []), { label: 'New Metric', value: '100+' }],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Stat</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {(draft.heroStats || []).map((st, idx) => (
                        <div key={idx} className="p-2.5 border border-slate-200 rounded-xl bg-slate-50 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={st.value}
                              onChange={(e) => {
                                const next = [...(draft.heroStats || [])];
                                next[idx] = { ...st, value: e.target.value };
                                setDraft({ ...draft, heroStats: next });
                              }}
                              placeholder="Value (e.g. 500+)"
                              className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  heroStats: (draft.heroStats || []).filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={st.label}
                            onChange={(e) => {
                              const next = [...(draft.heroStats || [])];
                              next[idx] = { ...st, label: e.target.value };
                              setDraft({ ...draft, heroStats: next });
                            }}
                            placeholder="Label"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Featured Categories Picker */}
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <span className="font-bold text-slate-800 block">
                      Featured Categories on Home Page ({(draft.featuredCategoryIds || []).length} selected)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-44 overflow-y-auto p-2 border border-slate-200 rounded-xl bg-slate-50">
                      {categories.map((cat) => {
                        const checked = (draft.featuredCategoryIds || []).includes(cat.id);
                        return (
                          <label
                            key={cat.id}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                              checked
                                ? 'bg-blue-50 border-blue-300 text-blue-950 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const cur = new Set(draft.featuredCategoryIds || []);
                                if (e.target.checked) cur.add(cat.id);
                                else cur.delete(cat.id);
                                setDraft({ ...draft, featuredCategoryIds: Array.from(cur) });
                              }}
                            />
                            <span className="truncate">{cat.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Featured Products Picker */}
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <span className="font-bold text-slate-800 block">
                      Featured Highlight Products ({(draft.featuredProductIds || []).length} selected)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-2 border border-slate-200 rounded-xl bg-slate-50">
                      {activeProducts.slice(0, 60).map((p) => {
                        const checked = (draft.featuredProductIds || []).includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                              checked
                                ? 'bg-blue-50 border-blue-300 text-blue-950 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const cur = new Set(draft.featuredProductIds || []);
                                if (e.target.checked) cur.add(p.id);
                                else cur.delete(p.id);
                                setDraft({ ...draft, featuredProductIds: Array.from(cur) });
                              }}
                            />
                            <span className="truncate">{p.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Customer Testimonials */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Home Page Customer Testimonials ({(draft.testimonials || []).length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            testimonials: [
                              ...(draft.testimonials || []),
                              {
                                id: `test-${Date.now()}`,
                                clientName: 'Client Name',
                                roleOrCompany: 'Hotel / Restaurant Name',
                                quote: 'Write customer testimonial here...',
                                rating: 5,
                              },
                            ],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Testimonial</span>
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      {(draft.testimonials || []).map((t, idx) => (
                        <div key={t.id} className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={t.clientName}
                              onChange={(e) => {
                                const next = [...(draft.testimonials || [])];
                                next[idx] = { ...t, clientName: e.target.value };
                                setDraft({ ...draft, testimonials: next });
                              }}
                              placeholder="Client Name"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                            />
                            <input
                              type="text"
                              value={t.roleOrCompany}
                              onChange={(e) => {
                                const next = [...(draft.testimonials || [])];
                                next[idx] = { ...t, roleOrCompany: e.target.value };
                                setDraft({ ...draft, testimonials: next });
                              }}
                              placeholder="Company / Restaurant"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                            />
                            <div className="flex items-center gap-2">
                              <select
                                value={t.rating}
                                onChange={(e) => {
                                  const next = [...(draft.testimonials || [])];
                                  next[idx] = { ...t, rating: Number(e.target.value) };
                                  setDraft({ ...draft, testimonials: next });
                                }}
                                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                              >
                                {[5, 4, 3, 2, 1].map((r) => (
                                  <option key={r} value={r}>
                                    {r} Stars
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft({
                                    ...draft,
                                    testimonials: (draft.testimonials || []).filter((x) => x.id !== t.id),
                                  })
                                }
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            value={t.quote}
                            onChange={(e) => {
                              const next = [...(draft.testimonials || [])];
                              next[idx] = { ...t, quote: e.target.value };
                              setDraft({ ...draft, testimonials: next });
                            }}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ABOUT US PAGE: Company Intro, History, Vision, Mission, Work Process, Factory Gallery */}
              {activePageKey === 'about' && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
                  <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-3">
                    2. Company Introduction, History, Vision, Mission, Work Process &amp; Gallery
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Company Introduction</label>
                      <textarea
                        rows={3}
                        value={draft.companyIntro || ''}
                        onChange={(e) => setDraft({ ...draft, companyIntro: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Company History &amp; Heritage</label>
                      <textarea
                        rows={3}
                        value={draft.companyHistory || ''}
                        onChange={(e) => setDraft({ ...draft, companyHistory: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Our Vision</label>
                      <textarea
                        rows={3}
                        value={draft.visionBody || ''}
                        onChange={(e) => setDraft({ ...draft, visionBody: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Our Mission</label>
                      <textarea
                        rows={3}
                        value={draft.missionBody || ''}
                        onChange={(e) => setDraft({ ...draft, missionBody: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Work Process Steps */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Work Process Steps ({(draft.workProcessSteps || []).length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            workProcessSteps: [
                              ...(draft.workProcessSteps || []),
                              {
                                id: `step-${Date.now()}`,
                                title: 'New Step',
                                description: 'Describe this step...',
                              },
                            ],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Process Step</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(draft.workProcessSteps || []).map((st, idx) => (
                        <div key={st.id} className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#0F294D] text-white font-mono font-bold text-[11px]">
                              #{idx + 1}
                            </span>
                            <input
                              type="text"
                              value={st.title}
                              onChange={(e) => {
                                const next = [...(draft.workProcessSteps || [])];
                                next[idx] = { ...st, title: e.target.value };
                                setDraft({ ...draft, workProcessSteps: next });
                              }}
                              className="flex-1 px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  workProcessSteps: (draft.workProcessSteps || []).filter((x) => x.id !== st.id),
                                })
                              }
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={st.description}
                            onChange={(e) => {
                              const next = [...(draft.workProcessSteps || [])];
                              next[idx] = { ...st, description: e.target.value };
                              setDraft({ ...draft, workProcessSteps: next });
                            }}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Factory / Company / Team Image Gallery */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Company / Factory / Team Photo Gallery ({(draft.galleryImages || []).length})
                      </span>
                      <label className="px-3 py-1.5 rounded-lg bg-[#0F294D] text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        {uploadingKey === 'about-gallery' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>Upload Gallery Image</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) =>
                            void uploadWebsiteMediaFile(
                              e.target.files?.[0] || null,
                              'image',
                              'about-gallery',
                              (url) =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        galleryImages: [
                                          ...(prev.galleryImages || []),
                                          { id: `gal-${Date.now()}`, category: 'factory', imageUrl: url, caption: 'Factory / Team' },
                                        ],
                                      }
                                    : prev
                                )
                            )
                          }
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(draft.galleryImages || []).map((img, idx) => (
                        <div key={img.id} className="p-2.5 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                          <img
                            src={img.imageUrl}
                            alt={img.caption || 'Gallery'}
                            className="w-full h-32 object-cover rounded-lg border border-slate-200 bg-white"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={img.caption || ''}
                              onChange={(e) => {
                                const next = [...(draft.galleryImages || [])];
                                next[idx] = { ...img, caption: e.target.value };
                                setDraft({ ...draft, galleryImages: next });
                              }}
                              placeholder="Caption"
                              className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  galleryImages: (draft.galleryImages || []).filter((x) => x.id !== img.id),
                                })
                              }
                              className="p-1.5 rounded border border-rose-200 bg-rose-50 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* PRODUCTS / ICE CREAM / INDUSTRIAL / 3D SHOWROOM PAGE DISPLAY SETTINGS */}
              {(activePageKey === 'products' ||
                activePageKey === 'ice-cream-machine' ||
                activePageKey === 'industrial-machinery' ||
                activePageKey === '3d-showroom') && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
                  <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-3">
                    2. Page Display Options &amp; Content Controls
                  </h3>

                  {activePageKey === 'products' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-xl bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showPricesPublicly !== false}
                          onChange={(e) =>
                            setDraft({ ...draft, showPricesPublicly: e.target.checked })
                          }
                        />
                        <span className="font-semibold text-slate-800">Display Product Prices Publicly</span>
                      </label>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Enquiry Button Text</label>
                        <input
                          type="text"
                          value={draft.enquiryButtonText || ''}
                          onChange={(e) => setDraft({ ...draft, enquiryButtonText: e.target.value })}
                          placeholder="Request Official Quote"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {activePageKey === 'ice-cream-machine' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Plant Setup Introduction</label>
                        <textarea
                          rows={2}
                          value={draft.plantSetupIntro || ''}
                          onChange={(e) => setDraft({ ...draft, plantSetupIntro: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Process Flow Overview Intro</label>
                        <textarea
                          rows={2}
                          value={draft.processIntro || ''}
                          onChange={(e) => setDraft({ ...draft, processIntro: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Enquiry Button Text</label>
                        <input
                          type="text"
                          value={draft.enquiryButtonText || ''}
                          onChange={(e) => setDraft({ ...draft, enquiryButtonText: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-xl bg-slate-50 cursor-pointer self-end">
                        <input
                          type="checkbox"
                          checked={draft.showPricesPublicly !== false}
                          onChange={(e) =>
                            setDraft({ ...draft, showPricesPublicly: e.target.checked })
                          }
                        />
                        <span className="font-semibold text-slate-800">Show Machine Pricing on Live Page</span>
                      </label>
                    </div>
                  )}

                  {activePageKey === 'industrial-machinery' && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Live industrial machines are synced directly from the central Product &amp; Inventory database. Switch to the <strong>Industrial Machinery Products Manager</strong> tab above to add, edit, or reorder machines.
                      </span>
                      <button
                        type="button"
                        onClick={() => setPageSubTab('manager')}
                        className="px-3 py-1.5 rounded-lg bg-[#0F294D] text-white font-bold cursor-pointer"
                      >
                        Manage Industrial Machines
                      </button>
                    </div>
                  )}

                  {activePageKey === '3d-showroom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Default Measurement Unit</label>
                        <select
                          value={draft.showroomDefaultUnit || 'mm'}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              showroomDefaultUnit: e.target.value as WebsitePageContent['showroomDefaultUnit'],
                            })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="mm">Millimetres (mm)</option>
                          <option value="cm">Centimetres (cm)</option>
                          <option value="inch">Inches (in)</option>
                          <option value="ft">Feet (ft)</option>
                          <option value="m">Metres (m)</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-xl bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showroomShowUnverifiedBadge !== false}
                          onChange={(e) =>
                            setDraft({ ...draft, showroomShowUnverifiedBadge: e.target.checked })
                          }
                        />
                        <span className="font-semibold text-slate-800">Show Pending 3D Model Badges</span>
                      </label>
                      <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-xl bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showroomEnablePlannerTab !== false}
                          onChange={(e) =>
                            setDraft({ ...draft, showroomEnablePlannerTab: e.target.checked })
                          }
                        />
                        <span className="font-semibold text-slate-800">Enable 3D Setup Planner Tab</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* CONTACT US PAGE: Addresses, Phones, Emails, Maps, Hours, WhatsApp, Socials, Form Fields */}
              {activePageKey === 'contact' && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-950">
                      2. Contact Details, Addresses, Map, Business Hours &amp; Enquiry Form
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Publishing Contact Us updates automatically synchronizes Contact Page, Header, and Footer contact info.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
                      <input
                        type="text"
                        value={draft.contactCompanyName || ''}
                        onChange={(e) => setDraft({ ...draft, contactCompanyName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Primary Phone</label>
                      <input
                        type="text"
                        value={draft.contactPhone || ''}
                        onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Alternate Phone</label>
                      <input
                        type="text"
                        value={draft.contactAltPhone || ''}
                        onChange={(e) => setDraft({ ...draft, contactAltPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Official Email</label>
                      <input
                        type="email"
                        value={draft.contactEmail || ''}
                        onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">WhatsApp Link</label>
                      <input
                        type="text"
                        value={draft.whatsappLink || ''}
                        onChange={(e) => setDraft({ ...draft, whatsappLink: e.target.value })}
                        placeholder="https://wa.me/91..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Business Hours</label>
                      <input
                        type="text"
                        value={draft.businessHours || ''}
                        onChange={(e) => setDraft({ ...draft, businessHours: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Manufacturing Unit Address</label>
                        <textarea
                          rows={2}
                          value={draft.manufacturingAddress || ''}
                          onChange={(e) => setDraft({ ...draft, manufacturingAddress: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Corporate Office Address</label>
                        <textarea
                          rows={2}
                          value={draft.corporateAddress || ''}
                          onChange={(e) => setDraft({ ...draft, corporateAddress: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Branch Office Address</label>
                        <textarea
                          rows={2}
                          value={draft.branchAddress || ''}
                          onChange={(e) => setDraft({ ...draft, branchAddress: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Official Google Map Location (Directions &amp; Listing)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={draft.googleMapsLink || ''}
                          readOnly
                          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono bg-slate-50 text-slate-700"
                        />
                        <a
                          href="https://www.google.com/maps/dir/?api=1&destination=KitchKraft%20Industries-%20Commercial%20Kitchen%20Equipment%20Manufacturer%2C%20Vijay%20Chowk%2C%20Purbi%2C%20Harprasad%2C%20Hazrat%20Jandaha%2C%20Bihar%20844505&destination_place_id=ChIJg8iFzgR57jkRLpJfBL-tl8w"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Test Directions</span>
                        </a>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Google Business listing: Vijay Chowk, Purbi, Harprasad, Hazrat Jandaha, Bihar 844505. Map embed aur "Get Directions" button Contact page par isi listing se jude hain.
                      </p>
                    </div>
                  </div>

                  {/* Contact Form Fields Configuration */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <span className="font-bold text-slate-800 block">
                      Contact Enquiry Form Fields
                    </span>
                    <div className="space-y-2">
                      {(draft.contactFormFields || []).map(
                        (fld: WebsiteContactFormFieldConfig, idx: number) => (
                          <div
                            key={fld.id}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 border border-slate-200 rounded-xl bg-slate-50"
                          >
                            <label className="sm:col-span-2 flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={fld.enabled}
                                onChange={(e) => {
                                  const next = [...(draft.contactFormFields || [])];
                                  next[idx] = { ...fld, enabled: e.target.checked };
                                  setDraft({ ...draft, contactFormFields: next });
                                }}
                              />
                              <span>Shown</span>
                            </label>
                            <input
                              type="text"
                              value={fld.label}
                              onChange={(e) => {
                                const next = [...(draft.contactFormFields || [])];
                                next[idx] = { ...fld, label: e.target.value };
                                setDraft({ ...draft, contactFormFields: next });
                              }}
                              className="sm:col-span-4 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                              placeholder="Field Label"
                            />
                            <input
                              type="text"
                              value={fld.placeholder || ''}
                              onChange={(e) => {
                                const next = [...(draft.contactFormFields || [])];
                                next[idx] = { ...fld, placeholder: e.target.value };
                                setDraft({ ...draft, contactFormFields: next });
                              }}
                              className="sm:col-span-4 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                              placeholder="Placeholder text"
                            />
                            <label className="sm:col-span-2 flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={fld.required}
                                onChange={(e) => {
                                  const next = [...(draft.contactFormFields || [])];
                                  next[idx] = { ...fld, required: e.target.checked };
                                  setDraft({ ...draft, contactFormFields: next });
                                }}
                              />
                              <span>Required</span>
                            </label>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* CONTACT US PAGE (ADD-ON): Inquiry Automatic Email Notification Settings (Super Admin Only) */}
              {activePageKey === 'contact' &&
                (currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
                  <InquiryEmailSettingsPanel onNotify={onNotify} />
                )}

              {/* 3. UNIVERSAL SECTION BUILDER (ADD / EDIT / REORDER / MEDIA / DELETE) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#0F294D]" />
                      <span>Page Sections ({draft.sections.length})</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Add, edit, reorder, hide, or delete page sections with text, images, videos, and action buttons.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="web-add-section-btn"
                    onClick={addCustomSection}
                    className="px-3.5 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Section</span>
                  </button>
                </div>

                {draft.sections.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl text-slate-500">
                    No custom sections added to this page yet. Click <strong>Add Section</strong> to create one.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {draft.sections.map((sec, idx) => (
                      <div
                        key={sec.id}
                        className={`border rounded-xl p-4 space-y-3 ${
                          sec.enabled ? 'border-slate-200 bg-slate-50/50' : 'border-slate-200 bg-slate-100/70 opacity-75'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                              #{idx + 1}
                            </span>
                            <select
                              value={sec.sectionType}
                              onChange={(e) =>
                                updateSection(sec.id, {
                                  sectionType: e.target.value as WebsitePageSection['sectionType'],
                                })
                              }
                              className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold"
                            >
                              {SECTION_TYPE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer ml-1">
                              <input
                                type="checkbox"
                                checked={sec.enabled}
                                onChange={(e) => updateSection(sec.id, { enabled: e.target.checked })}
                              />
                              <span>Visible</span>
                            </label>
                          </div>

                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSection(idx, -1)}
                              title="Move Section Up"
                              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.sections.length - 1}
                              onClick={() => moveSection(idx, 1)}
                              title="Move Section Down"
                              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSection(sec.id)}
                              title="Delete Section"
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Section Title</label>
                            <input
                              type="text"
                              value={sec.title}
                              onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Subtitle / Tagline</label>
                            <input
                              type="text"
                              value={sec.subtitle || ''}
                              onChange={(e) => updateSection(sec.id, { subtitle: e.target.value })}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block font-semibold text-slate-700 mb-1">Section Body Text</label>
                            <textarea
                              rows={2}
                              value={sec.body || ''}
                              onChange={(e) => updateSection(sec.id, { body: e.target.value })}
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Button Text</label>
                            <input
                              type="text"
                              value={sec.buttonText || ''}
                              onChange={(e) => updateSection(sec.id, { buttonText: e.target.value })}
                              placeholder="e.g. Explore Equipment"
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Button Link</label>
                            <input
                              type="text"
                              value={sec.buttonLink || ''}
                              onChange={(e) => updateSection(sec.id, { buttonLink: e.target.value })}
                              placeholder="e.g. catalog, contact, showroom-3d, or https://..."
                              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                            />
                          </div>

                          {/* Section Image & Video */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-700">Section Image</span>
                              <label className="px-2 py-1 rounded bg-slate-800 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                                {uploadingKey === `sec-img-${sec.id}` ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Upload className="w-3 h-3" />
                                )}
                                <span>Upload</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/gif"
                                  className="hidden"
                                  onChange={(e) =>
                                    void uploadWebsiteMediaFile(
                                      e.target.files?.[0] || null,
                                      'image',
                                      `sec-img-${sec.id}`,
                                      (url) => updateSection(sec.id, { imageUrl: url })
                                    )
                                  }
                                />
                              </label>
                            </div>
                            <input
                              type="text"
                              value={sec.imageUrl || ''}
                              onChange={(e) => updateSection(sec.id, { imageUrl: e.target.value })}
                              placeholder="Image URL"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-[11px]"
                            />
                            {sec.imageUrl && (
                              <img
                                src={sec.imageUrl}
                                alt={sec.title}
                                className="w-full h-24 object-cover rounded-lg border border-slate-200"
                              />
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-700">Section Video (MP4 / WebM)</span>
                              <label className="px-2 py-1 rounded bg-slate-800 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                                {uploadingKey === `sec-vid-${sec.id}` ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Upload className="w-3 h-3" />
                                )}
                                <span>Upload</span>
                                <input
                                  type="file"
                                  accept="video/mp4,video/webm"
                                  className="hidden"
                                  onChange={(e) =>
                                    void uploadWebsiteMediaFile(
                                      e.target.files?.[0] || null,
                                      'video',
                                      `sec-vid-${sec.id}`,
                                      (url) => updateSection(sec.id, { videoUrl: url })
                                    )
                                  }
                                />
                              </label>
                            </div>
                            <input
                              type="text"
                              value={sec.videoUrl || ''}
                              onChange={(e) => updateSection(sec.id, { videoUrl: e.target.value })}
                              placeholder="Video URL (.mp4 / .webm)"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-[11px]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. SEO SETTINGS */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                  SEO Metadata ({WEBSITE_PAGE_META[activePageKey].label})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">SEO Page Title</label>
                    <input
                      type="text"
                      value={draft.seoTitle}
                      onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">SEO Keywords</label>
                    <input
                      type="text"
                      value={draft.seoKeywords || ''}
                      onChange={(e) => setDraft({ ...draft, seoKeywords: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Meta Description</label>
                    <textarea
                      rows={2}
                      value={draft.seoDescription}
                      onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* PART B-0: FOOTER MANAGEMENT (dedicated module)                    */}
      {/* ================================================================= */}
      {section === 'footer' && (
        <FooterManagementPanel
          settings={settings}
          currentUser={currentUser}
          onSettingsUpdated={onSettingsUpdated}
          onWebsiteBundlePublished={onWebsiteBundlePublished}
          onNotify={onNotify}
        />
      )}

      {/* ================================================================= */}
      {/* PART B: WEBSITE GLOBAL SETTINGS                                   */}
      {/* ================================================================= */}
      {section === 'global' && globalDraft && (
        <div className="space-y-5 text-xs">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#0F294D]" />
                <span>Global Design &amp; Website Settings</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update Website Logo, Header Navigation Menu, Footer, Brand Colors, Font, Heading Animations, Contact Info, Social Links, SEO Defaults, and Reusable Common Banner.
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setGlobalSubTab('identity')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    globalSubTab === 'identity'
                      ? 'bg-[#0F294D] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Global Design &amp; Identity
                </button>
                <button
                  type="button"
                  data-testid="tab-digital-header-settings"
                  onClick={() => setGlobalSubTab('digital-header')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    globalSubTab === 'digital-header'
                      ? 'bg-[#07834B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Global Header: Digital Clock &amp; Theme Settings
                </button>
                <button
                  type="button"
                  data-testid="tab-heading-animation-settings"
                  onClick={() => setGlobalSubTab('heading-animation')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    globalSubTab === 'heading-animation'
                      ? 'bg-[#07834B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Cinematic Text &amp; Logo Animation Manager
                </button>
                <button
                  type="button"
                  data-testid="tab-dashboard-design-settings"
                  onClick={() => setGlobalSubTab('dashboard-design')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    globalSubTab === 'dashboard-design'
                      ? 'bg-[#07834B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Dashboard Design Settings
                </button>
              </div>
            </div>
            {globalSubTab === 'identity' && (
              <button
                type="button"
                data-testid="web-save-global-btn"
                disabled={savingGlobal}
                onClick={() => void handleSaveGlobalSettings()}
                className="px-4 py-2.5 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {savingGlobal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{savingGlobal ? 'Saving Settings...' : 'Save Global Settings'}</span>
              </button>
            )}
          </div>

          {globalSubTab === 'digital-header' ? (
            <DigitalHeaderSettingsPanel
              settings={settings}
              announcementText={
                globalDraft.headerAnnouncementEnabled !== false
                  ? globalDraft.headerAnnouncementText?.trim() || undefined
                  : undefined
              }
              onSettingsUpdated={onSettingsUpdated}
              onNotify={onNotify}
            />
          ) : globalSubTab === 'heading-animation' ? (
            <HeadingAnimationSettingsPanel
              initialSettings={globalDraft.headingAnimation}
              onSaved={(nextAnim, publishedBundle) => {
                setGlobalDraft((prev) => (prev ? { ...prev, headingAnimation: nextAnim } : prev));
                if (publishedBundle) {
                  onWebsiteBundlePublished?.(publishedBundle);
                }
              }}
              onNotify={onNotify}
            />
          ) : globalSubTab === 'dashboard-design' ? (
            <DashboardDesignSettingsPanel
              settings={settings}
              onSettingsUpdated={onSettingsUpdated}
              onNotify={onNotify}
            />
          ) : (
            <>
          {inlineError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{inlineError}</span>
            </div>
          )}
          {lastConfirmMsg && !inlineError && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{lastConfirmMsg}</span>
            </div>
          )}

          {/* Brand Identity & Theme */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Palette className="w-4 h-4 text-[#0F294D]" />
              <span>Brand Identity, Logo, Colors &amp; Typography</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company Display Name</label>
                <input
                  type="text"
                  value={globalDraft.companyName}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, companyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Brand Tagline</label>
                <input
                  type="text"
                  value={globalDraft.tagline}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, tagline: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Website Font Family</label>
                <select
                  value={globalDraft.fontFamily}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, fontFamily: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f.split(',')[0]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Primary Brand Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={globalDraft.primaryColor}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, primaryColor: e.target.value })}
                    className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={globalDraft.primaryColor}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, primaryColor: e.target.value })}
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Accent Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={globalDraft.accentColor}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, accentColor: e.target.value })}
                    className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={globalDraft.accentColor}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, accentColor: e.target.value })}
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Website Logo</label>
                <div className="flex items-center gap-2">
                  {globalDraft.logoUrl && (
                    <img
                      src={globalDraft.logoUrl}
                      alt="Logo"
                      className="h-9 w-auto object-contain rounded border border-slate-200 bg-white px-1.5"
                    />
                  )}
                  <label className="px-3 py-2 rounded-lg bg-[#0F294D] text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                    {uploadingKey === 'global-logo' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        void uploadWebsiteMediaFile(
                          e.target.files?.[0] || null,
                          'image',
                          'global-logo',
                          (url) => setGlobalDraft((prev) => (prev ? { ...prev, logoUrl: url } : prev))
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Header Navigation Menu Ordering & Visibility */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2.5">
              Header Navigation Menu Order &amp; Labels
            </h3>
            <div className="space-y-2">
              {globalDraft.navItems.map((item, idx) => (
                <div
                  key={item.key}
                  className="flex flex-wrap items-center gap-3 p-2.5 border border-slate-200 rounded-xl bg-slate-50"
                >
                  <span className="font-mono text-[11px] font-bold text-slate-500 w-6">#{idx + 1}</span>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.visible}
                      onChange={(e) => {
                        const next = [...globalDraft.navItems];
                        next[idx] = { ...item, visible: e.target.checked };
                        setGlobalDraft({ ...globalDraft, navItems: next });
                      }}
                    />
                    <span>Show</span>
                  </label>
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => {
                      const next = [...globalDraft.navItems];
                      next[idx] = { ...item, label: e.target.value };
                      setGlobalDraft({ ...globalDraft, navItems: next });
                    }}
                    className="flex-1 min-w-[180px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                  />
                  <span className="font-mono text-[11px] text-slate-400">{item.key}</span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...globalDraft.navItems];
                        const [m] = copy.splice(idx, 1);
                        copy.splice(idx - 1, 0, m);
                        setGlobalDraft({
                          ...globalDraft,
                          navItems: copy.map((n, i) => ({ ...n, order: i })),
                        });
                      }}
                      className="p-1.5 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === globalDraft.navItems.length - 1}
                      onClick={() => {
                        const copy = [...globalDraft.navItems];
                        const [m] = copy.splice(idx, 1);
                        copy.splice(idx + 1, 0, m);
                        setGlobalDraft({
                          ...globalDraft,
                          navItems: copy.map((n, i) => ({ ...n, order: i })),
                        });
                      }}
                      className="p-1.5 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Common Reusable Banner + Footer + Global Contact + SEO */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-950">Common Reusable Banner</h3>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(globalDraft.commonBannerEnabled)}
                    onChange={(e) =>
                      setGlobalDraft({ ...globalDraft, commonBannerEnabled: e.target.checked })
                    }
                  />
                  <span>Enable Sitewide Banner</span>
                </label>
              </div>
              <div className="space-y-2">
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(globalDraft.headerAnnouncementEnabled)}
                    onChange={(e) =>
                      setGlobalDraft({ ...globalDraft, headerAnnouncementEnabled: e.target.checked })
                    }
                  />
                  <span>Show Header Announcement Strip</span>
                </label>
                <input
                  type="text"
                  value={globalDraft.headerAnnouncementText || ''}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, headerAnnouncementText: e.target.value })}
                  placeholder="Top announcement text..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Common Banner Text</label>
                <input
                  type="text"
                  value={globalDraft.commonBannerText || ''}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, commonBannerText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CTA Label</label>
                  <input
                    type="text"
                    value={globalDraft.commonBannerCtaText || ''}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, commonBannerCtaText: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CTA Target</label>
                  <input
                    type="text"
                    value={globalDraft.commonBannerCtaLink || ''}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, commonBannerCtaLink: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2.5">
                Footer, Contact &amp; Social Links
              </h3>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Footer Description</label>
                <textarea
                  rows={2}
                  value={globalDraft.footerAboutText}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, footerAboutText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Footer Copyright Text</label>
                <input
                  type="text"
                  value={globalDraft.footerCopyright}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, footerCopyright: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Global Phone</label>
                  <input
                    type="text"
                    value={globalDraft.contactPhone}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Global Email</label>
                  <input
                    type="email"
                    value={globalDraft.contactEmail}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Facebook URL</label>
                  <input
                    type="text"
                    value={globalDraft.socialLinks.facebook || ''}
                    onChange={(e) =>
                      setGlobalDraft({
                        ...globalDraft,
                        socialLinks: { ...globalDraft.socialLinks, facebook: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Instagram URL</label>
                  <input
                    type="text"
                    value={globalDraft.socialLinks.instagram || ''}
                    onChange={(e) =>
                      setGlobalDraft({
                        ...globalDraft,
                        socialLinks: { ...globalDraft.socialLinks, instagram: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">LinkedIn URL</label>
                  <input
                    type="text"
                    value={globalDraft.socialLinks.linkedin || ''}
                    onChange={(e) =>
                      setGlobalDraft({
                        ...globalDraft,
                        socialLinks: { ...globalDraft.socialLinks, linkedin: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">YouTube URL</label>
                  <input
                    type="text"
                    value={globalDraft.socialLinks.youtube || ''}
                    onChange={(e) =>
                      setGlobalDraft({
                        ...globalDraft,
                        socialLinks: { ...globalDraft.socialLinks, youtube: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Default SEO */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2.5">
              Website Default SEO Settings
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Default Site Title</label>
                <input
                  type="text"
                  value={globalDraft.seoDefaultTitle}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, seoDefaultTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Default Keywords</label>
                <input
                  type="text"
                  value={globalDraft.seoDefaultKeywords}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, seoDefaultKeywords: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Default Meta Description</label>
                <textarea
                  rows={2}
                  value={globalDraft.seoDefaultDescription}
                  onChange={(e) => setGlobalDraft({ ...globalDraft, seoDefaultDescription: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* PART C: WEBSITE CHANGE HISTORY & REVISION RESTORE                 */}
      {/* ================================================================= */}
      {section === 'history' && bundle && (
        <div className="space-y-5 text-xs">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <History className="w-5 h-5 text-[#0F294D]" />
                <span>Website Change History &amp; Version Restore</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Complete audit log of every page edit, draft save, publish action, and global setting update with rollback snapshots.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadBundle()}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Log</span>
            </button>
          </div>

          {/* Saved Page Revision Snapshots */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-950">Restore Previous Page Revisions</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {WEBSITE_PAGE_KEYS.filter((k) =>
                hasEmployeePermission(currentUser, WEBSITE_PAGE_META[k].permission)
              ).map((key) => {
                const rec = bundle.pages[key];
                const revs = rec?.revisions || [];
                return (
                  <div key={key} className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center justify-between">
                      <span>{WEBSITE_PAGE_META[key].label}</span>
                      <span className="font-mono text-[11px] text-slate-500">{revs.length} snapshot(s)</span>
                    </div>
                    {revs.length === 0 ? (
                      <div className="text-[11px] text-slate-400">No published revisions yet.</div>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {revs.slice(0, 5).map((rev) => {
                          const busy = restoringRevId === `${key}:${rev.id}`;
                          return (
                            <div
                              key={rev.id}
                              className="p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800 truncate">{rev.summary}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {new Date(rev.savedAt).toLocaleString('en-IN')} · {rev.savedBy}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRestoreRevision(key, rev.id, true)}
                                className="px-2 py-1 rounded bg-slate-900 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                              >
                                {busy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RotateCcw className="w-3 h-3" />
                                )}
                                <span>Restore</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Audit Log Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search by employee, page, action..."
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={historyTargetFilter}
                onChange={(e) => setHistoryTargetFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="all">All Website Targets</option>
                {WEBSITE_PAGE_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {WEBSITE_PAGE_META[k].label}
                  </option>
                ))}
                <option value="global">Global Settings</option>
              </select>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Date &amp; Time</th>
                    <th className="px-3 py-2.5">Employee &amp; Role</th>
                    <th className="px-3 py-2.5">Page / Target</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Change Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No website change history entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(h.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{h.actorName}</div>
                          <div className="text-[10px] uppercase text-slate-500">{h.actorRole}</div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                          {h.targetLabel}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200">
                            {h.action}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{h.summary}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LIVE DRAFT PREVIEW MODAL                                          */}
      {/* ================================================================= */}
      {previewOpen && activePageKey && draft && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0F294D]" />
                <span className="text-sm font-extrabold text-slate-950">
                  Draft Preview — {WEBSITE_PAGE_META[activePageKey].label}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                  Not visible to public until published
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void handlePublishPage()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0F294D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Publish Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-6 space-y-6">
              {/* Hero Preview */}
              <div className="rounded-2xl bg-[#0F294D] text-white p-6 space-y-3 relative overflow-hidden">
                {draft.badge && (
                  <span className="inline-block px-2.5 py-0.5 rounded bg-white/15 text-[11px] font-bold uppercase tracking-wide">
                    {draft.badge}
                  </span>
                )}
                <h1 className="text-2xl font-extrabold leading-tight">
                  {draft.headline}{' '}
                  {draft.highlightText && (
                    <span className="text-orange-400">{draft.highlightText}</span>
                  )}
                </h1>
                <p className="text-sm text-slate-200 max-w-2xl">{draft.subheadline}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {draft.primaryCtaText && (
                    <span className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-bold">
                      {draft.primaryCtaText}
                    </span>
                  )}
                  {draft.secondaryCtaText && (
                    <span className="px-4 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold border border-white/25">
                      {draft.secondaryCtaText}
                    </span>
                  )}
                </div>
                {draft.heroVideoUrl ? (
                  <video
                    src={draft.heroVideoUrl}
                    controls
                    muted
                    className="w-full max-h-64 object-cover rounded-xl mt-3 bg-black"
                  />
                ) : draft.heroImageUrl ? (
                  <img
                    src={draft.heroImageUrl}
                    alt={draft.headline}
                    className="w-full max-h-64 object-cover rounded-xl mt-3"
                  />
                ) : null}
              </div>

              {/* Sections Preview */}
              {draft.sections.filter((s) => s.enabled).length > 0 && (
                <div className="space-y-4">
                  {draft.sections
                    .filter((s) => s.enabled)
                    .map((sec) => (
                      <div
                        key={sec.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50 grid grid-cols-1 md:grid-cols-3 gap-4 items-center"
                      >
                        <div className={sec.imageUrl || sec.videoUrl ? 'md:col-span-2 space-y-1.5' : 'md:col-span-3 space-y-1.5'}>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
                            {sec.sectionType}
                          </div>
                          <h4 className="text-base font-extrabold text-slate-950">{sec.title}</h4>
                          {sec.subtitle && <div className="text-xs font-semibold text-slate-600">{sec.subtitle}</div>}
                          {sec.body && <p className="text-xs text-slate-700 leading-relaxed">{sec.body}</p>}
                          {sec.buttonText && (
                            <span className="inline-block mt-1 px-3 py-1.5 rounded-lg bg-[#0F294D] text-white text-xs font-bold">
                              {sec.buttonText}
                            </span>
                          )}
                        </div>
                        {sec.videoUrl ? (
                          <video src={sec.videoUrl} controls muted className="w-full h-32 object-cover rounded-lg bg-black" />
                        ) : sec.imageUrl ? (
                          <img src={sec.imageUrl} alt={sec.title} className="w-full h-32 object-cover rounded-lg border border-slate-200" />
                        ) : null}
                      </div>
                    ))}
                </div>
              )}

              {/* SEO Preview */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-400">Search Engine Snippet Preview</div>
                <div className="text-sm font-bold text-blue-800">{draft.seoTitle}</div>
                <div className="text-xs text-slate-600">{draft.seoDescription}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Protection Dialog */}
      <UnsavedChangesDialog
        isOpen={unsavedGuard.promptOpen}
        saving={unsavedGuard.savingBeforeLeave}
        onSaveAndLeave={() => void unsavedGuard.confirmSaveAndLeave()}
        onDiscard={unsavedGuard.confirmDiscard}
        onContinueEditing={unsavedGuard.cancelLeave}
      />
    </div>
  );
};
