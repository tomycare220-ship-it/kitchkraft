import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  GripVertical,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  FooterBottomBarItem,
  FooterLinkItem,
  FooterSectionConfig,
  FooterSectionKey,
  FooterSettings,
  PublishedWebsiteBundle,
  WebsiteGlobalSettings,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import { buildDefaultFooterSettings, sanitizeFooterSettings } from '../../utils/websitePages';

interface FooterManagementPanelProps {
  settings: WebsiteSettings;
  currentUser?: { name?: string };
  onSettingsUpdated?: (settings: WebsiteSettings) => void;
  onWebsiteBundlePublished?: (bundle: PublishedWebsiteBundle) => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

const SECTION_LABELS: Record<FooterSectionKey, string> = {
  brand: 'Brand / About / Social Media column',
  quickLinks: 'Quick Links column',
  products: 'Our Products column',
  contact: 'Contact Information column',
  banking: 'Authorized Banking & Locations',
  serviceAreas: 'City-wise Service Areas',
  policies: 'Policy Links (Bottom Bar)',
  bottom: 'Bottom-most Single-Line Footer Strip',
};

const ACTION_KEY_OPTIONS = [
  { value: 'staffLogin', label: 'Staff Site Login button' },
  { value: 'adminLogin', label: 'Admin Login button' },
  { value: 'replayWelcome', label: 'Replay Welcome button' },
  { value: 'announcement', label: 'Show Announcement button' },
];

const ICON_OPTIONS = [
  { value: '', label: 'No icon' },
  { value: 'shield', label: 'Shield' },
  { value: 'lock', label: 'Lock' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'map', label: 'Map Pin' },
  { value: 'phone', label: 'Phone' },
  { value: 'mail', label: 'Mail' },
  { value: 'globe', label: 'Globe' },
  { value: 'clock', label: 'Clock' },
];

function reindex<T extends { order: number }>(items: T[]): T[] {
  return items.map((it, idx) => ({ ...it, order: idx }));
}

export const FooterManagementPanel: React.FC<FooterManagementPanelProps> = ({
  settings,
  currentUser,
  onWebsiteBundlePublished,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<FooterSettings | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [dragIdx, setDragIdx] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminFooterSettings();
      const loaded = sanitizeFooterSettings(res.footerSettings, buildDefaultFooterSettings(settings));
      setDraft(loaded);
      setSavedSnapshot(JSON.stringify(loaded));
    } catch (err: any) {
      setError(err?.message || 'Could not load footer settings.');
      const fallback = buildDefaultFooterSettings(settings);
      setDraft(fallback);
      setSavedSnapshot(JSON.stringify(fallback));
    } finally {
      setLoading(false);
    }
  }, [settings]);

  useEffect(() => {
    void load();
  }, [load]);

  const isDirty = useMemo(
    () => Boolean(draft && JSON.stringify(draft) !== savedSnapshot),
    [draft, savedSnapshot]
  );

  const patch = (updates: Partial<FooterSettings>) => {
    setDraft((prev) => (prev ? { ...prev, ...updates } : prev));
    setNotice(null);
  };

  const persist = async (publish: boolean) => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.saveFooterSettings(draft, publish);
      const saved = sanitizeFooterSettings(res.footerSettings, draft);
      setDraft(saved);
      setSavedSnapshot(JSON.stringify(saved));
      if (res.publishedBundle) {
        onWebsiteBundlePublished?.(res.publishedBundle);
      }
      const msg = publish
        ? 'Footer changes PUBLISHED — live on every website page immediately.'
        : 'Footer draft saved to database (not yet shown on live website).';
      setNotice(msg);
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save footer settings.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  // ---------- List mutations ----------

  const updateBottomItem = (id: string, updates: Partial<FooterBottomBarItem>) => {
    if (!draft) return;
    patch({
      bottomBarItems: draft.bottomBarItems.map((it) =>
        it.id === id ? { ...it, ...updates } : it
      ),
    });
  };

  const addBottomItem = () => {
    if (!draft) return;
    const newItem: FooterBottomBarItem = {
      id: `bb-${Date.now()}`,
      kind: 'link',
      label: 'New Footer Item',
      href: 'contact',
      visible: true,
      order: draft.bottomBarItems.length,
    };
    patch({ bottomBarItems: reindex([...draft.bottomBarItems, newItem]) });
  };

  const removeBottomItem = (id: string) => {
    if (!draft) return;
    patch({
      bottomBarItems: reindex(draft.bottomBarItems.filter((it) => it.id !== id)),
    });
  };

  const moveBottomItem = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const next = idx + dir;
    if (next < 0 || next >= draft.bottomBarItems.length) return;
    const copy = [...draft.bottomBarItems];
    const [moved] = copy.splice(idx, 1);
    copy.splice(next, 0, moved);
    patch({ bottomBarItems: reindex(copy) });
  };

  const onDragDropBottom = (targetId: string) => {
    if (!draft || !dragIdx || dragIdx === targetId) return;
    const items = [...draft.bottomBarItems];
    const fromIdx = items.findIndex((it) => it.id === dragIdx);
    const toIdx = items.findIndex((it) => it.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, moved);
    patch({ bottomBarItems: reindex(items) });
    setDragIdx(null);
  };

  const updateLink = (listKey: 'quickLinks' | 'productLinks', id: string, updates: Partial<FooterLinkItem>) => {
    if (!draft) return;
    patch({
      [listKey]: draft[listKey].map((l) => (l.id === id ? { ...l, ...updates } : l)),
    } as any);
  };

  const addLink = (listKey: 'quickLinks' | 'productLinks') => {
    if (!draft) return;
    const newLink: FooterLinkItem = {
      id: `${listKey}-${Date.now()}`,
      label: listKey === 'quickLinks' ? 'New Quick Link' : 'New Product Link',
      href: 'contact',
      visible: true,
      order: draft[listKey].length,
    };
    patch({ [listKey]: reindex([...draft[listKey], newLink]) } as any);
  };

  const removeLink = (listKey: 'quickLinks' | 'productLinks', id: string) => {
    if (!draft) return;
    patch({ [listKey]: reindex(draft[listKey].filter((l) => l.id !== id)) } as any);
  };

  const moveLink = (listKey: 'quickLinks' | 'productLinks', idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const list = draft[listKey];
    const next = idx + dir;
    if (next < 0 || next >= list.length) return;
    const copy = [...list];
    const [moved] = copy.splice(idx, 1);
    copy.splice(next, 0, moved);
    patch({ [listKey]: reindex(copy) } as any);
  };

  const updateSocial = (id: string, updates: Partial<FooterSettings['socialLinks'][number]>) => {
    if (!draft) return;
    patch({
      socialLinks: draft.socialLinks.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    });
  };

  const addSocial = () => {
    if (!draft) return;
    patch({
      socialLinks: reindex([
        ...draft.socialLinks,
        {
          id: `soc-${Date.now()}`,
          label: 'New Social Link',
          url: '',
          icon: 'link',
          visible: true,
          order: draft.socialLinks.length,
        },
      ]),
    });
  };

  const removeSocial = (id: string) => {
    if (!draft) return;
    patch({ socialLinks: reindex(draft.socialLinks.filter((s) => s.id !== id)) });
  };

  const updatePolicy = (id: string, updates: Partial<FooterSettings['policies'][number]>) => {
    if (!draft) return;
    patch({ policies: draft.policies.map((p) => (p.id === id ? { ...p, ...updates } : p)) });
  };

  const addPolicy = () => {
    if (!draft) return;
    patch({
      policies: reindex([
        ...draft.policies,
        {
          id: `pol-${Date.now()}`,
          label: 'New Policy',
          view: `policy-${Date.now()}`,
          visible: true,
          order: draft.policies.length,
          content: '',
        },
      ]),
    });
  };

  const removePolicy = (id: string) => {
    if (!draft) return;
    patch({ policies: reindex(draft.policies.filter((p) => p.id !== id)) });
  };

  const toggleSection = (key: FooterSectionKey) => {
    if (!draft) return;
    patch({
      sections: draft.sections.map((s) => (s.key === key ? { ...s, enabled: !s.enabled } : s)),
    });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const next = idx + dir;
    if (next < 0 || next >= draft.sections.length) return;
    const copy = [...draft.sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(next, 0, moved);
    patch({ sections: copy.map((s, i) => ({ ...s, order: i })) as FooterSectionConfig[] });
  };

  const resetToDefault = () => {
    if (!draft) return;
    if (!window.confirm('Reset all footer content to the system default? Your unsaved edits will be replaced.')) return;
    const fallback = buildDefaultFooterSettings(settings);
    setDraft(fallback);
    setNotice('Default footer template loaded into the editor. Click Publish to apply.');
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 flex items-center justify-center gap-3 text-sm text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-[#0F294D]" />
        <span>Loading Footer Management…</span>
      </div>
    );
  }

  if (!draft) return null;

  const companyLabel = draft.companyName || settings.companyName;
  const resolvedYear = draft.copyrightYear === 'auto' ? new Date().getFullYear() : draft.copyrightYear;
  const previewText = (txt: string) =>
    String(txt || '')
      .replace(/\{year\}/g, String(resolvedYear))
      .replace(/\{company\}/g, companyLabel.replace(/\.+$/, ''));

  return (
    <div className="space-y-5 text-xs">
      {/* Header / action bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#0F294D]" />
            <span>Footer Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage every footer section, link, policy, social icon, GST/contact detail, colour and the bottom-most
            single-line strip. Changes update the live website immediately on Publish.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded border bg-emerald-50 text-emerald-800 border-emerald-200 font-bold">
              DB Persisted
            </span>
            {draft.publishedAt && (
              <span className="text-slate-500 font-mono">
                Last published: {new Date(draft.publishedAt).toLocaleString('en-IN')} by {draft.publishedBy || '—'}
              </span>
            )}
            {isDirty && (
              <span className="px-2 py-0.5 rounded border bg-orange-50 text-orange-800 border-orange-200 font-bold">
                Unsaved edits
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showPreview ? 'Hide Live Preview' : 'Live Preview'}</span>
          </button>
          <button
            type="button"
            onClick={resetToDefault}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void persist(false)}
            className="px-3.5 py-2 rounded-xl border border-[#0F294D] bg-white hover:bg-slate-50 text-[#0F294D] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void persist(true)}
            className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Publish</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live Preview */}
      {showPreview && (
        <div className="bg-[#0a1424] text-slate-400 rounded-2xl p-5 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Live Preview (not yet applied to website until Publish)</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5" style={{ color: draft.textColor, fontSize: `${draft.fontSizePx}px` }}>
            <div className="space-y-2">
              <div className="font-black text-white text-xs uppercase tracking-wider">{companyLabel}</div>
              <p className="text-xs leading-relaxed" style={{ color: draft.textColor }}>
                {draft.aboutText || 'About text…'}
              </p>
              <div className="flex items-center gap-2 pt-1">
                {draft.socialLinks.filter((s) => s.visible).map((s) => (
                  <span key={s.id} className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 text-[10px]">
                    {s.label.slice(0, 2)}
                  </span>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-white text-xs uppercase tracking-wider">Quick Links</div>
              {draft.quickLinks.filter((l) => l.visible).map((l) => (
                <div key={l.id} className="text-xs" style={{ color: draft.textColor }}>› {l.label}</div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-white text-xs uppercase tracking-wider">Our Products</div>
              {draft.productLinks.filter((l) => l.visible).map((l) => (
                <div key={l.id} className="text-xs" style={{ color: draft.textColor }}>› {l.label}</div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-white text-xs uppercase tracking-wider">Contact Information</div>
              {draft.contact.showAddress && <div className="text-xs">{draft.contact.address}</div>}
              {draft.contact.showPhone && <div className="text-xs font-mono text-white">{draft.contact.phone} {draft.contact.altPhone ? `| ${draft.contact.altPhone}` : ''}</div>}
              {draft.contact.showEmail && <div className="text-xs">{draft.contact.email}</div>}
              {draft.contact.showHours && <div className="text-xs">{draft.contact.businessHours}</div>}
              {(draft.contact.showGstin || draft.contact.showPan) && (
                <div className="text-[11px] font-mono">
                  {draft.contact.showGstin && <>GSTIN: {draft.contact.gstin} </>}
                  {draft.contact.showPan && <>PAN: {draft.contact.panNumber}</>}
                </div>
              )}
            </div>
          </div>
          <div
            className="border-t border-slate-800 pt-3"
            style={{ backgroundColor: draft.bottomBackgroundColor }}
          >
            <div className="flex items-center gap-3 overflow-x-auto whitespace-nowrap py-2 px-2" style={{ fontSize: `${draft.bottomFontSizePx}px`, color: draft.bottomTextColor }}>
              {draft.bottomBarItems.filter((it) => it.visible).map((it, idx) => (
                <React.Fragment key={it.id}>
                  {idx > 0 && <span className="opacity-50">{draft.bottomSeparator}</span>}
                  <span className="shrink-0">{previewText(it.label)}</span>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Company / Copyright */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2">Company &amp; Copyright</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
            <input
              type="text"
              value={draft.companyName}
              onChange={(e) => patch({ companyName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Copyright Year</label>
            <select
              value={draft.copyrightYear}
              onChange={(e) => patch({ copyrightYear: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            >
              <option value="auto">Automatic (Current Year)</option>
              <option value="2025">2025</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Copyright Text</label>
            <input
              type="text"
              value={draft.copyrightText}
              onChange={(e) => patch({ copyrightText: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <p className="text-[11px] text-slate-500 mt-1">Use {'{year}'} and {'{company}'} placeholders.</p>
          </div>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Footer About Text</label>
          <textarea
            rows={3}
            value={draft.aboutText}
            onChange={(e) => patch({ aboutText: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Appearance */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2">Appearance &amp; Styling</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { label: 'Background Color', key: 'backgroundColor' as const },
            { label: 'Text Color', key: 'textColor' as const },
            { label: 'Accent Color', key: 'accentColor' as const },
            { label: 'Border Color', key: 'borderColor' as const },
          ].map((f) => (
            <div key={f.key}>
              <label className="block font-semibold text-slate-700 mb-1">{f.label}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft[f.key]}
                  onChange={(e) => patch({ [f.key]: e.target.value } as any)}
                  className="w-9 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={draft[f.key]}
                  onChange={(e) => patch({ [f.key]: e.target.value } as any)}
                  className="w-full px-2 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Font Size (px)</label>
            <input
              type="number"
              min={9}
              max={18}
              value={draft.fontSizePx}
              onChange={(e) => patch({ fontSizePx: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Font Weight</label>
            <select
              value={draft.fontWeight}
              onChange={(e) => patch({ fontWeight: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            >
              {[300, 400, 500, 600, 700].map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Section Spacing (px)</label>
            <input
              type="number"
              min={8}
              max={64}
              value={draft.sectionSpacingPx}
              onChange={(e) => patch({ sectionSpacingPx: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Alignment</label>
            <select
              value={draft.alignment}
              onChange={(e) => patch({ alignment: e.target.value as FooterSettings['alignment'] })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="between">Space Between</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Bottom Strip Background</label>
            <input
              type="color"
              value={draft.bottomBackgroundColor}
              onChange={(e) => patch({ bottomBackgroundColor: e.target.value })}
              className="w-full h-9 rounded border border-slate-300 cursor-pointer"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Bottom Strip Text Color</label>
            <input
              type="color"
              value={draft.bottomTextColor}
              onChange={(e) => patch({ bottomTextColor: e.target.value })}
              className="w-full h-9 rounded border border-slate-300 cursor-pointer"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Bottom Font Size (px)</label>
            <input
              type="number"
              min={8}
              max={16}
              value={draft.bottomFontSizePx}
              onChange={(e) => patch({ bottomFontSizePx: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Separator</label>
            <input
              type="text"
              maxLength={3}
              value={draft.bottomSeparator}
              onChange={(e) => patch({ bottomSeparator: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-center font-mono"
            />
          </div>
        </div>
      </div>

      {/* Section visibility / order */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2">
          Section Visibility &amp; Order (drag or use arrows)
        </h3>
        <div className="space-y-2">
          {draft.sections.map((s, idx) => (
            <div
              key={s.key}
              className="flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50"
            >
              <span className="text-slate-400"><GripVertical className="w-4 h-4" /></span>
              <div className="flex-1 font-semibold text-slate-800">{SECTION_LABELS[s.key] || s.key}</div>
              <button
                type="button"
                onClick={() => moveSection(idx, -1)}
                disabled={idx === 0}
                className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                aria-label="Move up"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveSection(idx, 1)}
                disabled={idx === draft.sections.length - 1}
                className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                aria-label="Move down"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={() => toggleSection(s.key)}
                />
                <span className="font-bold text-[11px]">{s.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-6 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.bankingEnabled}
              onChange={(e) => patch({ bankingEnabled: e.target.checked })}
            />
            <span className="font-semibold">Authorized Banking block</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.serviceAreasEnabled}
              onChange={(e) => patch({ serviceAreasEnabled: e.target.checked })}
            />
            <span className="font-semibold">City-wise Service Areas block</span>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Service Areas Title</label>
            <input
              type="text"
              value={draft.serviceAreasTitle || ''}
              onChange={(e) => patch({ serviceAreasTitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Service Areas Description</label>
            <input
              type="text"
              value={draft.serviceAreasDescription || ''}
              onChange={(e) => patch({ serviceAreasDescription: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Contact block */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2">Contact Information, GST &amp; PAN</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Phone</label>
            <input type="text" value={draft.contact.phone || ''} onChange={(e) => patch({ contact: { ...draft.contact, phone: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Alternate Phone</label>
            <input type="text" value={draft.contact.altPhone || ''} onChange={(e) => patch({ contact: { ...draft.contact, altPhone: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Email</label>
            <input type="text" value={draft.contact.email || ''} onChange={(e) => patch({ contact: { ...draft.contact, email: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Website</label>
            <input type="text" value={draft.contact.website || ''} onChange={(e) => patch({ contact: { ...draft.contact, website: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Business Hours</label>
            <input type="text" value={draft.contact.businessHours || ''} onChange={(e) => patch({ contact: { ...draft.contact, businessHours: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
            <input type="text" value={draft.contact.gstin || ''} onChange={(e) => patch({ contact: { ...draft.contact, gstin: e.target.value.toUpperCase() } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">PAN Number</label>
            <input type="text" value={draft.contact.panNumber || ''} onChange={(e) => patch({ contact: { ...draft.contact, panNumber: e.target.value.toUpperCase() } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase" />
          </div>
          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Address</label>
            <textarea rows={2} value={draft.contact.address || ''} onChange={(e) => patch({ contact: { ...draft.contact, address: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100">
          {([
            ['enabled', 'Contact block enabled'],
            ['showAddress', 'Show Address'],
            ['showPhone', 'Show Phone'],
            ['showEmail', 'Show Email'],
            ['showWebsite', 'Show Website'],
            ['showHours', 'Show Business Hours'],
            ['showGstin', 'Show GSTIN'],
            ['showPan', 'Show PAN'],
          ] as const).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean((draft.contact as any)[key])}
                onChange={(e) => patch({ contact: { ...draft.contact, [key]: e.target.checked } })}
              />
              <span className="font-semibold text-[11px]">{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Bottom Bar Items */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-950">
            Bottom-most Single-Line Footer Items (drag to reorder)
          </h3>
          <button
            type="button"
            onClick={addBottomItem}
            className="px-3 py-1.5 rounded-lg bg-[#0F294D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New</span>
          </button>
        </div>
        {draft.bottomBarItems.length === 0 && (
          <p className="text-slate-500">No bottom items. Click “Add New” to create one.</p>
        )}
        <div className="space-y-2">
          {draft.bottomBarItems.map((it, idx) => (
            <div
              key={it.id}
              draggable
              onDragStart={() => setDragIdx(it.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDragDropBottom(it.id)}
              className={`grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border ${
                dragIdx === it.id ? 'border-[#0F294D] bg-blue-50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="md:col-span-1 flex items-center gap-1 text-slate-400 cursor-grab">
                <GripVertical className="w-4 h-4" />
                <span className="text-[10px] font-mono">{idx + 1}</span>
              </div>
              <select
                value={it.kind}
                onChange={(e) => updateBottomItem(it.id, { kind: e.target.value as FooterBottomBarItem['kind'] })}
                className="md:col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg"
              >
                <option value="text">Text</option>
                <option value="link">Link</option>
                <option value="action">Action Button</option>
              </select>
              <input
                type="text"
                value={it.label}
                onChange={(e) => updateBottomItem(it.id, { label: e.target.value })}
                placeholder="Label"
                className="md:col-span-3 px-2 py-1.5 border border-slate-300 rounded-lg"
              />
              {it.kind === 'link' && (
                <input
                  type="text"
                  value={it.href || ''}
                  onChange={(e) => updateBottomItem(it.id, { href: e.target.value })}
                  placeholder="View slug or https:// URL"
                  className="md:col-span-3 px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
                />
              )}
              {it.kind === 'action' && (
                <select
                  value={it.actionKey || ''}
                  onChange={(e) => updateBottomItem(it.id, { actionKey: e.target.value })}
                  className="md:col-span-3 px-2 py-1.5 border border-slate-300 rounded-lg"
                >
                  <option value="">Select action…</option>
                  {ACTION_KEY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              )}
              {it.kind === 'text' && (
                <div className="md:col-span-3 text-[11px] text-slate-500 truncate">
                  Preview: {previewText(it.label)}
                </div>
              )}
              <div className="md:col-span-1 flex items-center justify-center">
                <label className="inline-flex items-center gap-1 cursor-pointer" title="Show / Hide">
                  <input
                    type="checkbox"
                    checked={it.visible}
                    onChange={(e) => updateBottomItem(it.id, { visible: e.target.checked })}
                  />
                  <span className="text-[10px]">Show</span>
                </label>
              </div>
              <div className="md:col-span-2 flex items-center justify-end gap-1">
                <button type="button" onClick={() => moveBottomItem(idx, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer" aria-label="Move up">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => moveBottomItem(idx, 1)} disabled={idx === draft.bottomBarItems.length - 1} className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer" aria-label="Move down">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => removeBottomItem(it.id)} className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer" aria-label="Delete">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Links & Product Links */}
      {([
        ['quickLinks', 'Quick Links Column'],
        ['productLinks', 'Our Products Column'],
      ] as const).map(([listKey, title]) => (
        <div key={listKey} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-950">{title}</h3>
            <button
              type="button"
              onClick={() => addLink(listKey)}
              className="px-3 py-1.5 rounded-lg bg-[#0F294D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Link</span>
            </button>
          </div>
          <div className="space-y-2">
            {draft[listKey].map((l, idx) => (
              <div key={l.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                <span className="md:col-span-1 text-[10px] font-mono text-slate-400">{idx + 1}</span>
                <input type="text" value={l.label} onChange={(e) => updateLink(listKey, l.id, { label: e.target.value })} placeholder="Label" className="md:col-span-4 px-2 py-1.5 border border-slate-300 rounded-lg" />
                <input type="text" value={l.href} onChange={(e) => updateLink(listKey, l.id, { href: e.target.value })} placeholder="View slug or https:// URL" className="md:col-span-4 px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]" />
                <label className="md:col-span-1 inline-flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={l.visible} onChange={(e) => updateLink(listKey, l.id, { visible: e.target.checked })} />
                  <span className="text-[10px]">Show</span>
                </label>
                <div className="md:col-span-2 flex items-center justify-end gap-1">
                  <button type="button" onClick={() => moveLink(listKey, idx, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer" aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveLink(listKey, idx, 1)} disabled={idx === draft[listKey].length - 1} className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer" aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => removeLink(listKey, l.id)} className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer" aria-label="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Social Links */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-950">Social Media Links &amp; Icons</h3>
          <button type="button" onClick={addSocial} className="px-3 py-1.5 rounded-lg bg-[#0F294D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Social</span>
          </button>
        </div>
        <div className="space-y-2">
          {draft.socialLinks.map((s) => (
            <div key={s.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              <input type="text" value={s.label} onChange={(e) => updateSocial(s.id, { label: e.target.value })} placeholder="Label" className="md:col-span-3 px-2 py-1.5 border border-slate-300 rounded-lg" />
              <input type="text" value={s.url} onChange={(e) => updateSocial(s.id, { url: e.target.value })} placeholder="https://..." className="md:col-span-4 px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]" />
              <select value={s.icon} onChange={(e) => updateSocial(s.id, { icon: e.target.value })} className="md:col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg">
                {['instagram', 'facebook', 'youtube', 'linkedin', 'whatsapp', 'link'].map((ic) => (
                  <option key={ic} value={ic}>{ic}</option>
                ))}
              </select>
              <label className="md:col-span-1 inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={s.visible} onChange={(e) => updateSocial(s.id, { visible: e.target.checked })} />
                <span className="text-[10px]">Show</span>
              </label>
              <div className="md:col-span-2 flex items-center justify-end">
                <button type="button" onClick={() => removeSocial(s.id)} className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer" aria-label="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Policies */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-950">Policy Links &amp; Content</h3>
          <button type="button" onClick={addPolicy} className="px-3 py-1.5 rounded-lg bg-[#0F294D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Policy</span>
          </button>
        </div>
        <div className="space-y-3">
          {draft.policies.map((p) => (
            <div key={p.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                <input type="text" value={p.label} onChange={(e) => updatePolicy(p.id, { label: e.target.value })} placeholder="Policy Label" className="md:col-span-4 px-2 py-1.5 border border-slate-300 rounded-lg" />
                <input type="text" value={p.view} onChange={(e) => updatePolicy(p.id, { view: e.target.value })} placeholder="View slug (e.g. privacy-policy)" className="md:col-span-4 px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]" />
                <label className="md:col-span-2 inline-flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={p.visible} onChange={(e) => updatePolicy(p.id, { visible: e.target.checked })} />
                  <span className="text-[10px]">Show</span>
                </label>
                <div className="md:col-span-2 flex items-center justify-end">
                  <button type="button" onClick={() => removePolicy(p.id)} className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer" aria-label="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1 text-[11px]">Policy Content (shown on policy page)</label>
                <textarea
                  rows={3}
                  value={p.content || ''}
                  onChange={(e) => updatePolicy(p.id, { content: e.target.value })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
                  placeholder="Write the policy text that appears on the website…"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="text-[11px] text-slate-500">
        Last saved by {draft.updatedBy || currentUser?.name || 'System'} at{' '}
        {draft.updatedAt ? new Date(draft.updatedAt).toLocaleString('en-IN') : '—'}.
      </div>
    </div>
  );
};