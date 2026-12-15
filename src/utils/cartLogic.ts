import {
  AdminCartAnalytics,
  AdminCustomerCartRow,
  CartCheckoutSettings,
  CartCoupon,
  CartItem,
  CustomerAccount,
  CustomerCartRecord,
  HydratedCartSummary,
  Product,
  StoredCartLine,
  UnavailableCartNotice,
  WebsiteSettings,
} from '../types/index.ts';
import { isProductPubliclyActive } from './wishlistCompare.ts';

export const DEFAULT_CART_SETTINGS: CartCheckoutSettings = {
  abandonedCartHours: 24,
  maxQuantityPerItem: 25,
  minOrderAmount: 0,
  couponsEnabled: true,
  requireStockValidation: true,
  updatedAt: '2026-01-15T10:00:00.000Z',
  updatedBy: 'System',
};

export const DEFAULT_COUPONS: CartCoupon[] = [
  {
    code: 'KITCH10',
    description: '10% Factory Direct Commercial Discount (up to ₹25,000)',
    discountType: 'percentage',
    value: 10,
    minOrderAmount: 25000,
    maxDiscountAmount: 25000,
    active: true,
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    code: 'WELCOME5000',
    description: 'Flat ₹5,000 off on commercial kitchen orders above ₹75,000',
    discountType: 'flat',
    value: 5000,
    minOrderAmount: 75000,
    active: true,
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    code: 'BULK5',
    description: '5% Institutional & Hotel Setup Discount on all orders',
    discountType: 'percentage',
    value: 5,
    minOrderAmount: 0,
    maxDiscountAmount: 50000,
    active: true,
    createdAt: '2026-01-15T10:00:00.000Z',
  },
];

/**
 * Determines whether a product has a valid admin-configured selling price
 * and is eligible for normal cart checkout rather than Quotation/Enquiry only.
 */
export function isProductPurchasableForCart(product: Product | undefined): boolean {
  if (!isProductPubliclyActive(product)) return false;
  if (product.isQuotationOnly) return false;
  if (product.purchaseMode === 'price_on_request' || product.purchaseMode === 'request_quote') {
    return false;
  }
  const effectivePrice = getEffectiveProductUnitPrice(product);
  if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) return false;
  if (product.availability === 'Out of Stock') return false;
  return true;
}

/**
 * Returns the authoritative ex-GST unit price for a product from catalog data.
 */
export function getEffectiveProductUnitPrice(product: Product): number {
  if (typeof product.discountPrice === 'number' && product.discountPrice > 0 && product.discountPrice < product.price) {
    return Math.round(product.discountPrice);
  }
  if (typeof product.discountPercent === 'number' && product.discountPercent > 0 && product.discountPercent < 100) {
    return Math.round(product.price * (1 - product.discountPercent / 100));
  }
  return Math.round(Number(product.price) || 0);
}

/**
 * Returns the maximum orderable quantity for a product given stock and cart settings.
 * Note: "Made to Order" / "Available in 7-10 Days" machinery can be ordered even when
 * ready factory stockQuantity is 0, whereas "In Stock" products enforce stockQuantity when enabled.
 */
export function getMaxOrderableQuantity(product: Product, settings: CartCheckoutSettings): number {
  const maxAllowed = Math.max(1, Math.min(200, Math.round(settings.maxQuantityPerItem || 25)));
  if (product.availability === 'Out of Stock') return 0;

  const isMadeToOrder =
    product.availability === 'Made to Order' || product.availability === 'Available in 7-10 Days';

  if (settings.requireStockValidation && !isMadeToOrder) {
    const stock = Math.max(0, Math.floor(Number(product.stockQuantity) || 0));
    if (stock <= 0) return 0;
    return Math.min(maxAllowed, stock);
  }
  return maxAllowed;
}

export interface UpsertCartLineResult {
  success: boolean;
  lines: StoredCartLine[];
  error?: string;
  reason?: 'invalid_product' | 'price_on_request' | 'out_of_stock' | 'max_quantity_capped';
  appliedQuantity?: number;
}

/**
 * Pure helper to add or increment a product in a customer's cart without duplicate product entries.
 */
