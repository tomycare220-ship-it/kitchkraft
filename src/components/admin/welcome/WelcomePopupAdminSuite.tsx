import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  GripVertical,
  History,
  Layers,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  Product,
  UserSession,
  WelcomePopupAnnouncement,
  WelcomePopupAnnouncementSnapshot,
  WelcomePopupAnnouncementStatus,
  WelcomePopupCategoryTag,
  WelcomePopupCtaActionType,
  WelcomePopupImageAsset,
  WelcomePopupSettings,
} from '../../../types';
import { api } from '../../../utils/api';
import { hasEmployeePermission } from '../../../utils/erpRbac';
import {
  ANNOUNCEMENT_CATEGORY_OPTIONS,
  DEFAULT_WELCOME_POPUP_SETTINGS,
  POPUP_TARGET_PAGE_OPTIONS,
  formatOfferDateDisplay,
  isAnnouncementExpired,
  reorderPopupSlides,
  validateAnnouncementPayload,
} from '../../../utils/welcomePopup';
import { WelcomePopupModal } from '../../common/WelcomePopupModal';
import { WelcomePopupImageUploader } from './WelcomePopupImageUploader';

interface WelcomePopupAdminSuiteProps {
  currentUser: UserSession;
  products: Product[];
  categories: Category[];
  whatsappNumber?: string;
  onUpdated?: () => void;
}

type AdminTab = 'slides' | 'editor' | 'settings' | 'history';

interface SlideFormState {
  id: string | null;
  title: string;
  categoryTag: WelcomePopupCategoryTag;
  mainHeading: string;
  subheading: string;
  detailedMessage: string;
  offerTitle: string;
  discountDetails: string;
  offerStartDate: string;
  offerExpiryDate: string;
  ctaText: string;
  ctaActionType: WelcomePopupCtaActionType;
  ctaDestination: string;
  whatsappCtaEnabled: boolean;
  whatsappCtaText: string;
  whatsappMessage: string;
  useSingleImage: boolean;
  desktopImage: WelcomePopupImageAsset;
  mobileImage: WelcomePopupImageAsset | null;
  status: WelcomePopupAnnouncementStatus;
  changeNote: string;
}

const DEFAULT_FALLBACK_IMAGE: WelcomePopupImageAsset = {
  url: '/src/assets/images/popup_commercial_kitchen_offer_1796551076242.jpg',
  actualWidth: 1200,
  actualHeight: 900,
  aspectRatio: '4:3',
  fileSizeBytes: null,
  fileType: 'JPG',
  objectPosition: '50% 50%',
  fitMode: 'cover',
};

function createBlankFormState(): SlideFormState {
  return {
    id: null,
    title: '',
    categoryTag: 'Latest Offers',
    mainHeading: '',
    subheading: '',
    detailedMessage: '',
    offerTitle: '',
    discountDetails: '',
    offerStartDate: '',
    offerExpiryDate: '',
    ctaText: 'Explore Now',
    ctaActionType: 'view',
    ctaDestination: 'catalog',
    whatsappCtaEnabled: true,
    whatsappCtaText: 'WhatsApp Enquiry',
    whatsappMessage: '',
    useSingleImage: true,
    desktopImage: { ...DEFAULT_FALLBACK_IMAGE },
    mobileImage: null,
    status: 'Draft',
    changeNote: '',
  };
}

function announcementToFormState(item: WelcomePopupAnnouncement): SlideFormState {
  return {
    id: item.id,
    title: item.title,
    categoryTag: item.categoryTag,
    mainHeading: item.mainHeading,
    subheading: item.subheading || '',
    detailedMessage: item.detailedMessage,
    offerTitle: item.offerTitle || '',
    discountDetails: item.discountDetails || '',
    offerStartDate: item.offerStartDate || '',
    offerExpiryDate: item.offerExpiryDate || '',
    ctaText: item.ctaText || '',
    ctaActionType: item.ctaActionType || 'view',
    ctaDestination: item.ctaDestination || 'catalog',
    whatsappCtaEnabled: Boolean(item.whatsappCtaEnabled),
    whatsappCtaText: item.whatsappCtaText || 'WhatsApp Enquiry',
    whatsappMessage: item.whatsappMessage || '',
    useSingleImage: item.useSingleImage !== false,
    desktopImage: { ...item.desktopImage },
    mobileImage: item.mobileImage ? { ...item.mobileImage } : null,
    status: item.status,
    changeNote: '',
  };
}

function formStateToPreviewAnnouncement(form: SlideFormState): WelcomePopupAnnouncement {
  const now = new Date().toISOString();
  return {
    id: form.id || 'preview-draft',
    title: form.title || form.mainHeading || 'Untitled Announcement',
    categoryTag: form.categoryTag,
    mainHeading: form.mainHeading || 'Announcement Headline Preview',
    subheading: form.subheading,
    detailedMessage:
      form.detailedMessage || 'Enter your announcement details to preview how visitors will read it.',
    offerTitle: form.offerTitle,
    discountDetails: form.discountDetails,
    offerStartDate: form.offerStartDate,
    offerExpiryDate: form.offerExpiryDate,
    ctaText: form.ctaText,
    ctaActionType: form.ctaActionType,
    ctaDestination: form.ctaDestination,
    whatsappCtaEnabled: form.whatsappCtaEnabled,
    whatsappCtaText: form.whatsappCtaText,
    whatsappMessage: form.whatsappMessage,
    useSingleImage: form.useSingleImage,
    desktopImage: form.desktopImage,
    mobileImage: form.mobileImage,
    status: form.status,
    sortOrder: 1,
    createdAt: now,
    createdBy: 'Super Admin',
    updatedAt: now,
    updatedBy: 'Super Admin',
    versions: [],
  };
}

