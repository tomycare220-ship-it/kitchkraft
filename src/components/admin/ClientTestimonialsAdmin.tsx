import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Plus,
  Search,
  RefreshCw,
  Edit,
  Trash2,
  Archive,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Star,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  Upload,
  X,
  Save,
  Send,
  FileText,
  Sliders,
  History,
  Globe,
  MapPin,
  Building2,
} from 'lucide-react';
import {
  AuditLog,
  ClientTestimonial,
  TestimonialsDisplaySettings,
  TestimonialStatus,
} from '../../types';
import { api } from '../../utils/api';
import {
  DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS,
  TESTIMONIAL_INDUSTRY_CATEGORIES,
  validateTestimonialInput,
} from '../../utils/testimonials';
import { TestimonialCard } from '../common/VerifiedClientsTestimonialsCarousel';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface ClientTestimonialsAdminProps {
  onTestimonialsChanged?: () => void;
}

type FilterTab = 'active' | 'published' | 'drafts' | 'archived' | 'history';

interface TestimonialFormState {
  clientName: string;
  designation: string;
  companyName: string;
  industryCategory: string;
  location: string;
  reviewText: string;
  clientPhotoUrl: string;
  companyLogoUrl: string;
  rating: number;
  reviewDate: string;
  displayOrder: number;
  status: TestimonialStatus;
  verified: boolean;
  showOnHomepage: boolean;
}

function createEmptyFormState(nextOrder: number): TestimonialFormState {
  return {
    clientName: '',
    designation: '',
    companyName: '',
    industryCategory: TESTIMONIAL_INDUSTRY_CATEGORIES[0],
    location: '',
    reviewText: '',
    clientPhotoUrl: '',
    companyLogoUrl: '',
    rating: 5,
    reviewDate: new Date().toISOString().slice(0, 10),
    displayOrder: nextOrder,
    status: 'Draft',
    verified: false, // Explicitly false by default — never auto-marked verified
    showOnHomepage: true,
  };
}

