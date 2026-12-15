import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProductSpecRows, buildSpecPdfFilename } from './productSpecPdf.ts';
import { getSkuModelSuggestions, matchesSkuOrModelFilter, normalizeCodeToken } from './catalogSearch.ts';
import type { Product } from '../types';

const sampleProduct = {
  id: 'prod-4b-range',
  name: '4 Burner Continental Gas Cooking Range',
  sku: 'KK-CR-4B-01',
  modelNumber: 'KKM-4B-304',
  categoryId: 'cooking-range',
  categoryName: 'Cooking Range',
  hsnCode: '84198120',
  materialGrade: 'AISI 304 Stainless Steel',
  dimensions: '900 x 900 x 850 mm',
  sheetThickness: '16 SWG Top / 18 SWG Body',
  powerFuelType: 'LPG / PNG High-Pressure Gas',
  warrantyMonths: 12,
  price: 68500,
  gstRate: 18,
  availability: 'In Factory Stock',
  description: 'Heavy-duty commercial 4 burner gas range.',
  images: [],
  specifications: {
    'Burner Output': '4 x 28,000 BTU',
    Dimensions: 'Duplicate should be ignored',
  },
} as unknown as Product;

const secondProduct = {
  ...sampleProduct,
  id: 'prod-2b-range',
  name: '2 Burner Indian Gas Range',
  sku: 'KK-CR-2B-02',
  modelNumber: 'KKM-2B-304',
} as unknown as Product;

test('buildProductSpecRows includes structured and custom specs without duplicating labels', () => {
  const rows = buildProductSpecRows(sampleProduct);
  assert.ok(rows.some((r) => r.label === 'SKU Code' && r.value === 'KK-CR-4B-01'));
  assert.ok(rows.some((r) => r.label === 'Model Number' && r.value === 'KKM-4B-304'));
  assert.ok(rows.some((r) => r.label === 'Burner Output' && r.value === '4 x 28,000 BTU'));
  const dimRows = rows.filter((r) => r.label.toLowerCase() === 'dimensions');
  assert.equal(dimRows.length, 1);
  assert.equal(dimRows[0].value, '900 x 900 x 850 mm');
});

test('buildSpecPdfFilename sanitizes model or SKU into a clean PDF filename', () => {
  assert.equal(buildSpecPdfFilename(sampleProduct), 'KitchKraft-SpecSheet-KKM-4B-304.pdf');
  const weirdModel = { ...sampleProduct, modelNumber: 'KK / 4B #2026!' };
  assert.equal(buildSpecPdfFilename(weirdModel), 'KitchKraft-SpecSheet-KK-4B-2026.pdf');
});

test('matchesSkuOrModelFilter supports exact, partial, case-insensitive, and separator-insensitive codes', () => {
  assert.equal(normalizeCodeToken('KK-CR_4B / 01'), 'kkcr4b01');
  assert.equal(matchesSkuOrModelFilter(sampleProduct, ''), true);
  assert.equal(matchesSkuOrModelFilter(sampleProduct, 'KK-CR-4B-01'), true);
  assert.equal(matchesSkuOrModelFilter(sampleProduct, 'kkcr4b'), true);
  assert.equal(matchesSkuOrModelFilter(sampleProduct, 'kkm 4b 304'), true);
  assert.equal(matchesSkuOrModelFilter(sampleProduct, '84198120'), true);
  assert.equal(matchesSkuOrModelFilter(sampleProduct, 'KK-CR-2B'), false);
});

test('getSkuModelSuggestions prioritizes exact and prefix matches cleanly', () => {
  const results = getSkuModelSuggestions([secondProduct, sampleProduct], 'KKM-4B-304');
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'prod-4b-range');

  const both = getSkuModelSuggestions([secondProduct, sampleProduct], 'KK-CR');
  assert.equal(both.length, 2);
});