function snapshotToPreviewAnnouncement(
  parent: WelcomePopupAnnouncement,
  snap: WelcomePopupAnnouncementSnapshot
): WelcomePopupAnnouncement {
  return {
    ...parent,
    title: snap.title,
    categoryTag: snap.categoryTag,
    mainHeading: snap.mainHeading,
    subheading: snap.subheading,
    detailedMessage: snap.detailedMessage,
    offerTitle: snap.offerTitle,
    discountDetails: snap.discountDetails,
    offerStartDate: snap.offerStartDate,
    offerExpiryDate: snap.offerExpiryDate,
    ctaText: snap.ctaText,
    ctaActionType: snap.ctaActionType,
    ctaDestination: snap.ctaDestination,
    whatsappCtaEnabled: snap.whatsappCtaEnabled,
    whatsappCtaText: snap.whatsappCtaText,
    whatsappMessage: snap.whatsappMessage,
    useSingleImage: snap.useSingleImage,
    desktopImage: snap.desktopImage,
    mobileImage: snap.mobileImage,
    status: snap.status,
  };
}

export const WelcomePopupAdminSuite: React.FC<WelcomePopupAdminSuiteProps> = ({
  currentUser,
  products,
  categories,
  whatsappNumber = '919431892187',
  onUpdated,
}) => {
  const canManage =
    hasEmployeePermission(currentUser, 'announcements.manage') ||
    hasEmployeePermission(currentUser, 'cms.manage');
  const canPublish =
    hasEmployeePermission(currentUser, 'announcements.publish') ||
    hasEmployeePermission(currentUser, 'cms.manage');
  const canDelete =
    hasEmployeePermission(currentUser, 'announcements.delete') ||
    hasEmployeePermission(currentUser, 'cms.manage');

  const [activeTab, setActiveTab] = useState<AdminTab>('slides');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [settings, setSettings] = useState<WelcomePopupSettings>(DEFAULT_WELCOME_POPUP_SETTINGS);
  const [announcements, setAnnouncements] = useState<WelcomePopupAnnouncement[]>([]);
  const [form, setForm] = useState<SlideFormState>(createBlankFormState());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WelcomePopupAnnouncementStatus>('ALL');
  const [historySlideFilter, setHistorySlideFilter] = useState<string>('ALL');
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    slides: WelcomePopupAnnouncement[];
    deviceMode: 'desktop' | 'mobile';
    initialIndex?: number;
    label?: string;
  } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const bundle = await api.getAdminWelcomePopup();
      setSettings(bundle.settings);
      setAnnouncements(bundle.announcements);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load welcome popup data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const notifySaved = (text: string) => {
    setFeedback({ type: 'success', text });
    onUpdated?.();
  };

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.mainHeading.toLowerCase().includes(q) ||
        item.categoryTag.toLowerCase().includes(q) ||
        item.offerTitle.toLowerCase().includes(q)
      );
    });
  }, [announcements, searchQuery, statusFilter]);

  const metrics = useMemo(() => {
    const now = Date.now();
    const publishedLive = announcements.filter(
      (a) => a.status === 'Published' && !isAnnouncementExpired(a, now)
    ).length;
    const drafts = announcements.filter((a) => a.status === 'Draft').length;
    const expiredOrArchived = announcements.filter(
      (a) => a.status === 'Archived' || isAnnouncementExpired(a, now)
    ).length;
    return {
      total: announcements.length,
      publishedLive,
      drafts,
      expiredOrArchived,
    };
  }, [announcements]);

  const editingRecord = useMemo(
    () => (form.id ? announcements.find((a) => a.id === form.id) || null : null),
    [announcements, form.id]
  );

  const startNewAnnouncement = () => {
    setForm(createBlankFormState());
    setFeedback(null);
    setActiveTab('editor');
  };

  const startEditAnnouncement = (item: WelcomePopupAnnouncement) => {
    setForm(announcementToFormState(item));
    setFeedback(null);
    setActiveTab('editor');
  };

  const handleSaveAnnouncement = async (mode: 'save' | 'draft' | 'publish') => {
    setFeedback(null);
    const validation = validateAnnouncementPayload({
      title: form.title || form.mainHeading,
      mainHeading: form.mainHeading,
      detailedMessage: form.detailedMessage,
      offerStartDate: form.offerStartDate,
      offerExpiryDate: form.offerExpiryDate,
      ctaText: form.ctaText,
      ctaActionType: form.ctaActionType,
      ctaDestination: form.ctaDestination,
      desktopImageUrl: form.desktopImage?.url,
    });
    if (!validation.valid) {
      setFeedback({ type: 'error', text: validation.errors[0] });
      return;
    }

    const nextStatus: WelcomePopupAnnouncementStatus =
      mode === 'draft'
        ? 'Draft'
        : mode === 'publish'
          ? 'Published'
          : form.id
            ? form.status
            : 'Draft';

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim() || form.mainHeading.trim(),
        categoryTag: form.categoryTag,
        mainHeading: form.mainHeading.trim(),
        subheading: form.subheading.trim(),
        detailedMessage: form.detailedMessage.trim(),
        offerTitle: form.offerTitle.trim(),
        discountDetails: form.discountDetails.trim(),
        offerStartDate: form.offerStartDate.trim(),
        offerExpiryDate: form.offerExpiryDate.trim(),
        ctaText: form.ctaText.trim(),
        ctaActionType: form.ctaActionType,
        ctaDestination: form.ctaDestination.trim(),
        whatsappCtaEnabled: form.whatsappCtaEnabled,
        whatsappCtaText: form.whatsappCtaText.trim(),
        whatsappMessage: form.whatsappMessage.trim(),
        useSingleImage: form.useSingleImage,
        desktopImage: form.desktopImage,
        mobileImage: form.useSingleImage ? null : form.mobileImage,
        status: nextStatus,
        saveAsDraft: mode === 'draft',
        changeNote:
          form.changeNote.trim() ||
          (mode === 'publish'
            ? 'Published announcement'
            : mode === 'draft'
              ? 'Saved as draft'
              : 'Saved announcement changes'),
      };

      let saved: WelcomePopupAnnouncement;
      if (form.id) {
        saved = await api.updateWelcomePopupAnnouncement(form.id, payload);
        setAnnouncements((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
      } else {
        saved = await api.createWelcomePopupAnnouncement(payload);
        setAnnouncements((prev) => [...prev, saved]);
      }

      setForm(announcementToFormState(saved));
      notifySaved(
        mode === 'publish'
          ? `Announcement "${saved.title}" published and saved to database.`
          : mode === 'draft'
            ? `Draft "${saved.title}" saved successfully.`
            : `Changes to "${saved.title}" saved successfully (Version #${saved.versions[0]?.versionNumber || 1}).`
      );
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save announcement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    item: WelcomePopupAnnouncement,
    nextStatus: WelcomePopupAnnouncementStatus
  ) => {
    setFeedback(null);
    try {
      const updated = await api.setWelcomePopupAnnouncementStatus(item.id, nextStatus);
      setAnnouncements((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      if (form.id === updated.id) {
        setForm(announcementToFormState(updated));
      }
      notifySaved(`Announcement "${updated.title}" is now ${updated.status}.`);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update status.' });
    }
  };

  const handleDuplicate = async (item: WelcomePopupAnnouncement) => {
    setFeedback(null);
    try {
      const copy = await api.duplicateWelcomePopupAnnouncement(item.id);
      setAnnouncements((prev) => [...prev, copy]);
      notifySaved(`Duplicated "${item.title}" as draft "${copy.title}".`);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to duplicate slide.' });
    }
  };

  const handleMoveSlide = async (fromIndex: number, toIndex: number) => {
    const reordered = reorderPopupSlides(announcements, fromIndex, toIndex);
    setAnnouncements(reordered);
    try {
      const persisted = await api.reorderWelcomePopupAnnouncements(reordered.map((s) => s.id));
      setAnnouncements(persisted);
      notifySaved('Slide order updated and saved.');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save slide order.' });
      loadData();
    }
  };

  const handleDropOnSlide = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIndex = announcements.findIndex((a) => a.id === draggedId);
    const toIndex = announcements.findIndex((a) => a.id === targetId);
    setDraggedId(null);
    if (fromIndex !== -1 && toIndex !== -1) {
      await handleMoveSlide(fromIndex, toIndex);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await api.updateWelcomePopupSettings(settings);
      setSettings(saved);
      notifySaved('Welcome Popup main controls and display settings saved to database.');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save popup settings.' });
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteAnnouncement = (item: WelcomePopupAnnouncement) => {
    setConfirmDialog({
      title: 'Delete Announcement Permanently',
      message: `Are you sure you want to permanently delete "${item.title}"? Visitors will no longer see this slide and its version history will be removed.`,
      confirmLabel: 'Delete Permanently',
      destructive: true,
      onConfirm: async () => {
        await api.deleteWelcomePopupAnnouncement(item.id);
        setAnnouncements((prev) => prev.filter((a) => a.id !== item.id));
        if (form.id === item.id) {
          setForm(createBlankFormState());
        }
        notifySaved(`Deleted announcement "${item.title}".`);
      },
    });
  };

  const requestRestoreVersion = (
    item: WelcomePopupAnnouncement,
    snap: WelcomePopupAnnouncementSnapshot
  ) => {
    setConfirmDialog({
      title: `Restore Version #${snap.versionNumber}`,
      message: `Restore "${item.title}" to Version #${snap.versionNumber} saved on ${new Date(snap.savedAt).toLocaleString('en-IN')}? A new snapshot will be logged in history.`,
      confirmLabel: `Restore Version #${snap.versionNumber}`,
      destructive: false,
      onConfirm: async () => {
        const restored = await api.restoreWelcomePopupAnnouncementVersion(
          item.id,
          snap.versionNumber
        );
        setAnnouncements((prev) => prev.map((a) => (a.id === restored.id ? restored : a)));
        if (form.id === restored.id) {
          setForm(announcementToFormState(restored));
        }
        notifySaved(`Restored "${restored.title}" to Version #${snap.versionNumber}.`);
      },
    });
  };

  const handleOpenLivePreview = (deviceMode: 'desktop' | 'mobile', slideList?: WelcomePopupAnnouncement[], initialIndex = 0, label?: string) => {
    const published = announcements.filter((a) => a.status === 'Published');
    const chosen = slideList && slideList.length > 0 ? slideList : published.length > 0 ? published : announcements;
    if (chosen.length === 0) {
      setFeedback({ type: 'error', text: 'Create at least one announcement slide to preview the popup.' });
      return;
    }
    setPreviewModal({
      slides: chosen,
      deviceMode,
      initialIndex,
      label,
    });
  };

  const allHistoryEntries = useMemo(() => {
    const entries: Array<{
      announcement: WelcomePopupAnnouncement;
      snapshot: WelcomePopupAnnouncementSnapshot;
    }> = [];
    for (const item of announcements) {
      if (historySlideFilter !== 'ALL' && item.id !== historySlideFilter) continue;
      for (const snap of item.versions || []) {
        entries.push({ announcement: item, snapshot: snap });
      }
    }
    return entries.sort(
      (a, b) => Date.parse(b.snapshot.savedAt) - Date.parse(a.snapshot.savedAt)
    );
  }, [announcements, historySlideFilter]);

  const statusTone = (status: WelcomePopupAnnouncementStatus, expired: boolean) => {
    if (expired && status === 'Published') return 'text-amber-700 bg-amber-50 border-amber-200';
    if (status === 'Published') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (status === 'Draft') return 'text-[#0B2D5C] bg-slate-100 border-slate-200';
    if (status === 'Unpublished') return 'text-slate-600 bg-slate-50 border-slate-200';
    return 'text-rose-700 bg-rose-50 border-rose-200';
  };

  return (
    <div className="space-y-6" data-testid="welcome-popup-admin-suite">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07834B]">
            Website Management · Global Storefront Announcement Engine
          </p>
          <h2 className="mt-1 text-xl font-bold text-[#0B2D5C] flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#07834B]" />
            Welcome Popup, Latest Offers & Announcements
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Configure the 3D cinematic storefront welcome popup, multi-slide promotional offers, poster crops, display frequency, and version history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenLivePreview('desktop')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2D5C] hover:border-[#0B2D5C] hover:bg-slate-50"
          >
            <Monitor className="h-3.5 w-3.5" />
            Desktop Preview
          </button>
          <button
            type="button"
            onClick={() => handleOpenLivePreview('mobile')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2D5C] hover:border-[#0B2D5C] hover:bg-slate-50"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Mobile Preview
          </button>
          {canManage && (
            <button
              type="button"
              onClick={startNewAnnouncement}
              data-testid="welcome-admin-new-slide"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#07834B] px-4 py-2 text-xs font-bold text-white hover:bg-[#066d3e] shadow-sm"
            >
              <Plus className="h-4 w-4" />
              New Announcement
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          data-testid="welcome-admin-feedback"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Executive Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Popup Status
          </span>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-lg font-bold text-[#0B2D5C]">
              {settings.enabled ? 'Active Live' : 'Disabled'}
            </span>
            <span
              className={`text-xs font-semibold ${
                settings.enabled ? 'text-[#07834B]' : 'text-slate-500'
              }`}
            >
              {settings.frequency.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Published Active Slides
          </span>
          <div className="mt-1 text-2xl font-bold text-[#07834B] tabular-nums">
            {metrics.publishedLive}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Draft Announcements
          </span>
          <div className="mt-1 text-2xl font-bold text-[#0B2D5C] tabular-nums">
            {metrics.drafts}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Saved Slides
          </span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-[#0B2D5C] tabular-nums">{metrics.total}</span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.expiredOrArchived} expired/archived
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'slides' as const, label: `Slides & Announcements (${announcements.length})`, icon: Layers },
          {
            id: 'editor' as const,
            label: form.id ? 'Edit Announcement' : 'Create Announcement',
            icon: Edit3,
          },
          { id: 'settings' as const, label: 'Main & Display Settings', icon: Settings2 },
          { id: 'history' as const, label: 'History & Versions', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              data-testid={`welcome-admin-tab-${tab.id}`}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#0B2D5C] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-[#0B2D5C]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <RefreshCw className="mr-2 h-4 w-4 animate-spin text-[#07834B]" />
          Loading Welcome Popup configuration...
        </div>
      ) : (
        <>
          {/* TAB 1: SLIDES & ANNOUNCEMENTS */}
          {activeTab === 'slides' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search announcements by headline, category, or offer..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-[#0B2D5C] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'Published', 'Draft', 'Unpublished', 'Archived'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        statusFilter === st
                          ? 'bg-[#0B2D5C] text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAnnouncements.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <p className="text-sm font-bold text-[#0B2D5C]">No announcements match this filter.</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Create a new promotional announcement or adjust the status filter.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Drag rows by the grip handle or use Move Up / Down arrows to control slider sequence.
                  </p>
                  {filteredAnnouncements.map((item) => {
                    const globalIdx = announcements.findIndex((a) => a.id === item.id);
                    const expired = isAnnouncementExpired(item);
                    return (
                      <div
                        key={item.id}
                        draggable={canManage}
                        onDragStart={() => setDraggedId(item.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropOnSlide(item.id)}
                        data-testid={`welcome-slide-row-${item.id}`}
                        className={`flex flex-col lg:flex-row lg:items-center gap-4 rounded-xl border bg-white p-4 transition-colors ${
                          draggedId === item.id
                            ? 'border-[#07834B] bg-emerald-50/30'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {/* Drag Handle & Order Controls */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className="cursor-grab text-slate-400 hover:text-[#0B2D5C]"
                            title="Drag to reorder"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-[#0B2D5C] tabular-nums">
                            {item.sortOrder}
                          </span>
                          {canManage && (
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                disabled={globalIdx <= 0}
                                onClick={() => handleMoveSlide(globalIdx, globalIdx - 1)}
                                aria-label="Move slide up"
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B2D5C] disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={globalIdx === -1 || globalIdx >= announcements.length - 1}
                                onClick={() => handleMoveSlide(globalIdx, globalIdx + 1)}
                                aria-label="Move slide down"
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B2D5C] disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Thumbnail */}
                        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-[#061832]">
                          <img
                            src={item.desktopImage.url}
                            alt={item.title}
                            className="h-full w-full object-cover"
                            style={{ objectPosition: item.desktopImage.objectPosition || '50% 50%' }}
                          />
                        </div>

                        {/* Metadata */}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#07834B]">
                              {item.categoryTag}
                            </span>
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${statusTone(
                                item.status,
                                expired
                              )}`}
                            >
                              {expired && item.status === 'Published' ? 'Expired (Hidden)' : item.status}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              v{item.versions?.[0]?.versionNumber || 1}
                            </span>
                          </div>
                          <h3 className="truncate text-sm font-bold text-[#0B2D5C]">
                            {item.mainHeading}
                          </h3>
                          <p className="line-clamp-1 text-xs text-slate-600">{item.detailedMessage}</p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-500 tabular-nums">
                            <span>
                              Poster:{' '}
                              {item.desktopImage.actualWidth && item.desktopImage.actualHeight
                                ? `${item.desktopImage.actualWidth}×${item.desktopImage.actualHeight}px`
                                : item.desktopImage.aspectRatio}
                            </span>
                            {item.ctaText && (
                              <span>
                                CTA: <strong className="text-slate-700">{item.ctaText}</strong> ({item.ctaActionType})
                              </span>
                            )}
                            {item.offerExpiryDate && (
                              <span>Expires: {formatOfferDateDisplay(item.offerExpiryDate)}</span>
                            )}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenLivePreview('desktop', [item], 0, `Preview: ${item.title}`)
                            }
                            title="Preview slide"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0B2D5C] hover:text-[#0B2D5C]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>

                          {canManage && (
                            <button
                              type="button"
                              onClick={() => startEditAnnouncement(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2D5C] hover:bg-[#0B2D5C] hover:text-white"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}

                          {canPublish && (
                            item.status === 'Published' ? (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(item, 'Unpublished')}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                                Unpublish
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(item, 'Published')}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#07834B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#066d3e]"
                              >
                                <Send className="h-3.5 w-3.5" />
                                Publish
                              </button>
                            )
                          )}

                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDuplicate(item)}
                              title="Duplicate as Draft"
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#0B2D5C]"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {canManage && item.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(item, 'Archived')}
                              title="Archive slide"
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => requestDeleteAnnouncement(item)}
                              title="Delete permanently"
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CREATE / EDIT ANNOUNCEMENT */}
          {activeTab === 'editor' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-[#0B2D5C]">
                      {form.id ? `Editing: ${form.title || form.mainHeading}` : 'Create New Welcome Popup Announcement'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Supports both English & Hindi (Devanagari) headings and messages. Editing updates the existing record in-place and records a version snapshot.
                    </p>
                  </div>
                  {editingRecord && editingRecord.versions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistorySlideFilter(editingRecord.id);
                        setActiveTab('history');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2D5C] hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore Previous Version ({editingRecord.versions.length})
                    </button>
                  )}
                </div>

                {/* Core Announcement Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="text-xs font-semibold text-slate-700">
                    Internal Reference Title
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="e.g., Diwali Commercial Kitchen Offer 2026"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2D5C] focus:outline-none"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Announcement Category Tag
                    <select
                      value={form.categoryTag}
                      onChange={(e) =>
                        setForm({ ...form, categoryTag: e.target.value as WelcomePopupCategoryTag })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B2D5C] focus:outline-none"
                    >
                      {ANNOUNCEMENT_CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="md:col-span-2 text-xs font-semibold text-slate-700">
                    Main Heading (English / हिन्दी) *
                    <input
                      type="text"
                      value={form.mainHeading}
                      onChange={(e) => setForm({ ...form, mainHeading: e.target.value })}
                      placeholder="e.g., Factory-Direct Commercial Kitchen Setup Offer / कमर्शियल किचन सेटअप पर विशेष ऑफर"
                      data-testid="welcome-editor-heading"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold focus:border-[#0B2D5C] focus:outline-none"
                    />
                  </label>

                  <label className="md:col-span-2 text-xs font-semibold text-slate-700">
                    Subheading
                    <input
                      type="text"
                      value={form.subheading}
                      onChange={(e) => setForm({ ...form, subheading: e.target.value })}
                      placeholder="Concise value proposition displayed below the headline"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2D5C] focus:outline-none"
                    />
                  </label>

                  <label className="md:col-span-2 text-xs font-semibold text-slate-700">
                    Detailed Announcement Message (English / हिन्दी) *
                    <textarea
                      rows={3}
                      value={form.detailedMessage}
                      onChange={(e) => setForm({ ...form, detailedMessage: e.target.value })}
                      placeholder="Describe the offer, launch highlights, or company announcement clearly..."
                      data-testid="welcome-editor-message"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B2D5C] focus:outline-none"
                    />
                  </label>
                </div>

                {/* Offer & Schedule Section */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <label className="lg:col-span-2 text-xs font-semibold text-slate-700">
                    Offer Title (Optional Spotlight)
                    <input
                      type="text"
                      value={form.offerTitle}
                      onChange={(e) => setForm({ ...form, offerTitle: e.target.value })}
                      placeholder="e.g., Free 3D Kitchen Layout + Priority Dispatch"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="lg:col-span-2 text-xs font-semibold text-slate-700">
                    Discount / Offer Details (Optional)
                    <input
                      type="text"
                      value={form.discountDetails}
                      onChange={(e) => setForm({ ...form, discountDetails: e.target.value })}
                      placeholder="e.g., Flat 10% Institutional Discount on Turnkey Orders"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="lg:col-span-2 text-xs font-semibold text-slate-700">
                    Offer Start Date (Optional)
                    <input
                      type="date"
                      value={form.offerStartDate}
                      onChange={(e) => setForm({ ...form, offerStartDate: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                  <label className="lg:col-span-2 text-xs font-semibold text-slate-700">
                    Offer Expiry Date (Auto-hides after expiry)
                    <input
                      type="date"
                      value={form.offerExpiryDate}
                      onChange={(e) => setForm({ ...form, offerExpiryDate: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                </div>

                {/* CTA Destination Builder */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">
                    CTA Button & WhatsApp Action Controls
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="text-xs font-semibold text-slate-700">
                      CTA Button Text
                      <input
                        type="text"
                        value={form.ctaText}
                        onChange={(e) => setForm({ ...form, ctaText: e.target.value })}
                        placeholder="e.g., Explore Now"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </label>

                    <label className="text-xs font-semibold text-slate-700">
                      CTA Destination Type
                      <select
                        value={form.ctaActionType}
                        onChange={(e) => {
                          const nextType = e.target.value as WelcomePopupCtaActionType;
                          let defaultDest = '';
                          if (nextType === 'view') defaultDest = 'catalog';
                          else if (nextType === 'category') defaultDest = categories[0]?.id || 'cooking-equipment';
                          else if (nextType === 'product') defaultDest = products[0]?.id || '';
                          else if (nextType === 'contact') defaultDest = 'contact';
                          else if (nextType === 'offer_details') defaultDest = 'offer-details';
                          else if (nextType === 'whatsapp') defaultDest = 'whatsapp';
                          setForm({ ...form, ctaActionType: nextType, ctaDestination: defaultDest });
                        }}
                        data-testid="welcome-editor-cta-type"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="view">Website Page</option>
                        <option value="category">Product Category</option>
                        <option value="product">Specific Product</option>
                        <option value="offer_details">Offer Details Panel</option>
                        <option value="contact">Contact Us Page</option>
                        <option value="whatsapp">WhatsApp Chat</option>
                        <option value="external">External Website URL (https://)</option>
                      </select>
                    </label>

                    <label className="text-xs font-semibold text-slate-700">
                      Destination Target
                      {form.ctaActionType === 'view' ? (
                        <select
                          value={form.ctaDestination}
                          onChange={(e) => setForm({ ...form, ctaDestination: e.target.value })}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {POPUP_TARGET_PAGE_OPTIONS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      ) : form.ctaActionType === 'category' ? (
                        <select
                          value={form.ctaDestination}
                          onChange={(e) => setForm({ ...form, ctaDestination: e.target.value })}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      ) : form.ctaActionType === 'product' ? (
                        <select
                          value={form.ctaDestination}
                          onChange={(e) => setForm({ ...form, ctaDestination: e.target.value })}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {products.slice(0, 100).map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name} ({prod.sku})
                            </option>
                          ))}
                        </select>
                      ) : form.ctaActionType === 'external' ? (
                        <input
                          type="url"
                          value={form.ctaDestination}
                          onChange={(e) => setForm({ ...form, ctaDestination: e.target.value })}
                          placeholder="https://example.com/offer"
                          data-testid="welcome-editor-cta-dest"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      ) : (
                        <input
                          type="text"
                          value={form.ctaDestination}
                          onChange={(e) => setForm({ ...form, ctaDestination: e.target.value })}
                          placeholder="Auto-linked"
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"
                        />
                      )}
                    </label>
                  </div>

                  {/* Secondary WhatsApp CTA */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-200 pt-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#0B2D5C] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.whatsappCtaEnabled}
                        onChange={(e) =>
                          setForm({ ...form, whatsappCtaEnabled: e.target.checked })
                        }
                        className="h-4 w-4 rounded accent-[#07834B]"
                      />
                      Show Optional WhatsApp Enquiry CTA
                    </label>
                    <input
                      type="text"
                      disabled={!form.whatsappCtaEnabled}
                      value={form.whatsappCtaText}
                      onChange={(e) => setForm({ ...form, whatsappCtaText: e.target.value })}
                      placeholder="WhatsApp button text"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:opacity-50"
                    />
                    <input
                      type="text"
                      disabled={!form.whatsappCtaEnabled}
                      value={form.whatsappMessage}
                      onChange={(e) => setForm({ ...form, whatsappMessage: e.target.value })}
                      placeholder="Prefilled WhatsApp message (optional)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Dedicated Poster Image Upload & Crop Section */}
                <WelcomePopupImageUploader
                  useSingleImage={form.useSingleImage}
                  onToggleSingleImage={(val) => setForm({ ...form, useSingleImage: val })}
                  desktopImage={form.desktopImage}
                  mobileImage={form.mobileImage}
                  onDesktopImageChange={(img) => setForm({ ...form, desktopImage: img })}
                  onMobileImageChange={(img) => setForm({ ...form, mobileImage: img })}
                  canEdit={canManage}
                />

                {/* Version Change Note + Action Footer */}
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Version Note (Optional — logged in announcement history)
                    <input
                      type="text"
                      value={form.changeNote}
                      onChange={(e) => setForm({ ...form, changeNote: e.target.value })}
                      placeholder="e.g., Updated offer expiry date and swapped festive poster"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLivePreview(
                            'desktop',
                            [formStateToPreviewAnnouncement(form)],
                            0,
                            'Editor Desktop Live Preview'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2D5C] hover:bg-slate-50"
                      >
                        <Monitor className="h-3.5 w-3.5" />
                        Live Preview (Desktop)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLivePreview(
                            'mobile',
                            [formStateToPreviewAnnouncement(form)],
                            0,
                            'Editor Mobile Live Preview'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2D5C] hover:bg-slate-50"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Live Preview (Mobile)
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('slides')}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSaveAnnouncement('draft')}
                            data-testid="welcome-editor-save-draft"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B2D5C] bg-white px-4 py-2 text-xs font-bold text-[#0B2D5C] hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save as Draft
                          </button>
                          {form.id && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSaveAnnouncement('save')}
                              data-testid="welcome-editor-save-changes"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2D5C] px-4 py-2 text-xs font-bold text-white hover:bg-[#082246] disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" />
                              Save Changes
                            </button>
                          )}
                        </>
                      )}
                      {canPublish && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSaveAnnouncement('publish')}
                          data-testid="welcome-editor-publish"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#07834B] px-4 py-2 text-xs font-bold text-white hover:bg-[#066d3e] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Publish Now
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MAIN CONTROLS & DISPLAY SETTINGS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-5">
              {/* Section A: Main Visual & Motion Controls */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#0B2D5C]">
                  A. Main Controls & 3D Cinematic Effects
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    { key: 'enabled' as const, label: 'Enable Welcome Popup Globally' },
                    { key: 'autoplay' as const, label: 'Enable Multi-Slide Autoplay' },
                    { key: 'imageAnimationEnabled' as const, label: 'Enable Gentle Poster Zoom' },
                    { key: 'cinematic3dEnabled' as const, label: 'Enable 3D Perspective Movement' },
                    { key: 'colorLightingEnabled' as const, label: 'Enable Ambient Brand Color Lighting' },
                    { key: 'backgroundBlurEnabled' as const, label: 'Enable Slight Background Blur' },
                    { key: 'backgroundOverlayEnabled' as const, label: 'Enable Dark Transparent Overlay' },
                    { key: 'showOnDesktop' as const, label: 'Show on Desktop & Tablet' },
                    { key: 'showOnMobile' as const, label: 'Show on Mobile Devices' },
                  ].map((toggle) => (
                    <label
                      key={toggle.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      <span>{toggle.label}</span>
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={Boolean(settings[toggle.key])}
                        onChange={(e) =>
                          setSettings({ ...settings, [toggle.key]: e.target.checked })
                        }
                        className="h-4 w-4 rounded accent-[#07834B]"
                      />
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Popup Size Preset
                    <select
                      disabled={!canManage}
                      value={settings.widthPreset}
                      onChange={(e) =>
                        setSettings({ ...settings, widthPreset: e.target.value as any })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="compact">Compact (720 px)</option>
                      <option value="medium">Medium Recommended (860 px)</option>
                      <option value="wide">Wide Showcase (980 px)</option>
                      <option value="custom">Custom Dimensions</option>
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Popup Position
                    <select
                      disabled={!canManage}
                      value={settings.position}
                      onChange={(e) =>
                        setSettings({ ...settings, position: e.target.value as any })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="center">Center of Screen</option>
                      <option value="top-center">Top Center</option>
                      <option value="bottom-center">Bottom Center</option>
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Entrance Animation
                    <select
                      disabled={!canManage}
                      value={settings.entranceAnimation}
                      onChange={(e) =>
                        setSettings({ ...settings, entranceAnimation: e.target.value as any })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="cinematic-zoom">3D Cinematic Zoom</option>
                      <option value="slide-up">Smooth Slide Up</option>
                      <option value="fade-scale">Crisp Fade & Scale</option>
                      <option value="flip-3d">3D Perspective Flip</option>
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Slide Transition Speed (ms)
                    <input
                      type="number"
                      disabled={!canManage}
                      min={250}
                      max={1500}
                      step={50}
                      value={settings.slideTransitionSpeedMs}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          slideTransitionSpeedMs: Number(e.target.value) || 550,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                </div>

                {settings.widthPreset === 'custom' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Custom Width (540–1060 px)
                      <input
                        type="number"
                        min={540}
                        max={1060}
                        value={settings.customWidthPx}
                        onChange={(e) =>
                          setSettings({ ...settings, customWidthPx: Number(e.target.value) || 860 })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums"
                      />
                    </label>
                    <label className="text-xs font-semibold text-slate-700">
                      Custom Min Height (360–640 px)
                      <input
                        type="number"
                        min={360}
                        max={640}
                        value={settings.customHeightPx}
                        onChange={(e) =>
                          setSettings({ ...settings, customHeightPx: Number(e.target.value) || 490 })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Section C: Display Frequency, Timing & Targeting */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#0B2D5C]">
                  B. Display Frequency, Schedule & Page Targeting
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <label className="text-xs font-semibold text-slate-700">
                    Visitor Display Frequency
                    <select
                      disabled={!canManage}
                      value={settings.frequency}
                      onChange={(e) =>
                        setSettings({ ...settings, frequency: e.target.value as any })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="once_per_session">Once Per Browser Session</option>
                      <option value="first_visit">First Website Visit Only</option>
                      <option value="every_visit">Every New Visit / Tab</option>
                      <option value="interval_hours">After X Hours Interval</option>
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Repeat Interval (Hours)
                    <input
                      type="number"
                      disabled={!canManage || settings.frequency !== 'interval_hours'}
                      min={1}
                      max={720}
                      value={settings.repeatIntervalHours}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          repeatIntervalHours: Number(e.target.value) || 12,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:opacity-50"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Display Delay (ms)
                    <input
                      type="number"
                      disabled={!canManage}
                      min={0}
                      max={15000}
                      step={100}
                      value={settings.displayDelayMs}
                      onChange={(e) =>
                        setSettings({ ...settings, displayDelayMs: Number(e.target.value) || 0 })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Auto Close Duration (sec, 0 = Off)
                    <input
                      type="number"
                      disabled={!canManage}
                      min={0}
                      max={120}
                      value={settings.autoCloseSeconds}
                      onChange={(e) =>
                        setSettings({ ...settings, autoCloseSeconds: Number(e.target.value) || 0 })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Autoplay Slide Duration (ms)
                    <input
                      type="number"
                      disabled={!canManage}
                      min={2000}
                      max={20000}
                      step={500}
                      value={settings.slideDurationMs}
                      onChange={(e) =>
                        setSettings({ ...settings, slideDurationMs: Number(e.target.value) || 5500 })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Campaign Start Date (Optional)
                    <input
                      type="date"
                      disabled={!canManage}
                      value={settings.campaignStartDate || ''}
                      onChange={(e) =>
                        setSettings({ ...settings, campaignStartDate: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Campaign End Date (Optional)
                    <input
                      type="date"
                      disabled={!canManage}
                      value={settings.campaignEndDate || ''}
                      onChange={(e) =>
                        setSettings({ ...settings, campaignEndDate: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Page Targeting Scope
                    <select
                      disabled={!canManage}
                      value={settings.targetScope}
                      onChange={(e) =>
                        setSettings({ ...settings, targetScope: e.target.value as any })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="all_pages">All Storefront Pages</option>
                      <option value="selected_pages">Selected Pages Only</option>
                    </select>
                  </label>
                </div>

                {settings.targetScope === 'selected_pages' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="mb-2 text-xs font-bold text-[#0B2D5C]">
                      Select Storefront Pages Where Popup Should Appear
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {POPUP_TARGET_PAGE_OPTIONS.map((page) => {
                        const checked = settings.targetPages.includes(page.id);
                        return (
                          <label
                            key={page.id}
                            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              disabled={!canManage}
                              checked={checked}
                              onChange={(e) => {
                                const nextPages = e.target.checked
                                  ? [...settings.targetPages, page.id]
                                  : settings.targetPages.filter((p) => p !== page.id);
                                setSettings({ ...settings, targetPages: nextPages });
                              }}
                              className="rounded accent-[#07834B]"
                            />
                            {page.label}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => handleOpenLivePreview('desktop')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B2D5C] hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview With These Settings
                  </button>
                  {canManage && (
                    <button
                      type="submit"
                      disabled={saving}
                      data-testid="welcome-settings-save"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#07834B] px-5 py-2 text-xs font-bold text-white hover:bg-[#066d3e] disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? 'Saving...' : 'Save Settings'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}

          {/* TAB 4: HISTORY & VERSIONS */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#0B2D5C]">
                    Announcement Revision History & Instant Rollback
                  </h3>
                  <p className="text-xs text-slate-500">
                    Preview any historical revision in the 3D popup viewer or restore it immediately.
                  </p>
                </div>
                <select
                  value={historySlideFilter}
                  onChange={(e) => setHistorySlideFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2D5C]"
                >
                  <option value="ALL">All Announcements</option>
                  {announcements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>

              {allHistoryEntries.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                  No version snapshots recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Announcement</th>
                        <th className="px-4 py-3">Version</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Saved By & Time</th>
                        <th className="px-4 py-3">Change Note</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allHistoryEntries.map(({ announcement, snapshot }) => (
                        <tr key={`${announcement.id}-v${snapshot.versionNumber}`} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#0B2D5C]">{snapshot.title}</p>
                            <p className="text-[11px] text-slate-500 line-clamp-1">{snapshot.mainHeading}</p>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#0B2D5C] tabular-nums">
                            v{snapshot.versionNumber}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-slate-700">{snapshot.status}</span>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-600">
                            <span className="block font-semibold text-slate-800">{snapshot.savedBy}</span>
                            <span>{new Date(snapshot.savedAt).toLocaleString('en-IN')}</span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{snapshot.note || '—'}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenLivePreview(
                                    'desktop',
                                    [snapshotToPreviewAnnouncement(announcement, snapshot)],
                                    0,
                                    `Version #${snapshot.versionNumber} Preview · ${snapshot.title}`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B2D5C] hover:bg-slate-50"
                              >
                                <Eye className="h-3 w-3" />
                                Preview
                              </button>
                              {canPublish && (
                                <button
                                  type="button"
                                  onClick={() => requestRestoreVersion(announcement, snapshot)}
                                  className="inline-flex items-center gap-1 rounded-md bg-[#0B2D5C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#082246]"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Restore
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Live Preview Modal (reuses the exact storefront 3D Cinematic WelcomePopupModal) */}
      {previewModal && (
        <WelcomePopupModal
          bundle={null}
          activeView="home"
          products={products}
          whatsappNumber={whatsappNumber}
          onNavigate={() => {}}
          onOpenProduct={() => {}}
          previewOverride={{
            settings,
            slides: previewModal.slides,
            deviceMode: previewModal.deviceMode,
            initialIndex: previewModal.initialIndex,
            previewLabel: previewModal.label,
            onClose: () => setPreviewModal(null),
          }}
        />
      )}

      {/* In-App Confirmation Dialog (Zero window.confirm) */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#0B2D5C]">{confirmDialog.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="welcome-confirm-ok"
                onClick={async () => {
                  try {
                    await confirmDialog.onConfirm();
                  } catch (err: any) {
                    setFeedback({ type: 'error', text: err?.message || 'Action failed.' });
                  } finally {
                    setConfirmDialog(null);
                  }
                }}
                className={`rounded-lg px-4 py-2 text-xs font-bold text-white ${
                  confirmDialog.destructive
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#07834B] hover:bg-[#066d3e]'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
