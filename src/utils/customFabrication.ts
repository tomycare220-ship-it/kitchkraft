import { CRMLead, Product } from '../types';

export const CUSTOM_FABRICATION_CATEGORY_ID = 'custom-fabrication' as const;

export const REQUIRED_CUSTOM_FABRICATION_NAMES = [
  'Kart',
  'Cattle Feed Machine',
  'Pulverizer',
  'Puff Snacks Rotary Roaster Machine',
  'Mixture Machines',
  'Sugarcane Machines',
  'Noodles Making Machine',
  'Namkeen Masala Mixture',
  'Dairy Plant Setup',
  'Aata Chakki',
  'Flour Mill',
  'Chips Making Machine',
] as const;

/**
 * Determines whether a product should display "Price on Request" instead of a fixed price.
 * Never invents or guesses a price when price is 0 or unset.
 */
export function isPriceOnRequest(product: Pick<Product, 'price' | 'isQuotationOnly' | 'purchaseMode'>): boolean {
  if (product.purchaseMode === 'price_on_request' || product.purchaseMode === 'request_quote') {
    return true;
  }
  if (product.isQuotationOnly) {
    return true;
  }
  return !Number.isFinite(product.price) || product.price <= 0;
}

/**
 * Formats a product's price for display, returning "Price on Request" when no fixed price is set.
 */
export function formatMachinePrice(product: Pick<Product, 'price' | 'discountPrice' | 'discountPercent' | 'isQuotationOnly' | 'purchaseMode'>): string {
  if (isPriceOnRequest(product)) {
    return 'Price on Request';
  }
  const effectivePrice =
    product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price
      ? product.discountPrice
      : product.discountPercent && product.discountPercent > 0
      ? Math.round(product.price * (1 - product.discountPercent / 100))
      : product.price;
  return `₹${effectivePrice.toLocaleString('en-IN')}`;
}

/**
 * Sorts Custom Fabrication products strictly by admin-defined display order (sortOrder),
 * falling back to alphabetical name order.
 */
export function sortCustomFabricationProducts(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const orderA = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder) ? a.sortOrder : 9999;
    const orderB = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder) ? b.sortOrder : 9999;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Returns only active, published products strictly belonging to the Custom Fabrication category,
 * sorted in display order.
 */
export function getVisibleCustomFabricationProducts(products: Product[]): Product[] {
  return sortCustomFabricationProducts(
    products.filter(
      (p) =>
        p.categoryId === CUSTOM_FABRICATION_CATEGORY_ID &&
        !p.archived &&
        p.visibility !== 'Unpublished' &&
        p.visibility !== 'Draft'
    )
  );
}

/**
 * Returns all Custom Fabrication products (including Unpublished/Draft) for Admin management.
 */
export function getAdminCustomFabricationProducts(products: Product[]): Product[] {
  return sortCustomFabricationProducts(
    products.filter((p) => p.categoryId === CUSTOM_FABRICATION_CATEGORY_ID && !p.archived)
  );
}

/**
 * Moves a Custom Fabrication machine up or down in display order and returns normalized
 * `{ id, sortOrder }` pairs for persistence.
 */
export function reorderCustomFabricationProducts(
  products: Product[],
  productId: string,
  direction: 'up' | 'down'
): Array<{ id: string; sortOrder: number }> {
  const ordered = getAdminCustomFabricationProducts(products);
  const index = ordered.findIndex((p) => p.id === productId);
  if (index === -1) {
    return ordered.map((p, i) => ({ id: p.id, sortOrder: i + 1 }));
  }

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= ordered.length) {
    return ordered.map((p, i) => ({ id: p.id, sortOrder: i + 1 }));
  }

  const next = [...ordered];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);

  return next.map((p, i) => ({
    id: p.id,
    sortOrder: i + 1,
  }));
}

/**
 * Returns technical specification entries that have non-empty values entered by the admin.
 */
export function getEnteredSpecifications(product: Pick<Product, 'specifications'>): Array<[string, string]> {
  if (!product.specifications || typeof product.specifications !== 'object') return [];
  return Object.entries(product.specifications).filter(
    ([key, val]) => key.trim().length > 0 && typeof val === 'string' && val.trim().length > 0
  );
}

/**
 * Filters CRM leads to those originating from Custom Fabrication product enquiries
 * or referencing any Custom Fabrication machine.
 */
export function filterCustomFabricationEnquiries(leads: CRMLead[], cfProducts: Product[] = []): CRMLead[] {
  const cfProductIds = new Set(cfProducts.map((p) => p.id));
  const cfNames = new Set(
    [
      ...REQUIRED_CUSTOM_FABRICATION_NAMES,
      ...cfProducts.map((p) => p.name),
    ].map((n) => n.toLowerCase())
  );

  return leads.filter((lead) => {
    if (lead.source === 'Custom Fabrication Enquiry') return true;
    if (lead.productId && cfProductIds.has(lead.productId)) return true;
    const titleLower = (lead.title || '').toLowerCase();
    const reqLower = (lead.requirements || '').toLowerCase();
    if (titleLower.includes('custom fabrication')) return true;
    for (const name of cfNames) {
      if (titleLower.includes(name) || reqLower.includes(`machine: ${name}`)) {
        return true;
      }
    }
    return false;
  });
}
