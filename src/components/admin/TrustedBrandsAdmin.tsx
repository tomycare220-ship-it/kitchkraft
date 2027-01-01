import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus, Save, Loader2, CheckCircle2, AlertCircle, Trash2, Upload, Eye, ArrowUp, ArrowDown, Image as ImageIcon, RefreshCw, X,
} from 'lucide-react';
import { api } from '../../utils/api';
import type { TrustedBrand, TrustedBrandsDisplaySettings } from '../../types';
import { TrustedBrandsCarousel } from '../common/TrustedBrandsCarousel';
import { DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS } from '../../utils/brandsAndReviews';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export const TrustedBrandsAdmin: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [brands, setBrands] = useState<TrustedBrand[]>([]);
  const [settings, setSettings] = useState<TrustedBrandsDisplaySettings>(DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  const [editing, setEditing] = useState<{ id?: string; name: string; logoUrl: string; websiteUrl: string; displayOrder: string; status: 'Published' | 'Draft' } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TrustedBrand | null>(null);
  const [viewing, setViewing] = useState<TrustedBrand | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminTrustedBrands();
      setBrands(data.brands || []);
      setSettings(data.settings || DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not load brands.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const publishedBrands = useMemo(() => brands.filter((b) => b.status === 'Published'), [brands]);

  const handleUpload = async (file: File | null) => {
    if (!file || !editing) return;
    setUploading(true);
    setFeedback(null);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await api.uploadBrandLogo({ fileName: file.name, dataBase64 });
      setEditing({ ...editing, logoUrl: res.url });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Logo upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    if (!editing.logoUrl) {
      setFeedback({ type: 'error', text: 'Please upload a brand logo image.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      if (editing.id) {
        await api.updateTrustedBrand(editing.id, {
          name: editing.name,
          logoUrl: editing.logoUrl,
          websiteUrl: editing.websiteUrl,
          displayOrder: editing.displayOrder.trim() ? Number(editing.displayOrder) : undefined,
          status: editing.status,
        });
      } else {
        await api.createTrustedBrand({
          name: editing.name,
          logoUrl: editing.logoUrl,
          websiteUrl: editing.websiteUrl,
          displayOrder: editing.displayOrder.trim() ? Number(editing.displayOrder) : undefined,
          status: editing.status,
        });
      }
      setEditing(null);
      setFeedback({ type: 'success', text: 'Brand saved successfully.' });
      await load();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save brand.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (brand: TrustedBrand) => {
    try {
      await api.updateTrustedBrand(brand.id, { status: brand.status === 'Published' ? 'Draft' : 'Published' });
      await load();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not update status.' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await api.deleteTrustedBrand(deleteTarget.id);
      setDeleteTarget(null);
      setFeedback({ type: 'success', text: `Deleted brand "${deleteTarget.name}".` });
      await load();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not delete brand.' });
    } finally {
      setDeleting(false);
    }
  };

  const moveBrand = async (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= brands.length) return;
    const copy = [...brands];
    const [moved] = copy.splice(idx, 1);
    copy.splice(next, 0, moved);
    const orderedIds = copy.map((b) => b.id);
    setBrands(copy);
    try {
      await api.reorderTrustedBrands(orderedIds);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not reorder.' });
      await load();
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setFeedback(null);
    try {
      const saved = await api.updateTrustedBrandsSettings(settings);
      setSettings(saved);
      setFeedback({ type: 'success', text: 'Brand slider settings saved.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-[#0F294D]" />
            <span>Trusted by Leading Brands</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage the “Trusted by Leading Brands” logo slider shown on the Home page below Client Testimonials. Only add brands whose logos are genuinely supplied/authorized by Kitchkraft.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showPreview ? 'Hide Preview' : 'Preview Home Section'}</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setEditing({ name: '', logoUrl: '', websiteUrl: '', displayOrder: '', status: 'Published' })}
            className="px-4 py-2 rounded-xl bg-[#0F294D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Brand</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {showPreview && (
        <div className="rounded-2xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-100 px-4 py-2 text-[11px] font-bold text-slate-600 uppercase tracking-wide">Live Preview (draft state)</div>
          <TrustedBrandsCarousel brands={publishedBrands} settings={settings} />
        </div>
      )}

      {/* Slider settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-950 border-b border-slate-100 pb-2">Slider Settings</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Section Heading</label>
            <input type="text" value={settings.sectionHeading} onChange={(e) => setSettings({ ...settings, sectionHeading: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Section Subtitle</label>
            <input type="text" value={settings.sectionSubtitle} onChange={(e) => setSettings({ ...settings, sectionSubtitle: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Auto-Slide Interval (ms)</label>
            <input type="number" min={1500} max={15000} value={settings.autoplayIntervalMs} onChange={(e) => setSettings({ ...settings, autoplayIntervalMs: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          </div>
          <div className="flex items-end gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer pb-2">
              <input type="checkbox" checked={settings.autoplayEnabled} onChange={(e) => setSettings({ ...settings, autoplayEnabled: e.target.checked })} />
              <span className="font-semibold">Auto-Slide Enabled</span>
            </label>
            <button type="button" disabled={savingSettings} onClick={() => void saveSettings()} className="px-3.5 py-2 rounded-xl bg-[#07834B] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Settings
            </button>
          </div>
        </div>
      </div>

      {/* Brands table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading brands...
          </div>
        ) : brands.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            No brands added yet. Click “Add New Brand” to upload your genuine partner/brand logos.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-3">Order</th>
                  <th className="py-3 px-3">Logo</th>
                  <th className="py-3 px-3">Brand Name</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {brands.map((b, idx) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1">
                        <span className="w-5 text-slate-400 font-mono">{b.displayOrder}</span>
                        <button type="button" onClick={() => void moveBrand(idx, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => void moveBrand(idx, 1)} disabled={idx === brands.length - 1} className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 p-1 flex items-center justify-center">
                        <img src={b.logoUrl} alt={b.name} className="max-w-full max-h-full object-contain" />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{b.name}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${b.status === 'Published' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{b.status}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setViewing(b)} className="px-2 py-1 bg-white border border-slate-200 hover:bg-slate-50 rounded text-[11px] font-semibold cursor-pointer">View</button>
                      <button type="button" onClick={() => setEditing({ id: b.id, name: b.name, logoUrl: b.logoUrl, websiteUrl: b.websiteUrl || '', displayOrder: String(b.displayOrder), status: b.status })} className="ml-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold cursor-pointer">Edit</button>
                      <button type="button" onClick={() => void handleToggleStatus(b)} className="ml-1 px-2 py-1 bg-[#0F294D] text-white rounded text-[11px] font-semibold cursor-pointer">{b.status === 'Published' ? 'Unpublish' : 'Publish'}</button>
                      <button type="button" onClick={() => setDeleteTarget(b)} className="ml-1 px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold cursor-pointer"><Trash2 className="w-3 h-3 inline" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {editing && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={() => !saving && setEditing(null)}>
          <form onSubmit={handleSaveBrand} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">{editing.id ? 'Edit Brand' : 'Add New Brand'}</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-800 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Brand Name *</label>
              <input type="text" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Brand Logo * (PNG/JPG/WebP/GIF/SVG, max 3 MB)</label>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl border border-slate-300 bg-slate-50 flex items-center justify-center p-1.5">
                  {editing.logoUrl ? <img src={editing.logoUrl} alt="Logo preview" className="max-w-full max-h-full object-contain" /> : <ImageIcon className="w-6 h-6 text-slate-300" />}
                </div>
                <label className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {editing.logoUrl ? 'Replace Logo' : 'Upload Logo'}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={(e) => { const f = e.target.files?.[0] || null; if (f) void handleUpload(f); e.target.value = ''; }} />
                </label>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Display Order (optional)</label>
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={editing.displayOrder}
                onChange={(e) => setEditing({ ...editing, displayOrder: e.target.value })}
                placeholder="Automatically place at the end"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Website URL (optional)</label>
              <input type="text" value={editing.websiteUrl} onChange={(e) => setEditing({ ...editing, websiteUrl: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as 'Published' | 'Draft' })} className="w-full px-3 py-2 border border-slate-300 rounded-lg">
                <option value="Published">Published</option>
                <option value="Draft">Draft (hidden)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving || uploading} className="px-4 py-2 bg-[#07834B] text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Brand
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[75] bg-slate-950/65 flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={() => setDeleteTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-3 shadow-2xl border border-slate-200 text-xs">
            <h3 className="text-sm font-bold text-slate-950">Delete Brand</h3>
            <p className="text-slate-600">Delete brand <strong>{deleteTarget.name}</strong>? This removes the logo from the website. This cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer disabled:opacity-50">Cancel</button>
              <button type="button" disabled={deleting} onClick={() => void handleDelete()} className="px-4 py-2 bg-rose-600 text-white font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50">
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {deleting ? 'Deleting...' : 'Delete Brand'}
              </button>
            </div>
          </div>
        </div>
      )}
      {viewing && (
        <div className="fixed inset-0 z-[68] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={() => setViewing(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">Brand Details</h3>
              <button type="button" onClick={() => setViewing(null)} aria-label="Close brand details" className="text-slate-400 hover:text-slate-800 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="mx-auto w-24 h-24 rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-center">
              <img src={viewing.logoUrl} alt={`${viewing.name} logo`} className="max-w-full max-h-full object-contain" />
            </div>
            <dl className="space-y-2">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Brand</dt><dd className="font-semibold text-slate-900 text-right">{viewing.name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Display order</dt><dd className="font-semibold text-slate-900">{viewing.displayOrder}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Status</dt><dd className="font-semibold text-slate-900">{viewing.status}</dd></div>
              {viewing.websiteUrl && <div className="flex justify-between gap-3"><dt className="text-slate-500">Website</dt><dd className="font-semibold text-slate-900 break-all text-right">{viewing.websiteUrl}</dd></div>}
            </dl>
            <div className="flex justify-end">
              <button type="button" onClick={() => { setViewing(null); setEditing({ id: viewing.id, name: viewing.name, logoUrl: viewing.logoUrl, websiteUrl: viewing.websiteUrl || '', displayOrder: String(viewing.displayOrder), status: viewing.status }); }} className="px-4 py-2 bg-[#0F294D] text-white font-bold rounded-lg cursor-pointer">Edit Brand</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};