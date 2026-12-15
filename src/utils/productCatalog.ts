import {
  EmployeePermission,
  Order,
  Product,
  ProductHistoryEntry,
  ProductHistoryEventType,
  ProductStatusValue,
} from '../types';

export type Product3DModelStatusLabel = 'Ready (GLB/GLTF)' | 'Pending 3D Model';
export type StockHealthStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export function resolveProductStatus(product: Partial<Product>): ProductStatusValue {
  if (product.archived) return 'Inactive';
  if (product.productStatus === 'Active' || product.productStatus === 'Inactive' || product.productStatus === 'Draft') {
    return product.productStatus;
  }
  if (product.visibility === 'Draft') return 'Draft';
  if (product.visibility === 'Unpublished') return 'Inactive';
  return 'Active';
}

export function statusToVisibility(status: ProductStatusValue): 'Published' | 'Unpublished' | 'Draft' {
  if (status === 'Draft') return 'Draft';
  if (status === 'Inactive') return 'Unpublished';
  return 'Published';
}

export function isProductPubliclyVisible(product: Product): boolean {
  if (product.archived) return false;
  const status = resolveProductStatus(product);
  return status === 'Active';
}

export function isVerified3DModelUrl(url?: string | null): boolean {
  const raw = String(url || '').trim();
  if (!raw) return false;
  if (/^data:(model\/gltf-binary|model\/gltf\+json|application\/octet-stream);base64,/i.test(raw)) {
    return true;
  }
  const clean = raw.split('?')[0].split('#')[0].toLowerCase();
  return clean.endsWith('.glb') || clean.endsWith('.gltf');
}

export function getProduct3DModelStatus(product: Partial<Product>): Product3DModelStatusLabel {
  return isVerified3DModelUrl(product.model3dUrl) ? 'Ready (GLB/GLTF)' : 'Pending 3D Model';
}

export function computeReservedStockByProduct(orders: Order[]): Map<string, number> {
  const reserved = new Map<string, number>();
  const activeStatuses = new Set([
    'Pending Payment',
    'Payment Submitted',
    'Payment Under Review',
    'Payment Approved',
    'Confirmed',
    'Processing',
  ]);
  for (const order of orders || []) {
    if (!activeStatuses.has(order.orderStatus)) continue;
    for (const item of order.items || []) {
      const pid = String(item.productId || '').trim();
      if (!pid) continue;
      const qty = Math.max(0, Number(item.quantity) || 0);
      reserved.set(pid, (reserved.get(pid) || 0) + qty);
    }
  }
  return reserved;
}

export function computeAvailableStock(product: Partial<Product>, reservedOverride?: number): number {
  const current = Math.max(0, Number(product.stockQuantity) || 0);
  const reserved = Math.max(0, Number(reservedOverride ?? product.reservedStock ?? 0) || 0);
  return Math.max(0, current - reserved);
}

export function getStockHealthStatus(product: Partial<Product>, reservedOverride?: number): StockHealthStatus {
  const available = computeAvailableStock(product, reservedOverride);
  const minLevel = Math.max(0, Number(product.lowStockThreshold ?? 2) || 0);
  if (available <= 0) return 'Out of Stock';
  if (available <= minLevel) return 'Low Stock';
  return 'In Stock';
}

