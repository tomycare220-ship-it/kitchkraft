import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Save,
  UploadCloud,
  Eye,
  Plus,
  Trash2,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Search,
  Share2,
  Sparkles,
  X,
  Loader2,
} from 'lucide-react';
import { WebsiteCmsBanner, WebsiteCmsSectionContent, WebsiteCmsState } from '../../types';
import { api } from '../../utils/api';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface WebsiteCmsAdminProps {
  onCmsPublished?: (published: WebsiteCmsSectionContent) => void;
  onOpenSettingsTab?: () => void;
  onOpenAboutCmsTab?: () => void;
}

export const WebsiteCmsAdmin: React.FC<WebsiteCmsAdminProps> = ({
  onCmsPublished,
  onOpenSettingsTab,
  onOpenAboutCmsTab,
}) => {
  const [cmsState, setCmsState] = useState<WebsiteCmsState | null>(null);
  const [draft, setDraft] = useState<WebsiteCmsSectionContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCms = async () => {
    setLoading(true);
    try {
      const state = await api.getAdminWebsiteCms();
      setCmsState(state);
      setDraft(state.draft);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load Website CMS.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCms();
  }, []);

  const isDirty = useMemo(
    () => Boolean(draft && cmsState?.draft && JSON.stringify(draft) !== JSON.stringify(cmsState.draft)),
    [draft, cmsState]
  );

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!draft || saving) return false;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.saveWebsiteCmsDraft(draft);
      setCmsState(updated);
      setDraft(updated.draft);
      setFeedback({ type: 'success', text: 'Saved Successfully — Draft saved. Preview or click Publish Live to push to storefront.' });
      return true;
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save draft.' });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const unsaved = useUnsavedChanges(isDirty, handleSaveDraft);

  const handlePublish = async () => {
    if (!draft) return;
    setPublishing(true);
    setFeedback(null);
    try {
      await api.saveWebsiteCmsDraft(draft);
      const publishedState = await api.publishWebsiteCms();
      setCmsState(publishedState);
      setDraft(publishedState.draft);
      onCmsPublished?.(publishedState.published);
      setFeedback({
        type: 'success',
        text: 'Published! Live homepage, announcement bar, SEO metadata, and footer are now updated.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to publish website content.' });
    } finally {
      setPublishing(false);
    }
  };

  const handleImageFileUpload = (
    file: File | undefined,
    onLoaded: (dataUrl: string) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', text: 'Please select a valid image file (PNG, JPG, WebP).' });
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Image must be under 4 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const addBanner = () => {
    if (!draft) return;
    const newBanner: WebsiteCmsBanner = {
      id: `bnr-${Date.now()}`,
      title: 'Turnkey Commercial Kitchen Projects',
      subtitle: 'Custom SS 304 fabrication, layout engineering & PAN-India installation.',
      ctaText: 'Explore Equipment',
      ctaTarget: 'catalog',
      imageUrl: '',
      enabled: true,
    };
    setDraft({ ...draft, banners: [...(draft.banners || []), newBanner] });
  };

  const addCustomSection = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      customSections: [
        ...(draft.customSections || []),
        {
          id: `sec-${Date.now()}`,
          title: 'Factory Direct Quality Assurance',
          body: 'Every machine undergoes 48-hour thermal, electrical, and food-grade SS 304 inspection prior to dispatch from our Vaishali plant.',
          imageUrl: '',
          enabled: true,
        },
      ],
    });
  };

  if (loading || !draft) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
        Loading Website Content Management System...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
            <Globe className="w-5 h-5 text-blue-700" />
            Website Content Management (CMS)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Edit homepage hero, banners, announcements, custom sections, social links, footer &amp; SEO. Changes reflect live upon Publish.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-slate-500">
            <span>
              Status:{' '}
              <strong className={cmsState?.hasUnpublishedChanges ? 'text-amber-700' : 'text-emerald-700'}>
                {cmsState?.hasUnpublishedChanges ? 'Unpublished Draft Changes' : 'Synced with Live Website'}
              </strong>
            </span>
            {cmsState?.lastPublishedAt && (
              <span>Last Published: {new Date(cmsState.lastPublishedAt).toLocaleString('en-IN')}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              Unsaved Edits
            </span>
          )}
          {onOpenAboutCmsTab && (
            <button
              type="button"
              onClick={() => unsaved.requestLeave(onOpenAboutCmsTab)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
            >
              About Us &amp; Vision CMS
            </button>
          )}
          {onOpenSettingsTab && (
            <button
              type="button"
              onClick={() => unsaved.requestLeave(onOpenSettingsTab)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
            >
              Logo, Contact &amp; Bank Settings
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>
          <button
            type="button"
            disabled={saving || publishing}
            onClick={handleSaveDraft}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={publishing || saving}
            onClick={handlePublish}
            className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
            {publishing ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Top Announcement Bar & Homepage Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
          <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700" />
            Announcement Bar &amp; Hero Headlines
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={draft.announcementEnabled}
                onChange={(e) => setDraft({ ...draft, announcementEnabled: e.target.checked })}
              />
              Show Live Top Announcement Strip on Storefront
            </label>
            <input
              type="text"
              value={draft.announcementText}
              onChange={(e) => setDraft({ ...draft, announcementText: e.target.value })}
              placeholder="e.g. Direct Factory Supply PAN-India | ISO 9001:2015 Certified"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hero Eyebrow Badge</label>
            <input
              type="text"
              value={draft.heroBadge}
              onChange={(e) => setDraft({ ...draft, heroBadge: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hero Main Headline (H1)</label>
            <input
              type="text"
              value={draft.heroHeadline}
              onChange={(e) => setDraft({ ...draft, heroHeadline: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hero Subheadline</label>
            <textarea
              rows={3}
              value={draft.heroSubheadline}
              onChange={(e) => setDraft({ ...draft, heroSubheadline: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary CTA Label</label>
              <input
                type="text"
                value={draft.heroPrimaryCta}
                onChange={(e) => setDraft({ ...draft, heroPrimaryCta: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Secondary CTA Label</label>
              <input
                type="text"
                value={draft.heroSecondaryCta}
                onChange={(e) => setDraft({ ...draft, heroSecondaryCta: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Hero Image Upload, Focal Crop & Section Headings */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
          <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-blue-700" />
            Hero Visual Asset, Focal Framing &amp; Section Headings
          </div>

          <div className="space-y-2.5">
            <label className="block font-semibold text-slate-700">Hero Image URL or Direct Upload</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.heroImageUrl || ''}
                onChange={(e) => setDraft({ ...draft, heroImageUrl: e.target.value })}
                placeholder="Paste image URL or upload file..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
              />
              <label className="px-3 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer hover:bg-slate-800 shrink-0">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleImageFileUpload(e.target.files?.[0], (url) => setDraft({ ...draft, heroImageUrl: url }))
                  }
                />
              </label>
              {draft.heroImageUrl && (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, heroImageUrl: '' })}
                  className="px-2.5 py-2 bg-red-50 text-red-700 rounded-lg hover:bg-red-100"
                  title="Remove custom hero image"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {draft.heroImageUrl && (
              <div className="space-y-2">
                <div className="h-36 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={draft.heroImageUrl}
                    alt="Hero preview"
                    className="w-full h-full object-cover"
                    style={{ objectPosition: draft.heroImageCropPosition || 'center center' }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Focal Crop Position:</span>
                  <select
                    value={draft.heroImageCropPosition || 'center center'}
                    onChange={(e) => setDraft({ ...draft, heroImageCropPosition: e.target.value })}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="center center">Center</option>
                    <option value="center top">Top Focus</option>
                    <option value="center bottom">Bottom Focus</option>
                    <option value="left center">Left Focus</option>
                    <option value="right center">Right Focus</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Categories Section Title</label>
              <input
                type="text"
                value={draft.categoriesHeading}
                onChange={(e) => setDraft({ ...draft, categoriesHeading: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Featured Section Title</label>
              <input
                type="text"
                value={draft.featuredHeading}
                onChange={(e) => setDraft({ ...draft, featuredHeading: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Footer Brand Summary Copy</label>
              <textarea
                rows={2}
                value={draft.footerAboutText}
                onChange={(e) => setDraft({ ...draft, footerAboutText: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Promotional Banners & Custom Homepage Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-900 text-sm">Homepage Promotional Banners</div>
            <button
              type="button"
              onClick={addBanner}
              className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Banner
            </button>
          </div>
          {(draft.banners || []).length === 0 ? (
            <div className="py-6 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No promotional banners configured yet. Click &ldquo;Add Banner&rdquo; to publish one to the homepage.
            </div>
          ) : (
            <div className="space-y-3">
              {draft.banners.map((bnr, idx) => (
                <div key={bnr.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={bnr.enabled}
                        onChange={(e) => {
                          const next = [...draft.banners];
                          next[idx] = { ...bnr, enabled: e.target.checked };
                          setDraft({ ...draft, banners: next });
                        }}
                      />
                      Active Banner #{idx + 1}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, banners: draft.banners.filter((b) => b.id !== bnr.id) })
                      }
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={bnr.title}
                    onChange={(e) => {
                      const next = [...draft.banners];
                      next[idx] = { ...bnr, title: e.target.value };
                      setDraft({ ...draft, banners: next });
                    }}
                    placeholder="Banner Headline"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
                  />
                  <input
                    type="text"
                    value={bnr.subtitle}
                    onChange={(e) => {
                      const next = [...draft.banners];
                      next[idx] = { ...bnr, subtitle: e.target.value };
                      setDraft({ ...draft, banners: next });
                    }}
                    placeholder="Banner Subtitle"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={bnr.ctaText}
                      onChange={(e) => {
                        const next = [...draft.banners];
                        next[idx] = { ...bnr, ctaText: e.target.value };
                        setDraft({ ...draft, banners: next });
                      }}
                      placeholder="CTA Button Label"
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                    <label className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-center cursor-pointer hover:bg-slate-100 font-semibold">
                      {bnr.imageUrl ? 'Replace Banner Photo' : 'Upload Banner Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleImageFileUpload(e.target.files?.[0], (url) => {
                            const next = [...draft.banners];
                            next[idx] = { ...bnr, imageUrl: url };
                            setDraft({ ...draft, banners: next });
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Custom Sections */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-slate-900 text-sm">Custom Website Content Blocks</div>
            <button
              type="button"
              onClick={addCustomSection}
              className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Section
            </button>
          </div>
          {(draft.customSections || []).length === 0 ? (
            <div className="py-6 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
              Add custom company announcements, certification blocks, or exhibition updates for the homepage.
            </div>
          ) : (
            <div className="space-y-3">
              {draft.customSections.map((sec, idx) => (
                <div key={sec.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={sec.enabled}
                        onChange={(e) => {
                          const next = [...draft.customSections];
                          next[idx] = { ...sec, enabled: e.target.checked };
                          setDraft({ ...draft, customSections: next });
                        }}
                      />
                      Visible Block #{idx + 1}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          customSections: draft.customSections.filter((s) => s.id !== sec.id),
                        })
                      }
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => {
                      const next = [...draft.customSections];
                      next[idx] = { ...sec, title: e.target.value };
                      setDraft({ ...draft, customSections: next });
                    }}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
                  />
                  <textarea
                    rows={2}
                    value={sec.body}
                    onChange={(e) => {
                      const next = [...draft.customSections];
                      next[idx] = { ...sec, body: e.target.value };
                      setDraft({ ...draft, customSections: next });
                    }}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. SEO & Social Media Links */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-700" />
            SEO Title, Meta Description &amp; Keywords
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">SEO Page Title (&lt;title&gt;)</label>
            <input
              type="text"
              value={draft.seoTitle}
              onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Meta Description</label>
            <textarea
              rows={2}
              value={draft.seoMetaDescription}
              onChange={(e) => setDraft({ ...draft, seoMetaDescription: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">SEO Keywords</label>
            <input
              type="text"
              value={draft.seoKeywords}
              onChange={(e) => setDraft({ ...draft, seoKeywords: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-700" />
            Social Media &amp; Official Channels
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['facebook', 'instagram', 'youtube', 'linkedin', 'whatsapp'] as const).map((key) => (
              <div key={key}>
                <label className="block font-semibold text-slate-700 mb-1 capitalize">{key} URL / Link</label>
                <input
                  type="text"
                  value={draft.socialLinks?.[key] || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      socialLinks: { ...(draft.socialLinks || {}), [key]: e.target.value },
                    })
                  }
                  placeholder={`https://${key}.com/...`}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-3.5 bg-slate-950 text-white flex items-center justify-between">
              <span className="text-xs font-bold">Live Draft Preview — Homepage &amp; Announcement Bar</span>
              <button type="button" onClick={() => setShowPreview(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {draft.announcementEnabled && draft.announcementText && (
                <div className="bg-blue-900 text-white text-xs text-center py-2 px-4 rounded-lg font-medium">
                  {draft.announcementText}
                </div>
              )}
              <div className="bg-slate-950 text-white rounded-2xl p-6 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-widest text-sky-400">
                  {draft.heroBadge}
                </div>
                <h1 className="text-2xl font-black tracking-tight">{draft.heroHeadline}</h1>
                <p className="text-xs text-slate-300 leading-relaxed">{draft.heroSubheadline}</p>
                <div className="flex gap-2 pt-2">
                  <span className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg">
                    {draft.heroPrimaryCta}
                  </span>
                  <span className="px-4 py-2 bg-white/10 text-white text-xs font-bold rounded-lg">
                    {draft.heroSecondaryCta}
                  </span>
                </div>
              </div>
              <div className="text-xs text-slate-500 border-t border-slate-200 pt-3">
                <strong>SEO Title:</strong> {draft.seoTitle}
                <br />
                <strong>Meta Description:</strong> {draft.seoMetaDescription}
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close Preview
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPreview(false);
                  handlePublish();
                }}
                className="px-4 py-2 bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Publish Now
              </button>
            </div>
          </div>
        </div>
      )}

      <UnsavedChangesDialog
        isOpen={unsaved.promptOpen}
        saving={unsaved.savingBeforeLeave}
        onSaveAndLeave={unsaved.confirmSaveAndLeave}
        onDiscard={unsaved.confirmDiscard}
        onContinueEditing={unsaved.cancelLeave}
      />
    </div>
  );
};
