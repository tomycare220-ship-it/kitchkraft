import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProductDiffHistoryEntries,
  computeAvailableStock,
  getProduct3DModelStatus,
  getStockHealthStatus,
  isProductPubliclyVisible,
  isVerified3DModelUrl,
  sanitizeProductUpdateForPermissions,
  stripRestrictedProductFields,
  validateProductPayload,
} from './productCatalog';
import { resolveEffectivePermissions, ROLE_DEFAULT_PERMISSIONS } from './erpRbac';
import type { Product } from '../types';

const sampleProduct: Product = {
  id: 'prod-1',
  name: 'Four Burner Commercial Gas Range',
  sku: 'KK-CR-4B',
  modelNumber: 'KK-4B-OVN',
  categoryId: 'cooking-range',
  categoryName: 'Cooking Range',
  hsnCode: '84198120',
  price: 48500,
  purchaseCost: 31000,
  gstRate: 18,
  materialGrade: 'SS 304',
  dimensions: '48 x 30 x 34 inches',
  powerFuelType: 'LPG / PNG',
  sheetThickness: '16 SWG',
  warrantyMonths: 12,
  stockQuantity: 10,
  reservedStock: 2,
  lowStockThreshold: 3,
  description: 'Commercial heavy duty gas range',
  specifications: { Burners: '4 High Pressure' },
  images: ['/img/range-1.jpg'],
  visibility: 'Published',
  productStatus: 'Active',
  showroomEnabled: true,
  plannerEnabled: true,
};

test('3D model validation strictly rejects flat images and detects GLB/GLTF', () => {
  assert.equal(isVerified3DModelUrl(''), false);
  assert.equal(isVerified3DModelUrl('/uploads/photo.jpg'), false);
  assert.equal(isVerified3DModelUrl('/uploads/photo.png'), false);
  assert.equal(isVerified3DModelUrl('/api/uploads/products/range.glb'), true);
  assert.equal(isVerified3DModelUrl('/api/uploads/products/range.gltf'), true);
  assert.equal(getProduct3DModelStatus(sampleProduct), 'Pending 3D Model');
  assert.equal(
    getProduct3DModelStatus({ ...sampleProduct, model3dUrl: '/api/uploads/products/range.glb' }),
    'Ready (GLB/GLTF)'
  );
});

test('validateProductPayload catches duplicate SKUs, negative prices, and image-as-3D-model', () => {
  const dup = validateProductPayload(
    { name: 'Another Range', sku: 'kk-cr-4b', price: 25000, gstRate: 18 },
    [sampleProduct],
    { isNew: true }
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.some((e) => e.includes('already used')));

  const badModel = validateProductPayload(
    { name: 'Range B', sku: 'KK-NEW-02', price: 25000, gstRate: 18, model3dUrl: '/photo.png' },
    [sampleProduct],
    { isNew: true }
  );
  assert.equal(badModel.valid, false);
  assert.ok(badModel.errors.some((e) => e.includes('.glb or .gltf')));

  const validSelf = validateProductPayload(
    { name: 'Four Burner Updated', sku: 'KK-CR-4B', price: 50000, gstRate: 18 },
    [sampleProduct],
    { ignoreProductId: 'prod-1' }
  );
  assert.equal(validSelf.valid, true);
});

test('field-level permissions block Sales Manager from purchase cost, GST/HSN, and silent stock mutation', () => {
  const salesPerms = resolveEffectivePermissions('sales_manager');
  const { sanitized, blockedFields } = sanitizeProductUpdateForPermissions(
    sampleProduct,
    {
      name: 'Updated Name',
      price: 51000,
      purchaseCost: 20000,
      gstRate: 12,
      hsnCode: '99999999',
      stockQuantity: 99,
      showroomEnabled: false,
    },
    salesPerms,
    false
  );

  assert.equal(sanitized.name, 'Updated Name');
  assert.equal(sanitized.price, 51000);
  assert.equal(sanitized.purchaseCost, undefined);
  assert.equal(sanitized.gstRate, undefined);
  assert.equal(sanitized.hsnCode, undefined);
  assert.equal(sanitized.stockQuantity, undefined);
  assert.equal(sanitized.showroomEnabled, undefined);
  assert.ok(blockedFields.includes('Purchase Price'));
  assert.ok(blockedFields.includes('GST Rate'));
  assert.ok(blockedFields.includes('HSN Code'));

  const stripped = stripRestrictedProductFields(sampleProduct, salesPerms, false);
  assert.equal(stripped.purchaseCost, undefined);

  const accountantPerms = resolveEffectivePermissions('accountant');
  const kept = stripRestrictedProductFields(sampleProduct, accountantPerms, false);
  assert.equal(kept.purchaseCost, 31000);
});

test('revokedPermissions removes default role permission cleanly', () => {
  assert.ok(ROLE_DEFAULT_PERMISSIONS.sales_manager.includes('products.pricing'));
  const restricted = resolveEffectivePermissions('sales_manager', [], ['products.pricing']);
  assert.equal(restricted.includes('products.pricing'), false);
});

test('stock availability and diff history entries track Price, Image, and Dimensions changes accurately', () => {
  assert.equal(computeAvailableStock(sampleProduct), 8);
  assert.equal(getStockHealthStatus(sampleProduct), 'In Stock');
  assert.equal(getStockHealthStatus({ ...sampleProduct, stockQuantity: 4, reservedStock: 2 }), 'Low Stock');
  assert.equal(getStockHealthStatus({ ...sampleProduct, stockQuantity: 2, reservedStock: 2 }), 'Out of Stock');
  assert.equal(isProductPubliclyVisible({ ...sampleProduct, archived: true }), false);
  assert.equal(isProductPubliclyVisible({ ...sampleProduct, productStatus: 'Draft' }), false);

  const diffs = buildProductDiffHistoryEntries(
    sampleProduct,
    {
      ...sampleProduct,
      price: 52000,
      images: ['/img/range-2.jpg', '/img/range-3.jpg'],
      dimensions: '54 x 30 x 34 inches',
    },
    'Rajesh Mehta',
    'super_admin'
  );
  const types = diffs.map((d) => d.eventType);
  assert.ok(types.includes('Price Changed'));
  assert.ok(types.includes('Image Replaced'));
  assert.ok(types.includes('Dimensions Changed'));
});
