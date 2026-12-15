import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  Upload,
  DollarSign,
  Boxes,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Image as ImageIcon,
  Sparkles,
  X,
  Save,
  Check,
  ChevronRight,
  Factory,
  Layers,
} from 'lucide-react';
import {
  IndustrialMachineryCategoryRecord,
  Product,
  UserSession,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import { getIndustrialMachinerySubcategories } from '../../utils/industrialMachineryMigration';
import { IndustrialMachineryCategoriesPanel } from './IndustrialMachineryCategoriesPanel';

interface IndustrialMachineryAdminProps {
  products: Product[];
  currentUser: UserSession;
  settings: WebsiteSettings;
  onRefreshProducts: () => Promise<void>;
  onNavigateWebsite: (view?: string) => void;
  onViewProductDetails?: (product: Product) => void;
}

export const IndustrialMachineryAdmin: React.FC<IndustrialMachineryAdminProps> = ({
  products,
  currentUser,
  settings,
  onRefreshProducts,
  onNavigateWebsite,
  onViewProductDetails,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState('All');
  const [selectedVisibility, setSelectedVisibility] = useState('All');
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');
  const [actionErrorMsg, setActionErrorMsg] = useState('');
  const [loadingAction, setLoadingAction] = useState(false);

  // Modal states
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<Partial<Product> | null>(null);

  const [priceModalMachine, setPriceModalMachine] = useState<Product | null>(null);
  const [quickPrice, setQuickPrice] = useState<number>(0);
  const [quickDiscountPrice, setQuickDiscountPrice] = useState<number>(0);
  const [quickPurchaseMode, setQuickPurchaseMode] = useState<'add_to_cart' | 'price_on_request' | 'request_quote'>('add_to_cart');

  const [stockModalMachine, setStockModalMachine] = useState<Product | null>(null);
  const [quickStock, setQuickStock] = useState<number>(0);
  const [quickAvailability, setQuickAvailability] = useState<'In Stock' | 'Made to Order' | 'Available in 7-10 Days' | 'Out of Stock'>('In Stock');

  const [imageModalMachine, setImageModalMachine] = useState<Product | null>(null);
  const [imageModalUrl, setImageModalUrl] = useState('');

  const [deleteModalMachine, setDeleteModalMachine] = useState<Product | null>(null);

  const showSuccess = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => setActionSuccessMsg(''), 4000);
  };

  const showError = (msg: string) => {
    setActionErrorMsg(msg);
    setTimeout(() => setActionErrorMsg(''), 4000);
  };

  const [activeAdminTab, setActiveAdminTab] = useState<'catalog' | 'categories'>('catalog');
  const [managedCategories, setManagedCategories] = useState<IndustrialMachineryCategoryRecord[]>(
    []
  );

  const loadManagedCategories = useCallback(async () => {
    try {
      const cats = await api.getAdminIndustrialMachineryCategories();
      setManagedCategories(cats);
    } catch {
      // fall back silently to product-derived subcategories
    }
  }, []);

  useEffect(() => {
    void loadManagedCategories();
  }, [loadManagedCategories, products]);

  // Filter industrial machinery products
  const industrialMachines = useMemo(() => {
    return products.filter((p) => p.categoryId === 'industrial-machinery');
  }, [products]);

  const subcategories = useMemo(() => {
    if (managedCategories.length > 0) {
      return managedCategories.map((c) => c.name);
    }
    return getIndustrialMachinerySubcategories(industrialMachines, false);
  }, [managedCategories, industrialMachines]);

  const filteredMachines = useMemo(() => {
    return industrialMachines.filter((m) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches =
          m.name.toLowerCase().includes(q) ||
          m.sku.toLowerCase().includes(q) ||
          (m.modelNumber && m.modelNumber.toLowerCase().includes(q)) ||
          (m.subcategory && m.subcategory.toLowerCase().includes(q));
        if (!matches) return false;
      }

      if (selectedSubcategory !== 'All') {
        if (!m.subcategory || m.subcategory.trim().toLowerCase() !== selectedSubcategory.trim().toLowerCase()) {
          return false;
        }
      }

      if (selectedVisibility !== 'All') {
        const vis = m.visibility || 'Published';
        if (vis !== selectedVisibility) return false;
      }

      return true;
    });
  }, [industrialMachines, searchQuery, selectedSubcategory, selectedVisibility]);

  // Statistics
  const totalCount = industrialMachines.length;
  const inStockCount = industrialMachines.filter((m) => m.stockQuantity > 0 && m.availability !== 'Made to Order').length;
  const publishedCount = industrialMachines.filter((m) => m.visibility !== 'Unpublished').length;
  const lowStockCount = industrialMachines.filter((m) => m.stockQuantity <= (m.lowStockThreshold || 2)).length;

  // Handlers
  const handleOpenAdd = () => {
    setEditingMachine({
      name: '',
      sku: `KK-IM-${Math.floor(100 + Math.random() * 900)}`,
      modelNumber: `KK-MOD-${Math.floor(100 + Math.random() * 900)}`,
      categoryId: 'industrial-machinery',
      categoryName: 'Industrial Machinery',
      subcategory: 'Food Processing & Agricultural',
      hsnCode: '84388090',
      price: 95000,
      discountPrice: 89000,
      gstRate: 18,
      purchaseMode: 'add_to_cart',
      availability: 'In Stock',
      visibility: 'Published',
      stockQuantity: 5,
      lowStockThreshold: 2,
      unit: 'Unit',
      materialGrade: 'Food Grade AISI 304 Stainless Steel',
      dimensions: '48" L x 30" W x 48" H',
      capacity: '',
      motorPower: '',
      powerSupply: '415V AC, 50 Hz, 3-Phase',
      powerFuelType: '3-Phase Electric',
      warrantyMonths: 12,
      warranty: '1 Year Manufacturer Warranty',
      description: '',
      specifications: {},
      images: [],
    });
    setMachineModalOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    setEditingMachine({ ...product });
    setMachineModalOpen(true);
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMachine?.name || !editingMachine?.sku) {
      showError('Machine Name and SKU are required');
      return;
    }

    setLoadingAction(true);
    try {
      const normalizedPrice = Number(editingMachine.price || 0);
      const isQuoteMode =
        editingMachine.purchaseMode === 'price_on_request' ||
        editingMachine.purchaseMode === 'request_quote' ||
        normalizedPrice <= 0;
      await api.saveProduct(
        {
          ...editingMachine,
          categoryId: 'industrial-machinery',
          categoryName: 'Industrial Machinery',
          price: normalizedPrice,
          isQuotationOnly: isQuoteMode,
          purchaseMode: isQuoteMode ? editingMachine.purchaseMode || 'price_on_request' : 'add_to_cart',
        },
        currentUser.name
      );
      await onRefreshProducts();
      setMachineModalOpen(false);
      showSuccess(`Machine "${editingMachine.name}" saved successfully!`);
    } catch (err: any) {
      showError(err.message || 'Failed to save machine');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleToggleVisibility = async (product: Product) => {
    const newVisibility = product.visibility === 'Unpublished' ? 'Published' : 'Unpublished';
    setLoadingAction(true);
    try {
      await api.saveProduct({ ...product, visibility: newVisibility }, currentUser.name);
      await onRefreshProducts();
      showSuccess(`Machine "${product.name}" set to ${newVisibility}!`);
    } catch (err: any) {
      showError(err.message || 'Failed to update visibility');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleDuplicate = async (product: Product) => {
    setLoadingAction(true);
    try {
      await api.duplicateProduct(product.id, currentUser.name);
      await onRefreshProducts();
      showSuccess(`Duplicated "${product.name}" successfully!`);
    } catch (err: any) {
      showError(err.message || 'Failed to duplicate machine');
    } finally {
      setLoadingAction(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteModalMachine) return;
    setLoadingAction(true);
    try {
      await api.deleteProduct(deleteModalMachine.id, currentUser.name);
      await onRefreshProducts();
      setDeleteModalMachine(null);
      showSuccess(`Deleted "${deleteModalMachine.name}" successfully!`);
    } catch (err: any) {
      showError(err.message || 'Failed to delete machine');
    } finally {
      setLoadingAction(false);
    }
  };

  // Quick Price Save
  const handleSaveQuickPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceModalMachine) return;
    setLoadingAction(true);
    try {
      const normalizedPrice = Number(quickPrice || 0);
      const isQuoteMode = quickPurchaseMode !== 'add_to_cart' || normalizedPrice <= 0;
      await api.saveProduct({
        ...priceModalMachine,
        price: normalizedPrice,
        discountPrice: quickDiscountPrice > 0 ? Number(quickDiscountPrice) : undefined,
        purchaseMode: isQuoteMode ? (quickPurchaseMode === 'add_to_cart' ? 'price_on_request' : quickPurchaseMode) : 'add_to_cart',
        isQuotationOnly: isQuoteMode,
      }, currentUser.name);
      await onRefreshProducts();
      setPriceModalMachine(null);
      showSuccess(`Pricing updated for ${priceModalMachine.name}!`);
    } catch (err: any) {
      showError(err.message || 'Failed to update price');
    } finally {
      setLoadingAction(false);
    }
  };

  // Quick Stock Save
  const handleSaveQuickStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModalMachine) return;
    setLoadingAction(true);
    try {
      await api.saveProduct({
        ...stockModalMachine,
        stockQuantity: Number(quickStock),
        availability: quickAvailability,
      }, currentUser.name);
      await onRefreshProducts();
      setStockModalMachine(null);
      showSuccess(`Stock & Availability updated for ${stockModalMachine.name}!`);
    } catch (err: any) {
      showError(err.message || 'Failed to update stock');
    } finally {
      setLoadingAction(false);
    }
  };

  // Quick Image Save / File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showError('Image size exceeds 5MB limit');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setImageModalUrl(base64);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveQuickImage = async () => {
    if (!imageModalMachine || !imageModalUrl.trim()) return;
    setLoadingAction(true);
    try {
      const currentImages = imageModalMachine.images || [];
      const updatedImages = [imageModalUrl.trim(), ...currentImages.filter((img) => img !== imageModalUrl.trim())];
      await api.saveProduct({
        ...imageModalMachine,
        images: updatedImages,
      }, currentUser.name);
      await onRefreshProducts();
      setImageModalMachine(null);
      setImageModalUrl('');
      showSuccess(`Product photograph updated for ${imageModalMachine.name}!`);
    } catch (err: any) {
      showError(err.message || 'Failed to update image');
    } finally {
      setLoadingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & BREADCRUMB */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          {/* Breadcrumb Navigation Path: Admin Login > Product Management > Industrial Machinery */}
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2">
            <span>Admin Login</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span>Product Management</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-blue-700 font-bold">Industrial Machinery</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Industrial Machinery Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage food processing, packaging, textile, and construction machinery, update prices, stock, and live visibility.
          </p>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigateWebsite('industrial-machinery')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors border border-slate-200 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Preview on Website</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 active:bg-blue-900 text-white text-xs font-bold rounded-xl shadow-md transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add New Machine</span>
          </button>
        </div>
      </div>

      {/* Notification Alerts */}
      {actionSuccessMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionSuccessMsg}</span>
          </div>
          <button onClick={() => setActionSuccessMsg('')} className="text-slate-400 hover:text-slate-700">✕</button>
        </div>
      )}

      {actionErrorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold rounded-xl flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{actionErrorMsg}</span>
          </div>
          <button onClick={() => setActionErrorMsg('')} className="text-slate-400 hover:text-slate-700">✕</button>
        </div>
      )}

      {/* 2. STATS CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Total Machinery</span>
          <div className="text-2xl font-black text-slate-900 mt-1">{totalCount}</div>
          <span className="text-[10px] text-blue-600 font-semibold">Unified Machinery Catalog</span>
        </div>
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Live Published</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{publishedCount}</div>
          <span className="text-[10px] text-slate-400 font-medium">Visible to Customers</span>
        </div>
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">In Stock Ready</span>
          <div className="text-2xl font-black text-blue-700 mt-1">{inStockCount}</div>
          <span className="text-[10px] text-slate-400 font-medium">Factory Assembled</span>
        </div>
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-semibold text-slate-500">Low Stock Alert</span>
          <div className={`text-2xl font-black mt-1 ${lowStockCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
            {lowStockCount}
          </div>
          <span className="text-[10px] text-slate-400 font-medium">Under Threshold</span>
        </div>
      </div>

      {/* 2B. SUB-MODULE TAB SWITCHER (MACHINERY CATALOG vs CATEGORIES & SEARCH ORDER) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveAdminTab('catalog')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeAdminTab === 'catalog'
              ? 'bg-[#0B2D5C] text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Factory className="w-3.5 h-3.5" />
          <span>Machinery Catalog ({totalCount})</span>
        </button>
        <button
          type="button"
          data-testid="tab-industrial-categories-admin"
          onClick={() => setActiveAdminTab('categories')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeAdminTab === 'categories'
              ? 'bg-[#07834B] text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Categories &amp; Search Order ({managedCategories.length || subcategories.length})</span>
        </button>
      </div>

      {activeAdminTab === 'categories' ? (
        <IndustrialMachineryCategoriesPanel
          categories={managedCategories}
          onCategoriesUpdated={setManagedCategories}
          onRefreshProducts={onRefreshProducts}
        />
      ) : (
        <>
      {/* 3. FILTERS & SEARCH */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="w-full md:w-80 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Machine, SKU..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Subcategory Filter */}
          <select
            value={selectedSubcategory}
            onChange={(e) => setSelectedSubcategory(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden"
          >
            <option value="All">All Subcategories</option>
            {subcategories.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          {/* Visibility Filter */}
          <select
            value={selectedVisibility}
            onChange={(e) => setSelectedVisibility(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden"
          >
            <option value="All">All Visibility</option>
            <option value="Published">Published</option>
            <option value="Unpublished">Unpublished</option>
          </select>

          <button
            onClick={onRefreshProducts}
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-600 transition-colors"
            title="Refresh Table"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4. INDUSTRIAL MACHINERY TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-3.5 px-4">Thumbnail</th>
                <th className="py-3.5 px-4">Machine & SKU</th>
                <th className="py-3.5 px-4">Subcategory</th>
                <th className="py-3.5 px-4 text-right">Selling Price</th>
                <th className="py-3.5 px-4 text-center">Stock</th>
                <th className="py-3.5 px-4 text-center">Availability</th>
                <th className="py-3.5 px-4 text-center">Visibility</th>
                <th className="py-3.5 px-4">Last Updated</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMachines.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No industrial machinery matching the filter criteria.
                  </td>
                </tr>
              ) : (
                filteredMachines.map((prod) => {
                  const isUnpublished = prod.visibility === 'Unpublished';
                  const isPriceOnRequest = prod.purchaseMode === 'price_on_request' || prod.purchaseMode === 'request_quote' || !prod.price || prod.price <= 0;
                  const thumb = prod.images && prod.images.length > 0 ? prod.images[0] : null;

                  return (
                    <tr
                      key={prod.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isUnpublished ? 'opacity-60 bg-slate-50/30' : ''
                      }`}
                    >
                      {/* Product image thumbnail */}
                      <td className="py-3 px-4">
                        <div
                          onClick={() => {
                            setImageModalMachine(prod);
                            setImageModalUrl(thumb || '');
                          }}
                          className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center cursor-pointer group relative shadow-2xs"
                          title="Click to update image"
                        >
                          {thumb ? (
                            <img src={thumb} alt={prod.name} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-400" />
                          )}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Upload className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </td>

                      {/* Product name & SKU */}
                      <td className="py-3 px-4">
                        <div
                          className="font-bold text-slate-900 hover:text-blue-700 cursor-pointer max-w-xs"
                          onClick={() => (onViewProductDetails ? onViewProductDetails(prod) : handleOpenEdit(prod))}
                        >
                          {prod.name}
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400 mt-0.5">
                          <span>SKU: {prod.sku}</span>
                          {prod.modelNumber && <span>• Mod: {prod.modelNumber}</span>}
                        </div>
                      </td>

                      {/* Category / Subcategory */}
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-medium text-[11px]">
                          {prod.subcategory || 'General Machinery'}
                        </span>
                      </td>

                      {/* Selling price */}
                      <td className="py-3 px-4 text-right">
                        {isPriceOnRequest ? (
                          <span className="inline-block px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-bold">
                            Price on Request
                          </span>
                        ) : (
                          <div>
                            <div className="font-black text-slate-900">
                              ₹{(prod.discountPrice || prod.price).toLocaleString('en-IN')}
                            </div>
                            {prod.discountPrice && (
                              <div className="text-[10px] text-slate-400 line-through">
                                ₹{prod.price.toLocaleString('en-IN')}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Stock */}
                      <td className="py-3 px-4 text-center">
                        <span className={`font-mono font-bold ${prod.stockQuantity <= (prod.lowStockThreshold || 2) ? 'text-amber-600' : 'text-slate-800'}`}>
                          {prod.stockQuantity} {prod.unit || 'Units'}
                        </span>
                      </td>

                      {/* Availability */}
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          (prod.availability || 'In Stock') === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}>
                          {prod.availability || 'In Stock'}
                        </span>
                      </td>

                      {/* Website visibility */}
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleToggleVisibility(prod)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                            isUnpublished
                              ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                              : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          }`}
                          title="Click to toggle publish status"
                        >
                          {isUnpublished ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{prod.visibility || 'Published'}</span>
                        </button>
                      </td>

                      {/* Last updated date */}
                      <td className="py-3 px-4 text-slate-400 text-[11px] font-mono">
                        {prod.updatedAt ? new Date(prod.updatedAt).toLocaleDateString('en-GB') : 'Initial'}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Edit */}
                          <button
                            onClick={() => handleOpenEdit(prod)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            title="Edit Machine Details"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Price */}
                          <button
                            onClick={() => {
                              setPriceModalMachine(prod);
                              setQuickPrice(prod.price || 0);
                              setQuickDiscountPrice(prod.discountPrice || 0);
                              setQuickPurchaseMode(prod.purchaseMode || 'add_to_cart');
                            }}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                            title="Update Price"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Stock */}
                          <button
                            onClick={() => {
                              setStockModalMachine(prod);
                              setQuickStock(prod.stockQuantity || 0);
                              setQuickAvailability(prod.availability || 'In Stock');
                            }}
                            className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                            title="Manage Stock"
                          >
                            <Boxes className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick Image Upload */}
                          <button
                            onClick={() => {
                              setImageModalMachine(prod);
                              setImageModalUrl(thumb || '');
                            }}
                            className="p-1.5 text-slate-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                            title="Upload / Replace Image"
                          >
                            <Upload className="w-3.5 h-3.5" />
                          </button>

                          {/* Duplicate */}
                          <button
                            onClick={() => handleDuplicate(prod)}
                            className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                            title="Duplicate Machine"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => setDeleteModalMachine(prod)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Machine"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* ================= MODAL: ADD / EDIT MACHINE ================= */}
      {machineModalOpen && editingMachine && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setMachineModalOpen(false)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <Factory className="w-5 h-5 text-blue-700" />
                <h3 className="font-bold text-slate-900 text-base">
                  {editingMachine.id ? `Edit: ${editingMachine.name}` : 'Add New Industrial Machine'}
                </h3>
              </div>
              <button
                onClick={() => setMachineModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMachine} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Basic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">
                    Machine Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Corn Flakes Making Machine"
                    value={editingMachine.name || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    SKU Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. KK-IM-CFM-01"
                    value={editingMachine.sku || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, sku: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono uppercase focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Model Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. KK-CFLAKE-150"
                    value={editingMachine.modelNumber || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, modelNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Subcategory *
                  </label>
                  <select
                    value={editingMachine.subcategory || 'Food Processing & Agricultural'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, subcategory: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-hidden"
                  >
                    {Array.from(new Set([...subcategories, ...(editingMachine.subcategory ? [editingMachine.subcategory] : [])])).map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    HSN Code
                  </label>
                  <input
                    type="text"
                    placeholder="84388090"
                    value={editingMachine.hsnCode || '84388090'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, hsnCode: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Pricing & Purchase Mode */}
              <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl space-y-3">
                <span className="font-bold text-blue-900 block">Pricing & Checkout Behavior</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Purchase Button Mode
                    </label>
                    <select
                      value={editingMachine.purchaseMode || 'add_to_cart'}
                      onChange={(e) => setEditingMachine({ ...editingMachine, purchaseMode: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold"
                    >
                      <option value="add_to_cart">Fixed Price (Add to Cart)</option>
                      <option value="price_on_request">Price on Request</option>
                      <option value="request_quote">Request a Quote</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Base Selling Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={editingMachine.price || 0}
                      onChange={(e) => setEditingMachine({ ...editingMachine, price: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Discounted Price (₹, Optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={editingMachine.discountPrice || ''}
                      onChange={(e) => setEditingMachine({ ...editingMachine, discountPrice: e.target.value ? Number(e.target.value) : undefined })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono"
                      placeholder="Leave blank if none"
                    />
                  </div>
                </div>
              </div>

              {/* Technical Specifications */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Machine Capacity</label>
                  <input
                    type="text"
                    placeholder="e.g. 500 kg/hr"
                    value={editingMachine.capacity || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, capacity: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Motor Power</label>
                  <input
                    type="text"
                    placeholder="e.g. 15 HP 1440 RPM"
                    value={editingMachine.motorPower || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, motorPower: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Power Supply</label>
                  <input
                    type="text"
                    placeholder="e.g. 415V AC, 3-Phase"
                    value={editingMachine.powerSupply || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, powerSupply: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Dimensions</label>
                  <input
                    type="text"
                    placeholder="e.g. 60 x 42 x 65 inches"
                    value={editingMachine.dimensions || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, dimensions: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Material Specifications</label>
                  <input
                    type="text"
                    placeholder="e.g. AISI 304 Stainless Steel"
                    value={editingMachine.materialGrade || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, materialGrade: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Machine Weight</label>
                  <input
                    type="text"
                    placeholder="e.g. 650 kg approx."
                    value={editingMachine.weight || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, weight: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Inventory & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    min="0"
                    value={editingMachine.stockQuantity || 0}
                    onChange={(e) => setEditingMachine({ ...editingMachine, stockQuantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Availability</label>
                  <select
                    value={editingMachine.availability || 'In Stock'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, availability: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="In Stock">In Stock</option>
                    <option value="Made to Order">Made to Order</option>
                    <option value="Available in 7-10 Days">Available in 7-10 Days</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Website Visibility</label>
                  <select
                    value={editingMachine.visibility || 'Published'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, visibility: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="Published">Published (Live on Website)</option>
                    <option value="Unpublished">Unpublished (Hidden from Public)</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
              </div>

              {/* Featured Flag & Searchable Keywords */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingMachine.featured)}
                    onChange={(e) =>
                      setEditingMachine({ ...editingMachine, featured: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#07834B]"
                  />
                  <div>
                    <div className="font-bold text-slate-900">Featured Machinery</div>
                    <div className="text-[10px] text-slate-500">Prioritized in Default / Featured sort</div>
                  </div>
                </label>

                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">
                    Searchable Keywords / Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. pulveriser, masala mill, spice grinder, ss 304, automatic"
                    value={
                      Array.isArray(editingMachine.searchableKeywords)
                        ? editingMachine.searchableKeywords.join(', ')
                        : ''
                    }
                    onChange={(e) =>
                      setEditingMachine({
                        ...editingMachine,
                        searchableKeywords: e.target.value
                          .split(',')
                          .map((k) => k.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Short Description</label>
                <textarea
                  rows={3}
                  placeholder="Detail the operational capabilities, raw material throughput, and benefits..."
                  value={editingMachine.description || ''}
                  onChange={(e) => setEditingMachine({ ...editingMachine, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl leading-relaxed"
                />
              </div>

              {/* Image URL & File Upload */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="font-bold text-slate-700 block">Primary Image URL or Upload</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="https://... or upload below"
                    value={editingMachine.images?.[0] || ''}
                    onChange={(e) => {
                      const url = e.target.value;
                      setEditingMachine({
                        ...editingMachine,
                        images: url ? [url] : [],
                      });
                    }}
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-[11px]"
                  />
                  <label className="px-3 py-2 bg-white border border-dashed border-slate-300 hover:border-blue-500 rounded-xl cursor-pointer text-slate-600 font-bold flex items-center gap-1.5 whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5 text-blue-600" />
                    <span>Upload File</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            const b64 = ev.target?.result as string;
                            if (b64) {
                              setEditingMachine({
                                ...editingMachine,
                                images: [b64],
                              });
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setMachineModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-5 py-2.5 bg-[#1e3a8a] hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{loadingAction ? 'Saving...' : 'Save & Publish Machine'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: QUICK PRICE UPDATE ================= */}
      {priceModalMachine && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setPriceModalMachine(null)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Update Price: {priceModalMachine.name}</h3>
              <button onClick={() => setPriceModalMachine(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickPrice} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Pricing Mode</label>
                <select
                  value={quickPurchaseMode}
                  onChange={(e) => setQuickPurchaseMode(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="add_to_cart">Fixed Price (Add to Cart)</option>
                  <option value="price_on_request">Price on Request</option>
                  <option value="request_quote">Request a Quote</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Selling Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={quickPrice}
                  onChange={(e) => setQuickPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Optional Discounted Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={quickDiscountPrice}
                  onChange={(e) => setQuickDiscountPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-sm"
                  placeholder="0 for none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPriceModalMachine(null)}
                  className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Save Price
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: QUICK STOCK UPDATE ================= */}
      {stockModalMachine && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setStockModalMachine(null)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Manage Stock: {stockModalMachine.name}</h3>
              <button onClick={() => setStockModalMachine(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickStock} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Stock Quantity (Units)</label>
                <input
                  type="number"
                  min="0"
                  value={quickStock}
                  onChange={(e) => setQuickStock(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Availability Status</label>
                <select
                  value={quickAvailability}
                  onChange={(e) => setQuickAvailability(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="In Stock">In Stock</option>
                  <option value="Made to Order">Made to Order</option>
                  <option value="Available in 7-10 Days">Available in 7-10 Days</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStockModalMachine(null)}
                  className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingAction}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: QUICK IMAGE UPLOAD / REPLACE ================= */}
      {imageModalMachine && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setImageModalMachine(null)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Upload Image: {imageModalMachine.name}</h3>
              <button onClick={() => setImageModalMachine(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 mt-4 text-xs">
              {/* Preview */}
              <div className="h-44 bg-slate-100 rounded-xl border border-slate-200 overflow-hidden flex items-center justify-center">
                {imageModalUrl ? (
                  <img src={imageModalUrl} alt="Preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-slate-400 text-center">
                    <ImageIcon className="w-8 h-8 mx-auto mb-1 opacity-50" />
                    <span>No Image Configured</span>
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Image URL</label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={imageModalUrl}
                  onChange={(e) => setImageModalUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-50 border border-dashed border-slate-300 hover:border-blue-500 rounded-xl cursor-pointer text-slate-700 font-bold">
                  <Upload className="w-4 h-4 text-blue-600" />
                  <span>Choose Image File from Computer</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImageModalMachine(null)}
                  className="px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={loadingAction || !imageModalUrl}
                  onClick={handleSaveQuickImage}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Save Image
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      {deleteModalMachine && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in"
          onClick={() => setDeleteModalMachine(null)}
        >
          <div
            className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 border border-slate-200 text-center space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Delete Machine?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Are you sure you want to delete <strong>{deleteModalMachine.name}</strong> ({deleteModalMachine.sku})? This record will be archived.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setDeleteModalMachine(null)}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loadingAction}
                onClick={handleDelete}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs cursor-pointer"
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
