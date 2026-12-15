import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Eye,
  FileSpreadsheet,
  Layers,
  Paintbrush,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  KitchenPlannerDesign,
  PlannerCadAdminSettings,
  PlannerFinishOption,
  PlannerMaterialsConfig,
  PlannerQuotationRequest,
  PlannerUnit,
  Product,
} from '../../types';
import { api } from '../../utils/api';
import { formatLength, inferPlannerCategory, parseProductDimensionsMeters } from '../../utils/plannerMath';

interface SetupPlannerAdminProps {
  products: Product[];
  onRefreshAll: () => Promise<void>;
  onSuccess: (message: string) => void;
  onOpenQuotationsTab?: () => void;
  embedded?: boolean;
}

export const SetupPlannerAdmin: React.FC<SetupPlannerAdminProps> = ({
  products,
  onRefreshAll,
  onSuccess,
  onOpenQuotationsTab,
  embedded = false,
}) => {
  const [subTab, setSubTab] = useState<'enquiries' | 'designs' | 'equipment' | 'materials' | 'cad_settings'>('enquiries');
  const [enquiries, setEnquiries] = useState<PlannerQuotationRequest[]>([]);
  const [designs, setDesigns] = useState<KitchenPlannerDesign[]>([]);
  const [materials, setMaterials] = useState<PlannerMaterialsConfig | null>(null);
  const [cadSettings, setCadSettings] = useState<PlannerCadAdminSettings | null>(null);
  const [savingCadSettings, setSavingCadSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Inspection modals
  const [inspectEnquiry, setInspectEnquiry] = useState<PlannerQuotationRequest | null>(null);
  const [inspectDesign, setInspectDesign] = useState<KitchenPlannerDesign | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  // Equipment Library editor
  const [equipSearch, setEquipSearch] = useState('');
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [equipForm, setEquipForm] = useState({
    plannerEnabled: true,
    plannerCategory: '',
    lengthM: '',
    widthM: '',
    heightM: '',
    allowResize: true,
    model3dUrl: '',
    model3dName: '',
  });
  const [savingEquip, setSavingEquip] = useState(false);

  // New Material form
  const [newFinishType, setNewFinishType] = useState<'wall' | 'floor'>('wall');
  const [newFinishName, setNewFinishName] = useState('');
  const [newFinishColor, setNewFinishColor] = useState('#e2e8f0');
  const [newFinishPattern, setNewFinishPattern] = useState<PlannerFinishOption['pattern']>('tile');
  const [savingMaterials, setSavingMaterials] = useState(false);

  const loadPlannerAdminData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [enqs, ds, mats, cad] = await Promise.all([
        api.getAdminPlannerEnquiries(),
        api.getAdminPlannerDesigns(),
        api.getPlannerMaterials(),
        api.getPlannerCadSettings(),
      ]);
      setEnquiries(enqs);
      setDesigns(ds);
      setMaterials(mats);
      setCadSettings(cad);
    } catch (err: any) {
      setError(err?.message || 'Failed to load 3D Setup Planner admin records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlannerAdminData();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = equipSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (p.archived) return false;
      if (!q) return true;
      return `${p.name} ${p.sku} ${p.categoryName} ${inferPlannerCategory(p)}`.toLowerCase().includes(q);
    });
  }, [products, equipSearch]);

  const startEditProduct = (p: Product) => {
    const parsed = parseProductDimensionsMeters(p);
    setEditingProdId(p.id);
    setEquipForm({
      plannerEnabled: p.plannerEnabled !== false,
      plannerCategory: inferPlannerCategory(p),
      lengthM: p.plannerDimensions?.lengthM
        ? String(p.plannerDimensions.lengthM)
        : parsed
        ? String(parsed.lengthM)
        : '',
      widthM: p.plannerDimensions?.widthM
        ? String(p.plannerDimensions.widthM)
        : parsed
        ? String(parsed.widthM)
        : '',
      heightM: p.plannerDimensions?.heightM
        ? String(p.plannerDimensions.heightM)
        : parsed
        ? String(parsed.heightM)
        : '',
      allowResize: p.plannerDimensions?.allowResize !== false,
      model3dUrl: p.model3dUrl || '',
      model3dName: p.model3dName || '',
    });
  };

  const handleSaveEquipment = async () => {
    if (!editingProdId) return;
    setSavingEquip(true);
    setError(null);
    try {
      const l = parseFloat(equipForm.lengthM);
      const w = parseFloat(equipForm.widthM);
      const h = parseFloat(equipForm.heightM);
      await api.updateProduct3DConfig(editingProdId, {
        plannerEnabled: equipForm.plannerEnabled,
        plannerCategory: equipForm.plannerCategory.trim(),
        plannerDimensions:
          Number.isFinite(l) && l > 0 && Number.isFinite(w) && w > 0
            ? {
                lengthM: l,
                widthM: w,
                heightM: Number.isFinite(h) && h > 0 ? h : 0.85,
                allowResize: equipForm.allowResize,
              }
            : undefined,
        model3dUrl: equipForm.model3dUrl.trim(),
        model3dName: equipForm.model3dName.trim(),
      });
      setEditingProdId(null);
      onSuccess('Equipment Setup Planner dimensions and 3D settings saved.');
      await onRefreshAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to save equipment planner settings.');
    } finally {
      setSavingEquip(false);
    }
  };

  const handleUploadGlbForEquip = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('GLB file must be 15MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setEquipForm((f) => ({ ...f, model3dUrl: String(reader.result || ''), model3dName: file.name }));
    };
    reader.readAsDataURL(file);
  };

  const handleUpdateEnquiryStatus = async (id: string, status: PlannerQuotationRequest['status']) => {
    try {
      await api.updateAdminPlannerEnquiry(id, { status });
      onSuccess(`Updated planner enquiry status to ${status}.`);
      await loadPlannerAdminData();
    } catch (err: any) {
      setError(err?.message || 'Failed to update enquiry status.');
    }
  };

  const handleConvertToQuotation = async (enquiryId: string) => {
    setConvertingId(enquiryId);
    setError(null);
    try {
      const res = await api.convertPlannerEnquiryToQuotation(enquiryId);
      onSuccess(`Generated Draft GST Quotation ${res.quotation.quotationNumber} from planner enquiry.`);
      await Promise.all([loadPlannerAdminData(), onRefreshAll()]);
      setInspectEnquiry(null);
      onOpenQuotationsTab?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to generate draft quotation.');
    } finally {
      setConvertingId(null);
    }
  };

  const handleAddFinish = async () => {
    if (!materials || !newFinishName.trim()) return;
    setSavingMaterials(true);
    try {
      const option: PlannerFinishOption = {
        id: `${newFinishType}-${Date.now()}`,
        name: newFinishName.trim(),
        colorHex: newFinishColor,
        roughness: newFinishPattern === 'steel' ? 0.32 : 0.55,
        metalness: newFinishPattern === 'steel' ? 0.72 : 0.05,
        pattern: newFinishPattern,
      };
      const updated = await api.updateAdminPlannerMaterials(
        newFinishType === 'wall'
          ? { wallFinishes: [...materials.wallFinishes, option] }
          : { floorFinishes: [...materials.floorFinishes, option] }
      );
      setMaterials(updated);
      setNewFinishName('');
      onSuccess(`Added "${option.name}" to 3D Setup Planner finishes.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update finishes.');
    } finally {
      setSavingMaterials(false);
    }
  };

  const handleRemoveFinish = async (type: 'wall' | 'floor', finishId: string) => {
    if (!materials) return;
    const list = type === 'wall' ? materials.wallFinishes : materials.floorFinishes;
    if (list.length <= 1) {
      setError('At least one finish option must remain available.');
      return;
    }
    const nextList = list.filter((f) => f.id !== finishId);
    try {
      const updated = await api.updateAdminPlannerMaterials(
        type === 'wall' ? { wallFinishes: nextList } : { floorFinishes: nextList }
      );
      setMaterials(updated);
      onSuccess('Removed finish option.');
    } catch (err: any) {
      setError(err?.message || 'Failed to remove finish.');
    }
  };

  return (
    <div className="space-y-5">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Compass className="w-5 h-5 text-emerald-600" />
              <span>3D Setup Planner Management</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect customer saved kitchen designs, prepare GST quotations from planner enquiries, configure equipment dimensions, and manage wall/floor finishes.
            </p>
          </div>

          <button
            type="button"
            onClick={loadPlannerAdminData}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-2.5 rounded-xl text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs font-bold">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('enquiries')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'enquiries'
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Quotation Requests ({enquiries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('designs')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'designs'
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Customer Saved Designs ({designs.length})</span>
          </button>
          {!embedded && (
            <button
              type="button"
              onClick={() => setSubTab('equipment')}
              className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
                subTab === 'equipment'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Equipment Library &amp; Dimensions ({products.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('materials')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'materials'
                ? 'bg-indigo-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Paintbrush className="w-4 h-4" />
            <span>Wall &amp; Floor Materials</span>
          </button>
          <button
            type="button"
            data-testid="admin-tab-cad-settings"
            onClick={() => setSubTab('cad_settings')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'cad_settings'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>CAD Planner Settings</span>
          </button>
        </div>
        {embedded && (
          <button
            type="button"
            onClick={loadPlannerAdminData}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {/* TAB 1: PLANNER QUOTATION REQUESTS */}
      {subTab === 'enquiries' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {enquiries.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No 3D Setup Planner quotation requests submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Enquiry ID &amp; Date</th>
                    <th className="px-4 py-3">Customer / Company</th>
                    <th className="px-4 py-3">Kitchen &amp; Room Size</th>
                    <th className="px-4 py-3">Equipment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enquiries.map((eq) => (
                    <tr key={eq.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-mono font-extrabold text-blue-700">{eq.enquiryNumber}</div>
                        <div className="text-[10px] text-slate-500">
                          {new Date(eq.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{eq.customerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {eq.companyName || 'Individual'} · {eq.phone}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {eq.email} · {[eq.city, eq.state].filter(Boolean).join(', ')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{eq.kitchenType}</div>
                        <div className="text-[11px] font-mono text-slate-600">
                          {formatLength(eq.room.lengthM, eq.unit)} × {formatLength(eq.room.widthM, eq.unit)} ×{' '}
                          {formatLength(eq.room.heightM, eq.unit)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800">{eq.items.length} units</td>
                      <td className="px-4 py-3">
                        <select
                          value={eq.status}
                          onChange={(e) => handleUpdateEnquiryStatus(eq.id, e.target.value as any)}
                          className="px-2 py-1 border border-slate-300 rounded-lg text-[11px] font-bold bg-white"
                        >
                          <option value="New">New</option>
                          <option value="Reviewed">Reviewed</option>
                          <option value="Quotation Sent">Quotation Sent</option>
                          <option value="Converted">Converted</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectEnquiry(eq)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Inspect 2D/3D
                        </button>
                        <button
                          type="button"
                          disabled={convertingId === eq.id}
                          onClick={() => handleConvertToQuotation(eq.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>{convertingId === eq.id ? 'Creating...' : 'Create Quotation'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CUSTOMER SAVED DESIGNS */}
      {subTab === 'designs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {designs.length === 0 ? (
            <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
              No customer saved kitchen designs yet.
            </div>
          ) : (
            designs.map((d) => (
              <div key={d.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-24 bg-slate-100 rounded-lg border border-slate-200 overflow-hidden flex items-center justify-center">
                    {d.layout2dImage ? (
                      <img src={d.layout2dImage} alt="2D" className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-[10px] text-slate-400">2D Layout Data</span>
                    )}
                  </div>
                  <div className="h-24 bg-slate-100 rounded-lg border border-slate-200 overflow-hidden flex items-center justify-center">
                    {d.preview3dImage ? (
                      <img src={d.preview3dImage} alt="3D" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[10px] text-slate-400">3D Scene Data</span>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    {d.name} <span className="text-[10px] font-mono text-blue-700">v{d.version}</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {d.customerName} ({d.customerEmail})
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {d.kitchenType} · {formatLength(d.room.lengthM, d.unit)} × {formatLength(d.room.widthM, d.unit)} ·{' '}
                    {d.items.length} equipment units
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectDesign(d)}
                  className="w-full py-2 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Inspect Full Layout &amp; Equipment List
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: EQUIPMENT LIBRARY & ACTUAL DIMENSIONS */}
      {subTab === 'equipment' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={equipSearch}
                onChange={(e) => setEquipSearch(e.target.value)}
                placeholder="Search equipment in planner library..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {editingProdId && (
            <div className="bg-white border-2 border-emerald-500 rounded-2xl p-5 space-y-4 text-xs shadow-md">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Configure Planner Equipment — {products.find((p) => p.id === editingProdId)?.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingProdId(null)}
                  className="px-3 py-1 rounded-lg border border-slate-300 font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold">
                    <span>Available in 3D Setup Planner Library</span>
                    <input
                      type="checkbox"
                      checked={equipForm.plannerEnabled}
                      onChange={(e) => setEquipForm((f) => ({ ...f, plannerEnabled: e.target.checked }))}
                      className="accent-emerald-600"
                    />
                  </label>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Planner Equipment Category</label>
                    <input
                      type="text"
                      value={equipForm.plannerCategory}
                      onChange={(e) => setEquipForm((f) => ({ ...f, plannerCategory: e.target.value }))}
                      placeholder="e.g. Cooking Range, Sink & Washing Unit, Refrigerator"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold">
                    <span>Allow Customer Custom Resizing</span>
                    <input
                      type="checkbox"
                      checked={equipForm.allowResize}
                      onChange={(e) => setEquipForm((f) => ({ ...f, allowResize: e.target.checked }))}
                      className="accent-emerald-600"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  <p className="font-bold text-slate-700">Actual Factory Dimensions (Metres — leave blank if custom)</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Length (m)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={equipForm.lengthM}
                        onChange={(e) => setEquipForm((f) => ({ ...f, lengthM: e.target.value }))}
                        placeholder="e.g. 1.2"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Width (m)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={equipForm.widthM}
                        onChange={(e) => setEquipForm((f) => ({ ...f, widthM: e.target.value }))}
                        placeholder="e.g. 0.85"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Height (m)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={equipForm.heightM}
                        onChange={(e) => setEquipForm((f) => ({ ...f, heightM: e.target.value }))}
                        placeholder="e.g. 0.85"
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">3D Model (.GLB/.GLTF)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={equipForm.model3dUrl.startsWith('data:') ? `[Uploaded: ${equipForm.model3dName}]` : equipForm.model3dUrl}
                        onChange={(e) => setEquipForm((f) => ({ ...f, model3dUrl: e.target.value }))}
                        placeholder="https://.../unit.glb"
                        className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                      />
                      <label className="px-3 py-2 rounded-lg bg-slate-900 text-white font-bold flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" /> .GLB
                        <input type="file" accept=".glb,.gltf" onChange={handleUploadGlbForEquip} className="hidden" />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProdId(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingEquip}
                  onClick={handleSaveEquipment}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingEquip ? 'Saving...' : 'Save Planner Equipment'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Equipment</th>
                    <th className="px-4 py-3">Planner Group</th>
                    <th className="px-4 py-3">Parsed / Admin Dimensions</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const dims = parseProductDimensionsMeters(p);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-slate-900">{p.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{p.sku}</div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">{inferPlannerCategory(p)}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">
                          {dims ? (
                            <span className="text-emerald-700 font-bold">
                              {dims.lengthM.toFixed(2)}m × {dims.widthM.toFixed(2)}m × {dims.heightM.toFixed(2)}m (
                              {dims.source})
                            </span>
                          ) : (
                            <span className="text-amber-700">Not set (user prompted)</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              p.plannerEnabled !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {p.plannerEnabled !== false ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => startEditProduct(p)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            Edit Dimensions
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WALL & FLOOR MATERIALS */}
      {subTab === 'materials' && materials && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Add New Wall or Floor Finish</h3>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Surface</label>
                <select
                  value={newFinishType}
                  onChange={(e) => setNewFinishType(e.target.value as 'wall' | 'floor')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="wall">Wall Finish</option>
                  <option value="floor">Floor Finish</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Finish Name</label>
                <input
                  type="text"
                  value={newFinishName}
                  onChange={(e) => setNewFinishName(e.target.value)}
                  placeholder="e.g. Hygienic Mint Epoxy"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Pattern &amp; Colour</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={newFinishColor}
                    onChange={(e) => setNewFinishColor(e.target.value)}
                    className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                  />
                  <select
                    value={newFinishPattern}
                    onChange={(e) => setNewFinishPattern(e.target.value as any)}
                    className="flex-1 px-2 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="solid">Solid</option>
                    <option value="tile">Tile</option>
                    <option value="antiskid_tile">Anti-Skid Tile</option>
                    <option value="epoxy">Epoxy</option>
                    <option value="steel">Steel</option>
                  </select>
                </div>
              </div>
              <button
                type="button"
                disabled={savingMaterials || !newFinishName.trim()}
                onClick={handleAddFinish}
                className="py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Add Finish
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-slate-900">
                Wall Finishes ({materials.wallFinishes.length})
              </h4>
              {materials.wallFinishes.map((wf) => (
                <div
                  key={wf.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded-lg border border-slate-300"
                      style={{ backgroundColor: wf.colorHex }}
                    />
                    <div>
                      <div className="font-bold text-slate-900">{wf.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {wf.colorHex} · {wf.pattern || 'solid'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFinish('wall', wf.id)}
                    className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-slate-900">
                Floor Finishes ({materials.floorFinishes.length})
              </h4>
              {materials.floorFinishes.map((ff) => (
                <div
                  key={ff.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded-lg border border-slate-300"
                      style={{ backgroundColor: ff.colorHex }}
                    />
                    <div>
                      <div className="font-bold text-slate-900">{ff.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {ff.colorHex} · {ff.pattern || 'solid'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFinish('floor', ff.id)}
                    className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Inspect Enquiry Modal */}
      {inspectEnquiry && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">
                  Planner Quotation Request — {inspectEnquiry.enquiryNumber}
                </h3>
                <p className="text-xs text-slate-300">
                  {inspectEnquiry.customerName} ({inspectEnquiry.companyName || 'Commercial Client'}) · {inspectEnquiry.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectEnquiry(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                  <p className="font-bold text-slate-700 mb-2">Submitted 2D Layout</p>
                  {inspectEnquiry.layout2dImage ? (
                    <img src={inspectEnquiry.layout2dImage} alt="2D Blueprint" className="w-full h-56 object-contain bg-white rounded-lg border" />
                  ) : (
                    <p className="text-slate-400 py-10 text-center">No 2D snapshot attached</p>
                  )}
                </div>
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                  <p className="font-bold text-slate-700 mb-2">Submitted 3D Preview</p>
                  {inspectEnquiry.preview3dImage ? (
                    <img src={inspectEnquiry.preview3dImage} alt="3D Render" className="w-full h-56 object-cover bg-slate-200 rounded-lg border" />
                  ) : (
                    <p className="text-slate-400 py-10 text-center">No 3D snapshot attached</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500">Kitchen Type:</span>{' '}
                  <strong className="text-slate-900">{inspectEnquiry.kitchenType}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Room Size:</span>{' '}
                  <strong className="font-mono text-slate-900">
                    {formatLength(inspectEnquiry.room.lengthM, inspectEnquiry.unit)} ×{' '}
                    {formatLength(inspectEnquiry.room.widthM, inspectEnquiry.unit)} ×{' '}
                    {formatLength(inspectEnquiry.room.heightM, inspectEnquiry.unit)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Location:</span>{' '}
                  <strong className="text-slate-900">
                    {[inspectEnquiry.city, inspectEnquiry.state].filter(Boolean).join(', ') || 'India'}
                  </strong>
                </div>
              </div>

              {inspectEnquiry.additionalRequirements && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-950">
                  <strong>Additional Notes:</strong> {inspectEnquiry.additionalRequirements}
                </div>
              )}

              <div>
                <h4 className="font-extrabold text-slate-900 mb-2">
                  Selected Equipment Schedule ({inspectEnquiry.items.length} units)
                </h4>
                <table className="w-full border border-slate-200 rounded-lg overflow-hidden text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold">
                    <tr>
                      <th className="px-3 py-2 text-left">#</th>
                      <th className="px-3 py-2 text-left">Product</th>
                      <th className="px-3 py-2 text-left">Dimensions</th>
                      <th className="px-3 py-2 text-right">Catalog Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inspectEnquiry.items.map((it, idx) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2">{idx + 1}</td>
                        <td className="px-3 py-2 font-semibold">{it.productName}</td>
                        <td className="px-3 py-2 font-mono">
                          {formatLength(it.lengthM, inspectEnquiry.unit)} ×{' '}
                          {formatLength(it.widthM, inspectEnquiry.unit)} ×{' '}
                          {formatLength(it.heightM, inspectEnquiry.unit)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {it.price > 0 && !it.isQuotationOnly
                            ? `₹${it.price.toLocaleString('en-IN')}`
                            : 'Price on Request'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInspectEnquiry(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleConvertToQuotation(inspectEnquiry.id)}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Generate Draft GST Quotation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Customer Saved Design Modal */}
      {inspectDesign && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">
                  {inspectDesign.name} (v{inspectDesign.version})
                </h3>
                <p className="text-xs text-slate-300">
                  {inspectDesign.customerName} · {inspectDesign.kitchenType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDesign(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {inspectDesign.layout2dImage && (
                  <img src={inspectDesign.layout2dImage} alt="2D" className="w-full h-52 object-contain border rounded-xl bg-slate-50" />
                )}
                {inspectDesign.preview3dImage && (
                  <img src={inspectDesign.preview3dImage} alt="3D" className="w-full h-52 object-cover border rounded-xl bg-slate-100" />
                )}
              </div>
              <p className="font-semibold text-slate-700">
                Room Dimensions: {formatLength(inspectDesign.room.lengthM, inspectDesign.unit)} ×{' '}
                {formatLength(inspectDesign.room.widthM, inspectDesign.unit)} ×{' '}
                {formatLength(inspectDesign.room.heightM, inspectDesign.unit)} | Equipment Units:{' '}
                {inspectDesign.items.length}
              </p>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {inspectDesign.items.map((it, idx) => (
                  <li key={it.id} className="px-3 py-2 flex items-center justify-between">
                    <span className="font-semibold">
                      #{idx + 1} {it.productName}
                    </span>
                    <span className="font-mono text-slate-500">
                      {formatLength(it.lengthM, inspectDesign.unit)} × {formatLength(it.widthM, inspectDesign.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
      {/* TAB 5: SUPER ADMIN CAD PLANNER SETTINGS */}
      {subTab === 'cad_settings' && cadSettings && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Super Admin CAD Planner Controls</h3>
              <p className="text-[11px] text-slate-500">
                Manage enabled CAD tool categories, utility line colors/sizes, default snap/grid rules, clash thresholds, and staff role permissions.
              </p>
            </div>
            <button
              type="button"
              data-testid="save-cad-settings-btn"
              disabled={savingCadSettings}
              onClick={async () => {
                setSavingCadSettings(true);
                setError(null);
                try {
                  const saved = await api.updateAdminPlannerCadSettings(cadSettings);
                  setCadSettings(saved);
                  onSuccess('CAD Planner Settings saved successfully.');
                } catch (err: any) {
                  setError(err?.message || 'Failed to save CAD Planner Settings.');
                } finally {
                  setSavingCadSettings(false);
                }
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingCadSettings ? 'Saving...' : 'Save CAD Settings'}</span>
            </button>
          </div>

          {/* Tool Categories */}
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Enabled CAD Tool Categories</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(cadSettings.enabledToolCategories) as Array<keyof PlannerCadAdminSettings['enabledToolCategories']>).map((key) => (
                <label key={key} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between cursor-pointer font-semibold capitalize">
                  <span>{key.replace(/([A-Z])/g, ' $1')}</span>
                  <input
                    type="checkbox"
                    checked={cadSettings.enabledToolCategories[key]}
                    onChange={(e) =>
                      setCadSettings({
                        ...cadSettings,
                        enabledToolCategories: { ...cadSettings.enabledToolCategories, [key]: e.target.checked },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Defaults & Validation Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
            <div className="space-y-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Default Units, Grid &amp; Snap</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Default Unit</label>
                  <select
                    value={cadSettings.defaultUnit}
                    onChange={(e) => setCadSettings({ ...cadSettings, defaultUnit: e.target.value as PlannerUnit })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="ft">Feet (ft)</option>
                    <option value="in">Inches (in)</option>
                    <option value="mm">Millimetres (mm)</option>
                    <option value="cm">Centimetres (cm)</option>
                    <option value="m">Metres (m)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Grid Size (m)</label>
                  <input
                    type="number"
                    step={0.05}
                    value={cadSettings.defaultGridSizeM}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0.05) {
                        setCadSettings({
                          ...cadSettings,
                          defaultGridSizeM: v,
                          defaultSnapSettings: { ...cadSettings.defaultSnapSettings, gridSizeM: v },
                        });
                      }
                    }}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Angle Snap (°)</label>
                  <select
                    value={cadSettings.defaultSnapSettings.angleSnapDeg}
                    onChange={(e) =>
                      setCadSettings({
                        ...cadSettings,
                        defaultSnapSettings: {
                          ...cadSettings.defaultSnapSettings,
                          angleSnapDeg: Number(e.target.value) as 0 | 15 | 30 | 45 | 90,
                        },
                      })
                    }
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value={0}>Free</option>
                    <option value={15}>15°</option>
                    <option value={30}>30°</option>
                    <option value={45}>45°</option>
                    <option value={90}>90°</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Clash &amp; Site Validation Rules</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Min Aisle (m)</label>
                  <input
                    type="number"
                    step={0.05}
                    value={cadSettings.validationRules.minAisleWidthM}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0.4) {
                        setCadSettings({ ...cadSettings, validationRules: { ...cadSettings.validationRules, minAisleWidthM: v } });
                      }
                    }}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Door Swing (m)</label>
                  <input
                    type="number"
                    step={0.05}
                    value={cadSettings.validationRules.doorClearanceM}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0.5) {
                        setCadSettings({ ...cadSettings, validationRules: { ...cadSettings.validationRules, doorClearanceM: v } });
                      }
                    }}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Maint. Gap (m)</label>
                  <input
                    type="number"
                    step={0.05}
                    value={cadSettings.validationRules.maintenanceClearanceM}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0.1) {
                        setCadSettings({ ...cadSettings, validationRules: { ...cadSettings.validationRules, maintenanceClearanceM: v } });
                      }
                    }}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Utility Line Colors & Default Sizes */}
          <div className="space-y-2 pt-3 border-t border-slate-200">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Utility Line Colors &amp; Default Sizes</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {cadSettings.utilityStyles.map((st, idx) => (
                <div key={st.routeType} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">{st.label}</div>
                    <div className="text-[10px] font-mono text-slate-500">
                      Elev {st.defaultElevationM}m · Ø{st.defaultDiameterMm}mm
                    </div>
                  </div>
                  <input
                    type="color"
                    value={st.colorHex}
                    onChange={(e) => {
                      const next = [...cadSettings.utilityStyles];
                      next[idx] = { ...st, colorHex: e.target.value };
                      setCadSettings({ ...cadSettings, utilityStyles: next });
                    }}
                    className="w-8 h-7 rounded border border-slate-300 cursor-pointer shrink-0"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Role Permissions */}
          <div className="space-y-2 pt-3 border-t border-slate-200">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Staff Role Permissions (Super Admin Always Full Access)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['sales_manager', 'accountant'] as const).map((roleKey) => (
                <div key={roleKey} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="font-extrabold text-slate-900 capitalize">{roleKey.replace('_', ' ')}</div>
                  {(['canEditProjects', 'canSaveProjects', 'canManageSettings'] as const).map((perm) => (
                    <label key={perm} className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>
                        {perm === 'canEditProjects'
                          ? 'Can Edit Planner Projects'
                          : perm === 'canSaveProjects'
                          ? 'Can Save Planner Projects'
                          : 'Can Modify CAD Settings'}
                      </span>
                      <input
                        type="checkbox"
                        checked={cadSettings.rolePermissions[roleKey][perm]}
                        onChange={(e) =>
                          setCadSettings({
                            ...cadSettings,
                            rolePermissions: {
                              ...cadSettings.rolePermissions,
                              [roleKey]: {
                                ...cadSettings.rolePermissions[roleKey],
                                [perm]: e.target.checked,
                              },
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