export interface ProductValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateProductPayload(
  payload: Partial<Product>,
  existingProducts: Product[] = [],
  options: { isNew?: boolean; ignoreProductId?: string } = {}
): ProductValidationResult {
  const errors: string[] = [];
  const name = String(payload.name || '').trim();
  const sku = String(payload.sku || '').trim();
  const status = resolveProductStatus(payload);

  if (!name || name.length < 2) {
    errors.push('Product Name is required (minimum 2 characters).');
  }
  if (!sku && status !== 'Draft') {
    errors.push('Product Code / SKU is required.');
  }
  if (sku) {
    const skuLower = sku.toLowerCase();
    const duplicate = existingProducts.find(
      (p) =>
        p.id !== options.ignoreProductId &&
        String(p.sku || '').trim().toLowerCase() === skuLower
    );
    if (duplicate) {
      errors.push(`Product Code / SKU "${sku}" is already used by "${duplicate.name}".`);
    }
  }

  const price = Number(payload.price ?? 0);
  if (!Number.isFinite(price) || price < 0) {
    errors.push('Selling Price cannot be negative.');
  }

  if (payload.purchaseCost !== undefined && payload.purchaseCost !== null && String(payload.purchaseCost) !== '') {
    const cost = Number(payload.purchaseCost);
    if (!Number.isFinite(cost) || cost < 0) {
      errors.push('Purchase Price cannot be negative.');
    }
  }

  if (payload.discountPrice !== undefined && payload.discountPrice !== null && String(payload.discountPrice) !== '') {
    const dp = Number(payload.discountPrice);
    if (!Number.isFinite(dp) || dp < 0) {
      errors.push('Discounted Price cannot be negative.');
    } else if (price > 0 && dp > price) {
      errors.push('Discounted Price cannot exceed Selling Price.');
    }
  }

  const gstRate = Number(payload.gstRate ?? 18);
  if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 28) {
    errors.push('GST Rate must be between 0% and 28%.');
  }

  if (options.isNew && payload.openingStock !== undefined) {
    const open = Number(payload.openingStock);
    if (!Number.isFinite(open) || open < 0) {
      errors.push('Opening Stock cannot be negative.');
    }
  }

  if (payload.lowStockThreshold !== undefined) {
    const min = Number(payload.lowStockThreshold);
    if (!Number.isFinite(min) || min < 0) {
      errors.push('Minimum Stock Level cannot be negative.');
    }
  }

  if (payload.model3dUrl && !isVerified3DModelUrl(payload.model3dUrl)) {
    errors.push('3D Model must be a valid .glb or .gltf file. Do not attach a flat image as a 3D model.');
  }

  return { valid: errors.length === 0, errors };
}

export function stripRestrictedProductFields<T extends Partial<Product>>(
  product: T,
  permissions: EmployeePermission[] | undefined,
  isSuperAdmin = false
): T {
  if (isSuperAdmin) return product;
  const perms = new Set(permissions || []);
  if (perms.has('products.purchase_price')) {
    return product;
  }
  const clone = { ...product };
  delete clone.purchaseCost;
  return clone;
}

export function sanitizeProductUpdateForPermissions(
  existing: Product,
  incoming: Partial<Product>,
  permissions: EmployeePermission[] | undefined,
  isSuperAdmin = false
): { sanitized: Partial<Product>; blockedFields: string[] } {
  const sanitized: Partial<Product> = { ...incoming };
  const blockedFields: string[] = [];

  // Stock quantity is NEVER altered merely by editing product details (must go through Stock Adjustment / Purchase / Sales)
  delete sanitized.stockQuantity;
  delete sanitized.openingStock;
  delete sanitized.reservedStock;
  delete sanitized.availableStock;

  if (isSuperAdmin) {
    return { sanitized, blockedFields };
  }

  const perms = new Set(permissions || []);
  const hasFullManage = perms.has('products.manage');

  // Purchase cost requires products.purchase_price
  if (
    sanitized.purchaseCost !== undefined &&
    Number(sanitized.purchaseCost) !== Number(existing.purchaseCost ?? 0) &&
    !perms.has('products.purchase_price')
  ) {
    delete sanitized.purchaseCost;
    blockedFields.push('Purchase Price');
  }

  // GST & HSN require products.gst_hsn
  if (
    sanitized.gstRate !== undefined &&
    Number(sanitized.gstRate) !== Number(existing.gstRate) &&
    !perms.has('products.gst_hsn')
  ) {
    delete sanitized.gstRate;
    blockedFields.push('GST Rate');
  }
  if (
    sanitized.hsnCode !== undefined &&
    String(sanitized.hsnCode).trim() !== String(existing.hsnCode || '').trim() &&
    !perms.has('products.gst_hsn')
  ) {
    delete sanitized.hsnCode;
    blockedFields.push('HSN Code');
  }

  // Selling price / discount requires products.pricing or products.manage
  if (!perms.has('products.pricing') && !hasFullManage) {
    if (sanitized.price !== undefined && Number(sanitized.price) !== Number(existing.price)) {
      delete sanitized.price;
      blockedFields.push('Selling Price');
    }
    if (
      sanitized.discountPrice !== undefined &&
      Number(sanitized.discountPrice ?? 0) !== Number(existing.discountPrice ?? 0)
    ) {
      delete sanitized.discountPrice;
      blockedFields.push('Discount Price');
    }
    if (
      sanitized.discountPercent !== undefined &&
      Number(sanitized.discountPercent ?? 0) !== Number(existing.discountPercent ?? 0)
    ) {
      delete sanitized.discountPercent;
      blockedFields.push('Discount %');
    }
  }

  // 3D Showroom & Planner settings require showroom3d.manage
  if (!perms.has('showroom3d.manage')) {
    if (
      sanitized.model3dUrl !== undefined &&
      String(sanitized.model3dUrl || '') !== String(existing.model3dUrl || '')
    ) {
      delete sanitized.model3dUrl;
      delete sanitized.model3dName;
      blockedFields.push('3D Model');
    }
    if (
      sanitized.showroomEnabled !== undefined &&
      Boolean(sanitized.showroomEnabled) !== (existing.showroomEnabled !== false)
    ) {
      delete sanitized.showroomEnabled;
      blockedFields.push('3D Showroom Visibility');
    }
    if (
      sanitized.plannerEnabled !== undefined &&
      Boolean(sanitized.plannerEnabled) !== (existing.plannerEnabled !== false)
    ) {
      delete sanitized.plannerEnabled;
      blockedFields.push('3D Planner Visibility');
    }
  }

  return { sanitized, blockedFields };
}

