import React, { useMemo, useState } from 'react';
import {
  Wrench,
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Globe,
  X,
  Upload,
  Image as ImageIcon,
  Save,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Phone,
  Mail,
  Star,
  Layers,
} from 'lucide-react';
import { CRMLead, Product, ProductModelOption, UserSession, WebsiteSettings } from '../../types';
import { api } from '../../utils/api';
import {
  CUSTOM_FABRICATION_CATEGORY_ID,
  filterCustomFabricationEnquiries,
  formatMachinePrice,
  getAdminCustomFabricationProducts,
  isPriceOnRequest,
  reorderCustomFabricationProducts,
} from '../../utils/customFabrication';
import { toMailtoHref, toTelHref } from '../../utils/companyProfile';

interface CustomFabricationAdminProps {
  products: Product[];
  crmLeads: CRMLead[];
  currentUser: UserSession;
  settings: WebsiteSettings;
  onRefreshData: () => Promise<void>;
  onNavigateWebsite: (view?: string) => void;
}

interface SpecRow {
  key: string;
  value: string;
}

interface MachineFormState {
  id?: string;
  name: string;
  sku: string;
  modelNumber: string;
  subcategory: string;
  hsnCode: string;
  shortDescription: string;
  description: string;
  priceOnRequest: boolean;
  price: string;
  discountPrice: string;
  gstRate: string;
  availability: NonNullable<Product['availability']>;
  stockQuantity: string;
  unit: string;
  visibility: NonNullable<Product['visibility']>;
  sortOrder: string;
  materialGrade: string;
  sheetThickness: string;
  dimensions: string;
  capacity: string;
  powerFuelType: string;
  motorPower: string;
  powerSupply: string;
  weight: string;
  warranty: string;
  images: string[];
  specRows: SpecRow[];
  models: ProductModelOption[];
}

function createEmptyForm(nextSortOrder: number): MachineFormState {
  return {
    name: '',
    sku: `KK-CF-${String(nextSortOrder).padStart(2, '0')}`,
    modelNumber: '',
    subcategory: 'Custom Fabrication',
    hsnCode: '84388090',
    shortDescription: '',
    description: '',
    priceOnRequest: true,
    price: '',
    discountPrice: '',
    gstRate: '18',
    availability: 'Made to Order',
    stockQuantity: '0',
    unit: 'Unit',
    visibility: 'Published',
    sortOrder: String(nextSortOrder),
    materialGrade: '',
    sheetThickness: '',
    dimensions: '',
    capacity: '',
    powerFuelType: '',
    motorPower: '',
    powerSupply: '',
    weight: '',
    warranty: '',
    images: [],
    specRows: [],
    models: [],
  };
}

function productToForm(p: Product): MachineFormState {
  const por = isPriceOnRequest(p);
  return {
    id: p.id,
    name: p.name,
    sku: p.sku || '',
    modelNumber: p.modelNumber || '',
    subcategory: p.subcategory || 'Custom Fabrication',
    hsnCode: p.hsnCode || '84388090',
    shortDescription: p.shortDescription || '',
    description: p.description || '',
    priceOnRequest: por,
    price: !por && p.price > 0 ? String(p.price) : '',
    discountPrice: p.discountPrice && p.discountPrice > 0 ? String(p.discountPrice) : '',
    gstRate: String(p.gstRate || 18),
    availability: p.availability || 'Made to Order',
    stockQuantity: String(p.stockQuantity ?? 0),
    unit: p.unit || 'Unit',
    visibility: p.visibility || 'Published',
    sortOrder: String(p.sortOrder ?? 1),
    materialGrade: p.materialGrade || '',
    sheetThickness: p.sheetThickness || '',
    dimensions: p.dimensions || '',
    capacity: p.capacity || '',
    powerFuelType: p.powerFuelType || '',
    motorPower: p.motorPower || '',
    powerSupply: p.powerSupply || '',
    weight: p.weight || '',
    warranty: p.warranty || '',
    images: Array.isArray(p.images) ? [...p.images] : [],
    specRows: Object.entries(p.specifications || {}).map(([key, value]) => ({
      key,
      value: String(value ?? ''),
    })),
    models: Array.isArray(p.models) ? p.models.map((m) => ({ ...m })) : [],
  };
}

