import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Plus,
  Ruler,
  Save,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { Category, Equipment3DArchetype, PlannerUnit, Product } from '../../types';
import { api } from '../../utils/api';
import {
  ARCHETYPE_LABELS,
  buildCatalog3DIntegrationReport,
  EQUIPMENT_LIBRARY_GROUPS,
  getProduct3DIntegrityStatus,
  inferEquipmentArchetype,
  inferPlannerCategory,
  metresToUnit,
  resolveEquipmentDimensionsM,
  unitToMetres,
} from '../../utils/plannerMath';
import { SetupPlannerAdmin } from './SetupPlannerAdmin';

interface Showroom3DAdminProps {
  products: Product[];
  categories: Category[];
  onRefresh: () => Promise<void>;
  onSuccess: (message: string) => void;
  onOpenQuotationsTab?: () => void;
  adminName?: string;
}

const ARCHETYPE_OPTIONS = Object.entries(ARCHETYPE_LABELS) as Array<[Equipment3DArchetype, string]>;

export const Showroom3DAdmin: React.FC<Showroom3DAdminProps> = ({
  products,
  categories,
  onRefresh,
  onSuccess,
  onOpenQuotationsTab,
  adminName = 'Admin',
}) => {
  const [activeTab, setActiveTab] = useState<'library' | 'missing' | 'audit' | 'planner'>('library');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [modelStatusFilter, setModelStatusFilter] = useState<'all' | 'verified_glb' | 'awaiting_glb'>('all');
  const [dimStatusFilter, setDimStatusFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [dimInputUnit, setDimInputUnit] = useState<PlannerUnit>('mm');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<{
    name: string;
    categoryId: string;
    plannerCategory: string;
    showroomEnabled: boolean;
    plannerEnabled: boolean;
    showroomOrder: string;
    model3dUrl: string;
    model3dName: string;
    model3dArchetype: Equipment3DArchetype | '';
    lengthMm: string;
    widthMm: string;
    heightMm: string;
    minLengthMm: string;
    maxLengthMm: string;
    minWidthMm: string;
    maxWidthMm: string;
    minHeightMm: string;
    maxHeightMm: string;
    allowResize: boolean;
    allowRotate: boolean;
    allowDuplicate: boolean;
    dimensionsVerified: boolean;
    operatingClearanceMm: string;
    dimensions: string;
    materialGrade: string;
    finish: string;
    description: string;
    price: string;
    isQuotationOnly: boolean;
    visibility: 'Published' | 'Unpublished' | 'Draft';
    images: string[];
    newImageUrl: string;
  }>({
    name: '',
    categoryId: categories[0]?.id || 'cooking-range',
    plannerCategory: 'Cooking Equipment',
    showroomEnabled: true,
    plannerEnabled: true,
    showroomOrder: '',
    model3dUrl: '',
    model3dName: '',
    model3dArchetype: '',
    lengthMm: '1200',
    widthMm: '750',
    heightMm: '850',
    minLengthMm: '600',
    maxLengthMm: '3000',
    minWidthMm: '500',
    maxWidthMm: '1500',
    minHeightMm: '600',
    maxHeightMm: '1600',
    allowResize: true,
    allowRotate: true,
    allowDuplicate: true,
    dimensionsVerified: true,
    operatingClearanceMm: '',
    dimensions: '',
    materialGrade: 'SS 304 Food Grade',
    finish: 'Matte Brushed Stainless',
    description: '',
    price: '0',
    isQuotationOnly: false,
    visibility: 'Published',
    images: [],
    newImageUrl: '',
  });

  const [newEquip, setNewEquip] = useState({
    name: '',
    sku: '',
    categoryId: categories[0]?.id || 'cooking-range',
    plannerCategory: 'Cooking Equipment',
    model3dArchetype: 'cooking_range' as Equipment3DArchetype,
    lengthMm: '1200',
    widthMm: '750',
    heightMm: '850',
    minLengthMm: '600',
    maxLengthMm: '2400',
    minWidthMm: '550',
    maxWidthMm: '1200',
    minHeightMm: '700',
    maxHeightMm: '1400',
    allowResize: true,
    materialGrade: 'SS 304 Food Grade',
    finish: 'Brushed Stainless Steel',
    price: '0',
    isQuotationOnly: true,
    description: '',
    model3dUrl: '',
    model3dName: '',
    imageUrl: '',
  });

  const auditReport = useMemo(
    () => buildCatalog3DIntegrationReport(products, categories),
    [products, categories]
  );

  const missingAttentionProducts = useMemo(() => {
    return products
      .filter((p) => !p.archived)
      .map((p) => ({ product: p, integrity: getProduct3DIntegrityStatus(p) }))
      .filter(({ integrity }) => !integrity.hasVerified3dModel || !integrity.hasVerifiedDimensions)
      .sort((a, b) => {
        // Put products awaiting dimension verification first
        if (a.integrity.hasVerifiedDimensions !== b.integrity.hasVerifiedDimensions) {
          return a.integrity.hasVerifiedDimensions ? 1 : -1;
        }
        return a.product.categoryName.localeCompare(b.product.categoryName) || a.product.name.localeCompare(b.product.name);
      });
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (p.archived) return false;
        if (groupFilter !== 'all' && inferPlannerCategory(p) !== groupFilter) return false;
        if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
        const integrity = getProduct3DIntegrityStatus(p);
        if (modelStatusFilter === 'verified_glb' && !integrity.hasVerified3dModel) return false;
        if (modelStatusFilter === 'awaiting_glb' && integrity.hasVerified3dModel) return false;
        if (dimStatusFilter === 'verified' && !integrity.hasVerifiedDimensions) return false;
        if (dimStatusFilter === 'unverified' && integrity.hasVerifiedDimensions) return false;
        if (q) {
          const arch = ARCHETYPE_LABELS[inferEquipmentArchetype(p)] || '';
          return `${p.name} ${p.sku} ${p.categoryName} ${inferPlannerCategory(p)} ${arch}`
            .toLowerCase()
            .includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const ordA = a.showroomOrder ?? a.sortOrder ?? 9999;
        const ordB = b.showroomOrder ?? b.sortOrder ?? 9999;
        if (ordA !== ordB) return ordA - ordB;
        return a.name.localeCompare(b.name);
      });
  }, [products, search, groupFilter, catFilter, modelStatusFilter, dimStatusFilter]);

  const toUnitStr = (m?: number, unit: PlannerUnit = dimInputUnit) =>
    m && m > 0 ? String(metresToUnit(m, unit)) : '';
  const unitStrToM = (s: string, unit: PlannerUnit = dimInputUnit): number | undefined => {
    const v = parseFloat(s);
    return Number.isFinite(v) && v > 0 ? Number(unitToMetres(v, unit).toFixed(4)) : undefined;
  };
  const mmStrToM = (s: string): number | undefined => {
    const v = parseFloat(s);
    return Number.isFinite(v) && v > 0 ? Number((v / 1000).toFixed(4)) : undefined;
  };

  const handleChangeDimInputUnit = (nextUnit: PlannerUnit) => {
    if (nextUnit === dimInputUnit) return;
    const conv = (raw: string) => {
      const m = unitStrToM(raw, dimInputUnit);
      return m ? toUnitStr(m, nextUnit) : '';
    };
    setForm((f) => ({
      ...f,
      lengthMm: conv(f.lengthMm),
      widthMm: conv(f.widthMm),
      heightMm: conv(f.heightMm),
      minLengthMm: conv(f.minLengthMm),
      maxLengthMm: conv(f.maxLengthMm),
      minWidthMm: conv(f.minWidthMm),
      maxWidthMm: conv(f.maxWidthMm),
      minHeightMm: conv(f.minHeightMm),
      maxHeightMm: conv(f.maxHeightMm),
    }));
    setDimInputUnit(nextUnit);
  };

  const startEdit = (p: Product) => {
    const resolved = resolveEquipmentDimensionsM(p);
    setActiveTab('library');
    setDimInputUnit('mm');
    setEditingId(p.id);
    setError(null);
    setForm({
      name: p.name,
      categoryId: p.categoryId,
      plannerCategory: inferPlannerCategory(p),
      showroomEnabled: p.showroomEnabled !== false,
      plannerEnabled: p.plannerEnabled !== false,
      showroomOrder: p.showroomOrder !== undefined ? String(p.showroomOrder) : '',
      model3dUrl: p.model3dUrl || '',
      model3dName: p.model3dName || '',
      model3dArchetype: p.model3dArchetype || inferEquipmentArchetype(p),
      lengthMm: toUnitStr(resolved.lengthM, 'mm'),
      widthMm: toUnitStr(resolved.widthM, 'mm'),
      heightMm: toUnitStr(resolved.heightM, 'mm'),
      minLengthMm: toUnitStr(resolved.minLengthM, 'mm'),
      maxLengthMm: toUnitStr(resolved.maxLengthM, 'mm'),
      minWidthMm: toUnitStr(resolved.minWidthM, 'mm'),
      maxWidthMm: toUnitStr(resolved.maxWidthM, 'mm'),
      minHeightMm: toUnitStr(resolved.minHeightM, 'mm'),
      maxHeightMm: toUnitStr(resolved.maxHeightM, 'mm'),
      allowResize: resolved.allowResize,
      allowRotate: resolved.allowRotate,
      allowDuplicate: resolved.allowDuplicate,
      dimensionsVerified: resolved.dimensionsVerified,
      operatingClearanceMm: resolved.operatingClearanceM
        ? String(Math.round(resolved.operatingClearanceM * 1000))
        : '',
      dimensions: p.dimensions || '',
      materialGrade: p.materialGrade || '',
      finish: p.finish || '',
      description: p.description || '',
      price: String(p.price || 0),
      isQuotationOnly: Boolean(p.isQuotationOnly),
      visibility: p.visibility || 'Published',
      images: Array.isArray(p.images) ? [...p.images] : [],
      newImageUrl: '',
    });
  };

  const handleToggleShowroomQuick = async (p: Product) => {
    try {
      const next = p.showroomEnabled === false;
      await api.updateProduct3DConfig(p.id, { showroomEnabled: next, plannerEnabled: next });
      onSuccess(`${p.name} ${next ? 'enabled' : 'hidden'} in 3D Showroom & Planner.`);
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to toggle showroom visibility');
    }
  };

  const handleGlbUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'edit' | 'new') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('3D model file must be 15MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (target === 'edit') {
        setForm((prev) => ({
          ...prev,
          model3dUrl: String(reader.result || ''),
          model3dName: file.name,
        }));
      } else {
        setNewEquip((prev) => ({
          ...prev,
          model3dUrl: String(reader.result || ''),
          model3dName: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url) {
        setForm((prev) => ({ ...prev, images: [...prev.images, url] }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!editingId) return;
    const lenM = unitStrToM(form.lengthMm, dimInputUnit);
    const widM = unitStrToM(form.widthMm, dimInputUnit);
    const hgtM = unitStrToM(form.heightMm, dimInputUnit);
    if (!lenM || !widM || !hgtM) {
      setError(`Default Length, Breadth, and Height must be positive numbers in ${dimInputUnit}.`);
      return;
    }
    const minL = unitStrToM(form.minLengthMm, dimInputUnit);
    const maxL = unitStrToM(form.maxLengthMm, dimInputUnit);
    const minW = unitStrToM(form.minWidthMm, dimInputUnit);
    const maxW = unitStrToM(form.maxWidthMm, dimInputUnit);
    const minH = unitStrToM(form.minHeightMm, dimInputUnit);
    const maxH = unitStrToM(form.maxHeightMm, dimInputUnit);
    const clearanceM = mmStrToM(form.operatingClearanceMm);

    if ((minL && maxL && minL > maxL) || (minW && maxW && minW > maxW) || (minH && maxH && minH > maxH)) {
      setError('Minimum dimension cannot exceed Maximum dimension.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const cat = categories.find((c) => c.id === form.categoryId);
      await api.updateProduct3DConfig(editingId, {
        name: form.name.trim(),
        categoryId: form.categoryId,
        categoryName: cat?.name,
        plannerCategory: form.plannerCategory,
        showroomEnabled: form.showroomEnabled,
        plannerEnabled: form.plannerEnabled,
        showroomOrder: form.showroomOrder.trim() !== '' ? Number(form.showroomOrder) : undefined,
        model3dUrl: form.model3dUrl.trim(),
        model3dName: form.model3dName.trim(),
        model3dArchetype: form.model3dArchetype || undefined,
        plannerDimensions: {
          lengthM: lenM,
          widthM: widM,
          heightM: hgtM,
          minLengthM: minL,
          maxLengthM: maxL,
          minWidthM: minW,
          maxWidthM: maxW,
          minHeightM: minH,
          maxHeightM: maxH,
          allowResize: form.allowResize,
          allowRotate: form.allowRotate,
          allowDuplicate: form.allowDuplicate,
          dimensionsVerified: form.dimensionsVerified,
          operatingClearanceM: clearanceM,
        },
        dimensions:
          form.dimensions.trim() ||
          `${Math.round(lenM * 1000)} x ${Math.round(widM * 1000)} x ${Math.round(hgtM * 1000)} mm`,
        materialGrade: form.materialGrade.trim(),
        finish: form.finish.trim(),
        description: form.description.trim(),
        price: Math.max(0, Number(form.price) || 0),
        isQuotationOnly: form.isQuotationOnly,
        visibility: form.visibility,
        images: form.images,
      });
      onSuccess('3D Showroom & Planner product settings saved and synced live.');
      setEditingId(null);
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to save 3D equipment configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEquip.name.trim()) {
      setError('Equipment name is required.');
      return;
    }
    const lenM = mmStrToM(newEquip.lengthMm);
    const widM = mmStrToM(newEquip.widthMm);
    const hgtM = mmStrToM(newEquip.heightMm);
    if (!lenM || !widM || !hgtM) {
      setError('Default Length, Breadth, and Height must be positive numbers.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const cat = categories.find((c) => c.id === newEquip.categoryId);
      const numericPrice = Math.max(0, Number(newEquip.price) || 0);
      await api.saveProduct(
        {
          name: newEquip.name.trim(),
          sku: newEquip.sku.trim() || undefined,
          categoryId: newEquip.categoryId,
          categoryName: cat?.name || newEquip.plannerCategory,
          plannerCategory: newEquip.plannerCategory,
          model3dArchetype: newEquip.model3dArchetype,
          model3dUrl: newEquip.model3dUrl.trim() || undefined,
          model3dName: newEquip.model3dName.trim() || undefined,
          showroomEnabled: true,
          plannerEnabled: true,
          plannerDimensions: {
            lengthM: lenM,
            widthM: widM,
            heightM: hgtM,
            minLengthM: mmStrToM(newEquip.minLengthMm),
            maxLengthM: mmStrToM(newEquip.maxLengthMm),
            minWidthM: mmStrToM(newEquip.minWidthMm),
            maxWidthM: mmStrToM(newEquip.maxWidthMm),
            minHeightM: mmStrToM(newEquip.minHeightMm),
            maxHeightM: mmStrToM(newEquip.maxHeightMm),
            allowResize: newEquip.allowResize,
          },
          dimensions: `${newEquip.lengthMm} x ${newEquip.widthMm} x ${newEquip.heightMm} mm`,
          materialGrade: newEquip.materialGrade.trim(),
          finish: newEquip.finish.trim(),
          price: numericPrice,
          isQuotationOnly: newEquip.isQuotationOnly || numericPrice === 0,
          description: newEquip.description.trim(),
          images: newEquip.imageUrl.trim() ? [newEquip.imageUrl.trim()] : [],
          visibility: 'Published',
        },
        adminName
      );
      onSuccess(`Added "${newEquip.name.trim()}" to the live 3D Showroom & Setup Planner Equipment Library.`);
      setAddModalOpen(false);
      setNewEquip((prev) => ({ ...prev, name: '', sku: '', description: '', model3dUrl: '', model3dName: '', imageUrl: '' }));
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to add new equipment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Box className="w-5 h-5 text-sky-600" />
            <span>3D Showroom &amp; Planner Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete catalog integration control: upload .GLB/.GLTF models, verify exact L×B×H dimensions, control resize/rotate/duplicate permissions, and audit every website product across 3D Showroom &amp; 3D Setup Planner.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 font-bold">
            Showroom &amp; Planner: {auditReport.totalLinkedToShowroom} / {auditReport.totalWebsiteProducts}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
            Verified .GLB: {auditReport.totalVerified3dModels}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold">
            Awaiting Dims: {auditReport.totalAwaitingDimensionVerification}
          </span>
        </div>
      </div>

      {/* Unified Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'library'
                ? 'bg-sky-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Product 3D Library ({auditReport.totalWebsiteProducts})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('missing')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'missing'
                ? 'bg-amber-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Missing Models &amp; Unverified Dims ({missingAttentionProducts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Catalog Integration Audit</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('planner')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'planner'
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>Planner Quotations &amp; Designs</span>
          </button>
        </div>

        {(activeTab === 'library' || activeTab === 'missing') && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAddModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New 3D Equipment</span>
          </button>
        )}
      </div>

      {activeTab === 'planner' ? (
        <SetupPlannerAdmin
          embedded
          products={products}
          onRefreshAll={onRefresh}
          onSuccess={onSuccess}
          onOpenQuotationsTab={onOpenQuotationsTab}
        />
      ) : activeTab === 'audit' ? (
        <div className="space-y-4">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Total Website Products</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{auditReport.totalWebsiteProducts}</div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                {auditReport.duplicateIds.length === 0 ? '0 Duplicates Verified' : `${auditReport.duplicateIds.length} Duplicate IDs`}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Linked to 3D Showroom &amp; Planner</div>
              <div className="text-2xl font-extrabold text-sky-700 mt-1">
                {auditReport.totalLinkedToShowroom} / {auditReport.totalLinkedToPlanner}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Showroom: {auditReport.totalLinkedToShowroom} · Planner: {auditReport.totalLinkedToPlanner}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">3D CAD (.GLB) Status</div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">{auditReport.totalVerified3dModels} Verified</div>
              <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                {auditReport.totalApproximate3dModels} Indicative · {auditReport.totalAwaiting3dModels} Awaiting .GLB
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Dimension Verification</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{auditReport.totalVerifiedDimensions} Verified</div>
              <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                {auditReport.totalAwaitingDimensionVerification} Awaiting Dimension Verification
              </div>
            </div>
          </div>

          {/* Category-wise Audit Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                Category-Wise Catalog Integration Comparison ({auditReport.byCategory.length} Categories)
              </h3>
              <span className="text-[11px] text-slate-500">
                Single Source of Truth · New products auto-link to 3D Showroom &amp; Planner
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">Catalog Category</th>
                    <th className="px-3 py-2.5 text-center">Catalog Total</th>
                    <th className="px-3 py-2.5 text-center">In 3D Showroom</th>
                    <th className="px-3 py-2.5 text-center">In 3D Planner</th>
                    <th className="px-3 py-2.5 text-center">Verified .GLB</th>
                    <th className="px-3 py-2.5 text-center">Indicative 3D</th>
                    <th className="px-3 py-2.5 text-center">Verified Dims</th>
                    <th className="px-3 py-2.5 text-center">Awaiting Dims</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditReport.byCategory.map((cat) => (
                    <tr key={cat.categoryId} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-bold text-slate-900">{cat.categoryName}</td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold">{cat.totalProducts}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-sky-700 font-bold">{cat.showroomLinked}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-emerald-700 font-bold">{cat.plannerLinked}</td>
                      <td className="px-3 py-2.5 text-center font-mono">{cat.verifiedGlbModels}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-600">{cat.indicative3dModels}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-emerald-700">{cat.verifiedDimensions}</td>
                      <td className="px-3 py-2.5 text-center font-mono">
                        {cat.awaitingDimensionVerification > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                            {cat.awaitingDimensionVerification}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'missing' ? (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-extrabold">Missing 3D CAD (.GLB) Models &amp; Unverified Dimensions Queue</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                {auditReport.totalAwaitingDimensionVerification} products currently lack verified catalog dimensions (flagged as &ldquo;Dimensions Not Verified&rdquo; / indicative approximate models). {auditReport.totalAwaiting3dModels} products are awaiting custom .GLB/.GLTF uploads. Click any row to update the existing product record directly without creating duplicates.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Product &amp; SKU</th>
                    <th className="px-4 py-3">Catalog Category</th>
                    <th className="px-4 py-3">3D Model Status</th>
                    <th className="px-4 py-3">Dimension Verification</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {missingAttentionProducts.map(({ product: p, integrity }) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{p.sku}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 font-semibold">{p.categoryName}</td>
                      <td className="px-4 py-2.5">
                        {integrity.hasVerified3dModel ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                            Verified .GLB
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-bold text-[10px]">
                            Awaiting .GLB (Indicative 3D)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {integrity.hasVerifiedDimensions ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                            Verified ({p.dimensions || 'Admin Approved'})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px]">
                            Dimensions Not Verified
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => startEdit(p)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-sky-700 text-white font-bold cursor-pointer"
                        >
                          Upload .GLB / Verify Dims
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-2.5 rounded-xl text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Search & Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search equipment by name, SKU, 3D archetype, or category..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Catalog Categories ({auditReport.totalWebsiteProducts})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All 8 Equipment Groups</option>
              {EQUIPMENT_LIBRARY_GROUPS.map((grp) => (
                <option key={grp} value={grp}>
                  {grp}
                </option>
              ))}
            </select>
            <select
              value={modelStatusFilter}
              onChange={(e) => setModelStatusFilter(e.target.value as any)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All 3D Model Status</option>
              <option value="verified_glb">Verified CAD (.GLB) ({auditReport.totalVerified3dModels})</option>
              <option value="awaiting_glb">Awaiting .GLB / Indicative ({auditReport.totalAwaiting3dModels})</option>
            </select>
            <select
              value={dimStatusFilter}
              onChange={(e) => setDimStatusFilter(e.target.value as any)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Verification Status</option>
              <option value="verified">Dimensions Verified ({auditReport.totalVerifiedDimensions})</option>
              <option value="unverified">Dimensions Not Verified ({auditReport.totalAwaitingDimensionVerification})</option>
            </select>
          </div>

          {/* Configure Existing Equipment Drawer */}
          {editingId && (
            <div className="bg-white border-2 border-sky-500 rounded-2xl p-5 shadow-md space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Configure 3D Equipment — {form.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Updates 3D Showroom, 3D Kitchen Setup Planner, and live customer catalog immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left Column: Identity, Visibility, 3D Model & Dimensions */}
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">Equipment Name</label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Catalog Category</label>
                      <select
                        value={form.categoryId}
                        onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">3D Library Group</label>
                      <select
                        value={form.plannerCategory}
                        onChange={(e) => setForm((f) => ({ ...f, plannerCategory: e.target.value }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {EQUIPMENT_LIBRARY_GROUPS.map((grp) => (
                          <option key={grp} value={grp}>
                            {grp}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Toggles & Display Order */}
                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold">
                      <span>3D Showroom</span>
                      <input
                        type="checkbox"
                        checked={form.showroomEnabled}
                        onChange={(e) => setForm((f) => ({ ...f, showroomEnabled: e.target.checked }))}
                        className="accent-sky-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold">
                      <span>3D Planner</span>
                      <input
                        type="checkbox"
                        checked={form.plannerEnabled}
                        onChange={(e) => setForm((f) => ({ ...f, plannerEnabled: e.target.checked }))}
                        className="accent-emerald-600"
                      />
                    </label>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <label className="block text-[10px] font-bold text-slate-500">Display Order</label>
                      <input
                        type="number"
                        min={0}
                        value={form.showroomOrder}
                        onChange={(e) => setForm((f) => ({ ...f, showroomOrder: e.target.value }))}
                        placeholder="Auto"
                        className="w-full text-xs font-mono font-bold bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 3D Archetype & Custom GLB Upload */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Parametric 3D Equipment Archetype (29 Commercial Kitchen Models)
                    </label>
                    <select
                      value={form.model3dArchetype}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, model3dArchetype: e.target.value as Equipment3DArchetype }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                    >
                      {ARCHETYPE_OPTIONS.map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Custom CAD / 3D Model (.GLB / .GLTF) — Overrides Parametric 3D when Provided
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={
                          form.model3dUrl.startsWith('data:')
                            ? `[Uploaded: ${form.model3dName || 'model.glb'}]`
                            : form.model3dUrl
                        }
                        onChange={(e) => setForm((f) => ({ ...f, model3dUrl: e.target.value, model3dName: '' }))}
                        placeholder="https://.../equipment.glb"
                        className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                      />
                      <label className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload .GLB</span>
                        <input type="file" accept=".glb,.gltf" onChange={(e) => handleGlbUpload(e, 'edit')} className="hidden" />
                      </label>
                      {form.model3dUrl && (
                        <button
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, model3dUrl: '', model3dName: '' }))}
                          className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Remove uploaded 3D model"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Default & Min/Max L / B / H Dimensions with Unit Switcher & Verification */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                        <Ruler className="w-3.5 h-3.5 text-sky-600" />
                        <span>3D Equipment Dimensions ({dimInputUnit})</span>
                      </span>
                      <div className="inline-flex items-center bg-white border border-slate-300 rounded-lg p-0.5 text-[10px] font-bold">
                        {(['mm', 'cm', 'in', 'ft'] as PlannerUnit[]).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => handleChangeDimInputUnit(u)}
                            className={`px-2 py-0.5 rounded cursor-pointer ${
                              dimInputUnit === u ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Default L ({dimInputUnit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={form.lengthMm}
                          onChange={(e) => setForm((f) => ({ ...f, lengthMm: e.target.value }))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Default B ({dimInputUnit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={form.widthMm}
                          onChange={(e) => setForm((f) => ({ ...f, widthMm: e.target.value }))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Default H ({dimInputUnit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={form.heightMm}
                          onChange={(e) => setForm((f) => ({ ...f, heightMm: e.target.value }))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono font-bold bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-6 gap-1.5">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500">Min L</label>
                        <input
                          type="number"
                          step="any"
                          value={form.minLengthMm}
                          onChange={(e) => setForm((f) => ({ ...f, minLengthMm: e.target.value }))}
                          className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500">Max L</label>
                        <input
                          type="number"
                          step="any"
                          value={form.maxLengthMm}
                          onChange={(e) => setForm((f) => ({ ...f, maxLengthMm: e.target.value }))}
                          className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500">Min B</label>
                        <input
                          type="number"
                          step="any"
                          value={form.minWidthMm}
                          onChange={(e) => setForm((f) => ({ ...f, minWidthMm: e.target.value }))}
                          className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500">Max B</label>
                        <input
                          type="number"
                          step="any"
                          value={form.maxWidthMm}
                          onChange={(e) => setForm((f) => ({ ...f, maxWidthMm: e.target.value }))}
                          className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500">Min H</label>
                        <input
                          type="number"
                          step="any"
                          value={form.minHeightMm}
                          onChange={(e) => setForm((f) => ({ ...f, minHeightMm: e.target.value }))}
                          className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500">Max H</label>
                        <input
                          type="number"
                          step="any"
                          value={form.maxHeightMm}
                          onChange={(e) => setForm((f) => ({ ...f, maxHeightMm: e.target.value }))}
                          className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                    </div>

                    {/* Verification, Permissions & Optional Approved Operating Clearance */}
                    <div className="pt-2 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <label className="flex items-center gap-1.5 font-bold text-emerald-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.dimensionsVerified}
                          onChange={(e) => setForm((f) => ({ ...f, dimensionsVerified: e.target.checked }))}
                          className="accent-emerald-600"
                        />
                        <span>Dims Verified</span>
                      </label>
                      <label className="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.allowResize}
                          onChange={(e) => setForm((f) => ({ ...f, allowResize: e.target.checked }))}
                          className="accent-sky-600"
                        />
                        <span>Allow Resize</span>
                      </label>
                      <label className="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.allowRotate}
                          onChange={(e) => setForm((f) => ({ ...f, allowRotate: e.target.checked }))}
                          className="accent-sky-600"
                        />
                        <span>Allow Rotate</span>
                      </label>
                      <label className="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.allowDuplicate}
                          onChange={(e) => setForm((f) => ({ ...f, allowDuplicate: e.target.checked }))}
                          className="accent-sky-600"
                        />
                        <span>Allow Duplicate</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Approved Operating Clearance (mm, optional)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={form.operatingClearanceMm}
                          onChange={(e) => setForm((f) => ({ ...f, operatingClearanceMm: e.target.value }))}
                          placeholder="Leave blank if none"
                          className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Publish Visibility
                        </label>
                        <select
                          value={form.visibility}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              visibility: e.target.value as 'Published' | 'Unpublished' | 'Draft',
                            }))
                          }
                          className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-bold bg-white"
                        >
                          <option value="Published">Published (Live)</option>
                          <option value="Unpublished">Unpublished (Hidden)</option>
                          <option value="Draft">Draft</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Material, Finish, Pricing, Specs & Photos */}
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Material Grade</label>
                      <input
                        type="text"
                        value={form.materialGrade}
                        onChange={(e) => setForm((f) => ({ ...f, materialGrade: e.target.value }))}
                        placeholder="SS 304 Food Grade"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Surface Finish</label>
                      <input
                        type="text"
                        value={form.finish}
                        onChange={(e) => setForm((f) => ({ ...f, finish: e.target.value }))}
                        placeholder="Matte Brushed Stainless"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Price (INR, 0 = Request)</label>
                      <input
                        type="number"
                        min={0}
                        value={form.price}
                        onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div className="flex items-end pb-1.5">
                      <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.isQuotationOnly}
                          onChange={(e) => setForm((f) => ({ ...f, isQuotationOnly: e.target.checked }))}
                          className="accent-amber-600"
                        />
                        <span>Price on Request (Quote Only)</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Catalog Dimensions Label</label>
                    <input
                      type="text"
                      value={form.dimensions}
                      onChange={(e) => setForm((f) => ({ ...f, dimensions: e.target.value }))}
                      placeholder="e.g. 48 x 30 x 34 inches"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Description / Engineering Specs</label>
                    <textarea
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  {/* Product Gallery Images */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-700">Product Photos ({form.images.length})</label>
                      <label className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input type="file" accept="image/*" onChange={handleImageFileUpload} className="hidden" />
                      </label>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={form.newImageUrl}
                        onChange={(e) => setForm((f) => ({ ...f, newImageUrl: e.target.value }))}
                        placeholder="Or paste HTTPS image URL..."
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (form.newImageUrl.trim()) {
                            setForm((f) => ({ ...f, images: [...f.images, f.newImageUrl.trim()], newImageUrl: '' }));
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {form.images.map((img, idx) => (
                        <div key={idx} className="relative group border border-slate-200 rounded-lg p-1 bg-slate-50">
                          <img src={img} alt="" className="w-full h-14 object-contain" />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== idx) }))
                            }
                            className="absolute top-1 right-1 bg-rose-600 text-white rounded p-0.5 cursor-pointer"
                            title="Remove image"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save 3D Equipment Settings'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Equipment Library Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Equipment</th>
                    <th className="px-4 py-3">Library Group &amp; Category</th>
                    <th className="px-4 py-3">3D Model / Archetype</th>
                    <th className="px-4 py-3">Default Size (L×B×H)</th>
                    <th className="px-4 py-3">Resize</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const isEnabled = p.showroomEnabled !== false;
                    const resolved = resolveEquipmentDimensionsM(p);
                    const integrity = getProduct3DIntegrityStatus(p);
                    const arch = inferEquipmentArchetype(p);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                              {p.images?.[0] ? (
                                <img src={p.images[0]} alt={p.name} className="w-full h-full object-contain p-0.5" />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {p.sku} {p.showroomOrder !== undefined ? `· #${p.showroomOrder}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{inferPlannerCategory(p)}</div>
                          <div className="text-[10px] text-slate-500">{p.categoryName}</div>
                        </td>
                        <td className="px-4 py-3">
                          {integrity.hasVerified3dModel ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                              <CheckCircle2 className="w-3 h-3" /> Verified .GLB
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-semibold text-[11px]">
                              <Box className="w-3 h-3" /> Indicative · {ARCHETYPE_LABELS[arch]}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                          <div>
                            {Math.round(resolved.lengthM * 1000)} × {Math.round(resolved.widthM * 1000)} ×{' '}
                            {Math.round(resolved.heightM * 1000)} mm
                          </div>
                          <div className="text-[10px] mt-0.5">
                            {integrity.hasVerifiedDimensions ? (
                              <span className="text-emerald-700 font-sans font-bold">Verified</span>
                            ) : (
                              <span className="text-amber-700 font-sans font-bold">Dimensions Not Verified</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {resolved.allowResize ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              <Unlock className="w-3 h-3" /> Editable
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                              <Lock className="w-3 h-3" /> Locked
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleToggleShowroomQuick(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${
                              isEnabled
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {isEnabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            <span>{isEnabled ? 'Live' : 'Hidden'}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-sky-700 text-white font-bold cursor-pointer"
                          >
                            Configure 3D
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add New 3D Equipment Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between sticky top-0 z-10">
              <div>
                <h3 className="text-sm font-extrabold">Add New Commercial Kitchen Equipment to 3D Library</h3>
                <p className="text-[11px] text-slate-300">
                  Creates a live product automatically available in 3D Showroom, 3D Setup Planner, and Catalog.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEquipment} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Equipment Name *</label>
                  <input
                    type="text"
                    required
                    value={newEquip.name}
                    onChange={(e) => setNewEquip((n) => ({ ...n, name: e.target.value }))}
                    placeholder="e.g. Heavy Duty 3-Burner Chinese Wok Range"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catalog Category</label>
                  <select
                    value={newEquip.categoryId}
                    onChange={(e) =>
                      setNewEquip((n) => ({ ...n, categoryId: e.target.value as Product['categoryId'] }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">3D Library Group</label>
                  <select
                    value={newEquip.plannerCategory}
                    onChange={(e) => setNewEquip((n) => ({ ...n, plannerCategory: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {EQUIPMENT_LIBRARY_GROUPS.map((grp) => (
                      <option key={grp} value={grp}>
                        {grp}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">3D Equipment Archetype</label>
                  <select
                    value={newEquip.model3dArchetype}
                    onChange={(e) =>
                      setNewEquip((n) => ({ ...n, model3dArchetype: e.target.value as Equipment3DArchetype }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    {ARCHETYPE_OPTIONS.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Default & Min/Max Dimensions */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-800">Default &amp; Allowed Dimensions (mm)</span>
                  <label className="flex items-center gap-1.5 font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newEquip.allowResize}
                      onChange={(e) => setNewEquip((n) => ({ ...n, allowResize: e.target.checked }))}
                      className="accent-sky-600"
                    />
                    <span>Customer Editable</span>
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Default L (mm)</label>
                    <input
                      type="number"
                      required
                      value={newEquip.lengthMm}
                      onChange={(e) => setNewEquip((n) => ({ ...n, lengthMm: e.target.value }))}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Default B (mm)</label>
                    <input
                      type="number"
                      required
                      value={newEquip.widthMm}
                      onChange={(e) => setNewEquip((n) => ({ ...n, widthMm: e.target.value }))}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Default H (mm)</label>
                    <input
                      type="number"
                      required
                      value={newEquip.heightMm}
                      onChange={(e) => setNewEquip((n) => ({ ...n, heightMm: e.target.value }))}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Material Grade</label>
                  <input
                    type="text"
                    value={newEquip.materialGrade}
                    onChange={(e) => setNewEquip((n) => ({ ...n, materialGrade: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Price (INR, 0 = Quote Only)</label>
                  <input
                    type="number"
                    min={0}
                    value={newEquip.price}
                    onChange={(e) => setNewEquip((n) => ({ ...n, price: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Optional .GLB/.GLTF 3D File</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={
                        newEquip.model3dUrl.startsWith('data:')
                          ? `[Uploaded: ${newEquip.model3dName}]`
                          : newEquip.model3dUrl
                      }
                      onChange={(e) => setNewEquip((n) => ({ ...n, model3dUrl: e.target.value }))}
                      placeholder="Leave empty to use parametric 3D archetype"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                    />
                    <label className="px-3 py-2 rounded-lg bg-slate-900 text-white font-bold flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload .GLB</span>
                      <input type="file" accept=".glb,.gltf" onChange={(e) => handleGlbUpload(e, 'new')} className="hidden" />
                    </label>
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={newEquip.description}
                    onChange={(e) => setNewEquip((n) => ({ ...n, description: e.target.value }))}
                    placeholder="Key construction specifications and commercial kitchen application..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>{saving ? 'Adding...' : 'Add to 3D Equipment Library'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