export function addOrIncrementCartLine(
  existingLines: StoredCartLine[],
  product: Product | undefined,
  deltaQty: number,
  settings: CartCheckoutSettings,
  nowIso: string = new Date().toISOString()
): UpsertCartLineResult {
  if (!isProductPubliclyActive(product)) {
    return {
      success: false,
      lines: existingLines,
      reason: 'invalid_product',
      error: 'This product is no longer available in the catalog.',
    };
  }

  if (!isProductPurchasableForCart(product)) {
    const isOos = product.availability === 'Out of Stock';
    return {
      success: false,
      lines: existingLines,
      reason: isOos ? 'out_of_stock' : 'price_on_request',
      error: isOos
        ? `"${product.name}" is currently out of stock.`
        : `"${product.name}" is marked Price on Request. Please submit an Enquiry / Quotation Request.`,
    };
  }

  const maxQty = getMaxOrderableQuantity(product, settings);
  if (maxQty <= 0) {
    return {
      success: false,
      lines: existingLines,
      reason: 'out_of_stock',
      error: `"${product.name}" is currently out of stock.`,
    };
  }

  const safeDelta = Math.max(1, Math.floor(Number(deltaQty) || 1));
  const existing = existingLines.find((l) => l.productId === product.id);
  const desiredQty = (existing ? existing.quantity : 0) + safeDelta;
  const finalQty = Math.min(maxQty, desiredQty);
  const wasCapped = desiredQty > maxQty;

  const deduplicated: StoredCartLine[] = [];
  const seen = new Set<string>();
  for (const line of existingLines) {
    if (seen.has(line.productId)) continue;
    seen.add(line.productId);
    if (line.productId === product.id) {
      deduplicated.push({
        ...line,
        quantity: finalQty,
        updatedAt: nowIso,
      });
    } else {
      deduplicated.push(line);
    }
  }

  if (!seen.has(product.id)) {
    deduplicated.push({
      productId: product.id,
      quantity: finalQty,
      addedAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return {
    success: true,
    lines: deduplicated,
    reason: wasCapped ? 'max_quantity_capped' : undefined,
    appliedQuantity: finalQty,
  };
}

/**
 * Pure helper to set a specific quantity for a cart line (removes if <= 0).
 */
export function setCartLineQuantity(
  existingLines: StoredCartLine[],
  productId: string,
  quantity: number,
  product: Product | undefined,
  settings: CartCheckoutSettings,
  nowIso: string = new Date().toISOString()
): UpsertCartLineResult {
  const parsedQty = Math.floor(Number(quantity));
  if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
    return {
      success: true,
      lines: existingLines.filter((l) => l.productId !== productId),
      appliedQuantity: 0,
    };
  }

  if (!isProductPurchasableForCart(product)) {
    return {
      success: false,
      lines: existingLines.filter((l) => l.productId !== productId),
      reason: 'invalid_product',
      error: 'Product is no longer available for direct cart purchase.',
    };
  }

  const maxQty = getMaxOrderableQuantity(product!, settings);
  if (maxQty <= 0) {
    return {
      success: false,
      lines: existingLines,
      reason: 'out_of_stock',
      error: `"${product!.name}" is currently out of stock.`,
    };
  }

  const finalQty = Math.min(maxQty, parsedQty);
  const exists = existingLines.some((l) => l.productId === productId);
  const lines = exists
    ? existingLines.map((l) =>
        l.productId === productId ? { ...l, quantity: finalQty, updatedAt: nowIso } : l
      )
    : [...existingLines, { productId, quantity: finalQty, addedAt: nowIso, updatedAt: nowIso }];

  return {
    success: true,
    lines,
    reason: parsedQty > maxQty ? 'max_quantity_capped' : undefined,
    appliedQuantity: finalQty,
  };
}

/**
 * Evaluates a promo/coupon code against a cart subtotal on the server.
 */
export function evaluateCouponDiscount(
  couponCode: string | undefined,
  subtotal: number,
  coupons: CartCoupon[],
  settings: CartCheckoutSettings,
  nowMs: number = Date.now()
): {
  discountAmount: number;
  appliedCoupon: HydratedCartSummary['appliedCoupon'];
  couponError?: string;
} {
  const normalized = (couponCode || '').trim().toUpperCase();
  if (!normalized) {
    return { discountAmount: 0, appliedCoupon: null };
  }

  if (!settings.couponsEnabled) {
    return {
      discountAmount: 0,
      appliedCoupon: null,
      couponError: 'Promotional coupons are currently disabled by store administration.',
    };
  }

  const coupon = coupons.find((c) => c.code.trim().toUpperCase() === normalized);
  if (!coupon || !coupon.active) {
    return {
      discountAmount: 0,
      appliedCoupon: null,
      couponError: `Coupon code "${normalized}" is invalid or no longer active.`,
    };
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < nowMs) {
    return {
      discountAmount: 0,
      appliedCoupon: null,
      couponError: `Coupon code "${normalized}" has expired.`,
    };
  }

  if (subtotal < (coupon.minOrderAmount || 0)) {
    return {
      discountAmount: 0,
      appliedCoupon: null,
      couponError: `Coupon "${coupon.code}" requires a minimum order subtotal of ₹${coupon.minOrderAmount.toLocaleString('en-IN')}.`,
    };
  }

  let discount = 0;
  if (coupon.discountType === 'percentage') {
    discount = Math.round((subtotal * Math.min(80, Math.max(0, coupon.value))) / 100);
    if (coupon.maxDiscountAmount && coupon.maxDiscountAmount > 0) {
      discount = Math.min(discount, coupon.maxDiscountAmount);
    }
  } else {
    discount = Math.round(Math.max(0, coupon.value));
  }

  discount = Math.min(subtotal, Math.max(0, discount));

  return {
    discountAmount: discount,
    appliedCoupon: {
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      value: coupon.value,
      discountAmount: discount,
    },
  };
}

/**
 * Resolves a customer's stored cart against the live catalog, separating valid purchasable
 * items from deleted/unpublished/out-of-stock/price-on-request notices and calculating
 * server-authoritative subtotal, coupon discount, GST, shipping, and total payable.
 */
export function hydrateCustomerCart(
  record: CustomerCartRecord,
  allProducts: Product[],
  coupons: CartCoupon[],
  cartSettings: CartCheckoutSettings,
  websiteSettings: Pick<WebsiteSettings, 'freeShippingThreshold' | 'standardShippingFee'>,
  nowMs: number = Date.now()
): {
  items: CartItem[];
  unavailableItems: UnavailableCartNotice[];
  summary: HydratedCartSummary;
} {
  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const items: CartItem[] = [];
  const unavailableItems: UnavailableCartNotice[] = [];

  for (const line of record.items) {
    if (seen.has(line.productId)) continue;
    seen.add(line.productId);

    const product = productMap.get(line.productId);
    if (!product) {
      unavailableItems.push({
        productId: line.productId,
        quantity: line.quantity,
        reason: 'deleted',
        message: 'A previously added product was removed from the catalog.',
      });
      continue;
    }

    if (product.archived || product.visibility === 'Unpublished') {
      unavailableItems.push({
        productId: product.id,
        productName: product.name,
        quantity: line.quantity,
        reason: 'unpublished',
        message: `"${product.name}" is currently unavailable.`,
      });
      continue;
    }

    if (!isProductPurchasableForCart(product)) {
      const isOos = product.availability === 'Out of Stock';
      unavailableItems.push({
        productId: product.id,
        productName: product.name,
        quantity: line.quantity,
        reason: isOos ? 'out_of_stock' : 'price_on_request',
        message: isOos
          ? `"${product.name}" is currently out of stock.`
          : `"${product.name}" is now Price on Request. Please request a factory quotation.`,
      });
      continue;
    }

    const maxQty = getMaxOrderableQuantity(product, cartSettings);
    if (maxQty <= 0) {
      unavailableItems.push({
        productId: product.id,
        productName: product.name,
        quantity: line.quantity,
        reason: 'out_of_stock',
        message: `"${product.name}" is out of stock.`,
      });
      continue;
    }

    const safeQty = Math.max(1, Math.min(maxQty, Math.floor(line.quantity || 1)));
    items.push({
      product,
      quantity: safeQty,
    });
  }

  let subtotal = 0;
  let totalUnits = 0;
  for (const item of items) {
    subtotal += getEffectiveProductUnitPrice(item.product) * item.quantity;
    totalUnits += item.quantity;
  }

  const couponEval = evaluateCouponDiscount(
    record.couponCode,
    subtotal,
    coupons,
    cartSettings,
    nowMs
  );

  const taxableAmount = Math.max(0, subtotal - couponEval.discountAmount);
  const discountRatio = subtotal > 0 ? taxableAmount / subtotal : 1;

  let estimatedGst = 0;
  for (const item of items) {
    const lineTaxable = getEffectiveProductUnitPrice(item.product) * item.quantity * discountRatio;
    const gstRate = Number(item.product.gstRate) || 18;
    estimatedGst += (lineTaxable * gstRate) / 100;
  }
  estimatedGst = Math.round(estimatedGst);

  const freeShippingThreshold = Math.max(0, Number(websiteSettings.freeShippingThreshold) || 150000);
  const standardShippingFee = Math.max(0, Number(websiteSettings.standardShippingFee) || 3500);
  const shippingCharge =
    items.length === 0 ? 0 : taxableAmount >= freeShippingThreshold ? 0 : standardShippingFee;

  const totalPayable = Math.round(taxableAmount + estimatedGst + shippingCharge);

  return {
    items,
    unavailableItems,
    summary: {
      subtotal: Math.round(subtotal),
      discountAmount: couponEval.discountAmount,
      taxableAmount: Math.round(taxableAmount),
      estimatedGst,
      shippingCharge,
      freeShippingThreshold,
      totalPayable,
      totalUnits,
      appliedCoupon: couponEval.appliedCoupon,
      couponError: couponEval.couponError,
    },
  };
}

/**
 * Computes Admin Customer Cart Management analytics & abandoned cart reports.
 */
export function computeAdminCartAnalytics(
  carts: CustomerCartRecord[],
  customers: CustomerAccount[],
  allProducts: Product[],
  coupons: CartCoupon[],
  cartSettings: CartCheckoutSettings,
  websiteSettings: Pick<WebsiteSettings, 'freeShippingThreshold' | 'standardShippingFee'>,
  nowMs: number = Date.now()
): AdminCartAnalytics {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const thresholdHours = Math.max(1, Number(cartSettings.abandonedCartHours) || 24);

  const rows: AdminCustomerCartRow[] = [];

  for (const cart of carts) {
    if (!cart.items || cart.items.length === 0) continue;
    const customer = customerMap.get(cart.customerId);
    const hydrated = hydrateCustomerCart(cart, allProducts, coupons, cartSettings, websiteSettings, nowMs);

    const updatedMs = new Date(cart.updatedAt || cart.createdAt).getTime();
    const idleHours = Number.isFinite(updatedMs)
      ? Math.max(0, Math.round(((nowMs - updatedMs) / (1000 * 60 * 60)) * 10) / 10)
      : 0;
    const isAbandoned = idleHours >= thresholdHours;

    const itemDetails = cart.items.map((line) => {
      const prod = productMap.get(line.productId);
      const unitPrice = prod ? getEffectiveProductUnitPrice(prod) : 0;
      const available = isProductPurchasableForCart(prod);
      return {
        productId: line.productId,
        productName: prod?.name || 'Removed Product',
        sku: prod?.sku || 'N/A',
        categoryName: prod?.categoryName || 'Catalog',
        quantity: line.quantity,
        unitPrice,
        lineTotal: unitPrice * line.quantity,
        available,
      };
    });

    rows.push({
      customerId: cart.customerId,
      customerName: customer?.name || 'Registered Customer',
      customerEmail: customer?.email || 'unknown@customer.local',
      customerPhone: customer?.phone || '—',
      companyName: customer?.companyName,
      itemCount: cart.items.length,
      totalUnits: cart.items.reduce((s, l) => s + l.quantity, 0),
      estimatedSubtotal: hydrated.summary.subtotal,
      estimatedPayable: hydrated.summary.totalPayable,
      couponCode: cart.couponCode,
      isAbandoned,
      idleHours,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
      items: itemDetails,
    });
  }

  rows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const abandonedCarts = rows.filter((r) => r.isAbandoned);
  const totalPotentialRevenue = rows.reduce((s, r) => s + r.estimatedPayable, 0);
  const abandonedPotentialRevenue = abandonedCarts.reduce((s, r) => s + r.estimatedPayable, 0);
  const totalUnitsInCarts = rows.reduce((s, r) => s + r.totalUnits, 0);

  return {
    summary: {
      activeCartsCount: rows.length,
      abandonedCartsCount: abandonedCarts.length,
      totalUnitsInCarts,
      totalPotentialRevenue,
      abandonedPotentialRevenue,
      averageCartValue: rows.length > 0 ? Math.round(totalPotentialRevenue / rows.length) : 0,
    },
    carts: rows,
    abandonedCarts,
    settings: cartSettings,
    coupons,
    shippingSettings: {
      freeShippingThreshold: websiteSettings.freeShippingThreshold,
      standardShippingFee: websiteSettings.standardShippingFee,
    },
  };
}