const LEAD_STAGES: CRMLead['stage'][] = [
  'New',
  'Contacted',
  'Qualified',
  'Quotation Sent',
  'Negotiation',
  'Won',
  'Lost',
];

export const CustomFabricationAdmin: React.FC<CustomFabricationAdminProps> = ({
  products,
  crmLeads,
  currentUser,
  onRefreshData,
  onNavigateWebsite,
}) => {
  const [activeTab, setActiveTab] = useState<'machines' | 'enquiries'>('machines');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'Published' | 'Unpublished'>('all');

  // Editor Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState<MachineFormState>(() => createEmptyForm(1));
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const cfProducts = useMemo(() => getAdminCustomFabricationProducts(products), [products]);
  const cfEnquiries = useMemo(
    () => filterCustomFabricationEnquiries(crmLeads, cfProducts),
    [crmLeads, cfProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cfProducts.filter((p) => {
      if (visibilityFilter === 'Published' && p.visibility === 'Unpublished') return false;
      if (visibilityFilter === 'Unpublished' && p.visibility !== 'Unpublished') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.subcategory || '').toLowerCase().includes(q)
      );
    });
  }, [cfProducts, searchQuery, visibilityFilter]);

  const showBanner = (type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => setStatusBanner(null), 4500);
  };

  const openAddModal = () => {
    const maxOrder = cfProducts.reduce((max, p) => Math.max(max, p.sortOrder || 0), 0);
    setForm(createEmptyForm(maxOrder + 1));
    setImageUrlInput('');
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setForm(productToForm(product));
    setImageUrlInput('');
    setIsModalOpen(true);
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        showBanner('error', `Image "${file.name}" exceeds 5MB limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        setForm((prev) => ({ ...prev, images: [...prev.images, dataUrl] }));
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    setForm((prev) => ({ ...prev, images: [...prev.images, trimmed] }));
    setImageUrlInput('');
  };

  const handleSetPrimaryImage = (idx: number) => {
    setForm((prev) => {
      if (idx <= 0 || idx >= prev.images.length) return prev;
      const next = [...prev.images];
      const [chosen] = next.splice(idx, 1);
      next.unshift(chosen);
      return { ...prev, images: next };
    });
  };

  const handleRemoveImage = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showBanner('error', 'Machine name is required.');
      return;
    }

    setIsSaving(true);
    try {
      const specsMap: Record<string, string> = {};
      form.specRows.forEach((row) => {
        const k = row.key.trim();
        const v = row.value.trim();
        if (k && v) specsMap[k] = v;
      });

      const cleanedModels: ProductModelOption[] = form.models
        .filter((m) => m.name.trim().length > 0)
        .map((m, idx) => ({
          id: m.id || `mod-${Date.now()}-${idx}`,
          name: m.name.trim(),
          capacity: m.capacity?.trim() || undefined,
          priceOnRequest: Boolean(m.priceOnRequest || !m.price || m.price <= 0),
          price: m.priceOnRequest ? 0 : Number(m.price) || 0,
          notes: m.notes?.trim() || undefined,
        }));

      const numericPrice = form.priceOnRequest ? 0 : Math.max(0, Number(form.price) || 0);
      const isPOR = form.priceOnRequest || numericPrice <= 0;

      const payload: Partial<Product> = {
        id: form.id,
        name: form.name.trim(),
        sku: form.sku.trim() || `KK-CF-${Date.now().toString().slice(-4)}`,
        modelNumber: form.modelNumber.trim() || form.sku.trim() || 'KK-CF',
        categoryId: CUSTOM_FABRICATION_CATEGORY_ID,
        categoryName: 'Custom Fabrication',
        subcategory: form.subcategory.trim() || 'Custom Fabrication',
        hsnCode: form.hsnCode.trim() || '84388090',
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim() || form.shortDescription.trim(),
        price: numericPrice,
        discountPrice:
          !isPOR && form.discountPrice.trim() ? Number(form.discountPrice) : undefined,
        gstRate: Number(form.gstRate) || 18,
        isQuotationOnly: isPOR,
        purchaseMode: isPOR ? 'price_on_request' : 'add_to_cart',
        availability: form.availability,
        stockQuantity: Math.max(0, Number(form.stockQuantity) || 0),
        lowStockThreshold: 0,
        unit: form.unit.trim() || 'Unit',
        visibility: form.visibility,
        sortOrder: Math.max(1, Number(form.sortOrder) || 1),
        materialGrade: form.materialGrade.trim(),
        sheetThickness: form.sheetThickness.trim(),
        dimensions: form.dimensions.trim(),
        capacity: form.capacity.trim(),
        powerFuelType: form.powerFuelType.trim(),
        motorPower: form.motorPower.trim(),
        powerSupply: form.powerSupply.trim(),
        weight: form.weight.trim(),
        warranty: form.warranty.trim(),
        images: form.images,
        specifications: specsMap,
        models: cleanedModels,
      };

      await api.saveProduct(payload, currentUser.name);
      await onRefreshData();
      setIsModalOpen(false);
      showBanner('success', `Saved "${payload.name}" in Custom Fabrication catalog.`);
    } catch (err: any) {
      showBanner('error', err.message || 'Failed to save machine.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleVisibility = async (product: Product) => {
    const nextVis = product.visibility === 'Unpublished' ? 'Published' : 'Unpublished';
    try {
      await api.updateProduct(product.id, { visibility: nextVis }, currentUser.name);
      await onRefreshData();
      showBanner('success', `"${product.name}" is now ${nextVis}.`);
    } catch (err: any) {
      showBanner('error', err.message || 'Could not update visibility.');
    }
  };

  const handleMoveOrder = async (productId: string, direction: 'up' | 'down') => {
    setIsReordering(true);
    try {
      const updates = reorderCustomFabricationProducts(products, productId, direction);
      await api.reorderProducts(updates, currentUser.name);
      await onRefreshData();
      showBanner('success', 'Custom Fabrication display order updated.');
    } catch (err: any) {
      showBanner('error', err.message || 'Failed to update display order.');
    } finally {
      setIsReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteProduct(deleteTarget.id, currentUser.name);
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      await onRefreshData();
      showBanner('success', `Deleted "${removedName}" from Custom Fabrication.`);
    } catch (err: any) {
      showBanner('error', err.message || 'Could not delete machine.');
    }
  };

  const handleUpdateEnquiryStage = async (lead: CRMLead, newStage: CRMLead['stage']) => {
    try {
      await api.saveCRMLead({ ...lead, stage: newStage }, currentUser.name);
      await onRefreshData();
      showBanner('success', `Enquiry "${lead.title}" updated to ${newStage}.`);
    } catch (err: any) {
      showBanner('error', err.message || 'Could not update enquiry status.');
    }
  };

  const publishedCount = cfProducts.filter((p) => p.visibility !== 'Unpublished').length;
  const priceOnRequestCount = cfProducts.filter((p) => isPriceOnRequest(p)).length;
  const fixedPriceCount = cfProducts.length - priceOnRequestCount;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5" />
            <span>Admin Dashboard → Product Management → Custom Fabrication</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Custom Fabrication Machinery Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Add, edit, price, upload images, configure specifications &amp; models, reorder, publish/unpublish machines, and manage product enquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateWebsite('custom-fabrication')}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-blue-600" />
            <span>View Live Page</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Custom Fabrication Machine</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {statusBanner && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold text-slate-500">Total Machines</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{cfProducts.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold text-slate-500">Published Live</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{publishedCount}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold text-slate-500">Price on Request / Fixed</div>
          <div className="text-2xl font-black text-[#1e3a8a] mt-1">
            {priceOnRequestCount} <span className="text-sm font-bold text-slate-400">/ {fixedPriceCount}</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold text-slate-500">Product Enquiries</div>
          <div className="text-2xl font-black text-amber-600 mt-1">{cfEnquiries.length}</div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('machines')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'machines'
              ? 'bg-[#1e3a8a] text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Machines &amp; Catalog ({cfProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('enquiries')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'enquiries'
              ? 'bg-[#1e3a8a] text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Product Enquiries ({cfEnquiries.length})</span>
        </button>
      </div>

      {/* TAB 1: Machines & Catalog */}
      {activeTab === 'machines' && (
        <div className="space-y-4">
          {/* Search & Visibility Filter */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Filter Custom Fabrication machines"
                placeholder="Search by machine name, SKU, or subcategory..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              {(['all', 'Published', 'Unpublished'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setVisibilityFilter(status)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    visibilityFilter === status
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status === 'all' ? 'All' : status}
                </button>
              ))}
            </div>
          </div>

          {/* Machines Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-3 px-3 w-24">Order</th>
                    <th className="py-3 px-4">Machine &amp; SKU</th>
                    <th className="py-3 px-4">Pricing</th>
                    <th className="py-3 px-4 text-center">Specs / Models</th>
                    <th className="py-3 px-4 text-center">Availability</th>
                    <th className="py-3 px-4 text-center">Visibility</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((prod, idx) => {
                    const isPublished = prod.visibility !== 'Unpublished';
                    const por = isPriceOnRequest(prod);
                    const specCount = Object.keys(prod.specifications || {}).length;
                    const modelCount = (prod.models || []).length;

                    return (
                      <tr key={prod.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1">
                            <span className="font-mono font-bold text-slate-500 w-6 text-center">
                              #{prod.sortOrder ?? idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={isReordering || idx === 0}
                              onClick={() => handleMoveOrder(prod.id, 'up')}
                              aria-label={`Move ${prod.name} up`}
                              className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-slate-700 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isReordering || idx === filteredProducts.length - 1}
                              onClick={() => handleMoveOrder(prod.id, 'down')}
                              aria-label={`Move ${prod.name} down`}
                              className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-slate-700 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {prod.images[0] ? (
                              <img
                                src={prod.images[0]}
                                alt={prod.name}
                                referrerPolicy="no-referrer"
                                className="w-12 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{prod.name}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {prod.sku} • {prod.images.length} {prod.images.length === 1 ? 'image' : 'images'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          {por ? (
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-bold text-[10px] border border-blue-200">
                              Price on Request
                            </span>
                          ) : (
                            <div className="font-mono font-bold text-slate-900">
                              {formatMachinePrice(prod)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="text-[11px] font-semibold text-slate-600">
                            {specCount} specs • {modelCount} models
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {prod.availability || 'Made to Order'}
                            {prod.stockQuantity > 0 ? ` (${prod.stockQuantity})` : ''}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleVisibility(prod)}
                            aria-label={isPublished ? `Unpublish ${prod.name}` : `Publish ${prod.name}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                              isPublished
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {isPublished ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            <span>{isPublished ? 'Published' : 'Unpublished'}</span>
                          </button>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(prod)}
                            aria-label={`Edit ${prod.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold rounded-lg text-[11px] cursor-pointer"
                          >
                            <Edit className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(prod)}
                            aria-label={`Delete ${prod.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg text-[11px] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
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

      {/* TAB 2: Product Enquiries */}
      {activeTab === 'enquiries' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {cfEnquiries.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-sm font-black text-slate-800">No Custom Fabrication Enquiries Yet</h3>
              <p className="text-xs text-slate-500">
                Customer enquiries submitted from Custom Fabrication product cards and detail pages will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {cfEnquiries.map((lead) => (
                <div
                  key={lead.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[10px] font-bold">
                        {lead.productName || lead.source}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(lead.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-slate-900">{lead.title}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="font-bold text-slate-800">
                        {lead.contactPerson}
                        {lead.companyName ? ` (${lead.companyName})` : ''}
                      </span>
                      {lead.phone && (
                        <a
                          href={toTelHref(lead.phone)}
                          className="inline-flex items-center gap-1 font-mono text-blue-700 hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{lead.phone}</span>
                        </a>
                      )}
                      {lead.email && (
                        <a
                          href={toMailtoHref(lead.email)}
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                        >
                          <Mail className="w-3 h-3" />
                          <span>{lead.email}</span>
                        </a>
                      )}
                      {lead.city && <span className="text-slate-500">• {lead.city}</span>}
                    </div>
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                      {lead.requirements}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor={`stage-${lead.id}`} className="text-[11px] font-bold text-slate-500">
                      Status:
                    </label>
                    <select
                      id={`stage-${lead.id}`}
                      value={lead.stage}
                      onChange={(e) =>
                        handleUpdateEnquiryStage(lead, e.target.value as CRMLead['stage'])
                      }
                      className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    >
                      {LEAD_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Machine Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cf-editor-title"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-2xl">
              <div>
                <h2 id="cf-editor-title" className="text-base font-black text-slate-900">
                  {form.id ? `Edit Custom Fabrication Machine: ${form.name}` : 'Add New Custom Fabrication Machine'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Changes publish directly to the live Custom Fabrication catalog and product detail page.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close machine editor"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSaveMachine} className="overflow-y-auto p-6 space-y-6 text-xs flex-1">
              {/* Section 1: Basic Info */}
              <div className="space-y-3">
                <h3 className="font-black text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                  1. Basic Machine Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="cf-edit-name" className="block font-semibold text-slate-700 mb-1">
                      Machine Name *
                    </label>
                    <input
                      id="cf-edit-name"
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      placeholder="e.g. Pulverizer"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-order" className="block font-semibold text-slate-700 mb-1">
                      Display Order
                    </label>
                    <input
                      id="cf-edit-order"
                      type="number"
                      min={1}
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-sku" className="block font-semibold text-slate-700 mb-1">
                      SKU Code
                    </label>
                    <input
                      id="cf-edit-sku"
                      type="text"
                      value={form.sku}
                      onChange={(e) => setForm({ ...form, sku: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-model" className="block font-semibold text-slate-700 mb-1">
                      Model Number
                    </label>
                    <input
                      id="cf-edit-model"
                      type="text"
                      value={form.modelNumber}
                      onChange={(e) => setForm({ ...form, modelNumber: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-subcat" className="block font-semibold text-slate-700 mb-1">
                      Subcategory / Line
                    </label>
                    <input
                      id="cf-edit-subcat"
                      type="text"
                      value={form.subcategory}
                      onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cf-edit-short" className="block font-semibold text-slate-700 mb-1">
                    Short Product Card Description
                  </label>
                  <input
                    id="cf-edit-short"
                    type="text"
                    value={form.shortDescription}
                    onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="Concise 1-2 sentence overview displayed on the product card"
                  />
                </div>

                <div>
                  <label htmlFor="cf-edit-desc" className="block font-semibold text-slate-700 mb-1">
                    Full Product Overview (Detail Page)
                  </label>
                  <textarea
                    id="cf-edit-desc"
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="Detailed engineering overview displayed on the machine detail page"
                  />
                </div>
              </div>

              {/* Section 2: Pricing, Stock & Publishing */}
              <div className="space-y-3">
                <h3 className="font-black text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                  2. Pricing, Availability &amp; Visibility
                </h3>

                <label className="inline-flex items-center gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.priceOnRequest}
                    onChange={(e) => setForm({ ...form, priceOnRequest: e.target.checked })}
                    className="w-4 h-4 accent-[#1e3a8a]"
                  />
                  <span className="font-bold text-slate-900">
                    Show &ldquo;Price on Request&rdquo; (Recommended when price depends on machine capacity/customization)
                  </span>
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {!form.priceOnRequest && (
                    <>
                      <div>
                        <label htmlFor="cf-edit-price" className="block font-semibold text-slate-700 mb-1">
                          Base Price (₹ INR)
                        </label>
                        <input
                          id="cf-edit-price"
                          type="number"
                          min={0}
                          value={form.price}
                          onChange={(e) => setForm({ ...form, price: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                          placeholder="e.g. 65000"
                        />
                      </div>
                      <div>
                        <label htmlFor="cf-edit-disc" className="block font-semibold text-slate-700 mb-1">
                          Offer Price (₹ Optional)
                        </label>
                        <input
                          id="cf-edit-disc"
                          type="number"
                          min={0}
                          value={form.discountPrice}
                          onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label htmlFor="cf-edit-gst" className="block font-semibold text-slate-700 mb-1">
                      GST Rate (%)
                    </label>
                    <input
                      id="cf-edit-gst"
                      type="number"
                      min={0}
                      max={28}
                      value={form.gstRate}
                      onChange={(e) => setForm({ ...form, gstRate: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-hsn" className="block font-semibold text-slate-700 mb-1">
                      HSN Code
                    </label>
                    <input
                      id="cf-edit-hsn"
                      type="text"
                      value={form.hsnCode}
                      onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-avail" className="block font-semibold text-slate-700 mb-1">
                      Availability
                    </label>
                    <select
                      id="cf-edit-avail"
                      value={form.availability}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          availability: e.target.value as NonNullable<Product['availability']>,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Made to Order">Made to Order</option>
                      <option value="In Stock">In Stock</option>
                      <option value="Available in 7-10 Days">Available in 7-10 Days</option>
                      <option value="Out of Stock">Out of Stock</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cf-edit-stock" className="block font-semibold text-slate-700 mb-1">
                      Stock Quantity
                    </label>
                    <input
                      id="cf-edit-stock"
                      type="number"
                      min={0}
                      value={form.stockQuantity}
                      onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="cf-edit-vis" className="block font-semibold text-slate-700 mb-1">
                      Website Visibility
                    </label>
                    <select
                      id="cf-edit-vis"
                      value={form.visibility}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          visibility: e.target.value as NonNullable<Product['visibility']>,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold"
                    >
                      <option value="Published">Published (Visible)</option>
                      <option value="Unpublished">Unpublished (Hidden)</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 3: Multiple Product Images */}
              <div className="space-y-3">
                <h3 className="font-black text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                  3. Machine Photographs ({form.images.length})
                </h3>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image(s)</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>

                  <div className="flex flex-1 min-w-[220px] gap-2">
                    <input
                      type="text"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="Or paste image path / URL..."
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Add URL
                    </button>
                  </div>
                </div>

                {form.images.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {form.images.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl.slice(0, 24)}-${idx}`}
                        className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
                      >
                        <img
                          src={imgUrl}
                          alt={`Preview ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover"
                        />
                        <div className="p-1.5 flex items-center justify-between gap-1 bg-white border-t border-slate-100">
                          {idx === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                              <Star className="w-3 h-3 fill-emerald-500 text-emerald-500" />
                              Primary
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryImage(idx)}
                              className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                            >
                              Set Primary
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            aria-label={`Remove image ${idx + 1}`}
                            className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 4: Technical Specifications Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="font-black text-slate-800 uppercase tracking-wide">
                    4. Technical Specifications (Admin-Editable)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        specRows: [...prev.specRows, { key: '', value: '' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Specification</span>
                  </button>
                </div>

                {form.specRows.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic">
                    No fixed specifications added yet. Add verified specs as needed (e.g., Motor Power, Production Capacity, Chamber Size).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {form.specRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={row.key}
                          onChange={(e) => {
                            const next = [...form.specRows];
                            next[idx] = { ...next[idx], key: e.target.value };
                            setForm({ ...form, specRows: next });
                          }}
                          placeholder="Parameter (e.g. Motor Rating)"
                          className="col-span-5 px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) => {
                            const next = [...form.specRows];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setForm({ ...form, specRows: next });
                          }}
                          placeholder="Value (e.g. 5 HP Three Phase)"
                          className="col-span-6 px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              specRows: form.specRows.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label={`Remove specification row ${idx + 1}`}
                          className="col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 5: Machine Capacity & Model Options */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="font-black text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-700" />
                    <span>5. Multiple Machine Models &amp; Capacities</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        models: [
                          ...prev.models,
                          {
                            id: `mod-${Date.now()}-${prev.models.length}`,
                            name: '',
                            capacity: '',
                            price: 0,
                            priceOnRequest: true,
                            notes: '',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Model / Capacity</span>
                  </button>
                </div>

                {form.models.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic">
                    Add optional machine variants (e.g. Standard, Semi-Automatic, Fully Automatic or hourly capacity models).
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {form.models.map((mod, idx) => (
                      <div
                        key={mod.id || idx}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <input
                          type="text"
                          value={mod.name}
                          onChange={(e) => {
                            const next = [...form.models];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setForm({ ...form, models: next });
                          }}
                          placeholder="Model Name (e.g. Heavy Duty 100 kg/hr)"
                          className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          value={mod.capacity || ''}
                          onChange={(e) => {
                            const next = [...form.models];
                            next[idx] = { ...next[idx], capacity: e.target.value };
                            setForm({ ...form, models: next });
                          }}
                          placeholder="Capacity"
                          className="sm:col-span-3 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                        <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(mod.priceOnRequest)}
                            onChange={(e) => {
                              const next = [...form.models];
                              next[idx] = {
                                ...next[idx],
                                priceOnRequest: e.target.checked,
                                price: e.target.checked ? 0 : next[idx].price,
                              };
                              setForm({ ...form, models: next });
                            }}
                          />
                          <span>POR</span>
                        </label>
                        {!mod.priceOnRequest ? (
                          <input
                            type="number"
                            min={0}
                            value={mod.price || ''}
                            onChange={(e) => {
                              const next = [...form.models];
                              next[idx] = { ...next[idx], price: Number(e.target.value) || 0 };
                              setForm({ ...form, models: next });
                            }}
                            placeholder="Price (₹)"
                            className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        ) : (
                          <span className="sm:col-span-2 text-[10px] font-bold text-blue-700">
                            Price on Request
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              models: form.models.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label={`Remove model ${idx + 1}`}
                          className="sm:col-span-1 p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg flex justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 6: Material & Construction Details */}
              <div className="space-y-3">
                <h3 className="font-black text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                  6. Material &amp; Construction Details (Optional)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Material Grade</label>
                    <input
                      type="text"
                      value={form.materialGrade}
                      onChange={(e) => setForm({ ...form, materialGrade: e.target.value })}
                      placeholder="e.g. SS 304 Food Grade"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Sheet / Frame Thickness</label>
                    <input
                      type="text"
                      value={form.sheetThickness}
                      onChange={(e) => setForm({ ...form, sheetThickness: e.target.value })}
                      placeholder="e.g. 16 SWG / Heavy MS"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Overall Dimensions</label>
                    <input
                      type="text"
                      value={form.dimensions}
                      onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                      placeholder="L x W x H"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Power / Fuel Type</label>
                    <input
                      type="text"
                      value={form.powerFuelType}
                      onChange={(e) => setForm({ ...form, powerFuelType: e.target.value })}
                      placeholder="Electric / LPG / Diesel"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Motor Power</label>
                    <input
                      type="text"
                      value={form.motorPower}
                      onChange={(e) => setForm({ ...form, motorPower: e.target.value })}
                      placeholder="e.g. 3 HP / 5 HP"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Warranty Coverage</label>
                    <input
                      type="text"
                      value={form.warranty}
                      onChange={(e) => setForm({ ...form, warranty: e.target.value })}
                      placeholder="e.g. 12 Months Manufacturing Warranty"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Footer Actions */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 disabled:opacity-60 text-white font-bold rounded-xl flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving Machine...' : 'Save Machine Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-black text-slate-900">Delete Machine?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently remove <strong>{deleteTarget.name}</strong> ({deleteTarget.sku}) from Custom Fabrication? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
