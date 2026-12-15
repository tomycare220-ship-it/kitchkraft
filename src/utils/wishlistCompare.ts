import {
  Product,
  WishlistEntry,
  CompareEntry,
  CompareSettings,
  CustomerAccount,
  ProductPopularityRow,
  CustomerActivityRow,
} from '../types/index.ts';

export const DEFAULT_MAX_COMPARE_ITEMS = 4;
export const MIN_COMPARE_ITEMS = 2;
export const MAX_ALLOWED_COMPARE_LIMIT = 6;

export function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits;
}

export function isProductPubliclyActive(product: Product | undefined): product is Product {
  if (!product) return false;
  if (product.archived) return false;
  if (product.visibility === 'Unpublished') return false;
  return true;
}

export function clampCompareLimit(limit: number): number {
  const parsed = Number(limit);
  if (!Number.isFinite(parsed)) return DEFAULT_MAX_COMPARE_ITEMS;
  return Math.min(MAX_ALLOWED_COMPARE_LIMIT, Math.max(MIN_COMPARE_ITEMS, Math.round(parsed)));
}

export interface CompareMutationResult {
  success: boolean;
  productIds: string[];
  reason?: 'already_added' | 'limit_reached' | 'invalid_product';
  maxLimit: number;
}

/**
 * Pure helper to add a product to a customer's comparison list without duplicates
 * and strictly respecting the admin-configured comparison limit.
 */
export function addProductToCompareList(
  currentProductIds: string[],
  productId: string,
  allProducts: Product[],
  maxCompareItems: number = DEFAULT_MAX_COMPARE_ITEMS
): CompareMutationResult {
  const safeLimit = clampCompareLimit(maxCompareItems);
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  // Clean out any deleted/unpublished products first so they don't eat slots
  const activeIds = Array.from(new Set(currentProductIds)).filter((id) =>
    isProductPubliclyActive(productMap.get(id))
  );

  const target = productMap.get(productId);
  if (!isProductPubliclyActive(target)) {
    return {
      success: false,
      productIds: activeIds,
      reason: 'invalid_product',
      maxLimit: safeLimit,
    };
  }

  if (activeIds.includes(productId)) {
    return {
      success: true,
      productIds: activeIds,
      reason: 'already_added',
      maxLimit: safeLimit,
    };
  }

  if (activeIds.length >= safeLimit) {
    return {
      success: false,
      productIds: activeIds,
      reason: 'limit_reached',
      maxLimit: safeLimit,
    };
  }

  return {
    success: true,
    productIds: [...activeIds, productId],
    maxLimit: safeLimit,
  };
}

/**
 * Resolves a customer's wishlist entries against the live product catalog,
 * safely excluding deleted, archived, or unpublished products and deduplicating by productId.
 */
export function resolveActiveWishlistProducts(
  entries: WishlistEntry[],
  customerId: string,
  allProducts: Product[]
): Array<{ entry: WishlistEntry; product: Product }> {
  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const resolved: Array<{ entry: WishlistEntry; product: Product }> = [];

  const customerEntries = entries
    .filter((e) => e.customerId === customerId)
    .sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());

  for (const entry of customerEntries) {
    if (seen.has(entry.productId)) continue;
    const product = productMap.get(entry.productId);
    if (!isProductPubliclyActive(product)) continue;
    seen.add(entry.productId);
    resolved.push({ entry, product });
  }

  return resolved;
}

/**
 * Resolves a customer's comparison product IDs against the live product catalog,
 * safely excluding deleted, archived, or unpublished products and respecting maxCompareItems.
 */
export function resolveActiveCompareProducts(
  compareEntry: CompareEntry | undefined,
  allProducts: Product[],
  maxCompareItems: number = DEFAULT_MAX_COMPARE_ITEMS
): Product[] {
  if (!compareEntry) return [];
  const safeLimit = clampCompareLimit(maxCompareItems);
  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const products: Product[] = [];

  for (const pid of compareEntry.productIds) {
    if (seen.has(pid)) continue;
    const product = productMap.get(pid);
    if (!isProductPubliclyActive(product)) continue;
    seen.add(pid);
    products.push(product);
    if (products.length >= safeLimit) break;
  }

  return products;
}

export interface ComparisonSpecRow {
  key: string;
  label: string;
  values: Array<string | null>;
}

function cleanSpecValue(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  return s;
}

/**
 * Builds comparison rows strictly from real admin-entered fields on the compared products.
 * A row is included ONLY if at least one compared product has a non-empty value for that attribute.
 * Never fabricates or guesses missing specifications.
 */
