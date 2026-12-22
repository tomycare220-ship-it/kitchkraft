import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Box,
  CheckCircle2,
  FileUp,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Ruler,
  Save,
  Star,
  Tag,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  Category,
  Equipment3DArchetype,
  MediaFitMode,
  PlannerUnit,
  Product,
  ProductStatusValue,
  StockMovementRecord,
  UserSession,
} from '../../types';
import { api } from '../../utils/api';
import { hasEmployeePermission } from '../../utils/erpRbac';
import {
  ARCHETYPE_LABELS,
  EQUIPMENT_LIBRARY_GROUPS,
  inferEquipmentArchetype,
  inferPlannerCategory,
  metresToUnit,
  resolveEquipmentDimensionsM,
  unitToMetres,
} from '../../utils/plannerMath';
import {
  computeAvailableStock,
  isVerified3DModelUrl,
  resolveProductStatus,
  statusToVisibility,
  validateProductPayload,
} from '../../utils/productCatalog';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface ProductEditorModalProps {
  isOpen: boolean;
  product: Product | null; // null = Add New Product; non-null = Edit Existing Product
  categories: Category[];
  currentUser: UserSession;
  onClose: () => void;
  onSaved: (savedProduct: Product) => Promise<void> | void;
  /** Called after a live stock update (editor stays open). Refreshes the parent product list. */
  onStockUpdated?: (updatedProduct: Product) => Promise<void> | void;
}

interface CustomSpecRow {
  id: string;
  key: string;
  value: string;
}

interface ProductFormState {
  // A. Basic Product Details
  name: string;
  sku: string;
  categoryId: string;
  subcategory: string;
  brand: string;
  shortDescription: string;
  description: string;
  productStatus: ProductStatusValue;
  featured: boolean;

  // B. Product Media (Images, Thumbnail, Gallery & Demo Video)
  images: string[];
  newImageUrl: string;
  thumbnailUrl: string;
  galleryImages: string[];
  demoVideoUrl: string;
  demoVideoPosterUrl: string;
  mediaFitMode: MediaFitMode;

  // C. Product Specifications
  materialGrade: string;
  lengthValue: string;
  breadthValue: string;
  heightValue: string;
  dimensionUnit: PlannerUnit;
  dimensionsText: string;
  weight: string;
  capacity: string;
  modelNumber: string;
  finish: string;
  powerOrFuel: string;
  sheetThickness: string;
  warranty: string;
  otherDetails: string;
  customSpecs: CustomSpecRow[];

  // D. Price & GST Details
  price: string;
  purchaseCost: string;
  gstRate: string;
  hsnCode: string;
  discountPrice: string;
  priceDisplaySetting: 'show_price' | 'price_on_request' | 'enquiry_only';
  isQuotationOnly: boolean;

  // E. Inventory Details
  openingStock: string;
  stockQuantity: string;
  minStockLevel: string;
  unit: string;
  warehouseLocation: string;
  availability: Product['availability'];

  // F. 3D Showroom & Planner Settings
  showroomEnabled: boolean;
  plannerEnabled: boolean;
  plannerCategory: string;
  model3dArchetype: Equipment3DArchetype;
  model3dUrl: string;
  model3dName: string;
  model3dSizeBytes?: number;
  dimensionsVerified: boolean;
  allowResize: boolean;
  allowRotate: boolean;
  allowDuplicate: boolean;
}

const ARCHETYPE_OPTIONS = Object.entries(ARCHETYPE_LABELS) as Array<[Equipment3DArchetype, string]>;
const STANDARD_UNITS = ['Nos', 'Set', 'Unit', 'Plant', 'Pair', 'Meter', 'Kg'];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function buildInitialState(product: Product | null, categories: Category[]): ProductFormState {
  if (!product) {
    const defaultCat = categories[0];
    return {
      name: '',
      sku: '',
      categoryId: defaultCat?.id || 'cooking-range',
      subcategory: '',
      brand: 'KitchKraft Industries',
      shortDescription: '',
      description: '',
      productStatus: 'Active',
      featured: false,

      images: [],
      newImageUrl: '',
      thumbnailUrl: '',
      galleryImages: [],
      demoVideoUrl: '',
      demoVideoPosterUrl: '',
      mediaFitMode: 'cover',

      materialGrade: 'SS 304 Food Grade',
      lengthValue: '1200',
      breadthValue: '750',
      heightValue: '850',
      dimensionUnit: 'mm',
      dimensionsText: '',
      weight: '',
      capacity: '',
      modelNumber: '',
      finish: 'Matt Brushed Stainless Steel',
      powerOrFuel: '',
      sheetThickness: '16 SWG / 18 SWG',
      warranty: '1 Year Manufacturing Warranty',
      otherDetails: '',
      customSpecs: [],

      price: '0',
      purchaseCost: '',
      gstRate: '18',
      hsnCode: '84198190',
      discountPrice: '',
      priceDisplaySetting: 'show_price',
      isQuotationOnly: false,

      openingStock: '0',
      stockQuantity: '0',
      minStockLevel: '3',
      unit: 'Nos',
      warehouseLocation: 'Main Factory Warehouse - Rajkot',
      availability: 'In Stock',

      showroomEnabled: true,
      plannerEnabled: true,
      plannerCategory: 'Cooking Equipment',
      model3dArchetype: 'cooking_range',
      model3dUrl: '',
      model3dName: '',
      model3dSizeBytes: undefined,
      dimensionsVerified: false,
      allowResize: true,
      allowRotate: true,
      allowDuplicate: true,
    };
  }

  const resolvedDims = resolveEquipmentDimensionsM(product);
  const unit: PlannerUnit =
    product.dimensionUnit === 'inch'
      ? 'in'
      : product.dimensionUnit === 'cm' || product.dimensionUnit === 'ft' || product.dimensionUnit === 'mm'
      ? product.dimensionUnit
      : 'mm';
  const lengthVal =
    product.lengthValue !== undefined && product.lengthValue > 0
      ? String(product.lengthValue)
      : String(metresToUnit(resolvedDims.lengthM, unit));
  const breadthVal =
    product.breadthValue !== undefined && product.breadthValue > 0
      ? String(product.breadthValue)
      : String(metresToUnit(resolvedDims.widthM, unit));
  const heightVal =
    product.heightValue !== undefined && product.heightValue > 0
      ? String(product.heightValue)
      : String(metresToUnit(resolvedDims.heightM, unit));

  const customSpecs: CustomSpecRow[] = Object.entries(product.specifications || {}).map(
    ([key, value], idx) => ({
      id: `spec-${idx}-${key}`,
      key,
      value: String(value ?? ''),
    })
  );

  const displaySetting: 'show_price' | 'price_on_request' | 'enquiry_only' =
    product.priceDisplaySetting ||
    (product.isQuotationOnly ? 'price_on_request' : 'show_price');

  return {
    name: product.name || '',
    sku: product.sku || '',
    categoryId: product.categoryId || categories[0]?.id || 'cooking-range',
    subcategory: product.subcategory || '',
    brand: product.brand || 'KitchKraft Industries',
    shortDescription: product.shortDescription || '',
    description: product.description || '',
    productStatus: resolveProductStatus(product),
    featured: Boolean(product.featured),

    images: Array.isArray(product.images) ? [...product.images] : [],
    newImageUrl: '',
    thumbnailUrl: product.thumbnailUrl || '',
    galleryImages: Array.isArray(product.galleryImages) ? [...product.galleryImages] : [],
    demoVideoUrl: product.demoVideoUrl || '',
    demoVideoPosterUrl: product.demoVideoPosterUrl || '',
    mediaFitMode: product.mediaFitMode || 'cover',

    materialGrade: product.materialGrade || '',
    lengthValue: lengthVal,
    breadthValue: breadthVal,
    heightValue: heightVal,
    dimensionUnit: unit,
    dimensionsText: product.dimensions || '',
    weight: product.weight || '',
    capacity: product.capacity || '',
    modelNumber: product.modelNumber || '',
    finish: product.finish || '',
    powerOrFuel: product.powerFuelType || '',
    sheetThickness: product.sheetThickness || '',
    warranty: product.warranty || '',
    otherDetails: product.otherDetails || '',
    customSpecs,

    price: String(product.price ?? 0),
    purchaseCost:
      product.purchaseCost !== undefined && product.purchaseCost !== null
        ? String(product.purchaseCost)
        : '',
    gstRate: String(product.gstRate ?? 18),
    hsnCode: product.hsnCode || '',
    discountPrice:
      product.discountPrice !== undefined && product.discountPrice !== null
        ? String(product.discountPrice)
        : '',
    priceDisplaySetting: displaySetting,
    isQuotationOnly: Boolean(product.isQuotationOnly || displaySetting !== 'show_price'),

    openingStock: String(product.openingStock ?? product.stockQuantity ?? 0),
    stockQuantity: String(product.stockQuantity ?? 0),
    minStockLevel: String(product.lowStockThreshold ?? 3),
    unit: product.unit || 'Nos',
    warehouseLocation: product.warehouseLocation || 'Main Factory Warehouse - Rajkot',
    availability: product.availability || 'In Stock',

    showroomEnabled: product.showroomEnabled !== false,
    plannerEnabled: product.plannerEnabled !== false,
    plannerCategory: inferPlannerCategory(product),
    model3dArchetype: product.model3dArchetype || inferEquipmentArchetype(product),
    model3dUrl: product.model3dUrl || '',
    model3dName: product.model3dName || '',
    model3dSizeBytes: product.model3dSizeBytes,
    dimensionsVerified: resolvedDims.dimensionsVerified,
    allowResize: resolvedDims.allowResize,
    allowRotate: resolvedDims.allowRotate,
    allowDuplicate: resolvedDims.allowDuplicate,
  };
}

