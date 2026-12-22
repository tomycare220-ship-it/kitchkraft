import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDownUp,
  ArrowUpDown,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  FolderTree,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Plus,
  RotateCcw,
  Save,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Category,
  Product,
  ProductDocumentAsset,
  ProductHistoryEntry,
  ProductHistoryEventType,
  ProductReferenceSummary,
  ProductStatusValue,
  StockMovementRecord,
  UserSession,
} from '../../types';
import { api } from '../../utils/api';
import { hasEmployeePermission } from '../../utils/erpRbac';
import {
  buildProductsCsvExport,
  getProduct3DModelStatus,
  getStockHealthStatus,
  isVerified3DModelUrl,
  resolveProductStatus,
  statusToVisibility,
} from '../../utils/productCatalog';
import { ProductEditorModal } from './ProductEditorModal';

export type ProductSuiteSection =
  | 'catalog'
  | 'inventory'
  | 'categories'
  | 'media'
  | 'models3d'
  | 'history'
  | 'archived';

interface ProductManagementSuiteProps {
  section: ProductSuiteSection;
  products: Product[];
  categories: Category[];
  stockMovements: StockMovementRecord[];
  currentUser: UserSession;
  onRefreshAll: () => Promise<void>;
  onCategoriesUpdated?: (cats: Category[]) => void;
  onOpenShowroom3D?: () => void;
  onPreviewWebsiteCatalog?: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const HISTORY_EVENT_TYPES: Array<ProductHistoryEventType | 'all'> = [
  'all',
  'Product Created',
  'Product Updated',
  'Price Changed',
  'Image Replaced',
  'Dimensions Changed',
  'Stock Adjusted',
  'Product Archived',
  'Product Restored',
  '3D Model Updated',
  'Status Changed',
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const ProductManagementSuite: React.FC<ProductManagementSuiteProps> = ({
  section,
  products,
  categories,
  stockMovements,
  currentUser,
  onRefreshAll,
  onCategoriesUpdated,
  onOpenShowroom3D,
  onPreviewWebsiteCatalog,
  onNotify,
}) => {
  // Permission flags
  const canCreate = hasEmployeePermission(currentUser, 'products.create');
  const canEdit = hasEmployeePermission(currentUser, 'products.edit');
  const canDelete = hasEmployeePermission(currentUser, 'products.delete');
  const canRestore = hasEmployeePermission(currentUser, 'products.restore');
  const canManageCategories = hasEmployeePermission(currentUser, 'products.categories');
  const canExportCsv = hasEmployeePermission(currentUser, 'products.export');
  const canSeePurchasePrice = hasEmployeePermission(currentUser, 'products.purchase_price');
  const canManageInventory = hasEmployeePermission(currentUser, 'inventory.manage');
  const canAdjustInventory = hasEmployeePermission(currentUser, 'inventory.adjust');
  const canManage3D = hasEmployeePermission(currentUser, 'showroom3d.manage');

  // Shared editor & detail modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);

  // Archive / Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteRefs, setDeleteRefs] = useState<ProductReferenceSummary | null>(null);
  const [deleteRefsLoading, setDeleteRefsLoading] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Catalog table filters, sort & pagination
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'In Stock' | 'Low Stock' | 'Out of Stock'>('all');
  const [modelFilter, setModelFilter] = useState<'all' | 'ready' | 'pending'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatusValue>('all');
  const [sortBy, setSortBy] = useState<'name' | 'sku' | 'price' | 'stock' | 'updatedAt'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  // Inventory form state
  const [stockProductId, setStockProductId] = useState('');
  const [stockMovementType, setStockMovementType] = useState<StockMovementRecord['movementType']>('Stock In');
  const [stockQty, setStockQty] = useState('1');
  const [stockReason, setStockReason] = useState('');
  const [stockRefNumber, setStockRefNumber] = useState('');
  const [stockWarehouse, setStockWarehouse] = useState('Main Factory Warehouse - Rajkot');
  const [stockSubmitting, setStockSubmitting] = useState(false);
  const [invSearch, setInvSearch] = useState('');
  const [invStatusTab, setInvStatusTab] = useState<'active' | 'archived'>('active');

  // Categories management state
  const [catFormId, setCatFormId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [catDeleteTarget, setCatDeleteTarget] = useState<Category | null>(null);

  // Media & Documents state
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaProductId, setMediaProductId] = useState<string>('');
  const [mediaBusy, setMediaBusy] = useState(false);

  // 3D Model Management state
  const [modelSearch, setModelSearch] = useState('');
  const [modelStatusOnly, setModelStatusOnly] = useState<'all' | 'ready' | 'pending'>('all');
  const [modelUploadingId, setModelUploadingId] = useState<string | null>(null);

  // History state
  const [historyEntries, setHistoryEntries] = useState<ProductHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyEventFilter, setHistoryEventFilter] = useState<ProductHistoryEventType | 'all'>('all');
  const [historySearch, setHistorySearch] = useState('');

  // Busy row action state
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const archivedProducts = useMemo(
    () =>
      products
        .filter((p) => p.archived)
        .sort(
          (a, b) =>
            new Date(b.archivedAt || b.updatedAt || 0).getTime() -
            new Date(a.archivedAt || a.updatedAt || 0).getTime()
        ),
    [products]
  );

  // Load Product History when on history section
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const list = await api.getProductHistory({
        eventType: historyEventFilter,
        limit: 250,
      });
      setHistoryEntries(list);
    } catch {
      setHistoryEntries([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [historyEventFilter]);

  useEffect(() => {
    if (section === 'history') {
      void loadHistory();
    }
  }, [section, loadHistory]);

  // Default selected product for inventory & media tabs
  useEffect(() => {
    if (!stockProductId && activeProducts.length > 0) {
      setStockProductId(activeProducts[0].id);
    }
    if (!mediaProductId && activeProducts.length > 0) {
      setMediaProductId(activeProducts[0].id);
    }
  }, [activeProducts, stockProductId, mediaProductId]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, stockFilter, modelFilter, statusFilter, sortBy, sortDir]);

  // Filtered & sorted catalog list
  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = activeProducts.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      const health = getStockHealthStatus(p);
      if (stockFilter !== 'all' && health !== stockFilter) return false;
      const has3d = isVerified3DModelUrl(p.model3dUrl);
      if (modelFilter === 'ready' && !has3d) return false;
      if (modelFilter === 'pending' && has3d) return false;
      const status = resolveProductStatus(p);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.categoryName} ${p.subcategory || ''} ${p.hsnCode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'sku':
          return a.sku.localeCompare(b.sku) * mult;
        case 'price':
          return ((a.price || 0) - (b.price || 0)) * mult;
        case 'stock':
          return ((a.availableStock ?? a.stockQuantity ?? 0) - (b.availableStock ?? b.stockQuantity ?? 0)) * mult;
        case 'updatedAt':
          return (new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime()) * mult;
        case 'name':
        default:
          return a.name.localeCompare(b.name) * mult;
      }
    });
  }, [activeProducts, search, categoryFilter, stockFilter, modelFilter, statusFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredCatalog.length / PAGE_SIZE));
  const pagedCatalog = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredCatalog.slice(start, start + PAGE_SIZE);
  }, [filteredCatalog, page]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  // Actions
  const openAddModal = () => {
    setEditingProduct(null);
    setEditorOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setEditorOpen(true);
  };

  const openArchiveDialog = async (p: Product) => {
    setDeleteTarget(p);
    setArchiveReason('');
    setDeleteRefs(null);
    setDeleteRefsLoading(true);
    try {
      const refs = await api.getProductReferences(p.id);
      setDeleteRefs(refs);
    } catch {
      setDeleteRefs(null);
    } finally {
      setDeleteRefsLoading(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.archiveProduct(deleteTarget.id, archiveReason.trim() || undefined);
      onNotify(`"${deleteTarget.name}" archived and removed from public catalog.`, 'success');
      setDeleteTarget(null);
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to archive product.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleRestoreProduct = async (p: Product) => {
    setRowBusyId(p.id);
    try {
      await api.restoreProduct(p.id);
      onNotify(`"${p.name}" restored to Product Catalog.`, 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not restore product.', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleDuplicateProduct = async (p: Product) => {
    setRowBusyId(p.id);
    try {
      const copy = await api.duplicateProduct(p.id, currentUser.name);
      onNotify(`Duplicated "${p.name}" as Draft (${copy.sku}).`, 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not duplicate product.', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleTogglePublish = async (p: Product) => {
    const currentStatus = resolveProductStatus(p);
    const nextStatus: ProductStatusValue = currentStatus === 'Active' ? 'Inactive' : 'Active';
    setRowBusyId(p.id);
    try {
      await api.saveProduct(
        {
          id: p.id,
          productStatus: nextStatus,
          visibility: statusToVisibility(nextStatus),
        },
        currentUser.name
      );
      onNotify(
        `"${p.name}" is now ${nextStatus === 'Active' ? 'Published (Active)' : 'Unpublished (Inactive)'}.`,
        'success'
      );
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not update product status.', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const csv = buildProductsCsvExport(filteredCatalog, canSeePurchasePrice);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kitchkraft-products-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${filteredCatalog.length} product record(s) to CSV.`, 'success');
  };

  // Inventory submission
  const handleSubmitStockMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockProductId) {
      onNotify('Select a product before recording stock movement.', 'error');
      return;
    }
    const qtyNum = Number(stockQty);
    if (!Number.isFinite(qtyNum) || qtyNum === 0) {
      onNotify('Enter a non-zero quantity.', 'error');
      return;
    }
    if (!stockReason.trim()) {
      onNotify('Enter a clear reason or remark for the stock transaction.', 'error');
      return;
    }
    setStockSubmitting(true);
    try {
      await api.recordStockAdjustment({
        productId: stockProductId,
        movementType: stockMovementType,
        quantity: Math.abs(qtyNum),
        reason: stockReason.trim(),
        referenceNumber: stockRefNumber.trim() || undefined,
        warehouseLocation: stockWarehouse.trim() || undefined,
      });
      setStockQty('1');
      setStockReason('');
      setStockRefNumber('');
      onNotify('Stock ledger updated and saved.', 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not record stock movement.', 'error');
    } finally {
      setStockSubmitting(false);
    }
  };

  // Category CRUD handlers
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      onNotify('Category name is required.', 'error');
      return;
    }
    setCatSaving(true);
    try {
      await api.saveCategory({
        ...(catFormId ? { id: catFormId } : {}),
        name: catName.trim(),
        slug: catSlug.trim() || undefined,
        description: catDesc.trim() || undefined,
      });
      setCatFormId(null);
      setCatName('');
      setCatSlug('');
      setCatDesc('');
      const latestCats = await api.getCategories();
      onCategoriesUpdated?.(latestCats);
      await onRefreshAll();
      onNotify('Product category saved and synced across catalog.', 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save category.', 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!catDeleteTarget) return;
    try {
      await api.deleteCategory(catDeleteTarget.id);
      const latestCats = await api.getCategories();
      onCategoriesUpdated?.(latestCats);
      await onRefreshAll();
      onNotify(`Category "${catDeleteTarget.name}" deleted.`, 'success');
      setCatDeleteTarget(null);
    } catch (err: any) {
      onNotify(err?.message || 'Could not delete category.', 'error');
      setCatDeleteTarget(null);
    }
  };

  // Media & Documents direct product update
  const selectedMediaProduct = useMemo(
    () => activeProducts.find((p) => p.id === mediaProductId) || activeProducts[0] || null,
    [activeProducts, mediaProductId]
  );

  const handleDirectMediaImageUpload = async (files: FileList | null, replaceIdx?: number) => {
    if (!selectedMediaProduct || !files || files.length === 0) return;
    setMediaBusy(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files)) {
        const dataBase64 = await readFileAsBase64(f);
        const uploaded = await api.uploadProductMedia({
          fileName: f.name,
          dataBase64,
          kind: 'image',
        });
        urls.push(uploaded.url);
      }
      const nextImages = [...(selectedMediaProduct.images || [])];
      if (replaceIdx !== undefined && replaceIdx >= 0) {
        nextImages[replaceIdx] = urls[0];
      } else {
        nextImages.push(...urls);
      }
      await api.saveProduct({ id: selectedMediaProduct.id, images: nextImages }, currentUser.name);
      onNotify(`Updated images for "${selectedMediaProduct.name}".`, 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to upload image.', 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleDirectSetDefaultImage = async (idx: number) => {
    if (!selectedMediaProduct || idx <= 0) return;
    setMediaBusy(true);
    try {
      const next = [...(selectedMediaProduct.images || [])];
      const [chosen] = next.splice(idx, 1);
      await api.saveProduct({ id: selectedMediaProduct.id, images: [chosen, ...next] }, currentUser.name);
      onNotify('Default main product image updated.', 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to set default image.', 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleDirectRemoveImage = async (idx: number) => {
    if (!selectedMediaProduct) return;
    setMediaBusy(true);
    try {
      const next = (selectedMediaProduct.images || []).filter((_, i) => i !== idx);
      await api.saveProduct({ id: selectedMediaProduct.id, images: next }, currentUser.name);
      onNotify('Image removed from product.', 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to remove image.', 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleDirectDocumentUpload = async (
    file: File | null,
    docCategory: ProductDocumentAsset['category']
  ) => {
    if (!selectedMediaProduct || !file) return;
    setMediaBusy(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await api.uploadProductMedia({
        fileName: file.name,
        dataBase64,
        kind: 'document',
      });
      const nextDoc: ProductDocumentAsset = {
        id: `doc-${Date.now()}`,
        title: uploaded.fileName,
        fileName: uploaded.fileName,
        url: uploaded.url,
        category: docCategory,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser.name,
      };
      const nextDocs = [...(selectedMediaProduct.documents || []), nextDoc];
      await api.saveProduct({ id: selectedMediaProduct.id, documents: nextDocs }, currentUser.name);
      onNotify(`Attached document "${uploaded.fileName}".`, 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to upload document.', 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleDirectRemoveDocument = async (docId: string) => {
    if (!selectedMediaProduct) return;
    setMediaBusy(true);
    try {
      const nextDocs = (selectedMediaProduct.documents || []).filter((d) => d.id !== docId);
      await api.saveProduct({ id: selectedMediaProduct.id, documents: nextDocs }, currentUser.name);
      onNotify('Removed product document.', 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to remove document.', 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  // Direct GLB upload in 3D Model Management section
  const handleQuick3DModelUpload = async (p: Product, file: File | null) => {
    if (!file) return;
    setModelUploadingId(p.id);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await api.uploadProductMedia({
        fileName: file.name,
        dataBase64,
        kind: 'model3d',
      });
      await api.saveProduct(
        {
          id: p.id,
          model3dUrl: uploaded.url,
          model3dName: uploaded.fileName,
          model3dSizeBytes: uploaded.sizeBytes,
          showroomEnabled: true,
        },
        currentUser.name
      );
      onNotify(`Uploaded 3D CAD file "${uploaded.fileName}" for "${p.name}".`, 'success');
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || '3D model upload failed.', 'error');
    } finally {
      setModelUploadingId(null);
    }
  };

  const handleQuickToggle3DVisibility = async (
    p: Product,
    field: 'showroomEnabled' | 'plannerEnabled'
  ) => {
    setRowBusyId(p.id);
    try {
      const current = field === 'showroomEnabled' ? p.showroomEnabled !== false : p.plannerEnabled !== false;
      await api.saveProduct({ id: p.id, [field]: !current }, currentUser.name);
      onNotify(
        `${p.name} ${!current ? 'enabled' : 'hidden'} in ${
          field === 'showroomEnabled' ? '3D Showroom' : '3D Setup Planner'
        }.`,
        'success'
      );
      await onRefreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update 3D visibility.', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  // Inventory KPIs
  const inventoryStats = useMemo(() => {
    let totalCurrent = 0;
    let totalReserved = 0;
    let totalAvailable = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const p of activeProducts) {
      const cur = Math.max(0, Number(p.stockQuantity ?? 0));
      const res = Math.max(0, Number(p.reservedStock ?? 0));
      const avail = Math.max(0, Number(p.availableStock ?? cur - res));
      totalCurrent += cur;
      totalReserved += res;
      totalAvailable += avail;
      const health = getStockHealthStatus(p);
      if (health === 'Low Stock') lowStockCount++;
      if (health === 'Out of Stock') outOfStockCount++;
    }
    return {
      totalSkus: activeProducts.length,
      totalCurrent,
      totalReserved,
      totalAvailable,
      lowStockCount,
      outOfStockCount,
    };
  }, [activeProducts]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return historyEntries;
    return historyEntries.filter((h) =>
      `${h.productName} ${h.sku || ''} ${h.eventType} ${h.actorName} ${h.summary}`
        .toLowerCase()
        .includes(q)
    );
  }, [historyEntries, historySearch]);

  const filtered3DProducts = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const ready = isVerified3DModelUrl(p.model3dUrl);
      if (modelStatusOnly === 'ready' && !ready) return false;
      if (modelStatusOnly === 'pending' && ready) return false;
      if (q && !`${p.name} ${p.sku} ${p.categoryName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeProducts, modelSearch, modelStatusOnly]);

  const filteredMediaProducts = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    if (!q) return activeProducts;
    return activeProducts.filter((p) =>
      `${p.name} ${p.sku} ${p.categoryName}`.toLowerCase().includes(q)
    );
  }, [activeProducts, mediaSearch]);

  const filteredInventoryProducts = useMemo(() => {
    const source = invStatusTab === 'archived' ? archivedProducts : activeProducts;
    const q = invSearch.trim().toLowerCase();
    if (!q) return source;
    return source.filter((p) =>
      `${p.name} ${p.sku} ${p.categoryName} ${p.warehouseLocation || ''}`.toLowerCase().includes(q)
    );
  }, [activeProducts, archivedProducts, invSearch, invStatusTab]);

  return (
    <div className="space-y-5">
      {/* SECTION 1: PRODUCT CATALOG MANAGEMENT */}
      {section === 'catalog' && (
        <>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <Package className="w-5 h-5 text-[#0F294D]" />
                <span>Product Catalog Management</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Single central catalog database — every Add, Edit, Save, and Archive action updates the live Website Catalog, 3D Showroom, 3D Planner, ERP &amp; Billing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canExportCsv && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>
              )}
              {canCreate && (
                <button
                  type="button"
                  data-testid="add-new-product-btn"
                  onClick={openAddModal}
                  className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Product</span>
                </button>
              )}
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                data-testid="catalog-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, SKU, category, or HSN..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F294D]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
            >
              <option value="all">All Categories ({activeProducts.length})</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as any)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
            >
              <option value="all">All Stock Status</option>
              <option value="In Stock">In Stock</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
            </select>

            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value as any)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
            >
              <option value="all">All 3D Models</option>
              <option value="ready">Ready (GLB/GLTF)</option>
              <option value="pending">Pending 3D Model</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Draft">Draft</option>
            </select>
          </div>

          {/* Product Catalog Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-3 w-16">Image</th>
                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Product Name</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('sku')}
                        className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Product Code</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('price')}
                        className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Selling Price</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('stock')}
                        className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
                      >
                        <span>Available Stock</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3">3D Model Status</th>
                    <th className="px-3 py-3 text-center">Showroom</th>
                    <th className="px-3 py-3 text-center">Planner</th>
                    <th className="px-3 py-3">Product Status</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedCatalog.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                        No products match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedCatalog.map((p) => {
                      const status = resolveProductStatus(p);
                      const stockHealth = getStockHealthStatus(p);
                      const modelStatus = getProduct3DModelStatus(p);
                      const avail = p.availableStock ?? p.stockQuantity ?? 0;
                      const busy = rowBusyId === p.id;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-3 py-2.5">
                            <div className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
                              {p.images?.[0] ? (
                                <img
                                  src={p.images[0]}
                                  alt={p.name}
                                  className="w-full h-full object-contain p-0.5"
                                />
                              ) : (
                                <ImageIcon className="w-4 h-4 text-slate-300" />
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 max-w-[240px]">
                            <div className="font-bold text-slate-900 truncate" title={p.name}>
                              {p.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {p.dimensions || p.materialGrade || p.subcategory || 'Standard Spec'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                            {p.sku}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                            {p.categoryName}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {p.isQuotationOnly || p.price <= 0 ? (
                              <span className="text-slate-600 font-semibold">Enquiry</span>
                            ) : (
                              <span className="font-bold text-slate-900">{formatInr(p.price)}</span>
                            )}
                            {canSeePurchasePrice && typeof p.purchaseCost === 'number' && (
                              <div className="text-[10px] text-slate-400">
                                Cost {formatInr(p.purchaseCost)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={`font-bold ${
                                stockHealth === 'Out of Stock'
                                  ? 'text-rose-700'
                                  : stockHealth === 'Low Stock'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {avail} {p.unit || 'Nos'}
                            </span>
                            <div className="text-[10px] text-slate-400">{stockHealth}</div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                modelStatus === 'Ready (GLB/GLTF)'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {modelStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                p.showroomEnabled !== false ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {p.showroomEnabled !== false ? 'Shown' : 'Hidden'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                p.plannerEnabled !== false ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {p.plannerEnabled !== false ? 'Shown' : 'Hidden'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border ${
                                status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : status === 'Draft'
                                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setViewingProduct(p)}
                                title="View Product Details"
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  data-testid={`edit-product-${p.id}`}
                                  onClick={() => openEditModal(p)}
                                  title="Edit Product"
                                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                              )}
                              {canCreate && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDuplicateProduct(p)}
                                  title="Duplicate Product"
                                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-40"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canEdit && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleTogglePublish(p)}
                                  title={status === 'Active' ? 'Unpublish' : 'Publish'}
                                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-40"
                                >
                                  {status === 'Active' ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                  )}
                                </button>
                              )}
                              {onPreviewWebsiteCatalog && (
                                <button
                                  type="button"
                                  onClick={onPreviewWebsiteCatalog}
                                  title="Preview on Website Catalog"
                                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  data-testid={`delete-product-${p.id}`}
                                  onClick={() => void openArchiveDialog(p)}
                                  title="Delete / Archive Product"
                                  className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Showing{' '}
                <strong className="font-mono text-slate-900">
                  {filteredCatalog.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
                  {Math.min(page * PAGE_SIZE, filteredCatalog.length)}
                </strong>{' '}
                of <strong className="font-mono text-slate-900">{filteredCatalog.length}</strong> products
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1 font-semibold"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-mono font-bold text-slate-800">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1 font-semibold"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* SECTION 3: INVENTORY / STOCK MANAGEMENT */}
      {section === 'inventory' && (
        <>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#0F294D]" />
                <span>Inventory &amp; Stock Management</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add, edit, archive, and restore products directly from Inventory with real-time sync across Website Catalog, 3D Showroom, 3D Planner, ERP &amp; Billing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canExportCsv && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>
              )}
              {canCreate && (
                <button
                  type="button"
                  data-testid="inventory-add-new-product-btn"
                  onClick={openAddModal}
                  className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Add New Product</span>
                </button>
              )}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Active SKUs</div>
              <div className="text-2xl font-extrabold text-slate-950 font-mono tabular-nums mt-1">
                {inventoryStats.totalSkus}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Current Stock</div>
              <div className="text-2xl font-extrabold text-slate-950 font-mono tabular-nums mt-1">
                {inventoryStats.totalCurrent}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Reserved (Orders)</div>
              <div className="text-2xl font-extrabold text-blue-800 font-mono tabular-nums mt-1">
                {inventoryStats.totalReserved}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Available Stock</div>
              <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
                {inventoryStats.totalAvailable}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-500">Low / Out Alerts</div>
              <div className="text-2xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
                {inventoryStats.lowStockCount + inventoryStats.outOfStockCount}
              </div>
            </div>
          </div>

          {/* Record Stock Movement Form */}
          {canManageInventory && (
            <form
              onSubmit={handleSubmitStockMovement}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                  <ArrowDownUp className="w-4 h-4 text-[#0F294D]" />
                  <span>Record Stock Movement</span>
                </h3>
                <span className="text-[11px] text-slate-500">
                  Every movement is audited in Stock Movement History &amp; Product History
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="lg:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Product *</label>
                  <select
                    value={stockProductId}
                    onChange={(e) => setStockProductId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku}) — Cur: {p.stockQuantity ?? 0}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Transaction Type *</label>
                  <select
                    value={stockMovementType}
                    onChange={(e) =>
                      setStockMovementType(e.target.value as StockMovementRecord['movementType'])
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="Stock In">Stock In (+)</option>
                    <option value="Purchase Receipt">Purchase Entry (+)</option>
                    <option value="Stock Out">Stock Out (-)</option>
                    <option value="Sales Dispatch">Sales Entry (-)</option>
                    {canAdjustInventory && (
                      <>
                        <option value="Manual Adjustment">Stock Adjustment (±)</option>
                        <option value="Opening Stock">Opening Stock Set</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reference #</label>
                  <input
                    type="text"
                    value={stockRefNumber}
                    onChange={(e) => setStockRefNumber(e.target.value)}
                    placeholder="PO / GRN / INV #"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Warehouse</label>
                  <input
                    type="text"
                    value={stockWarehouse}
                    onChange={(e) => setStockWarehouse(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2 lg:col-span-5">
                  <label className="block font-semibold text-slate-700 mb-1">Reason / Audit Remark *</label>
                  <input
                    type="text"
                    required
                    value={stockReason}
                    onChange={(e) => setStockReason(e.target.value)}
                    placeholder="e.g. Received 10 units against PO-2026-014 / Dispatched against Invoice KK-INV-2026-009"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={stockSubmitting}
                    className="w-full px-4 py-2 rounded-lg bg-[#0F294D] hover:opacity-95 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {stockSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>Save Entry</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Stock & Product Management Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  Inventory Products &amp; Stock Alert Matrix
                </h3>
                {(canRestore || canDelete) && (
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setInvStatusTab('active')}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        invStatusTab === 'active'
                          ? 'bg-white text-slate-950 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Active ({activeProducts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvStatusTab('archived')}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        invStatusTab === 'archived'
                          ? 'bg-white text-slate-950 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Archived ({archivedProducts.length})
                    </button>
                  </div>
                )}
              </div>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  data-testid="inventory-search-input"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Filter by product, SKU, warehouse..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-2.5">Product &amp; SKU</th>
                    <th className="px-3 py-2.5">Warehouse / Location</th>
                    <th className="px-3 py-2.5 text-right">Current</th>
                    <th className="px-3 py-2.5 text-right">Reserved</th>
                    <th className="px-3 py-2.5 text-right">Available</th>
                    <th className="px-3 py-2.5 text-right">Min Level</th>
                    <th className="px-3 py-2.5">Stock Alert</th>
                    <th className="px-3 py-2.5">Catalog Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInventoryProducts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                        {invStatusTab === 'archived'
                          ? 'No archived products match this filter.'
                          : 'No active inventory products match this filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredInventoryProducts.map((p) => {
                      const health = getStockHealthStatus(p);
                      const minLvl = p.lowStockThreshold ?? 3;
                      const prodStatus = resolveProductStatus(p);
                      const busy = rowBusyId === p.id;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 max-w-[240px]">
                            <div className="font-bold text-slate-900 truncate" title={p.name}>
                              {p.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {p.sku} · {p.categoryName}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {p.warehouseLocation || 'Main Factory Warehouse - Rajkot'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                            {p.stockQuantity ?? 0}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-blue-700">
                            {p.reservedStock ?? 0}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-slate-950">
                            {p.availableStock ?? p.stockQuantity ?? 0} {p.unit || 'Nos'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500">
                            {minLvl}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border ${
                                health === 'Out of Stock'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : health === 'Low Stock'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {health}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {p.archived ? (
                              <span className="inline-block px-2 py-0.5 rounded text-[11px] font-bold border bg-slate-100 text-slate-600 border-slate-200">
                                Archived
                              </span>
                            ) : (
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border ${
                                  prodStatus === 'Active'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : prodStatus === 'Draft'
                                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {prodStatus}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setViewingProduct(p)}
                                title="View Product Details"
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {!p.archived ? (
                                <>
                                  {canEdit && (
                                    <button
                                      type="button"
                                      data-testid={`inv-edit-product-${p.id}`}
                                      onClick={() => openEditModal(p)}
                                      title="Edit Product"
                                      className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Edit</span>
                                    </button>
                                  )}
                                  {canCreate && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleDuplicateProduct(p)}
                                      title="Duplicate Product"
                                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-40"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canEdit && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleTogglePublish(p)}
                                      title={prodStatus === 'Active' ? 'Unpublish' : 'Publish'}
                                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-40"
                                    >
                                      {prodStatus === 'Active' ? (
                                        <EyeOff className="w-3.5 h-3.5" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                      )}
                                    </button>
                                  )}
                                  {onPreviewWebsiteCatalog && (
                                    <button
                                      type="button"
                                      onClick={onPreviewWebsiteCatalog}
                                      title="Preview on Website Catalog"
                                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canDelete && (
                                    <button
                                      type="button"
                                      data-testid={`inv-archive-product-${p.id}`}
                                      onClick={() => void openArchiveDialog(p)}
                                      title="Delete / Archive Product"
                                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              ) : (
                                canRestore && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleRestoreProduct(p)}
                                    title="Restore Archived Product"
                                    className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Restore</span>
                                  </button>
                                )
                              )}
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

          {/* Stock Movement History */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                Stock Movement History ({stockMovements.length})
              </h3>
            </div>
            <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Date &amp; Time</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5 text-right">Change</th>
                    <th className="px-3 py-2.5 text-right">Before → After</th>
                    <th className="px-3 py-2.5">Reference &amp; Reason</th>
                    <th className="px-3 py-2.5">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockMovements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No stock movements recorded yet.
                      </td>
                    </tr>
                  ) : (
                    stockMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(m.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{m.productName}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                          {m.movementType}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold ${
                            m.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {m.previousStock} → {m.newStock}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {m.referenceNumber ? (
                            <span className="font-mono text-slate-800 mr-1.5">[{m.referenceNumber}]</span>
                          ) : null}
                          {m.reason}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{m.actorName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SECTION 4: PRODUCT CATEGORIES MANAGEMENT */}
      {section === 'categories' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-[#0F294D]" />
                <span>Product Categories Management</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add, rename, and organize equipment categories — synced automatically to the website catalog, navigation menu, and 3D Showroom.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {canManageCategories && (
              <form
                onSubmit={handleSaveCategory}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5 text-xs h-fit"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-950">
                    {catFormId ? 'Edit Category' : 'Add New Category'}
                  </h3>
                  {catFormId && (
                    <button
                      type="button"
                      onClick={() => {
                        setCatFormId(null);
                        setCatName('');
                        setCatSlug('');
                        setCatDesc('');
                      }}
                      className="text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category Name *</label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g. Bakery & Oven Equipment"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">URL Slug</label>
                  <input
                    type="text"
                    value={catSlug}
                    onChange={(e) => setCatSlug(e.target.value)}
                    placeholder="Auto-generated from name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Short category summary displayed on the public catalog..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={catSaving}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#0F294D] hover:opacity-95 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {catSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{catFormId ? 'Save Category Changes' : 'Add Category'}</span>
                </button>
              </form>
            )}

            <div
              className={`${
                canManageCategories ? 'lg:col-span-2' : 'lg:col-span-3'
              } bg-white border border-slate-200 rounded-2xl overflow-hidden`}
            >
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Category Name</th>
                    <th className="px-3 py-3">Slug / ID</th>
                    <th className="px-3 py-3 text-right">Active Products</th>
                    {canManageCategories && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((cat) => {
                    const count = activeProducts.filter((p) => p.categoryId === cat.id).length;
                    return (
                      <tr key={cat.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{cat.name}</div>
                          <div className="text-[11px] text-slate-500 line-clamp-1">{cat.description}</div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-600">{cat.slug}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          {count}
                        </td>
                        {canManageCategories && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setCatFormId(cat.id);
                                  setCatName(cat.name);
                                  setCatSlug(cat.slug);
                                  setCatDesc(cat.description || '');
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setCatDeleteTarget(cat)}
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                title="Delete Category"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: PRODUCT IMAGES & DOCUMENTS */}
      {section === 'media' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#0F294D]" />
              <span>Product Images &amp; Technical Documents</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload, replace, remove, and set default product photos alongside technical spec sheets, PDF brochures, CAD drawings, and manuals.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left Product Picker */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col max-h-[600px]">
              <div className="p-3 border-b border-slate-200">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={mediaSearch}
                    onChange={(e) => setMediaSearch(e.target.value)}
                    placeholder="Select a product..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="overflow-y-auto divide-y divide-slate-100">
                {filteredMediaProducts.map((p) => {
                  const active = selectedMediaProduct?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setMediaProductId(p.id)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer transition-colors ${
                        active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {p.images?.[0] ? (
                          <img src={p.images[0]} alt="" className="w-full h-full object-contain p-0.5" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">{p.name}</div>
                        <div
                          className={`text-[10px] font-mono ${
                            active ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {p.sku} · {p.images?.length || 0} img · {p.documents?.length || 0} doc
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Asset Manager */}
            {selectedMediaProduct && (
              <div className="lg:col-span-2 space-y-5">
                {/* Images Panel */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-950">{selectedMediaProduct.name}</h3>
                      <p className="text-[11px] font-mono text-slate-500">{selectedMediaProduct.sku}</p>
                    </div>
                    {canEdit && (
                      <label className="px-3.5 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        {mediaBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>Upload Images</span>
                        <input
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            void handleDirectMediaImageUpload(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {(selectedMediaProduct.images || []).length === 0 ? (
                    <div className="p-6 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-500">
                      No images uploaded for this product.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {(selectedMediaProduct.images || []).map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className={`border rounded-xl overflow-hidden bg-slate-50 ${
                            idx === 0 ? 'border-[#0F294D]' : 'border-slate-200'
                          }`}
                        >
                          <div className="relative aspect-[4/3] bg-white flex items-center justify-center">
                            <img src={url} alt="" className="w-full h-full object-contain p-1.5" />
                            {idx === 0 && (
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0F294D] text-white text-[10px] font-bold">
                                Default
                              </span>
                            )}
                          </div>
                          {canEdit && (
                            <div className="p-2 border-t border-slate-200 flex items-center justify-between gap-1 text-[11px]">
                              <div className="flex items-center gap-1">
                                {idx > 0 && (
                                  <button
                                    type="button"
                                    disabled={mediaBusy}
                                    onClick={() => void handleDirectSetDefaultImage(idx)}
                                    className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 font-semibold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Star className="w-3 h-3" />
                                    <span>Default</span>
                                  </button>
                                )}
                                <label className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 font-semibold cursor-pointer">
                                  Replace
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleDirectMediaImageUpload(e.target.files, idx);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                              <button
                                type="button"
                                disabled={mediaBusy}
                                onClick={() => void handleDirectRemoveImage(idx)}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Technical Documents Panel */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#0F294D]" />
                      <span>Technical Spec Sheets, Brochures &amp; Manuals (PDF)</span>
                    </h3>
                    {canEdit && (
                      <label className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Upload PDF Document</span>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            void handleDirectDocumentUpload(f, 'Specification Sheet');
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {(selectedMediaProduct.documents || []).length === 0 ? (
                    <div className="p-5 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-500">
                      No technical documents attached yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {(selectedMediaProduct.documents || []).map((doc) => (
                        <div
                          key={doc.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#0F294D] hover:underline truncate block"
                            >
                              {doc.title || doc.fileName}
                            </a>
                            <div className="text-[11px] text-slate-500">
                              {doc.category}
                              {doc.sizeBytes ? ` · ${(doc.sizeBytes / 1024).toFixed(1)} KB` : ''}
                              {' · '}Uploaded {new Date(doc.uploadedAt).toLocaleDateString('en-IN')}
                            </div>
                          </div>
                          {canEdit && (
                            <button
                              type="button"
                              disabled={mediaBusy}
                              onClick={() => void handleDirectRemoveDocument(doc.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 6: 3D MODEL MANAGEMENT */}
      {section === 'models3d' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <Box className="w-5 h-5 text-[#0F294D]" />
                <span>3D Model Management (.GLB / .GLTF)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload verified .GLB/.GLTF 3D equipment files and manage 3D Showroom / Setup Planner visibility. Products without a 3D file remain clearly labeled as Pending 3D Model.
              </p>
            </div>
            {onOpenShowroom3D && (
              <button
                type="button"
                onClick={onOpenShowroom3D}
                className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Box className="w-4 h-4" />
                <span>Open Full 3D Showroom Manager</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Search by product name, SKU, or category..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={modelStatusOnly}
              onChange={(e) => setModelStatusOnly(e.target.value as any)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
            >
              <option value="all">All Products ({activeProducts.length})</option>
              <option value="ready">
                Ready (GLB/GLTF) ({activeProducts.filter((p) => isVerified3DModelUrl(p.model3dUrl)).length})
              </option>
              <option value="pending">
                Pending 3D Model ({activeProducts.filter((p) => !isVerified3DModelUrl(p.model3dUrl)).length})
              </option>
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product &amp; SKU</th>
                    <th className="px-3 py-3">Dimensions</th>
                    <th className="px-3 py-3">3D Model Status</th>
                    <th className="px-3 py-3 text-center">Showroom</th>
                    <th className="px-3 py-3 text-center">Planner</th>
                    <th className="px-4 py-3 text-right">Upload / Configure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered3DProducts.map((p) => {
                    const ready = isVerified3DModelUrl(p.model3dUrl);
                    const uploading = modelUploadingId === p.id;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-slate-900">{p.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {p.sku} · {p.categoryName}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700">
                          {p.dimensions || 'Not specified'}
                          {p.plannerDimensions?.dimensionsVerified ? (
                            <span className="ml-1.5 text-emerald-700 font-semibold">(Verified)</span>
                          ) : (
                            <span className="ml-1.5 text-amber-700 font-semibold">(Unverified)</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border ${
                              ready
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {ready ? `Ready (${p.model3dName || 'GLB'})` : 'Pending 3D Model'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={!canManage3D || rowBusyId === p.id}
                            onClick={() => void handleQuickToggle3DVisibility(p, 'showroomEnabled')}
                            className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                              p.showroomEnabled !== false
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {p.showroomEnabled !== false ? 'Yes' : 'No'}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={!canManage3D || rowBusyId === p.id}
                            onClick={() => void handleQuickToggle3DVisibility(p, 'plannerEnabled')}
                            className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                              p.plannerEnabled !== false
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {p.plannerEnabled !== false ? 'Yes' : 'No'}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canManage3D && (
                              <label className="px-2.5 py-1.5 rounded-lg bg-[#0F294D] hover:opacity-95 text-white font-bold inline-flex items-center gap-1 cursor-pointer">
                                {uploading ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>Upload .GLB</span>
                                <input
                                  type="file"
                                  accept=".glb,.gltf"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0] || null;
                                    void handleQuick3DModelUpload(p, f);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
                              >
                                Edit
                              </button>
                            )}
                          </div>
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

      {/* SECTION 7: PRODUCT HISTORY */}
      {section === 'history' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
                <History className="w-5 h-5 text-[#0F294D]" />
                <span>Product Audit &amp; Change History</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Complete field-level history for creations, updates, price changes, image replacements, dimension edits, stock adjustments, archives, and restorations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadHistory()}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              Refresh History
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search by product, SKU, user, or change summary..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={historyEventFilter}
              onChange={(e) => setHistoryEventFilter(e.target.value as any)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
            >
              {HISTORY_EVENT_TYPES.map((ev) => (
                <option key={ev} value={ev}>
                  {ev === 'all' ? 'All Event Types' : ev}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-3 py-3">Event</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3">Changes / Details</th>
                    <th className="px-4 py-3">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Loading product history...
                      </td>
                    </tr>
                  ) : filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No product history records yet. Changes saved from Add/Edit Product or Inventory will appear here.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50 align-top">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(h.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[11px]">
                            {h.eventType}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900">{h.productName}</div>
                          {h.sku && <div className="font-mono text-[11px] text-slate-500">{h.sku}</div>}
                        </td>
                        <td className="px-3 py-3 text-slate-700 space-y-1">
                          <div>{h.summary}</div>
                          {h.changes && h.changes.length > 0 && (
                            <div className="text-[11px] text-slate-500 font-mono space-y-0.5">
                              {h.changes.slice(0, 4).map((cf, i) => (
                                <div key={`${h.id}-cf-${i}`}>
                                  {cf.field}: {cf.from} → {cf.to}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{h.actorName}</div>
                          <div className="text-[11px] text-slate-500">{h.actorRole}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 8: DELETED / ARCHIVED PRODUCTS */}
      {section === 'archived' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <Archive className="w-5 h-5 text-[#0F294D]" />
              <span>Deleted / Archived Products ({archivedProducts.length})</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Archived products are hidden from the public Website Catalog, 3D Showroom, and 3D Planner while preserving invoice, quotation, and order history. Authorized Super Admins can restore archived products at any time.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product &amp; SKU</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3">Archived By</th>
                    <th className="px-3 py-3">Archived At</th>
                    <th className="px-3 py-3">Reason</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {archivedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        No archived products.
                      </td>
                    </tr>
                  ) : (
                    archivedProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{p.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{p.sku}</div>
                        </td>
                        <td className="px-3 py-3 text-slate-700">{p.categoryName}</td>
                        <td className="px-3 py-3 font-semibold text-slate-800">
                          {p.archivedBy || 'Admin'}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-500">
                          {p.archivedAt ? new Date(p.archivedAt).toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {p.archiveReason || 'Archived from Product Catalog'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canRestore ? (
                            <button
                              type="button"
                              disabled={rowBusyId === p.id}
                              data-testid={`restore-product-${p.id}`}
                              onClick={() => void handleRestoreProduct(p)}
                              className="px-3 py-1.5 rounded-lg bg-[#0F294D] hover:opacity-95 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore Product</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Super Admin Only</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      <ProductEditorModal
        isOpen={editorOpen}
        product={editingProduct}
        categories={categories}
        currentUser={currentUser}
        onClose={() => {
          setEditorOpen(false);
          setEditingProduct(null);
        }}
        onSaved={async (saved) => {
          setEditorOpen(false);
          setEditingProduct(null);
          onNotify(
            `Saved "${saved.name}" (${saved.sku}) to the central KitchKraft database.`,
            'success'
          );
          await onRefreshAll();
        }}
        onStockUpdated={async (updated) => {
          setEditingProduct((prev) => (prev && prev.id === updated.id ? updated : prev));
          onNotify(
            `Stock updated for ${updated.name} (${updated.sku}) — now ${updated.stockQuantity} ${updated.unit || 'Nos'} (ledger recorded).`,
            'success'
          );
          await onRefreshAll();
        }}
      />

      {/* VIEW PRODUCT DETAIL MODAL */}
      {viewingProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-950">{viewingProduct.name}</h3>
                <p className="text-xs font-mono text-slate-500">
                  SKU: {viewingProduct.sku} · ID: {viewingProduct.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="aspect-[4/3] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                  {viewingProduct.images?.[0] ? (
                    <img
                      src={viewingProduct.images[0]}
                      alt={viewingProduct.name}
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <ImageIcon className="w-8 h-8 text-slate-300" />
                  )}
                </div>
                <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-slate-500">Category</div>
                    <div className="font-bold text-slate-900">{viewingProduct.categoryName}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Status</div>
                    <div className="font-bold text-slate-900">{resolveProductStatus(viewingProduct)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Selling Price</div>
                    <div className="font-bold font-mono text-slate-900">
                      {viewingProduct.isQuotationOnly ? 'Price on Request' : formatInr(viewingProduct.price)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">GST / HSN</div>
                    <div className="font-bold font-mono text-slate-900">
                      {viewingProduct.gstRate}% · {viewingProduct.hsnCode || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Stock (Current / Reserved / Avail)</div>
                    <div className="font-bold font-mono text-slate-900">
                      {viewingProduct.stockQuantity ?? 0} / {viewingProduct.reservedStock ?? 0} /{' '}
                      {viewingProduct.availableStock ?? viewingProduct.stockQuantity ?? 0}{' '}
                      {viewingProduct.unit || 'Nos'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">3D Model Status</div>
                    <div className="font-bold text-slate-900">
                      {getProduct3DModelStatus(viewingProduct)}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-500">Dimensions &amp; Material</div>
                    <div className="font-semibold text-slate-900">
                      {viewingProduct.dimensions || '—'} · {viewingProduct.materialGrade || '—'}
                    </div>
                  </div>
                </div>
              </div>
              {viewingProduct.description && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                  {viewingProduct.description}
                </div>
              )}
              {viewingProduct.specifications && Object.keys(viewingProduct.specifications).length > 0 && (
                <div>
                  <div className="font-bold text-slate-800 mb-2">Technical Specifications</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(viewingProduct.specifications).map(([k, v]) => (
                      <div
                        key={k}
                        className="px-3 py-2 rounded-lg border border-slate-200 flex justify-between gap-2"
                      >
                        <span className="text-slate-500">{k}</span>
                        <span className="font-semibold text-slate-900 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingProduct;
                    setViewingProduct(null);
                    openEditModal(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0F294D] text-white text-xs font-bold cursor-pointer"
                >
                  Edit Product
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE / ARCHIVE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-confirm-title"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 id="delete-product-confirm-title" className="text-base font-bold text-slate-950">
                  Are you sure you want to delete this product?
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  <strong>{deleteTarget.name}</strong> ({deleteTarget.sku}) will be safely archived and removed from the public Website Catalog, 3D Showroom, and 3D Planner.
                </p>
              </div>
            </div>

            {deleteRefsLoading ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking linked invoices, quotations, orders, and challans...</span>
              </div>
            ) : deleteRefs && deleteRefs.totalReferences > 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Linked to {deleteRefs.totalReferences} business record(s) — Safe Archive Protected
                  </div>
                  <div className="text-[11px] mt-0.5">
                    Invoices: {deleteRefs.invoicesCount} · Quotations: {deleteRefs.quotationsCount} · Orders:{' '}
                    {deleteRefs.ordersCount} · POs: {deleteRefs.purchaseOrdersCount} · Challans:{' '}
                    {deleteRefs.challansCount}. Archiving preserves all financial records intact.
                  </div>
                </div>
              </div>
            ) : null}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Reason for Deleting / Archiving (Optional)
              </label>
              <input
                type="text"
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                placeholder="e.g. Discontinued model / Replaced by updated SKU"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                data-testid="confirm-delete-product-btn"
                onClick={() => void handleConfirmArchive()}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CATEGORY CONFIRMATION MODAL */}
      {catDeleteTarget && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <h3 className="text-sm font-bold text-slate-950">
              Delete Category &ldquo;{catDeleteTarget.name}&rdquo;?
            </h3>
            <p className="text-slate-600">
              Categories with active products assigned cannot be deleted until those products are reassigned or archived.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteCategory()}
                className="px-4 py-2 rounded-xl bg-rose-700 text-white font-bold cursor-pointer"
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