function testimonialToFormState(t: ClientTestimonial): TestimonialFormState {
  return {
    clientName: t.clientName || '',
    designation: t.designation || '',
    companyName: t.companyName || '',
    industryCategory: t.industryCategory || TESTIMONIAL_INDUSTRY_CATEGORIES[0],
    location: t.location || '',
    reviewText: t.reviewText || '',
    clientPhotoUrl: t.clientPhotoUrl || '',
    companyLogoUrl: t.companyLogoUrl || '',
    rating: Math.min(5, Math.max(1, Number(t.rating) || 5)),
    reviewDate: t.reviewDate || new Date().toISOString().slice(0, 10),
    displayOrder: Number(t.displayOrder) || 1,
    status: t.status || 'Draft',
    verified: t.verified === true,
    showOnHomepage: t.showOnHomepage !== false,
  };
}

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const ClientTestimonialsAdmin: React.FC<ClientTestimonialsAdminProps> = ({
  onTestimonialsChanged,
}) => {
  const [testimonials, setTestimonials] = useState<ClientTestimonial[]>([]);
  const [settings, setSettings] = useState<TestimonialsDisplaySettings>(
    DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS
  );
  const [editableSettings, setEditableSettings] = useState<TestimonialsDisplaySettings>(
    DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDisplaySettings, setShowDisplaySettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add / Edit Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClientTestimonial | null>(null);
  const [formState, setFormState] = useState<TestimonialFormState>(() => createEmptyFormState(1));
  const [initialFormSnapshot, setInitialFormSnapshot] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [uploadingField, setUploadingField] = useState<'photo' | 'logo' | null>(null);

  // Delete Confirmation Modal (never uses window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<ClientTestimonial | null>(null);
  const [deleting, setDeleting] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const isEditorDirty = useMemo(() => {
    if (!editorOpen) return false;
    return JSON.stringify(formState) !== initialFormSnapshot;
  }, [editorOpen, formState, initialFormSnapshot]);

  const {
    promptOpen: showUnsavedDialog,
    confirmDiscard: confirmLeave,
    cancelLeave,
    requestLeave: guardAction,
  } = useUnsavedChanges(isEditorDirty);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminTestimonials();
      setTestimonials(res.testimonials || []);
      setSettings(res.settings || DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS);
      setEditableSettings(res.settings || DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS);
      setAuditLogs(res.auditLogs || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load client testimonials.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const published = testimonials.filter((t) => t.status === 'Published').length;
    const drafts = testimonials.filter((t) => t.status === 'Draft' || t.status === 'Unpublished').length;
    const archived = testimonials.filter((t) => t.status === 'Archived').length;
    const verified = testimonials.filter((t) => t.status !== 'Archived' && t.verified).length;
    return {
      totalActive: testimonials.length - archived,
      published,
      drafts,
      archived,
      verified,
    };
  }, [testimonials]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return testimonials.filter((t) => {
      if (activeTab === 'active' && t.status === 'Archived') return false;
      if (activeTab === 'published' && t.status !== 'Published') return false;
      if (activeTab === 'drafts' && t.status !== 'Draft' && t.status !== 'Unpublished') return false;
      if (activeTab === 'archived' && t.status !== 'Archived') return false;
      if (!q) return true;
      return (
        t.clientName.toLowerCase().includes(q) ||
        t.companyName.toLowerCase().includes(q) ||
        (t.designation || '').toLowerCase().includes(q) ||
        t.industryCategory.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        t.reviewText.toLowerCase().includes(q)
      );
    });
  }, [testimonials, activeTab, searchQuery]);

  const openAddModal = () => {
    const nextOrder =
      testimonials.reduce((acc, item) => Math.max(acc, Number(item.displayOrder) || 0), 0) + 1;
    const fresh = createEmptyFormState(nextOrder);
    setEditingItem(null);
    setFormState(fresh);
    setInitialFormSnapshot(JSON.stringify(fresh));
    setFormError(null);
    setShowPreview(false);
    setEditorOpen(true);
  };

  const openEditModal = (item: ClientTestimonial) => {
    const state = testimonialToFormState(item);
    setEditingItem(item);
    setFormState(state);
    setInitialFormSnapshot(JSON.stringify(state));
    setFormError(null);
    setShowPreview(false);
    setEditorOpen(true);
  };

  const closeEditorSafely = () => {
    guardAction(() => {
      setEditorOpen(false);
      setEditingItem(null);
      setFormError(null);
      setShowPreview(false);
    });
  };

  const handleImageUpload = async (field: 'photo' | 'logo', file: File | null) => {
    if (!file) return;
    setUploadingField(field);
    setFormError(null);
    try {
      const dataBase64 = await readFileAsDataUrl(file);
      const uploaded = await api.uploadWebsiteMedia({
        fileName: file.name,
        dataBase64,
        kind: 'image',
      });
      setFormState((prev) => ({
        ...prev,
        ...(field === 'photo' ? { clientPhotoUrl: uploaded.url } : { companyLogoUrl: uploaded.url }),
      }));
    } catch (err: any) {
      setFormError(err.message || 'Image upload failed. Please use JPG, PNG, WebP, or GIF under 8 MB.');
    } finally {
      setUploadingField(null);
      if (field === 'photo' && photoInputRef.current) photoInputRef.current.value = '';
      if (field === 'logo' && logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSaveForm = async (overrideStatus?: TestimonialStatus, forceHomepage?: boolean) => {
    setFormError(null);
    const payload: Partial<ClientTestimonial> = {
      clientName: formState.clientName.trim(),
      designation: formState.designation.trim() || undefined,
      companyName: formState.companyName.trim(),
      industryCategory: formState.industryCategory.trim(),
      location: formState.location.trim(),
      reviewText: formState.reviewText.trim(),
      clientPhotoUrl: formState.clientPhotoUrl.trim(),
      companyLogoUrl: formState.companyLogoUrl.trim(),
      rating: formState.rating,
      reviewDate: formState.reviewDate.trim() || new Date().toISOString().slice(0, 10),
      displayOrder: Math.max(1, Number(formState.displayOrder) || 1),
      status: overrideStatus || formState.status,
      verified: formState.verified === true,
      showOnHomepage: forceHomepage !== undefined ? forceHomepage : formState.showOnHomepage,
    };

    const validation = validateTestimonialInput(payload);
    if (!validation.valid) {
      setFormError(validation.errors[0]);
      return;
    }

    setSavingForm(true);
    try {
      const saved = editingItem
        ? await api.updateTestimonial(editingItem.id, payload)
        : await api.createTestimonial(payload);

      // Show success ONLY after confirmed backend save
      setEditorOpen(false);
      setEditingItem(null);
      setShowPreview(false);
      setFeedback({
        type: 'success',
        text: editingItem
          ? `Saved changes for ${saved.clientName} (${saved.companyName}) — Status: ${saved.status}.`
          : `Testimonial saved for ${saved.clientName} (${saved.companyName}) — Status: ${saved.status}.`,
      });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      // Preserve form data on error so admin never loses entered text
      setFormError(err.message || 'Could not save testimonial. Your entered form data has been preserved.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleQuickStatus = async (
    item: ClientTestimonial,
    updates: { status?: TestimonialStatus; showOnHomepage?: boolean }
  ) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const updated = await api.setTestimonialStatus(item.id, updates);
      setFeedback({
        type: 'success',
        text: `Updated ${updated.clientName}: Status ${updated.status} · Homepage ${
          updated.showOnHomepage ? 'Shown' : 'Hidden'
        }.`,
      });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (item: ClientTestimonial) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await api.archiveTestimonial(item.id);
      setFeedback({
        type: 'success',
        text: `Archived testimonial for ${item.clientName} (${item.companyName}). It is now hidden from the website.`,
      });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (item: ClientTestimonial) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await api.restoreTestimonial(item.id);
      setFeedback({
        type: 'success',
        text: `Restored testimonial for ${item.clientName} as Draft. Review and publish when ready.`,
      });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await api.deleteTestimonial(deleteTarget.id);
      setDeleteTarget(null);
      setFeedback({
        type: 'success',
        text: `Permanently deleted testimonial for ${res.clientName} (${res.companyName}) and recorded in audit log.`,
      });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setDeleting(false);
    }
  };

  const handleMoveOrder = async (itemId: string, direction: 'up' | 'down') => {
    const activeItems = testimonials.filter((t) => t.status !== 'Archived');
    const idx = activeItems.findIndex((t) => t.id === itemId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= activeItems.length) return;

    const reordered = [...activeItems];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const archivedIds = testimonials.filter((t) => t.status === 'Archived').map((t) => t.id);
    const orderedIds = [...reordered.map((t) => t.id), ...archivedIds];

    setBusyId(itemId);
    setFeedback(null);
    try {
      await api.reorderTestimonials(orderedIds);
      setFeedback({ type: 'success', text: 'Updated testimonial display order.' });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDisplaySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    try {
      const saved = await api.updateTestimonialsSettings(editableSettings);
      setSettings(saved);
      setEditableSettings(saved);
      setFeedback({
        type: 'success',
        text: `Saved website display settings (Max homepage: ${saved.maxHomepageCount}, Auto-slide: ${
          saved.autoplayEnabled ? `${(saved.autoplayIntervalMs / 1000).toFixed(1)}s` : 'Off'
        }).`,
      });
      await loadData();
      onTestimonialsChanged?.();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  const previewTestimonial: ClientTestimonial = {
    id: editingItem?.id || 'preview',
    clientName: formState.clientName.trim() || 'Client Name',
    designation: formState.designation.trim() || undefined,
    companyName: formState.companyName.trim() || 'Company / Organization',
    industryCategory: formState.industryCategory || TESTIMONIAL_INDUSTRY_CATEGORIES[0],
    location: formState.location.trim() || 'City, State',
    reviewText:
      formState.reviewText.trim() || 'Your client testimonial review text will appear here.',
    clientPhotoUrl: formState.clientPhotoUrl.trim() || undefined,
    companyLogoUrl: formState.companyLogoUrl.trim() || undefined,
    rating: formState.rating,
    reviewDate: formState.reviewDate || new Date().toISOString().slice(0, 10),
    displayOrder: formState.displayOrder,
    status: formState.status,
    verified: formState.verified,
    showOnHomepage: formState.showOnHomepage,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#07834B]">
            Super Admin Website Management
          </p>
          <h2 className="text-lg font-extrabold text-[#0B2D5C] flex items-center gap-2 mt-0.5">
            <Award className="w-5 h-5 text-[#07834B] shrink-0" />
            <span>Verified Hospitality &amp; Industrial Clients &ndash; Client Testimonials</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Add, edit, verify, reorder, archive, or permanently remove client testimonials. Only
            published items appear on the public website carousel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDisplaySettings((prev) => !prev)}
            className={`px-3.5 py-2 border text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showDisplaySettings
                ? 'bg-[#0B2D5C]/5 border-[#0B2D5C] text-[#0B2D5C]'
                : 'bg-white border-slate-300 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Display Settings
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-[#0B2D5C] hover:bg-[#07834B] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add New Testimonial
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#07834B]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span className="font-medium">{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Published Live</div>
          <div className="text-2xl font-extrabold text-[#07834B] mt-1 tabular-nums">
            {stats.published}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Max {settings.maxHomepageCount} shown on homepage
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Draft / Unpublished</div>
          <div className="text-2xl font-extrabold text-[#0B2D5C] mt-1 tabular-nums">
            {stats.drafts}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Hidden from public visitors</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Verified Clients</div>
          <div className="text-2xl font-extrabold text-[#0B2D5C] mt-1 tabular-nums">
            {stats.verified}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Explicitly approved badge</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Archived</div>
          <div className="text-2xl font-extrabold text-slate-700 mt-1 tabular-nums">
            {stats.archived}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Restorable anytime</div>
        </div>
      </div>

      {/* Collapsible Display Settings */}
      {showDisplaySettings && (
        <form
          onSubmit={handleSaveDisplaySettings}
          className="bg-white border border-[#0B2D5C]/20 rounded-2xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B2D5C]">
                Public Carousel &amp; Homepage Display Settings
              </h3>
              <p className="text-[11px] text-slate-500">
                Control section headings, homepage item limit, and auto-slide speed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDisplaySettings(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Section Heading</label>
              <input
                type="text"
                value={editableSettings.sectionHeading}
                onChange={(e) =>
                  setEditableSettings({ ...editableSettings, sectionHeading: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Section Subtitle</label>
              <input
                type="text"
                value={editableSettings.sectionSubtitle}
                onChange={(e) =>
                  setEditableSettings({ ...editableSettings, sectionSubtitle: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Max Homepage Testimonials (1–24)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={editableSettings.maxHomepageCount}
                onChange={(e) =>
                  setEditableSettings({
                    ...editableSettings,
                    maxHomepageCount: Math.max(1, Math.min(24, Number(e.target.value) || 6)),
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <input
                id="tst-autoplay"
                type="checkbox"
                checked={editableSettings.autoplayEnabled}
                onChange={(e) =>
                  setEditableSettings({ ...editableSettings, autoplayEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#07834B]"
              />
              <label htmlFor="tst-autoplay" className="font-semibold text-slate-700 cursor-pointer">
                Enable Automatic Carousel Sliding
              </label>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Auto-Slide Interval (Seconds)
              </label>
              <input
                type="number"
                min={3}
                max={15}
                step={0.5}
                disabled={!editableSettings.autoplayEnabled}
                value={Number((editableSettings.autoplayIntervalMs / 1000).toFixed(1))}
                onChange={(e) =>
                  setEditableSettings({
                    ...editableSettings,
                    autoplayIntervalMs: Math.round(
                      Math.min(15, Math.max(2.5, Number(e.target.value) || 5)) * 1000
                    ),
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2 bg-[#07834B] hover:bg-[#05683B] disabled:opacity-60 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSettings ? 'Saving Settings...' : 'Save Display Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'active', label: `All Active (${stats.totalActive})` },
              { id: 'published', label: `Published (${stats.published})` },
              { id: 'drafts', label: `Draft / Unpublished (${stats.drafts})` },
              { id: 'archived', label: `Archived (${stats.archived})` },
              { id: 'history', label: `Audit History (${auditLogs.length})` },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab !== 'history' && (
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search client, company, city..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden"
            />
          </div>
        )}
      </div>

      {/* Main Content Area: Testimonials List OR Audit History */}
      {activeTab === 'history' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-[#0B2D5C]" />
            <span className="text-xs font-bold text-[#0B2D5C]">
              Client Testimonials Audit Trail
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No testimonial changes logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{log.actorName}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#0B2D5C] font-semibold">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400">
          Loading client testimonials...
        </div>
      ) : filteredList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <Award className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-700">No testimonials in this view</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {activeTab === 'archived'
              ? 'Archived testimonials will appear here and can be restored anytime.'
              : 'Add a verified client review to showcase KitchKraft hospitality and industrial installations.'}
          </p>
          {activeTab !== 'archived' && (
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 bg-[#0B2D5C] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Testimonial
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((item, idx) => {
            const isBusy = busyId === item.id;
            const isArchived = item.status === 'Archived';
            const isPublished = item.status === 'Published';

            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-[#0B2D5C]/30 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  {/* Left: Identity & Review */}
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    {/* Photo / Initials */}
                    {item.clientPhotoUrl ? (
                      <img
                        src={item.clientPhotoUrl}
                        alt={item.clientName}
                        className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#0B2D5C] text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {item.clientName.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0B2D5C]">{item.clientName}</span>
                        {item.designation && (
                          <span className="text-xs text-slate-500">&middot; {item.designation}</span>
                        )}
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            isPublished
                              ? 'bg-emerald-100 text-[#07834B]'
                              : isArchived
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.verified && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#07834B]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified Client
                          </span>
                        )}
                        {isPublished && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                            <Globe className="w-3 h-3" />
                            {item.showOnHomepage ? 'On Homepage' : 'Hidden from Homepage'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-[#07834B]" />
                          {item.companyName}
                        </span>
                        <span>&middot;</span>
                        <span>{item.industryCategory}</span>
                        <span>&middot;</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {item.location}
                        </span>
                        <span>&middot;</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-500" />
                          {item.rating}/5
                        </span>
                        <span>&middot;</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          Order #{item.displayOrder}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                        &ldquo;{item.reviewText}&rdquo;
                      </p>

                      <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Review Date: {item.reviewDate}</span>
                        {item.updatedBy && (
                          <span>
                            Updated by {item.updatedBy} on{' '}
                            {new Date(item.updatedAt).toLocaleDateString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.companyLogoUrl && (
                      <div className="hidden sm:flex w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 p-1.5 items-center justify-center shrink-0">
                        <img
                          src={item.companyLogoUrl}
                          alt={`${item.companyName} logo`}
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!isArchived && activeTab === 'active' && !searchQuery.trim() && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy || idx === 0}
                          onClick={() => handleMoveOrder(item.id, 'up')}
                          title="Move Up"
                          className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || idx === filteredList.length - 1}
                          onClick={() => handleMoveOrder(item.id, 'down')}
                          title="Move Down"
                          className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(item)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {!isArchived ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleQuickStatus(item, {
                              status: isPublished ? 'Unpublished' : 'Published',
                              showOnHomepage: isPublished ? item.showOnHomepage : true,
                            })
                          }
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                            isPublished
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-[#07834B]'
                          }`}
                        >
                          {isPublished ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Unpublish
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              Publish
                            </>
                          )}
                        </button>

                        {isPublished && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleQuickStatus(item, { showOnHomepage: !item.showOnHomepage })
                            }
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0B2D5C] text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            {item.showOnHomepage ? 'Hide Home' : 'Show Home'}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleArchive(item)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          Archive
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRestore(item)}
                        className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#07834B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(item)}
                      className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Testimonial Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6">
            {/* Modal Header */}
            <div className="bg-[#0B2D5C] px-6 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  {editingItem ? 'Edit Client Testimonial' : 'Add New Client Testimonial'}
                </h3>
                <p className="text-[11px] text-white/75">
                  Verified Hospitality &amp; Industrial Clients &mdash; Saved directly to the live
                  website database
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditorSafely}
                aria-label="Close testimonial editor"
                className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                  <span className="font-medium">{formError}</span>
                </div>
              )}

              {showPreview ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0B2D5C]">
                      Live Public Website Card Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPreview(false)}
                      className="text-[#07834B] font-bold hover:underline cursor-pointer"
                    >
                      Back to Editor Form
                    </button>
                  </div>
                  <div className="p-6 bg-slate-100 rounded-2xl border border-slate-200">
                    <div className="max-w-md mx-auto">
                      <TestimonialCard item={previewTestimonial} />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Basic Client & Company Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Client / Contact Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formState.clientName}
                        onChange={(e) =>
                          setFormState({ ...formState, clientName: e.target.value })
                        }
                        placeholder="e.g. Vikramaditya Singhania"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Designation / Role (Optional)
                      </label>
                      <input
                        type="text"
                        value={formState.designation}
                        onChange={(e) =>
                          setFormState({ ...formState, designation: e.target.value })
                        }
                        placeholder="e.g. Executive Chef & Partner"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Company / Organization Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formState.companyName}
                        onChange={(e) =>
                          setFormState({ ...formState, companyName: e.target.value })
                        }
                        placeholder="e.g. Royal Grand Banquet & Convention"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Industry / Business Category *
                      </label>
                      <select
                        value={
                          TESTIMONIAL_INDUSTRY_CATEGORIES.includes(formState.industryCategory as any)
                            ? formState.industryCategory
                            : '__custom__'
                        }
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') {
                            setFormState({ ...formState, industryCategory: e.target.value });
                          }
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden"
                      >
                        {TESTIMONIAL_INDUSTRY_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        {!TESTIMONIAL_INDUSTRY_CATEGORIES.includes(
                          formState.industryCategory as any
                        ) && (
                          <option value="__custom__">{formState.industryCategory}</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Client Location (City / State) *
                      </label>
                      <input
                        type="text"
                        required
                        value={formState.location}
                        onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                        placeholder="e.g. Patna, Bihar"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Review Date
                        </label>
                        <input
                          type="date"
                          value={
                            /^\d{4}-\d{2}-\d{2}$/.test(formState.reviewDate)
                              ? formState.reviewDate
                              : ''
                          }
                          onChange={(e) =>
                            setFormState({ ...formState, reviewDate: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Display Order
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={formState.displayOrder}
                          onChange={(e) =>
                            setFormState({
                              ...formState,
                              displayOrder: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Review Text */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        Client Review / Testimonial Text *
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {formState.reviewText.length} / 1500
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      required
                      maxLength={1500}
                      value={formState.reviewText}
                      onChange={(e) =>
                        setFormState({ ...formState, reviewText: e.target.value })
                      }
                      placeholder="Enter authentic client feedback about KitchKraft equipment, installation, or service..."
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0B2D5C] focus:outline-hidden leading-relaxed"
                    />
                  </div>

                  {/* Rating Selector */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <div>
                      <div className="font-semibold text-slate-800">Star Rating (1–5) *</div>
                      <div className="text-[11px] text-slate-500">
                        Select the client&apos;s verified rating score.
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFormState({ ...formState, rating: star })}
                          aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                          className="p-1 cursor-pointer hover:scale-110 transition-transform"
                        >
                          <Star
                            className={`w-6 h-6 ${
                              star <= formState.rating
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 font-bold text-[#0B2D5C] text-sm">
                        {formState.rating} / 5
                      </span>
                    </div>
                  </div>

                  {/* Optional Media: Client Photo & Company Logo */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Client Photo */}
                    <div className="p-3.5 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">
                          Client Photo (Optional)
                        </span>
                        <input
                          ref={photoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) =>
                            handleImageUpload('photo', e.target.files?.[0] || null)
                          }
                        />
                        <button
                          type="button"
                          disabled={uploadingField === 'photo'}
                          onClick={() => photoInputRef.current?.click()}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          {uploadingField === 'photo' ? 'Uploading...' : 'Upload Photo'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={formState.clientPhotoUrl}
                        onChange={(e) =>
                          setFormState({ ...formState, clientPhotoUrl: e.target.value })
                        }
                        placeholder="Or paste https:// image URL"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-[11px]"
                      />
                      {formState.clientPhotoUrl && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <img
                            src={formState.clientPhotoUrl}
                            alt="Client preview"
                            className="w-10 h-10 rounded-full object-cover border border-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => setFormState({ ...formState, clientPhotoUrl: '' })}
                            className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Remove Photo
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Company Logo */}
                    <div className="p-3.5 border border-slate-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">
                          Company Logo (Optional)
                        </span>
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) =>
                            handleImageUpload('logo', e.target.files?.[0] || null)
                          }
                        />
                        <button
                          type="button"
                          disabled={uploadingField === 'logo'}
                          onClick={() => logoInputRef.current?.click()}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          {uploadingField === 'logo' ? 'Uploading...' : 'Upload Logo'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={formState.companyLogoUrl}
                        onChange={(e) =>
                          setFormState({ ...formState, companyLogoUrl: e.target.value })
                        }
                        placeholder="Or paste https:// logo URL"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-[11px]"
                      />
                      {formState.companyLogoUrl && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <img
                            src={formState.companyLogoUrl}
                            alt="Company logo preview"
                            className="w-10 h-10 rounded-lg object-contain border border-slate-200 bg-slate-50 p-1"
                          />
                          <button
                            type="button"
                            onClick={() => setFormState({ ...formState, companyLogoUrl: '' })}
                            className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Remove Logo
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status, Homepage Visibility & Explicit Verified Badge */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Publication Status
                      </label>
                      <select
                        value={formState.status}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            status: e.target.value as TestimonialStatus,
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        <option value="Draft">Draft (Hidden)</option>
                        <option value="Published">Published (Live)</option>
                        <option value="Unpublished">Unpublished (Hidden)</option>
                        <option value="Archived">Archived</option>
                      </select>
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={formState.showOnHomepage}
                        onChange={(e) =>
                          setFormState({ ...formState, showOnHomepage: e.target.checked })
                        }
                        className="mt-1 w-4 h-4 accent-[#0B2D5C]"
                      />
                      <div>
                        <div className="font-semibold text-slate-800">Show on Homepage</div>
                        <div className="text-[11px] text-slate-500">
                          Include in homepage carousel when published.
                        </div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={formState.verified}
                        onChange={(e) =>
                          setFormState({ ...formState, verified: e.target.checked })
                        }
                        className="mt-1 w-4 h-4 accent-[#07834B]"
                      />
                      <div>
                        <div className="font-semibold text-[#07834B] flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Client Badge
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Only check after confirming genuine client record.
                        </div>
                      </div>
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer Buttons */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview((prev) => !prev)}
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-[#0B2D5C] font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showPreview ? 'Edit Form' : 'Preview'}
                </button>
                <button
                  type="button"
                  onClick={closeEditorSafely}
                  className="px-3.5 py-2 border border-slate-300 hover:bg-white text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => handleSaveForm('Draft')}
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:border-slate-500 text-slate-800 font-semibold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => handleSaveForm()}
                  className="px-4 py-2 bg-[#0B2D5C] hover:bg-[#092347] text-white font-bold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingForm
                    ? 'Saving...'
                    : editingItem
                    ? 'Save Changes'
                    : 'Save Testimonial'}
                </button>
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => handleSaveForm('Published', true)}
                  className="px-4 py-2 bg-[#07834B] hover:bg-[#05683B] text-white font-bold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publish
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-950">
                  Permanently Delete Testimonial?
                </h3>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  Are you sure you want to permanently remove the testimonial from{' '}
                  <strong>{deleteTarget.clientName}</strong> ({deleteTarget.companyName})? This
                  removes it from the database and public website immediately. You can also use{' '}
                  <strong>Archive</strong> to hide it safely without losing the record.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold rounded-xl cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Guard Dialog */}
      <UnsavedChangesDialog
        isOpen={showUnsavedDialog}
        onContinueEditing={cancelLeave}
        onDiscard={confirmLeave}
      />
    </div>
  );
};