export function buildProductDiffHistoryEntries(
  previous: Product,
  next: Product,
  actorName: string,
  actorRole: string
): Omit<ProductHistoryEntry, 'id' | 'timestamp'>[] {
  const entries: Omit<ProductHistoryEntry, 'id' | 'timestamp'>[] = [];

  const priceChanges: Array<{ field: string; from: string; to: string }> = [];
  if (Number(previous.price) !== Number(next.price)) {
    priceChanges.push({ field: 'Selling Price', from: `₹${previous.price}`, to: `₹${next.price}` });
  }
  if (Number(previous.discountPrice ?? 0) !== Number(next.discountPrice ?? 0)) {
    priceChanges.push({
      field: 'Discount Price',
      from: previous.discountPrice ? `₹${previous.discountPrice}` : 'None',
      to: next.discountPrice ? `₹${next.discountPrice}` : 'None',
    });
  }
  if (Number(previous.purchaseCost ?? 0) !== Number(next.purchaseCost ?? 0)) {
    priceChanges.push({
      field: 'Purchase Price',
      from: previous.purchaseCost !== undefined ? `₹${previous.purchaseCost}` : 'Unset',
      to: next.purchaseCost !== undefined ? `₹${next.purchaseCost}` : 'Unset',
    });
  }
  if (priceChanges.length > 0) {
    entries.push({
      productId: next.id,
      productName: next.name,
      sku: next.sku,
      eventType: 'Price Changed',
      actorName,
      actorRole,
      summary: priceChanges.map((c) => `${c.field}: ${c.from} → ${c.to}`).join(' | '),
      changes: priceChanges,
    });
  }

  const prevImages = JSON.stringify(previous.images || []);
  const nextImages = JSON.stringify(next.images || []);
  if (prevImages !== nextImages) {
    entries.push({
      productId: next.id,
      productName: next.name,
      sku: next.sku,
      eventType: 'Image Replaced',
      actorName,
      actorRole,
      summary: `Updated product gallery (${(previous.images || []).length} → ${(next.images || []).length} images)`,
      changes: [
        {
          field: 'Images',
          from: `${(previous.images || []).length} image(s)`,
          to: `${(next.images || []).length} image(s)`,
        },
      ],
    });
  }

  const prevDimStr = `${previous.dimensions || ''} | ${JSON.stringify(previous.plannerDimensions || {})}`;
  const nextDimStr = `${next.dimensions || ''} | ${JSON.stringify(next.plannerDimensions || {})}`;
  if (prevDimStr !== nextDimStr) {
    entries.push({
      productId: next.id,
      productName: next.name,
      sku: next.sku,
      eventType: 'Dimensions Changed',
      actorName,
      actorRole,
      summary: `Dimensions updated: "${previous.dimensions || 'Not set'}" → "${next.dimensions || 'Not set'}"`,
      changes: [
        {
          field: 'Dimensions',
          from: previous.dimensions || 'Not set',
          to: next.dimensions || 'Not set',
        },
      ],
    });
  }

  if (String(previous.model3dUrl || '') !== String(next.model3dUrl || '')) {
    entries.push({
      productId: next.id,
      productName: next.name,
      sku: next.sku,
      eventType: '3D Model Updated',
      actorName,
      actorRole,
      summary: next.model3dUrl
        ? `Attached 3D model ${next.model3dName || 'GLB/GLTF'}`
        : 'Removed 3D model (Pending 3D Model)',
      changes: [
        {
          field: '3D Model',
          from: previous.model3dName || (previous.model3dUrl ? 'Attached' : 'Pending 3D Model'),
          to: next.model3dName || (next.model3dUrl ? 'Attached' : 'Pending 3D Model'),
        },
      ],
    });
  }

  const prevStatus = resolveProductStatus(previous);
  const nextStatus = resolveProductStatus(next);
  if (prevStatus !== nextStatus && !next.archived && !previous.archived) {
    entries.push({
      productId: next.id,
      productName: next.name,
      sku: next.sku,
      eventType: 'Status Changed',
      actorName,
      actorRole,
      summary: `Status changed from ${prevStatus} to ${nextStatus}`,
      changes: [{ field: 'Product Status', from: prevStatus, to: nextStatus }],
    });
  }

  const generalChanges: Array<{ field: string; from: string; to: string }> = [];
  const trackFields: Array<[keyof Product, string]> = [
    ['name', 'Product Name'],
    ['sku', 'SKU'],
    ['categoryName', 'Category'],
    ['subcategory', 'Subcategory'],
    ['brand', 'Brand'],
    ['hsnCode', 'HSN Code'],
    ['gstRate', 'GST Rate'],
    ['materialGrade', 'Material'],
    ['warehouseLocation', 'Warehouse'],
    ['lowStockThreshold', 'Min Stock Level'],
    ['showroomEnabled', '3D Showroom'],
    ['plannerEnabled', '3D Planner'],
  ];

  for (const [key, label] of trackFields) {
    const oldVal = String(previous[key] ?? '');
    const newVal = String(next[key] ?? '');
    if (oldVal !== newVal) {
      generalChanges.push({ field: label, from: oldVal || '—', to: newVal || '—' });
    }
  }

  if (generalChanges.length > 0 || entries.length === 0) {
    entries.push({
      productId: next.id,
      productName: next.name,
      sku: next.sku,
      eventType: 'Product Updated' as ProductHistoryEventType,
      actorName,
      actorRole,
      summary:
        generalChanges.length > 0
          ? generalChanges.map((c) => `${c.field}: ${c.from} → ${c.to}`).slice(0, 4).join(' | ')
          : `Saved updated product details for ${next.name}`,
      changes: generalChanges.length > 0 ? generalChanges : undefined,
    });
  }

  return entries;
}

