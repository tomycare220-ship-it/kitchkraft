import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrateCustomFabricationProductsToIndustrial,
  migrateCategoriesRemoveCustomFabrication,
  getIndustrialMachinerySubcategories,
  getRelatedIndustrialMachines,
} from './industrialMachineryMigration.ts';
import { initialCategories, initialProducts } from '../data/initialData.ts';
import { initialMachineryProducts } from '../data/initialMachineryData.ts';
import { initialIceCreamProducts } from '../data/initialIceCreamData.ts';
import { initialCustomFabricationProducts } from '../data/initialCustomFabricationData.ts';
import { computeAccountingFinancialSummary } from './erpRbac.ts';
import type { Category, Product } from '../types/index.ts';

test('Industrial Machinery migration transfers all 12 Custom Fabrication products without touching 30 existing ones', () => {
  const legacyCustomFab: Product[] = initialCustomFabricationProducts.map((p) => ({
    ...p,
    categoryId: 'custom-fabrication',
    categoryName: 'Custom Fabrication',
  }));

  const combinedInput: Product[] = [
    ...initialProducts,
    ...initialMachineryProducts,
    ...initialIceCreamProducts,
    ...legacyCustomFab,
  ];

  const existingIndustrialBefore = combinedInput.filter((p) => p.categoryId === 'industrial-machinery');
  assert.equal(existingIndustrialBefore.length, 30, 'Expected 30 existing Industrial Machinery products before merge');
  assert.equal(legacyCustomFab.length, 12, 'Expected 12 legacy Custom Fabrication products to transfer');

  const { products: migrated, migratedCount, migratedIds } =
    migrateCustomFabricationProductsToIndustrial(combinedInput);

  assert.equal(migratedCount, 12, 'Must migrate all 12 Custom Fabrication products');
  assert.equal(migratedIds.length, 12);
  assert.equal(migrated.length, combinedInput.length, 'Total product count must not change or duplicate');

  const remainingLegacy = migrated.filter((p) => p.categoryId === 'custom-fabrication');
  assert.equal(remainingLegacy.length, 0, 'Zero products may remain under custom-fabrication');

  const unifiedIndustrial = migrated.filter((p) => p.categoryId === 'industrial-machinery');
  assert.equal(unifiedIndustrial.length, 42, 'Unified Industrial Machinery must have 30 + 12 = 42 products');

  // Verify every single existing Industrial Machinery product was preserved intact
  for (const existing of existingIndustrialBefore) {
    const found = unifiedIndustrial.find((p) => p.id === existing.id);
    assert.ok(found, `Existing machine ${existing.id} must remain in Industrial Machinery`);
    assert.equal(found!.name, existing.name);
    assert.equal(found!.price, existing.price);
    assert.equal(found!.sku, existing.sku);
    assert.deepEqual(found!.images, existing.images);
  }

  // Verify every single transferred Custom Fabrication product kept its ID, SKU, image, and metadata
  for (const cf of legacyCustomFab) {
    const found = unifiedIndustrial.find((p) => p.id === cf.id);
    assert.ok(found, `Transferred machine ${cf.id} (${cf.name}) must be in Industrial Machinery`);
    assert.equal(found!.categoryId, 'industrial-machinery');
    assert.equal(found!.categoryName, 'Industrial Machinery');
    assert.equal(found!.sku, cf.sku);
    assert.equal(found!.name, cf.name);
    assert.deepEqual(found!.images, cf.images);
    assert.equal(found!.description, cf.description);
  }

  // Verify idempotency when re-run
  const secondRun = migrateCustomFabricationProductsToIndustrial(migrated);
  assert.equal(secondRun.migratedCount, 0, 'Second migration run must be a no-op');
  assert.equal(
    secondRun.products.filter((p) => p.categoryId === 'industrial-machinery').length,
    42
  );
});

test('Category migration removes custom-fabrication and syncs industrial-machinery itemCount to 42', () => {
  const legacyCategories: Category[] = [
    ...initialCategories,
    {
      id: 'custom-fabrication',
      name: 'Custom Fabrication',
      slug: 'custom-fabrication',
      description: 'Legacy custom fabrication category',
      bannerImage: '/src/assets/images/cf_kart.jpg',
      itemCount: 12,
    },
  ];

  const allProducts: Product[] = [
    ...initialProducts,
    ...initialMachineryProducts,
    ...initialIceCreamProducts,
    ...initialCustomFabricationProducts,
  ];

  const updatedCategories = migrateCategoriesRemoveCustomFabrication(legacyCategories, allProducts);
  assert.equal(updatedCategories.some((c) => c.id === 'custom-fabrication'), false);
  assert.equal(updatedCategories.length, 17);

  const imCategory = updatedCategories.find((c) => c.id === 'industrial-machinery');
  assert.ok(imCategory);
  assert.equal(imCategory!.itemCount, 42);
});

test('Subcategories and related machinery discovery cover both existing and transferred machines', () => {
  const allProducts: Product[] = [
    ...initialProducts,
    ...initialMachineryProducts,
    ...initialIceCreamProducts,
    ...initialCustomFabricationProducts,
  ];
  const industrial = allProducts.filter((p) => p.categoryId === 'industrial-machinery');

  const tabsWithAll = getIndustrialMachinerySubcategories(industrial, true);
  assert.equal(tabsWithAll[0], 'All Machinery');
  assert.ok(tabsWithAll.includes('Food Processing & Agricultural'));
  assert.ok(tabsWithAll.includes('Mobile Vending & Custom Carts'));
  assert.ok(tabsWithAll.includes('Turnkey Dairy & Beverage Plants'));
  assert.ok(tabsWithAll.includes('Grinding & Milling Machinery'));

  const kart = industrial.find((p) => p.id === 'cf-kart')!;
  const relatedForKart = getRelatedIndustrialMachines(kart, allProducts, 4);
  assert.equal(relatedForKart.length, 4);
  assert.ok(relatedForKart.every((p) => p.id !== kart.id));
  assert.ok(relatedForKart.every((p) => p.categoryId === 'industrial-machinery'));
});

test('computeAccountingFinancialSummary exposes flat GST fields without throwing on empty ledgers', () => {
  const summary = computeAccountingFinancialSummary({
    invoices: [],
    orders: [],
    quotations: [],
    purchaseOrders: [],
    expenses: [],
  });
  assert.equal(typeof summary.outputCgst, 'number');
  assert.equal(typeof summary.outputSgst, 'number');
  assert.equal(typeof summary.outputIgst, 'number');
  assert.equal(typeof summary.totalOutputGst, 'number');
  assert.equal(typeof summary.inputGstCredit, 'number');
  assert.equal(typeof summary.netGstPayable, 'number');
  assert.equal(summary.outputCgst, 0);
  assert.equal(summary.netGstPayable, 0);
});