export const ProductEditorModal: React.FC<ProductEditorModalProps> = ({
  isOpen,
  product,
  categories,
  currentUser,
  onClose,
  onSaved,
  onStockUpdated,
}) => {
  const isEdit = Boolean(product?.id);
  const [form, setForm] = useState<ProductFormState>(() => buildInitialState(product, categories));
  const [initialSnapshot, setInitialSnapshot] = useState<string>(() =>
    JSON.stringify(buildInitialState(product, categories))
  );
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingModel, setUploadingModel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [measuredDims, setMeasuredDims] = useState<Record<string, { w: number; h: number }>>({});
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const submitLockRef = useRef(false);

  // --- Live stock (editable in Edit mode for Super Admin / inventory staff) ---
  const [liveProduct, setLiveProduct] = useState<Product | null>(product);
  const [stockBaseline, setStockBaseline] = useState<number>(Number(product?.stockQuantity ?? 0));
  const [stockDraft, setStockDraft] = useState<string>(String(product?.stockQuantity ?? 0));
  const [stockReason, setStockReason] = useState<string>('');
  const [stockRef, setStockRef] = useState<string>('');
  const [savingStock, setSavingStock] = useState(false);
  const [stockFeedback, setStockFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [stockHistory, setStockHistory] = useState<StockMovementRecord[]>([]);
  const [loadingStockHistory, setLoadingStockHistory] = useState(false);

  const canEditPricing = hasEmployeePermission(currentUser, 'products.pricing');
  const canEditPurchasePrice = hasEmployeePermission(currentUser, 'products.purchase_price');
  const canEditGstHsn = hasEmployeePermission(currentUser, 'products.gst_hsn');
  const canEdit3D = hasEmployeePermission(currentUser, 'showroom3d.manage');
  const canEditStock = hasEmployeePermission(currentUser, 'inventory.manage');
  const canOverrideStock = hasEmployeePermission(currentUser, 'inventory.adjust');

  // Only fully reset the form when a DIFFERENT product is opened (or the modal opens fresh).
  // The parent may re-render with a refreshed copy of the SAME product (e.g. after a live
  // stock update), which must NOT wipe the user's in-progress edits.
  const lastLoadedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!isOpen) {
      lastLoadedKeyRef.current = '';
      return;
    }
    const key = `${product?.id || 'new'}|${product?.updatedAt || ''}`;
    const sameProduct = lastLoadedKeyRef.current.split('|')[0] === (product?.id || 'new');
    if (sameProduct && lastLoadedKeyRef.current !== '' && lastLoadedKeyRef.current !== key) {
      // Same product refreshed in place: only sync stock fields, keep the rest of the form as-is.
      lastLoadedKeyRef.current = key;
      setLiveProduct(product || null);
      const qty = Number(product?.stockQuantity ?? 0);
      setStockBaseline(qty);
      setStockDraft((prev) => (prev.trim() !== '' && Number(prev) !== qty && prev !== String(qty) ? prev : String(qty)));
      return;
    }
    if (sameProduct && lastLoadedKeyRef.current === key) return;
    lastLoadedKeyRef.current = key;
    const next = buildInitialState(product, categories);
    setForm(next);
    setInitialSnapshot(JSON.stringify(next));
    setError(null);
    setSaving(false);
    submitLockRef.current = false;
    const startStock = Number(product?.stockQuantity ?? 0);
    setLiveProduct(product || null);
    setStockBaseline(startStock);
    setStockDraft(String(startStock));
    setStockReason('');
    setStockRef('');
    setStockFeedback(null);
  }, [isOpen, product, categories]);

  // Load recent stock ledger entries for the product being edited (live movement history).
  useEffect(() => {
    if (!isOpen || !product?.id || !canEditStock) {
      setStockHistory([]);
      return;
    }
    let cancelled = false;
    setLoadingStockHistory(true);
    api
      .getStockMovements()
      .then((all) => {
        if (cancelled) return;
        const rows = (Array.isArray(all) ? all : [])
          .filter((m) => m.productId === product.id)
          .slice(0, 5);
        setStockHistory(rows);
      })
      .catch(() => {
        if (!cancelled) setStockHistory([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingStockHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, product?.id, canEditStock]);

  const liveCurrentStock = Math.max(0, Number(liveProduct?.stockQuantity ?? product?.stockQuantity ?? 0) || 0);
  const liveReservedStock = Math.max(0, Number(liveProduct?.reservedStock ?? product?.reservedStock ?? 0) || 0);
  const liveAvailableStock = computeAvailableStock(
    { stockQuantity: liveCurrentStock, reservedStock: liveReservedStock },
    liveReservedStock
  );
  const parsedStockDraft = stockDraft.trim() === '' ? NaN : Number(stockDraft);
  const stockDraftValid = Number.isFinite(parsedStockDraft) && parsedStockDraft >= 0 && Math.floor(parsedStockDraft) === parsedStockDraft;
  const stockDirty = stockDraftValid && parsedStockDraft !== stockBaseline;
  // Live preview: as you type a new quantity, Current / Available immediately preview the change
  // (Reserved stays unchanged; Available = preview current − reserved).
  const previewCurrentStock = stockDraftValid ? parsedStockDraft : liveCurrentStock;
  const previewAvailableStock = Math.max(0, previewCurrentStock - liveReservedStock);

  const refreshLiveStock = useCallback(async (): Promise<Product | null> => {
    if (!product?.id) return null;
    try {
      const all = await api.getProducts();
      const fresh = (all || []).find((p) => p.id === product.id) || null;
      if (fresh) {
        setLiveProduct(fresh);
        const qty = Number(fresh.stockQuantity ?? 0);
        setStockBaseline(qty);
        // Don't clobber a value the user is currently typing.
        setStockDraft((prev) => (prev.trim() !== '' && Number(prev) !== qty && !Number.isNaN(Number(prev)) && prev !== String(qty) ? prev : String(qty)));
      }
      return fresh;
    } catch {
      return null;
    }
  }, [product?.id]);

  // If external stock movements happen while the editor is open, pick them up automatically.
  useEffect(() => {
    if (!isOpen || !product?.id) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshLiveStock();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshLiveStock();
    }, 15000);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [isOpen, product?.id, refreshLiveStock]);

  const handleApplyLiveStock = async () => {
    if (!product?.id) return;
    setStockFeedback(null);
    if (!stockDraftValid) {
      setStockFeedback({ type: 'error', text: 'Enter a whole number (0 or more) for stock.' });
      return;
    }
    if (!stockDirty) {
      setStockFeedback({ type: 'error', text: 'Stock value is unchanged.' });
      return;
    }
    const qty = parsedStockDraft;
    if (canOverrideStock && (qty === 0 || Math.abs(qty - stockBaseline) > 1000) && stockReason.trim().length < 3) {
      setStockFeedback({
        type: 'error',
        text: 'Please enter a reason (min 3 characters) for large or zero stock adjustments.',
      });
      return;
    }
    setSavingStock(true);
    try {
      const res = await api.recordStockAdjustment({
        productId: product.id,
        movementType: 'Manual Adjustment',
        quantity: qty - stockBaseline,
        reason: stockReason.trim() || 'Stock updated from Product Editor (live update)',
        referenceNumber: stockRef.trim() || undefined,
      });
      const updatedProduct = res.product;
      const nextQty = Number(updatedProduct.stockQuantity ?? qty);
      setLiveProduct(updatedProduct);
      setStockBaseline(nextQty);
      setStockDraft(String(nextQty));
      setStockReason('');
      setStockRef('');
      setStockFeedback({
        type: 'success',
        text: `Stock updated live: ${stockBaseline} → ${nextQty}. Movement recorded in the stock ledger.`,
      });
      setStockHistory((prev) => [res.movement, ...prev].slice(0, 5));
      await refreshLiveStock();
      // Keep the editor open — only refresh the parent product list so the table shows the new stock.
      await onStockUpdated?.(updatedProduct);
    } catch (err: any) {
      setStockFeedback({
        type: 'error',
        text: err?.message || 'Could not update stock. Please try again.',
      });
    } finally {
      setSavingStock(false);
    }
  };

  const isDirty = useMemo(() => {
    if (!isOpen) return false;
    return JSON.stringify(form) !== initialSnapshot;
  }, [isOpen, form, initialSnapshot]);

  const buildPayload = useCallback(
    (overrideStatus?: ProductStatusValue): Partial<Product> => {
      const cat = categories.find((c) => c.id === form.categoryId);
      const status = overrideStatus || form.productStatus;
      const lenNum = parseFloat(form.lengthValue);
      const brdNum = parseFloat(form.breadthValue);
      const hgtNum = parseFloat(form.heightValue);

      const lengthM = Number.isFinite(lenNum) && lenNum > 0 ? Number(unitToMetres(lenNum, form.dimensionUnit).toFixed(4)) : undefined;
      const widthM = Number.isFinite(brdNum) && brdNum > 0 ? Number(unitToMetres(brdNum, form.dimensionUnit).toFixed(4)) : undefined;
      const heightM = Number.isFinite(hgtNum) && hgtNum > 0 ? Number(unitToMetres(hgtNum, form.dimensionUnit).toFixed(4)) : undefined;

      const specsRecord: Record<string, string> = {};
      for (const row of form.customSpecs) {
        const k = row.key.trim();
        const v = row.value.trim();
        if (k && v) specsRecord[k] = v;
      }

      const enquiryOnly = form.isQuotationOnly || form.priceDisplaySetting !== 'show_price';
      const parsedPrice = form.price.trim() === '' ? 0 : Number(form.price);
      const parsedPurchase =
        form.purchaseCost.trim() === '' ? undefined : Number(form.purchaseCost);
      const parsedDiscount =
        form.discountPrice.trim() === '' ? undefined : Number(form.discountPrice);
      const parsedGst = form.gstRate.trim() === '' ? 18 : Number(form.gstRate);
      const parsedOpening = form.openingStock.trim() === '' ? 0 : Number(form.openingStock);
      const parsedMinStock = form.minStockLevel.trim() === '' ? 3 : Number(form.minStockLevel);

      const formattedDims =
        form.dimensionsText.trim() ||
        (Number.isFinite(lenNum) && Number.isFinite(brdNum) && Number.isFinite(hgtNum)
          ? `${lenNum} x ${brdNum} x ${hgtNum} ${form.dimensionUnit}`
          : '');

      const mappedDimensionUnit: Product['dimensionUnit'] =
        form.dimensionUnit === 'in' ? 'inch' : form.dimensionUnit;

      const payload: Partial<Product> = {
        ...(isEdit && product?.id ? { id: product.id } : {}),
        name: form.name.trim(),
        sku: form.sku.trim(),
        categoryId: form.categoryId,
        categoryName: cat?.name || product?.categoryName || 'Commercial Equipment',
        subcategory: form.subcategory.trim() || undefined,
        brand: form.brand.trim() || undefined,
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        productStatus: status,
        visibility: statusToVisibility(status),
        featured: form.featured,

        images: form.images,
        thumbnailUrl: form.thumbnailUrl.trim() || undefined,
        galleryImages: form.galleryImages.filter((u) => Boolean(u.trim())),
        demoVideoUrl: form.demoVideoUrl.trim() || undefined,
        demoVideoPosterUrl: form.demoVideoPosterUrl.trim() || undefined,
        mediaFitMode: form.mediaFitMode,
        materialGrade: form.materialGrade.trim() || undefined,
        lengthValue: Number.isFinite(lenNum) && lenNum > 0 ? lenNum : undefined,
        breadthValue: Number.isFinite(brdNum) && brdNum > 0 ? brdNum : undefined,
        heightValue: Number.isFinite(hgtNum) && hgtNum > 0 ? hgtNum : undefined,
        dimensionUnit: mappedDimensionUnit,
        dimensions: formattedDims,
        weight: form.weight.trim() || undefined,
        capacity: form.capacity.trim() || undefined,
        modelNumber: form.modelNumber.trim() || undefined,
        finish: form.finish.trim() || undefined,
        powerFuelType: form.powerOrFuel.trim() || undefined,
        sheetThickness: form.sheetThickness.trim() || undefined,
        warranty: form.warranty.trim() || undefined,
        otherDetails: form.otherDetails.trim() || undefined,
        specifications: specsRecord,

        lowStockThreshold: parsedMinStock,
        unit: form.unit.trim() || 'Nos',
        warehouseLocation: form.warehouseLocation.trim() || undefined,
        availability: form.availability,
      };

      if (!isEdit) {
        payload.openingStock = parsedOpening;
        payload.stockQuantity = parsedOpening;
      }

      if (canEditPricing || !isEdit) {
        payload.price = parsedPrice;
        payload.discountPrice = parsedDiscount;
        payload.priceDisplaySetting = form.priceDisplaySetting;
        payload.isQuotationOnly = enquiryOnly;
      }
      if (canEditPurchasePrice) {
        payload.purchaseCost = parsedPurchase;
      }
      if (canEditGstHsn || !isEdit) {
        payload.gstRate = parsedGst;
        payload.hsnCode = form.hsnCode.trim();
      }
      if (canEdit3D || !isEdit) {
        payload.showroomEnabled = form.showroomEnabled;
        payload.plannerEnabled = form.plannerEnabled;
        payload.plannerCategory = form.plannerCategory;
        payload.model3dArchetype = form.model3dArchetype;
        payload.model3dUrl = form.model3dUrl.trim();
        payload.model3dName = form.model3dName.trim();
        payload.model3dSizeBytes = form.model3dSizeBytes;
        payload.plannerDimensions = {
          ...(product?.plannerDimensions || {}),
          lengthM,
          widthM,
          heightM,
          allowResize: form.allowResize,
          allowRotate: form.allowRotate,
          allowDuplicate: form.allowDuplicate,
          dimensionsVerified: form.dimensionsVerified,
        };
      }

      return payload;
    },
    [
      form,
      categories,
      isEdit,
      product,
      canEditPricing,
      canEditPurchasePrice,
      canEditGstHsn,
      canEdit3D,
    ]
  );

  const performSave = useCallback(
    async (overrideStatus?: ProductStatusValue): Promise<boolean> => {
      if (submitLockRef.current) return false;
      setError(null);
      const payload = buildPayload(overrideStatus);
      const validation = validateProductPayload(payload, [], { isNew: !isEdit });
      if (!validation.valid) {
        setError(validation.errors[0]);
        return false;
      }

      submitLockRef.current = true;
      setSaving(true);
      try {
        const saved = await api.saveProduct(payload, currentUser.name);
        setInitialSnapshot(JSON.stringify(form));
        await onSaved(saved);
        return true;
      } catch (err: any) {
        setError(err?.message || 'Could not save product. Your entered details have been retained.');
        return false;
      } finally {
        setSaving(false);
        submitLockRef.current = false;
      }
    },
    [buildPayload, isEdit, currentUser.name, form, onSaved]
  );

  const unsavedGuard = useUnsavedChanges(isDirty, () => performSave());

  const handleRequestClose = () => {
    unsavedGuard.requestLeave(onClose);
  };

  const handleUploadImageFiles = async (
    files: FileList | null,
    mode: 'main' | 'additional' | 'replace' | 'thumbnail' | 'gallery_extra' | 'video_poster',
    targetIdx?: number
  ) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploadingImage(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) {
          throw new Error(`"${file.name}" is not a valid image file (PNG, JPG, WebP supported).`);
        }
        if (file.size > 6 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 6 MB image limit.`);
        }
        const dataBase64 = await readFileAsBase64(file);
        const res = await api.uploadProductMedia({
          fileName: file.name,
          dataBase64,
          kind: 'image',
        });
        uploadedUrls.push(res.url);
      }

      setForm((prev) => {
        if (mode === 'main') {
          return { ...prev, images: [uploadedUrls[0], ...prev.images.slice(1)] };
        }
        if (mode === 'replace' && targetIdx !== undefined && targetIdx >= 0) {
          const next = [...prev.images];
          next[targetIdx] = uploadedUrls[0];
          return { ...prev, images: next };
        }
        if (mode === 'thumbnail') {
          return { ...prev, thumbnailUrl: uploadedUrls[0] };
        }
        if (mode === 'gallery_extra') {
          return { ...prev, galleryImages: [...prev.galleryImages, ...uploadedUrls] };
        }
        if (mode === 'video_poster') {
          return { ...prev, demoVideoPosterUrl: uploadedUrls[0] };
        }
        return { ...prev, images: [...prev.images, ...uploadedUrls] };
      });
    } catch (err: any) {
      setError(err?.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleUploadDemoVideo = async (file: File | null) => {
    if (!file) return;
    setError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.mp4') && !lower.endsWith('.webm')) {
      setError('Product Demonstration Video must be MP4 or WEBM format.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('Product Demonstration Video exceeds the 25 MB upload limit.');
      return;
    }
    setUploadingVideo(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await api.uploadProductMedia({
        fileName: file.name,
        dataBase64,
        kind: 'video',
      });
      setForm((prev) => ({
        ...prev,
        demoVideoUrl: res.url,
      }));
    } catch (err: any) {
      setError(err?.message || 'Video upload failed.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const recordMeasuredDim = (url: string, w: number, h: number) => {
    if (!url || !w || !h) return;
    setMeasuredDims((prev) => {
      const existing = prev[url];
      if (existing && existing.w === w && existing.h === h) return prev;
      return { ...prev, [url]: { w, h } };
    });
  };

  const handleUpload3DModel = async (file: File | null) => {
    if (!file) return;
    setError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
      setError('Only real 3D CAD files (.glb or .gltf) are accepted. Flat images cannot be uploaded as 3D models.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('3D model file exceeds the 25 MB upload limit.');
      return;
    }
    setUploadingModel(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await api.uploadProductMedia({
        fileName: file.name,
        dataBase64,
        kind: 'model3d',
      });
      setForm((prev) => ({
        ...prev,
        model3dUrl: res.url,
        model3dName: res.fileName,
        model3dSizeBytes: res.sizeBytes,
      }));
    } catch (err: any) {
      setError(err?.message || '3D model upload failed.');
    } finally {
      setUploadingModel(false);
    }
  };

  const handleAddImageUrl = () => {
    const clean = form.newImageUrl.trim();
    if (!clean) return;
    setForm((prev) => ({
      ...prev,
      images: [...prev.images, clean],
      newImageUrl: '',
    }));
  };

  const handleSetDefaultImage = (idx: number) => {
    if (idx <= 0) return;
    setForm((prev) => {
      const next = [...prev.images];
      const [chosen] = next.splice(idx, 1);
      return { ...prev, images: [chosen, ...next] };
    });
  };

  const handleRemoveImage = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
  };

  const handleChangeDimensionUnit = (nextUnit: PlannerUnit) => {
    if (nextUnit === form.dimensionUnit) return;
    const convert = (raw: string) => {
      const num = parseFloat(raw);
      if (!Number.isFinite(num) || num <= 0) return raw;
      const meters = unitToMetres(num, form.dimensionUnit);
      return String(metresToUnit(meters, nextUnit));
    };
    setForm((prev) => ({
      ...prev,
      dimensionUnit: nextUnit,
      lengthValue: convert(prev.lengthValue),
      breadthValue: convert(prev.breadthValue),
      heightValue: convert(prev.heightValue),
    }));
  };

  if (!isOpen) return null;

  const has3DModel = isVerified3DModelUrl(form.model3dUrl);

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-editor-modal-title"
      >
        <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
          {/* Sticky Header */}
          <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 id="product-editor-modal-title" className="text-base font-extrabold text-slate-950">
                  {isEdit ? `Edit Product — ${product?.name}` : 'Add New Product'}
                </h2>
                {isEdit && product?.id && (
                  <span className="text-[11px] font-mono text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                    ID: {product.id}
                  </span>
                )}
                {isDirty && (
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                    Unsaved Changes
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Saves directly to the single KitchKraft database and syncs Catalog, 3D Showroom, 3D Planner, ERP &amp; Billing.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Close product form"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6 bg-slate-50/70">
            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* SECTION A: BASIC PRODUCT DETAILS */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#0F294D]" />
                  <h3 className="text-sm font-bold text-slate-950">A. Basic Product Details</h3>
                </div>
                <span className="text-[11px] text-slate-500">* Required fields</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    data-testid="product-name-input"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Heavy Duty 4 Burner Commercial Cooking Range"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F294D]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Code / SKU *</label>
                  <input
                    type="text"
                    data-testid="product-sku-input"
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
                    placeholder="Auto-generated if blank (e.g. KK-CR-401)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#0F294D]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Category *</label>
                  <select
                    data-testid="product-category-select"
                    value={form.categoryId}
                    onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subcategory</label>
                  <input
                    type="text"
                    value={form.subcategory}
                    onChange={(e) => setForm((f) => ({ ...f, subcategory: e.target.value }))}
                    placeholder="e.g. Commercial Ranges, Dairy Plants"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Brand</label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    placeholder="KitchKraft Industries"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Status</label>
                  <select
                    data-testid="product-status-select"
                    value={form.productStatus}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, productStatus: e.target.value as ProductStatusValue }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="Active">Active (Published on Website)</option>
                    <option value="Inactive">Inactive (Hidden from Public)</option>
                    <option value="Draft">Draft (Work in Progress)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center justify-between w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                    <span className="font-semibold text-slate-800">Featured Product</span>
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                      className="accent-[#0F294D] w-4 h-4"
                    />
                  </label>
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">Product Short Description</label>
                  <input
                    type="text"
                    value={form.shortDescription}
                    onChange={(e) => setForm((f) => ({ ...f, shortDescription: e.target.value }))}
                    placeholder="Concise 1-line summary shown on catalog cards and quotation items"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">Full Product Description</label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Detailed engineering overview, commercial kitchen use-case, build quality, and compliance notes..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </section>

            {/* SECTION B: PRODUCT MEDIA (IMAGES, THUMBNAIL, GALLERY & DEMO VIDEO) */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#0B2D5C]" />
                    <h3 className="text-sm font-bold text-slate-950">
                      B. Product Media — Images, Thumbnail, Gallery &amp; Demo Video
                    </h3>
                    <span className="text-xs font-mono text-slate-500">({form.images.length} primary)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Recommended: Main 1200×1200 px (1:1, ≤ 350 KB) · Thumbnail 600×600 px (≤ 150 KB) · Gallery 1200×900 px (4:3) · Demo Video 1920×1080 (16:9). Updating images never modifies 3D CAD models in Section F.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={form.mediaFitMode}
                    onChange={(e) => setForm((f) => ({ ...f, mediaFitMode: e.target.value as MediaFitMode }))}
                    aria-label="Product image fit mode"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold"
                  >
                    <option value="cover">Fit: Cover (Fill Card)</option>
                    <option value="contain">Fit: Contain (No Crop)</option>
                    <option value="original">Fit: Original</option>
                  </select>
                  <label className="px-3 py-1.5 rounded-lg bg-[#0B2D5C] hover:opacity-95 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                    {uploadingImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>Upload Main Image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadImageFiles(e.target.files, 'main');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <label className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Additional Images</span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadImageFiles(e.target.files, 'additional');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      if (replaceIndex !== null) {
                        void handleUploadImageFiles(e.target.files, 'replace', replaceIndex);
                      }
                      setReplaceIndex(null);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 text-xs">
                <input
                  type="text"
                  value={form.newImageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, newImageUrl: e.target.value }))}
                  placeholder="Or paste an image URL (/images/... or https://...)"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold whitespace-nowrap cursor-pointer"
                >
                  Add Image URL
                </button>
              </div>

              {/* 1 & 2. Main Product Image + Additional Product Images */}
              {form.images.length === 0 ? (
                <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center text-xs text-slate-500">
                  No product images added yet. Upload a Main Product Image (Recommended: 1200×1200 px) or add additional images above.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {form.images.map((imgUrl, idx) => {
                    const dim = measuredDims[imgUrl];
                    return (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`border rounded-xl overflow-hidden bg-slate-50 flex flex-col ${
                          idx === 0 ? 'border-[#0B2D5C] ring-1 ring-[#0B2D5C]/20' : 'border-slate-200'
                        }`}
                      >
                        <div className="relative aspect-[4/3] bg-white flex items-center justify-center overflow-hidden">
                          <img
                            src={imgUrl}
                            alt={`Product preview ${idx + 1}`}
                            onLoad={(e) => recordMeasuredDim(imgUrl, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                            className="w-full h-full object-contain p-1.5"
                          />
                          {idx === 0 && (
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0B2D5C] text-white text-[10px] font-bold">
                              Main Image
                            </span>
                          )}
                        </div>
                        <div className="px-2 py-1.5 bg-white border-t border-slate-100 text-[10px] font-mono tabular-nums flex items-center justify-between text-slate-600">
                          <span>Actual: {dim ? `${dim.w}×${dim.h}px` : 'Loading…'}</span>
                          <span className="text-slate-400">Rec: 1200×1200</span>
                        </div>
                        <div className="p-2 border-t border-slate-200 flex items-center justify-between gap-1 text-[11px]">
                          <div className="flex items-center gap-1">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleSetDefaultImage(idx)}
                                title="Set as Default Main Image"
                                className="px-2 py-1 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                              >
                                <Star className="w-3 h-3" />
                                <span>Main</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setReplaceIndex(idx);
                                replaceInputRef.current?.click();
                              }}
                              className="px-2 py-1 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                            >
                              Replace
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            aria-label={`Remove image ${idx + 1}`}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 3, 4 & 5. Dedicated Thumbnail, Product Gallery & Product Demonstration Video */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                {/* 3. Product Thumbnail */}
                <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Product Thumbnail</p>
                      <p className="text-[10px] text-slate-500 font-mono">Rec: 600×600 px (1:1) · ≤ 150 KB</p>
                    </div>
                    <label className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 cursor-pointer">
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadImageFiles(e.target.files, 'thumbnail');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {form.thumbnailUrl ? (
                    <div className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg p-2">
                      <img
                        src={form.thumbnailUrl}
                        alt="Product thumbnail"
                        onLoad={(e) =>
                          recordMeasuredDim(form.thumbnailUrl, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)
                        }
                        className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-[10px]">
                        <p className="font-mono text-slate-700 tabular-nums">
                          Actual:{' '}
                          {measuredDims[form.thumbnailUrl]
                            ? `${measuredDims[form.thumbnailUrl].w}×${measuredDims[form.thumbnailUrl].h} px`
                            : 'Loading…'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, thumbnailUrl: '' }))}
                          className="text-rose-600 font-semibold hover:underline mt-0.5 cursor-pointer"
                        >
                          Remove Thumbnail
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Uses Main Product Image automatically unless a lightweight card thumbnail is uploaded.
                    </p>
                  )}
                </div>

                {/* 4. Product Gallery */}
                <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Product Gallery ({form.galleryImages.length})</p>
                      <p className="text-[10px] text-slate-500 font-mono">Rec: 1200×900 px (4:3) · ≤ 350 KB</p>
                    </div>
                    <label className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 cursor-pointer">
                      Add Photos
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadImageFiles(e.target.files, 'gallery_extra');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {form.galleryImages.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {form.galleryImages.map((gUrl, gIdx) => (
                        <div key={`${gUrl}-${gIdx}`} className="relative w-12 h-12 rounded border border-slate-200 overflow-hidden bg-white">
                          <img
                            src={gUrl}
                            alt={`Gallery ${gIdx + 1}`}
                            onLoad={(e) => recordMeasuredDim(gUrl, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                            title={measuredDims[gUrl] ? `${measuredDims[gUrl].w}×${measuredDims[gUrl].h} px` : undefined}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                galleryImages: f.galleryImages.filter((_, i) => i !== gIdx),
                              }))
                            }
                            aria-label={`Remove gallery image ${gIdx + 1}`}
                            className="absolute top-0 right-0 bg-slate-900/75 text-white p-0.5 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Attach angle shots, factory floor photos, or close-up fabrication views.
                    </p>
                  )}
                </div>

                {/* 5. Product Demonstration Video */}
                <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1">
                        <Video className="w-3.5 h-3.5 text-[#07834B]" />
                        <span>Demo Video</span>
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono">Rec: 1920×1080 (16:9) · MP4/WEBM</p>
                    </div>
                    <label className="px-2.5 py-1 rounded-md bg-[#07834B] hover:opacity-95 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                      {uploadingVideo ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                      <span>Upload Video</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadDemoVideo(e.target.files?.[0] || null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {form.demoVideoUrl ? (
                    <div className="space-y-1.5">
                      <video
                        src={form.demoVideoUrl}
                        poster={form.demoVideoPosterUrl || form.thumbnailUrl || form.images[0]}
                        controls
                        className="w-full h-24 rounded border border-slate-200 bg-slate-950 object-contain"
                      />
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <label className="text-[#0B2D5C] font-semibold hover:underline cursor-pointer">
                          {form.demoVideoPosterUrl ? 'Replace Poster' : 'Upload Poster'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              void handleUploadImageFiles(e.target.files, 'video_poster');
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, demoVideoUrl: '', demoVideoPosterUrl: '' }))}
                          className="text-rose-600 font-semibold hover:underline cursor-pointer"
                        >
                          Remove Video
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Upload an MP4/WEBM machine demo video. Plays cleanly inside Product Specifications modal.
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* SECTION C: PRODUCT SPECIFICATIONS */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Ruler className="w-4 h-4 text-[#0F294D]" />
                  <h3 className="text-sm font-bold text-slate-950">C. Product Specifications</h3>
                </div>
                <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 text-[11px] font-bold">
                  {(['mm', 'cm', 'in', 'ft'] as PlannerUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => handleChangeDimensionUnit(u)}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        form.dimensionUnit === u
                          ? 'bg-[#0F294D] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Material</label>
                  <input
                    type="text"
                    value={form.materialGrade}
                    onChange={(e) => setForm((f) => ({ ...f, materialGrade: e.target.value }))}
                    placeholder="SS 304 Food Grade"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Length ({form.dimensionUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.lengthValue}
                    onChange={(e) => setForm((f) => ({ ...f, lengthValue: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Breadth ({form.dimensionUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.breadthValue}
                    onChange={(e) => setForm((f) => ({ ...f, breadthValue: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Height ({form.dimensionUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.heightValue}
                    onChange={(e) => setForm((f) => ({ ...f, heightValue: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Weight</label>
                  <input
                    type="text"
                    value={form.weight}
                    onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))}
                    placeholder="e.g. 95 kg"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Capacity</label>
                  <input
                    type="text"
                    value={form.capacity}
                    onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
                    placeholder="e.g. 500 LPH / 100 Liters"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Model Number</label>
                  <input
                    type="text"
                    value={form.modelNumber}
                    onChange={(e) => setForm((f) => ({ ...f, modelNumber: e.target.value }))}
                    placeholder="e.g. KK-CR-4B"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Power / Fuel</label>
                  <input
                    type="text"
                    value={form.powerOrFuel}
                    onChange={(e) => setForm((f) => ({ ...f, powerOrFuel: e.target.value }))}
                    placeholder="e.g. LPG High Pressure / 3-Phase 415V"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Finish</label>
                  <input
                    type="text"
                    value={form.finish}
                    onChange={(e) => setForm((f) => ({ ...f, finish: e.target.value }))}
                    placeholder="Matt Brushed Stainless Steel"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sheet Thickness</label>
                  <input
                    type="text"
                    value={form.sheetThickness}
                    onChange={(e) => setForm((f) => ({ ...f, sheetThickness: e.target.value }))}
                    placeholder="16 SWG Top / 18 SWG Body"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Warranty</label>
                  <input
                    type="text"
                    value={form.warranty}
                    onChange={(e) => setForm((f) => ({ ...f, warranty: e.target.value }))}
                    placeholder="1 Year Manufacturing Warranty"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Formatted Dimension Label</label>
                  <input
                    type="text"
                    value={form.dimensionsText}
                    onChange={(e) => setForm((f) => ({ ...f, dimensionsText: e.target.value }))}
                    placeholder="Auto from L × B × H if blank"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2 md:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1">Other Product Details</label>
                  <textarea
                    rows={2}
                    value={form.otherDetails}
                    onChange={(e) => setForm((f) => ({ ...f, otherDetails: e.target.value }))}
                    placeholder="Installation prerequisites, gas/water hookup guidance, or custom fabrication options..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Dynamic Custom Specification Fields */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Technical Specifications &amp; Custom Fields
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        customSpecs: [
                          ...f.customSpecs,
                          { id: `spec-${Date.now()}-${f.customSpecs.length}`, key: '', value: '' },
                        ],
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Specification Field</span>
                  </button>
                </div>

                {form.customSpecs.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No custom specification rows yet. Click &ldquo;Add Specification Field&rdquo; to add key-value technical specs (e.g., Burner Type, Compressor Rating, Voltage).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {form.customSpecs.map((row, idx) => (
                      <div key={row.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                        <input
                          type="text"
                          value={row.key}
                          onChange={(e) =>
                            setForm((f) => {
                              const next = [...f.customSpecs];
                              next[idx] = { ...next[idx], key: e.target.value };
                              return { ...f, customSpecs: next };
                            })
                          }
                          placeholder="Specification Label (e.g. Burner Rating)"
                          className="col-span-5 px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold"
                        />
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) =>
                            setForm((f) => {
                              const next = [...f.customSpecs];
                              next[idx] = { ...next[idx], value: e.target.value };
                              return { ...f, customSpecs: next };
                            })
                          }
                          placeholder="Specification Value (e.g. 4 x G9 Cast Iron)"
                          className="col-span-6 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              customSpecs: f.customSpecs.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="Remove specification row"
                          className="col-span-1 p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 flex justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* SECTION D: PRICE & GST DETAILS */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#0F294D]" />
                  <h3 className="text-sm font-bold text-slate-950">D. Price &amp; GST Details</h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Permission-controlled pricing &amp; tax compliance
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                    <span>Selling Price (₹)</span>
                    {!canEditPricing && isEdit && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    data-testid="product-price-input"
                    disabled={!canEditPricing && isEdit}
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                {canEditPurchasePrice ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Purchase / Cost Price (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      data-testid="product-purchase-price-input"
                      value={form.purchaseCost}
                      onChange={(e) => setForm((f) => ({ ...f, purchaseCost: e.target.value }))}
                      placeholder="Internal cost"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="flex items-center gap-1 font-semibold text-slate-400 mb-1">
                      <Lock className="w-3 h-3" />
                      <span>Purchase Price</span>
                    </label>
                    <div className="px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-400 text-[11px]">
                      Restricted by role permission
                    </div>
                  </div>
                )}

                <div>
                  <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                    <span>GST Rate (%)</span>
                    {!canEditGstHsn && isEdit && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <select
                    disabled={!canEditGstHsn && isEdit}
                    value={form.gstRate}
                    onChange={(e) => setForm((f) => ({ ...f, gstRate: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>

                <div>
                  <label className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                    <span>HSN Code</span>
                    {!canEditGstHsn && isEdit && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditGstHsn && isEdit}
                    value={form.hsnCode}
                    onChange={(e) => setForm((f) => ({ ...f, hsnCode: e.target.value }))}
                    placeholder="e.g. 84198190"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Discounted / Offer Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={!canEditPricing && isEdit}
                    value={form.discountPrice}
                    onChange={(e) => setForm((f) => ({ ...f, discountPrice: e.target.value }))}
                    placeholder="Optional"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Price Display Setting</label>
                  <select
                    disabled={!canEditPricing && isEdit}
                    value={form.priceDisplaySetting}
                    onChange={(e) => {
                      const val = e.target.value as 'show_price' | 'price_on_request' | 'enquiry_only';
                      setForm((f) => ({
                        ...f,
                        priceDisplaySetting: val,
                        isQuotationOnly: val !== 'show_price',
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    <option value="show_price">Show Price</option>
                    <option value="price_on_request">Price on Request</option>
                    <option value="enquiry_only">Enquiry Only</option>
                  </select>
                </div>

                <div className="sm:col-span-2 flex items-end">
                  <label className="flex items-center justify-between w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                    <span className="font-semibold text-slate-800">
                      Enquiry Only (Hide Direct Add-to-Cart)
                    </span>
                    <input
                      type="checkbox"
                      disabled={!canEditPricing && isEdit}
                      checked={form.isQuotationOnly}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          isQuotationOnly: e.target.checked,
                          priceDisplaySetting: e.target.checked ? 'enquiry_only' : 'show_price',
                        }))
                      }
                      className="accent-[#0F294D] w-4 h-4"
                    />
                  </label>
                </div>
              </div>
            </section>

            {/* SECTION E: INVENTORY DETAILS */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0F294D]" />
                  <h3 className="text-sm font-bold text-slate-950">E. Inventory Details</h3>
                </div>
                {isEdit && !canEditStock && (
                  <span className="text-[11px] font-medium text-slate-600">
                    Stock editing requires Inventory Management permission. Record movements in Inventory / Stock Management.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                {!isEdit ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Opening Stock</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      data-testid="product-opening-stock-input"
                      value={form.openingStock}
                      onChange={(e) => setForm((f) => ({ ...f, openingStock: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                ) : canEditStock ? (
                  <div className="sm:col-span-2 md:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Current / Available Stock <span className="font-normal text-emerald-700">(Live — Editable)</span>
                    </label>
                    <div className="border border-slate-200 rounded-lg bg-slate-50 p-3 space-y-3">
                      {/* Live readout */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Current Stock</div>
                          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums" data-testid="live-current-stock">
                            {previewCurrentStock}
                          </div>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Available Stock</div>
                          <div className="text-lg font-bold text-[#07834B] font-mono tabular-nums" data-testid="live-available-stock">
                            {previewAvailableStock}
                          </div>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Reserved (Orders)</div>
                          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums" data-testid="live-reserved-stock">
                            {liveReservedStock}
                          </div>
                        </div>
                      </div>

                      {/* Editable stock control */}
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="flex-1 min-w-[150px]">
                          <label className="block font-semibold text-slate-700 mb-1" htmlFor="live-stock-input">
                            Set Stock Quantity ({liveProduct?.unit || form.unit || 'Nos'})
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setStockDraft((v) => String(Math.max(0, (Number.isFinite(Number(v)) ? Number(v) : 0) - 1)))
                              }
                              className="px-2.5 py-2 border border-slate-300 rounded-md bg-white text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                              title="Decrease by 1"
                            >
                              −
                            </button>
                            <input
                              id="live-stock-input"
                              type="number"
                              min={0}
                              step={1}
                              data-testid="live-stock-input"
                              value={stockDraft}
                              onChange={(e) => {
                                setStockDraft(e.target.value);
                                setStockFeedback(null);
                              }}
                              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums text-sm text-center"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setStockDraft((v) => String((Number.isFinite(Number(v)) ? Number(v) : 0) + 1))
                              }
                              className="px-2.5 py-2 border border-slate-300 rounded-md bg-white text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                              title="Increase by 1"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="flex-1 min-w-[150px]">
                          <label className="block font-semibold text-slate-700 mb-1" htmlFor="live-stock-reason">
                            Reason {canOverrideStock ? '(required for large/zero changes)' : '(optional)'}
                          </label>
                          <input
                            id="live-stock-reason"
                            type="text"
                            value={stockReason}
                            onChange={(e) => setStockReason(e.target.value)}
                            placeholder="e.g. Physical stock count, purchase receipt"
                            className="w-full px-3 py-2 border border-slate-300 rounded-md"
                          />
                        </div>
                        <button
                          type="button"
                          data-testid="live-stock-update-btn"
                          disabled={savingStock || !stockDirty}
                          onClick={handleApplyLiveStock}
                          title={stockDirty ? 'Update stock now' : 'Change stock quantity to enable'}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0F294D] hover:opacity-95 text-white font-semibold rounded-md disabled:opacity-40 cursor-pointer"
                        >
                          {savingStock ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : stockDirty ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>{savingStock ? 'Updating...' : 'Update Stock'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void refreshLiveStock();
                            setStockFeedback(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2.5 border border-slate-300 bg-white text-slate-700 font-semibold rounded-md hover:bg-slate-100 cursor-pointer"
                          title="Refresh live stock"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Refresh</span>
                        </button>
                      </div>

                      {stockDirty && (
                        <div className="text-[11px] text-slate-600">
                          Pending change:{' '}
                          <span className="font-mono font-semibold text-slate-900">{stockBaseline}</span> →{' '}
                          <span className="font-mono font-semibold text-[#0F294D]">{parsedStockDraft}</span>{' '}
                          ({parsedStockDraft >= stockBaseline ? '+' : ''}
                          {parsedStockDraft - stockBaseline})
                        </div>
                      )}

                      {stockFeedback && (
                        <div
                          className={`flex items-start gap-2 p-2 rounded-md border text-[11px] font-medium ${
                            stockFeedback.type === 'success'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                        >
                          {stockFeedback.type === 'success' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <span>{stockFeedback.text}</span>
                        </div>
                      )}

                      {/* Recent stock ledger entries */}
                      <div className="border-t border-slate-200 pt-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 mb-1">
                          <History className="w-3.5 h-3.5" />
                          <span>Recent Stock Movements</span>
                        </div>
                        {loadingStockHistory ? (
                          <div className="text-[11px] text-slate-500">Loading stock ledger...</div>
                        ) : stockHistory.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No stock movements recorded yet.</div>
                        ) : (
                          <div className="space-y-1">
                            {stockHistory.map((m) => (
                              <div key={m.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-700">
                                <span className="truncate">
                                  <span className="font-semibold text-[#0F294D]">{m.movementType}</span> · {m.reason}
                                </span>
                                <span className="font-mono tabular-nums whitespace-nowrap">
                                  {m.previousStock} → {m.newStock} ({m.quantityChange >= 0 ? '+' : ''}
                                  {m.quantityChange})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Current / Available Stock (Read-Only)
                    </label>
                    <div className="px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-mono tabular-nums text-slate-800 flex items-center justify-between">
                      <span>Current: {product?.stockQuantity ?? 0}</span>
                      <span className="text-slate-500">
                        Avail: {product?.availableStock ?? product?.stockQuantity ?? 0}
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Minimum Stock Level</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.minStockLevel}
                    onChange={(e) => setForm((f) => ({ ...f, minStockLevel: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit</label>
                  <select
                    value={STANDARD_UNITS.includes(form.unit) ? form.unit : 'Nos'}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {STANDARD_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Warehouse / Location</label>
                  <input
                    type="text"
                    value={form.warehouseLocation}
                    onChange={(e) => setForm((f) => ({ ...f, warehouseLocation: e.target.value }))}
                    placeholder="Main Factory Warehouse - Rajkot"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Stock Status</label>
                  <select
                    value={form.availability}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        availability: e.target.value as Product['availability'],
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="In Stock">In Stock</option>
                    <option value="Made to Order">Made to Order</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
              </div>
            </section>

            {/* SECTION F: 3D SHOWROOM & PLANNER SETTINGS */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Box className="w-4 h-4 text-[#0F294D]" />
                  <h3 className="text-sm font-bold text-slate-950">F. 3D Showroom &amp; Planner Settings</h3>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded border ${
                    has3DModel
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {has3DModel ? 'Ready (GLB/GLTF)' : 'Pending 3D Model'}
                </span>
              </div>

              {!canEdit3D && isEdit ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    3D Showroom &amp; Model settings require 3D Showroom Management permission.
                  </span>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    <label className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <span className="font-semibold text-slate-800">Show in 3D Showroom</span>
                      <input
                        type="checkbox"
                        checked={form.showroomEnabled}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, showroomEnabled: e.target.checked }))
                        }
                        className="accent-[#0F294D] w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <span className="font-semibold text-slate-800">Show in 3D Setup Planner</span>
                      <input
                        type="checkbox"
                        checked={form.plannerEnabled}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, plannerEnabled: e.target.checked }))
                        }
                        className="accent-[#0F294D] w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <span className="font-semibold text-slate-800">Dimensions Verified</span>
                      <input
                        type="checkbox"
                        checked={form.dimensionsVerified}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, dimensionsVerified: e.target.checked }))
                        }
                        className="accent-emerald-700 w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <span className="font-semibold text-slate-800">Allow Customer Resize</span>
                      <input
                        type="checkbox"
                        checked={form.allowResize}
                        onChange={(e) => setForm((f) => ({ ...f, allowResize: e.target.checked }))}
                        className="accent-[#0F294D] w-4 h-4"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        3D Planner Equipment Group
                      </label>
                      <select
                        value={form.plannerCategory}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, plannerCategory: e.target.value }))
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {EQUIPMENT_LIBRARY_GROUPS.map((grp) => (
                          <option key={grp} value={grp}>
                            {grp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Parametric 3D Equipment Archetype (Fallback when .GLB Pending)
                      </label>
                      <select
                        value={form.model3dArchetype}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            model3dArchetype: e.target.value as Equipment3DArchetype,
                          }))
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {ARCHETYPE_OPTIONS.map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block font-semibold text-slate-700">
                      Upload 3D Model (.GLB / .GLTF)
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={form.model3dUrl}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            model3dUrl: e.target.value,
                            model3dName: e.target.value ? f.model3dName : '',
                          }))
                        }
                        placeholder="Upload a .glb/.gltf file or paste a verified .glb URL"
                        className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                      />
                      <label className="px-3.5 py-2 rounded-lg bg-[#0F294D] hover:opacity-95 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap">
                        {uploadingModel ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileUp className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingModel ? 'Uploading...' : 'Upload .GLB / .GLTF'}</span>
                        <input
                          type="file"
                          accept=".glb,.gltf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            void handleUpload3DModel(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {form.model3dUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              model3dUrl: '',
                              model3dName: '',
                              model3dSizeBytes: undefined,
                            }))
                          }
                          className="px-3 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Remove 3D File
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Products without a real .GLB/.GLTF 3D file remain marked as{' '}
                      <strong className="text-slate-700">Pending 3D Model</strong> — flat product
                      photos are never displayed as 3D models.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Sticky Bottom Save Action Bar */}
          <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="text-xs text-slate-500 flex items-center gap-2">
              {isEdit && product?.updatedAt ? (
                <span>
                  Last saved {new Date(product.updatedAt).toLocaleString('en-IN')}
                  {product.updatedBy ? ` by ${product.updatedBy}` : ''}
                </span>
              ) : (
                <span>New record will be assigned a unique Product ID upon save.</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleRequestClose}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                data-testid="product-save-draft-btn"
                onClick={() => void performSave('Draft')}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                data-testid="product-save-btn"
                onClick={() => void performSave()}
                className="px-5 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-xs"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isEdit ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Product'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <UnsavedChangesDialog
        isOpen={unsavedGuard.promptOpen}
        saving={unsavedGuard.savingBeforeLeave}
        onContinueEditing={unsavedGuard.cancelLeave}
        onDiscard={unsavedGuard.confirmDiscard}
        onSaveAndLeave={() => void unsavedGuard.confirmSaveAndLeave()}
      />
    </>
  );
};