export function buildProductsCsvExport(products: Product[], includePurchasePrice = false): string {
  const headers = [
    'Product ID',
    'SKU',
    'Product Name',
    'Category',
    'Subcategory',
    'Brand',
    'Selling Price (INR)',
    ...(includePurchasePrice ? ['Purchase Price (INR)'] : []),
    'GST %',
    'HSN Code',
    'Current Stock',
    'Reserved Stock',
    'Available Stock',
    'Min Stock Level',
    'Warehouse',
    '3D Model Status',
    'Showroom Status',
    'Planner Status',
    'Product Status',
  ];

  const escape = (val: unknown) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = products.map((p) => {
    const available = computeAvailableStock(p);
    return [
      p.id,
      p.sku,
      p.name,
      p.categoryName,
      p.subcategory || '',
      p.brand || 'KitchKraft',
      p.price,
      ...(includePurchasePrice ? [p.purchaseCost ?? ''] : []),
      p.gstRate,
      p.hsnCode,
      p.stockQuantity,
      p.reservedStock ?? 0,
      available,
      p.lowStockThreshold,
      p.warehouseLocation || 'Main Factory Warehouse',
      getProduct3DModelStatus(p),
      p.showroomEnabled !== false ? 'Enabled' : 'Disabled',
      p.plannerEnabled !== false ? 'Enabled' : 'Disabled',
      resolveProductStatus(p),
    ]
      .map(escape)
      .join(',');
  });

  return [headers.map(escape).join(','), ...rows].join('\n');
}
