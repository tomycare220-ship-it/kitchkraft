import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addOrIncrementCartLine,
  computeAdminCartAnalytics,
  DEFAULT_CART_SETTINGS,
  DEFAULT_COUPONS,
  evaluateCouponDiscount,
  hydrateCustomerCart,
  isProductPurchasableForCart,
  setCartLineQuantity,
} from './cartLogic.ts';
import { CustomerAccount, CustomerCartRecord, Product } from '../types/index.ts';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    name: 'Four Burner Commercial Cooking Range',
    sku: 'KK-4B-01',
    modelNumber: 'KK-4B',
    categoryId: 'cooking-range',
    categoryName: 'Cooking Range',
    hsnCode: '84198120',
    price: 50000,
    gstRate: 18,
    materialGrade: 'SS 304',
    dimensions: '36" W x 32" D x 34" H',
    powerFuelType: 'LPG',
    sheetThickness: '16 SWG',
    warrantyMonths: 12,
    stockQuantity: 5,
    lowStockThreshold: 2,
    availability: 'In Stock',
    visibility: 'Published',
    description: 'Commercial 4 burner gas range',
    specifications: {},
    images: [],
    ...overrides,
  };
}

describe('Customer Cart Logic: deduplication, stock, Price on Request, coupons & abandoned analytics', () => {
  it('merges duplicate product additions by updating quantity and respects stock limits', () => {
    const prod = makeProduct({ id: 'p-range', stockQuantity: 4 });
    const r1 = addOrIncrementCartLine([], prod, 2, DEFAULT_CART_SETTINGS, '2026-02-01T10:00:00.000Z');
    assert.equal(r1.success, true);
    assert.equal(r1.lines.length, 1);
    assert.equal(r1.lines[0].quantity, 2);

    const r2 = addOrIncrementCartLine(r1.lines, prod, 2, DEFAULT_CART_SETTINGS, '2026-02-01T10:05:00.000Z');
    assert.equal(r2.success, true);
    assert.equal(r2.lines.length, 1);
    assert.equal(r2.lines[0].quantity, 4);

    // Exceeding available stock caps at max orderable stock (4)
    const r3 = addOrIncrementCartLine(r2.lines, prod, 3, DEFAULT_CART_SETTINGS, '2026-02-01T10:10:00.000Z');
    assert.equal(r3.success, true);
    assert.equal(r3.reason, 'max_quantity_capped');
    assert.equal(r3.lines[0].quantity, 4);
  });

  it('blocks Price on Request and Out of Stock products from direct cart checkout', () => {
    const porProd = makeProduct({ id: 'p-por', price: 0, isQuotationOnly: true });
    assert.equal(isProductPurchasableForCart(porProd), false);
    const resPor = addOrIncrementCartLine([], porProd, 1, DEFAULT_CART_SETTINGS);
    assert.equal(resPor.success, false);
    assert.equal(resPor.reason, 'price_on_request');

    const oosProd = makeProduct({ id: 'p-oos', availability: 'Out of Stock', stockQuantity: 0 });
    assert.equal(isProductPurchasableForCart(oosProd), false);
    const resOos = addOrIncrementCartLine([], oosProd, 1, DEFAULT_CART_SETTINGS);
    assert.equal(resOos.success, false);
    assert.equal(resOos.reason, 'out_of_stock');

    // Admin-configured price makes custom fabrication purchasable
    const pricedCustom = makeProduct({
      id: 'p-cf',
      categoryId: 'custom-fabrication',
      price: 85000,
      isQuotationOnly: false,
      availability: 'Made to Order',
      stockQuantity: 0,
    });
    assert.equal(isProductPurchasableForCart(pricedCustom), true);
  });

  it('removes line when quantity is set to 0 or negative', () => {
    const prod = makeProduct({ id: 'p-1' });
    const added = addOrIncrementCartLine([], prod, 2, DEFAULT_CART_SETTINGS);
    const removed = setCartLineQuantity(added.lines, 'p-1', 0, prod, DEFAULT_CART_SETTINGS);
    assert.equal(removed.success, true);
    assert.equal(removed.lines.length, 0);
  });

  it('validates coupons, respects minimum order amounts, caps, and computes GST + shipping accurately', () => {
    const p1 = makeProduct({ id: 'p-1', price: 50000, gstRate: 18 });
    const pDeletedId = 'p-deleted';
    const record: CustomerCartRecord = {
      customerId: 'cust-1',
      items: [
        { productId: 'p-1', quantity: 2, addedAt: '2026-02-01T10:00:00.000Z', updatedAt: '2026-02-01T10:00:00.000Z' },
        { productId: pDeletedId, quantity: 1, addedAt: '2026-02-01T10:00:00.000Z', updatedAt: '2026-02-01T10:00:00.000Z' },
      ],
      couponCode: 'KITCH10',
      createdAt: '2026-02-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:00:00.000Z',
    };

    const hydrated = hydrateCustomerCart(
      record,
      [p1],
      DEFAULT_COUPONS,
      DEFAULT_CART_SETTINGS,
      { freeShippingThreshold: 150000, standardShippingFee: 3500 }
    );

    // Deleted product is safely isolated into unavailableItems
    assert.equal(hydrated.items.length, 1);
    assert.equal(hydrated.unavailableItems.length, 1);
    assert.equal(hydrated.unavailableItems[0].reason, 'deleted');

    // Subtotal = 100,000; KITCH10 = 10% = 10,000; Taxable = 90,000; GST 18% = 16,200; Shipping = 3,500; Total = 109,700
    assert.equal(hydrated.summary.subtotal, 100000);
    assert.equal(hydrated.summary.discountAmount, 10000);
    assert.equal(hydrated.summary.taxableAmount, 90000);
    assert.equal(hydrated.summary.estimatedGst, 16200);
    assert.equal(hydrated.summary.shippingCharge, 3500);
    assert.equal(hydrated.summary.totalPayable, 109700);

    // Below minimum order rejects coupon cleanly
    const tooSmall = evaluateCouponDiscount('WELCOME5000', 30000, DEFAULT_COUPONS, DEFAULT_CART_SETTINGS);
    assert.equal(tooSmall.discountAmount, 0);
    assert.ok(tooSmall.couponError?.includes('minimum'));
  });

  it('computes admin cart analytics and accurately flags abandoned carts past threshold', () => {
    const p1 = makeProduct({ id: 'p-1', price: 40000, gstRate: 18 });
    const nowMs = new Date('2026-02-03T12:00:00.000Z').getTime();
    const customers: CustomerAccount[] = [
      {
        id: 'c-active',
        name: 'Active Buyer',
        email: 'active@hotel.in',
        phone: '9999999991',
        passwordHash: 'x',
        addresses: [],
        createdAt: '2026-02-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
      },
      {
        id: 'c-abandoned',
        name: 'Idle Buyer',
        email: 'idle@cafe.in',
        phone: '9999999992',
        passwordHash: 'x',
        addresses: [],
        createdAt: '2026-02-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
      },
    ];

    const carts: CustomerCartRecord[] = [
      {
        customerId: 'c-active',
        items: [{ productId: 'p-1', quantity: 1, addedAt: '2026-02-03T10:00:00.000Z', updatedAt: '2026-02-03T10:00:00.000Z' }],
        createdAt: '2026-02-03T10:00:00.000Z',
        updatedAt: '2026-02-03T10:00:00.000Z', // 2h idle
      },
      {
        customerId: 'c-abandoned',
        items: [{ productId: 'p-1', quantity: 2, addedAt: '2026-02-01T10:00:00.000Z', updatedAt: '2026-02-01T10:00:00.000Z' }],
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z', // 50h idle -> abandoned
      },
    ];

    const analytics = computeAdminCartAnalytics(
      carts,
      customers,
      [p1],
      DEFAULT_COUPONS,
      { ...DEFAULT_CART_SETTINGS, abandonedCartHours: 24 },
      { freeShippingThreshold: 150000, standardShippingFee: 3500 },
      nowMs
    );

    assert.equal(analytics.summary.activeCartsCount, 2);
    assert.equal(analytics.summary.abandonedCartsCount, 1);
    assert.equal(analytics.abandonedCarts[0].customerId, 'c-abandoned');
    assert.equal(analytics.summary.totalUnitsInCarts, 3);
  });
});