export function buildStrictComparisonRows(products: Product[]): ComparisonSpecRow[] {
  if (!products.length) return [];

  const rows: ComparisonSpecRow[] = [];
  const coveredLabels = new Set<string>();

  const pushIfAnyValue = (key: string, label: string, getter: (p: Product) => string | null) => {
    const values = products.map(getter);
    if (values.some((v) => v !== null)) {
      rows.push({ key, label, values });
      coveredLabels.add(label.toLowerCase());
    }
  };

  pushIfAnyValue('category', 'Category', (p) => cleanSpecValue(p.categoryName));
  pushIfAnyValue('subcategory', 'Subcategory', (p) => cleanSpecValue(p.subcategory));
  pushIfAnyValue('sku', 'SKU / Model', (p) => {
    const parts = [cleanSpecValue(p.sku), cleanSpecValue(p.modelNumber)].filter(Boolean);
    return parts.length > 0 ? parts.join(' • ') : null;
  });
  pushIfAnyValue('availability', 'Availability', (p) => {
    if (cleanSpecValue(p.availability)) return cleanSpecValue(p.availability);
    if (typeof p.stockQuantity === 'number') {
      return p.stockQuantity > 0 ? 'In Stock' : 'Made to Order';
    }
    return null;
  });
  pushIfAnyValue('description', 'Description', (p) => cleanSpecValue(p.description));
  pushIfAnyValue('dimensions', 'Dimensions / Size', (p) =>
    cleanSpecValue(p.dimensions) || cleanSpecValue(p.size)
  );
  pushIfAnyValue('material', 'Material / Grade', (p) => cleanSpecValue(p.materialGrade));
  pushIfAnyValue('capacity', 'Capacity / Output', (p) => cleanSpecValue(p.capacity));
  pushIfAnyValue('motorPower', 'Motor Power', (p) => cleanSpecValue(p.motorPower));
  pushIfAnyValue('powerSupply', 'Power Supply / Fuel', (p) =>
    cleanSpecValue(p.powerSupply) || cleanSpecValue(p.powerFuelType)
  );
  pushIfAnyValue('sheetThickness', 'Sheet Gauge / Thickness', (p) => cleanSpecValue(p.sheetThickness));
  pushIfAnyValue('weight', 'Weight', (p) => cleanSpecValue(p.weight));
  pushIfAnyValue('gst', 'GST Information', (p) => {
    if (typeof p.gstRate === 'number' && p.gstRate > 0) {
      const hsn = cleanSpecValue(p.hsnCode);
      return hsn ? `${p.gstRate}% GST (HSN: ${hsn})` : `${p.gstRate}% GST`;
    }
    return null;
  });
  pushIfAnyValue('warranty', 'Warranty', (p) => {
    const explicit = cleanSpecValue(p.warranty);
    if (explicit) return explicit;
    if (typeof p.warrantyMonths === 'number' && p.warrantyMonths > 0) {
      return `${p.warrantyMonths} Months`;
    }
    return null;
  });
  pushIfAnyValue('shipping', 'Shipping & Packaging', (p) => cleanSpecValue(p.shippingInfo));
  pushIfAnyValue('installation', 'Installation Support', (p) => cleanSpecValue(p.installation));

  // Add all dynamic technical specifications actually present in product.specifications
  const dynamicKeys: string[] = [];
  const dynamicKeyLowerSet = new Set<string>();
  for (const p of products) {
    if (!p.specifications || typeof p.specifications !== 'object') continue;
    for (const rawKey of Object.keys(p.specifications)) {
      const cleanKey = rawKey.trim();
      const lower = cleanKey.toLowerCase();
      if (!cleanKey || dynamicKeyLowerSet.has(lower) || coveredLabels.has(lower)) continue;
      dynamicKeyLowerSet.add(lower);
      dynamicKeys.push(cleanKey);
    }
  }

  for (const specKey of dynamicKeys) {
    const values = products.map((p) => {
      if (!p.specifications) return null;
      const matchedKey = Object.keys(p.specifications).find(
        (k) => k.trim().toLowerCase() === specKey.toLowerCase()
      );
      return matchedKey ? cleanSpecValue(p.specifications[matchedKey]) : null;
    });

    if (values.some((v) => v !== null)) {
      rows.push({
        key: `spec_${specKey.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        label: specKey,
        values,
      });
    }
  }

  return rows;
}

/**
 * Computes product popularity and customer wishlist/comparison analytics for Admin Dashboard.
 */
export function computeWishlistCompareAnalytics(
  wishlists: WishlistEntry[],
  comparisons: CompareEntry[],
  products: Product[],
  customers: CustomerAccount[],
  settings: CompareSettings
) {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const wishlistCounts = new Map<string, number>();
  const compareCounts = new Map<string, number>();
  const activeWishlistCustomerIds = new Set<string>();
  const activeCompareCustomerIds = new Set<string>();

  // Deduplicate per customer
  const customerWishlistMap = new Map<string, Set<string>>();
  const customerLastActivity = new Map<string, string>();

  for (const entry of wishlists) {
    const prod = productMap.get(entry.productId);
    if (!isProductPubliclyActive(prod)) continue;
    if (!customerWishlistMap.has(entry.customerId)) {
      customerWishlistMap.set(entry.customerId, new Set());
    }
    const set = customerWishlistMap.get(entry.customerId)!;
    if (!set.has(entry.productId)) {
      set.add(entry.productId);
      wishlistCounts.set(entry.productId, (wishlistCounts.get(entry.productId) || 0) + 1);
      activeWishlistCustomerIds.add(entry.customerId);
    }
    const prev = customerLastActivity.get(entry.customerId);
    if (!prev || entry.addedAt > prev) {
      customerLastActivity.set(entry.customerId, entry.addedAt);
    }
  }

  const customerCompareMap = new Map<string, Set<string>>();
  let totalCompareEntries = 0;

  for (const comp of comparisons) {
    const validIds = Array.from(new Set(comp.productIds)).filter((id) =>
      isProductPubliclyActive(productMap.get(id))
    );
    if (validIds.length === 0) continue;
    activeCompareCustomerIds.add(comp.customerId);
    customerCompareMap.set(comp.customerId, new Set(validIds));
    totalCompareEntries += validIds.length;
    for (const pid of validIds) {
      compareCounts.set(pid, (compareCounts.get(pid) || 0) + 1);
    }
    const prev = customerLastActivity.get(comp.customerId);
    if (!prev || comp.updatedAt > prev) {
      customerLastActivity.set(comp.customerId, comp.updatedAt);
    }
  }

  const involvedProductIds = new Set<string>([...wishlistCounts.keys(), ...compareCounts.keys()]);
  const popularityReport: ProductPopularityRow[] = Array.from(involvedProductIds)
    .map((productId) => {
      const p = productMap.get(productId)!;
      const wCount = wishlistCounts.get(productId) || 0;
      const cCount = compareCounts.get(productId) || 0;
      return {
        productId,
        productName: p.name,
        sku: p.sku,
        categoryName: p.categoryName,
        price: p.price,
        availability: p.availability || (p.stockQuantity > 0 ? 'In Stock' : 'Made to Order'),
        wishlistCount: wCount,
        compareCount: cCount,
        totalInterestScore: wCount + cCount,
      };
    })
    .sort((a, b) => b.totalInterestScore - a.totalInterestScore || b.wishlistCount - a.wishlistCount);

  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const involvedCustomerIds = new Set<string>([
    ...customerWishlistMap.keys(),
    ...customerCompareMap.keys(),
  ]);

  const customerActivities: CustomerActivityRow[] = Array.from(involvedCustomerIds)
    .map((customerId) => {
      const cust = customerMap.get(customerId);
      const wIds = Array.from(customerWishlistMap.get(customerId) || []);
      const cIds = Array.from(customerCompareMap.get(customerId) || []);
      return {
        customerId,
        customerName: cust?.name || 'Registered Customer',
        customerEmail: cust?.email || '—',
        customerPhone: cust?.phone || '—',
        companyName: cust?.companyName || '—',
        wishlistCount: wIds.length,
        compareCount: cIds.length,
        wishlistProductNames: wIds.map((id) => productMap.get(id)?.name || id),
        compareProductNames: cIds.map((id) => productMap.get(id)?.name || id),
        lastActivityAt: customerLastActivity.get(customerId) || new Date().toISOString(),
      };
    })
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());

  const totalWishlistAdditions = Array.from(wishlistCounts.values()).reduce((sum, n) => sum + n, 0);

  return {
    summary: {
      totalWishlistAdditions,
      uniqueWishlistedProducts: wishlistCounts.size,
      activeWishlistCustomers: activeWishlistCustomerIds.size,
      totalCompareEntries,
      activeCompareCustomers: activeCompareCustomerIds.size,
      maxCompareItems: clampCompareLimit(settings.maxCompareItems),
    },
    popularityReport,
    customerActivities,
    settings: {
      ...settings,
      maxCompareItems: clampCompareLimit(settings.maxCompareItems),
    },
  };
}
