import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalog3DIntegrationReport,
  calculateWorkingSpaceStats,
  detectLayoutWarnings,
  formatLength,
  getEffectiveFootprint,
  getEquipmentWallClearances,
  getProduct3DIntegrityStatus,
  inferEquipmentArchetype,
  inferPlannerCategory,
  metresToUnit,
  parseProductDimensionsMeters,
  resolveEquipmentDimensionsM,
  sanitizeAssetUrl,
  unitToMetres,
  validateEquipmentDimensionM,
} from './plannerMath.ts';
import { Category, PlacedEquipmentItem, Product, RoomConfig } from '../types/index.ts';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    name: 'Test Four Burner Range',
    sku: 'KK-TEST-01',
    modelNumber: 'KK-4B',
    categoryId: 'cooking-range',
    categoryName: 'Cooking Range',
    hsnCode: '7321',
    price: 45000,
    gstRate: 18,
    materialGrade: 'SS 304',
    dimensions: '',
    powerFuelType: 'LPG',
    sheetThickness: '16 SWG',
    warrantyMonths: 12,
    stockQuantity: 5,
    lowStockThreshold: 2,
    description: 'Commercial range',
    specifications: {},
    images: [],
    ...overrides,
  };
}

function makePlacedItem(overrides: Partial<PlacedEquipmentItem> = {}): PlacedEquipmentItem {
  return {
    id: 'item-1',
    productId: 'p-1',
    productName: 'Four Burner Gas Range',
    sku: 'KK-4B',
    categoryId: 'cooking-range',
    categoryName: 'Cooking Range',
    plannerCategory: 'Cooking Equipment',
    xM: 1.5,
    zM: 1.0,
    lengthM: 1.2,
    widthM: 0.8,
    heightM: 0.85,
    rotationDeg: 0,
    allowResize: true,
    dimensionSource: 'parsed',
    model3dArchetype: 'cooking_range',
    price: 45000,
    ...overrides,
  };
}

describe('plannerMath unit conversions & formatting (mm, cm, ft, in, m)', () => {
  it('converts mm, cm, in, ft, and m accurately', () => {
    assert.ok(Math.abs(unitToMetres(10, 'ft') - 3.048) < 0.005);
    assert.ok(Math.abs(metresToUnit(3.048, 'ft') - 10) < 0.05);
    assert.equal(unitToMetres(1200, 'mm'), 1.2);
    assert.equal(metresToUnit(1.2, 'mm'), 1200);
    assert.equal(unitToMetres(85, 'cm'), 0.85);
    assert.equal(metresToUnit(0.85, 'cm'), 85);
    assert.ok(Math.abs(unitToMetres(48, 'in') - 1.2192) < 0.002);
    assert.ok(Math.abs(metresToUnit(1.2192, 'in') - 48) < 0.15);

    assert.equal(formatLength(3.048, 'ft'), '10.0 ft');
    assert.equal(formatLength(3.048, 'm'), '3.05 m');
    assert.equal(formatLength(1.2, 'mm'), '1200 mm');
    assert.equal(formatLength(0.85, 'cm'), '85 cm');
    assert.equal(formatLength(1.2192, 'in'), '48 in');
  });
});

describe('parseProductDimensionsMeters & resolveEquipmentDimensionsM', () => {
  it('parses inches, millimetres, per-axis strings, and Diameter x Height specs', () => {
    const inchParsed = parseProductDimensionsMeters(makeProduct({ dimensions: '48 x 30 x 34 inches' }));
    assert.ok(inchParsed);
    assert.ok(Math.abs(inchParsed.lengthM - 1.219) < 0.005);
    assert.ok(Math.abs(inchParsed.widthM - 0.762) < 0.005);
    assert.ok(Math.abs(inchParsed.heightM - 0.864) < 0.005);

    const mmParsed = parseProductDimensionsMeters(makeProduct({ dimensions: '1200 x 850 x 850 mm' }));
    assert.ok(mmParsed);
    assert.equal(mmParsed.lengthM, 1.2);
    assert.equal(mmParsed.widthM, 0.85);
    assert.equal(mmParsed.heightM, 0.85);

    const range = parseProductDimensionsMeters(
      makeProduct({ dimensions: '36" W x 32" D x 34" H + 6" Backsplash' })
    );
    assert.ok(range);
    assert.ok(Math.abs(range.lengthM - 0.914) < 0.005);

    const vat = parseProductDimensionsMeters(
      makeProduct({ name: 'Milk Mixing Vat', dimensions: '38" Diameter x 52" Height' })
    );
    assert.ok(vat);
    assert.ok(Math.abs(vat.lengthM - 0.965) < 0.005);
    assert.equal(vat.lengthM, vat.widthM);
    assert.ok(Math.abs(vat.heightM - 1.321) < 0.005);
  });

  it('prefers admin plannerDimensions including min/max bounds when set', () => {
    const parsed = parseProductDimensionsMeters(
      makeProduct({
        dimensions: '48 x 30 x 34 inches',
        plannerDimensions: {
          lengthM: 1.8,
          widthM: 0.9,
          heightM: 0.95,
          minLengthM: 1.0,
          maxLengthM: 2.4,
          allowResize: false,
        },
      })
    );
    assert.ok(parsed);
    assert.equal(parsed.source, 'admin');
    assert.equal(parsed.lengthM, 1.8);
    assert.equal(parsed.minLengthM, 1.0);
    assert.equal(parsed.maxLengthM, 2.4);
    assert.equal(parsed.allowResize, false);
  });

  it('returns null from parseProductDimensionsMeters when unparsed and provides representative defaults via resolveEquipmentDimensionsM', () => {
    const customProd = makeProduct({ name: 'Custom Kart', categoryId: 'custom-fabrication', dimensions: '' });
    assert.equal(parseProductDimensionsMeters(customProd), null);
    const resolved = resolveEquipmentDimensionsM(customProd);
    assert.equal(resolved.source, 'representative');
    assert.ok(resolved.lengthM > 0 && resolved.widthM > 0 && resolved.heightM > 0);
  });

  it('validates and clamps dimension inputs against zero/invalid and min/max bounds', () => {
    assert.equal(validateEquipmentDimensionM(0, 'lengthM').valid, false);
    assert.equal(validateEquipmentDimensionM(-1, 'widthM').valid, false);
    assert.equal(validateEquipmentDimensionM(0.4, 'lengthM', { minLengthM: 0.8, maxLengthM: 2.4 }).valid, false);
    assert.equal(validateEquipmentDimensionM(3.0, 'lengthM', { minLengthM: 0.8, maxLengthM: 2.4 }).valid, false);
    const ok = validateEquipmentDimensionM(1.5, 'lengthM', { minLengthM: 0.8, maxLengthM: 2.4 });
    assert.equal(ok.valid, true);
    assert.equal(ok.clampedM, 1.5);
  });
});

describe('inferEquipmentArchetype & inferPlannerCategory', () => {
  it('maps commercial kitchen equipment across all 8 groups accurately', () => {
    assert.equal(
      inferEquipmentArchetype(makeProduct({ name: 'Twin Wok Chinese Cooking Range' })),
      'chinese_wok'
    );
    assert.equal(
      inferEquipmentArchetype(makeProduct({ name: 'Two-Door Upright Stainless Steel Chiller', categoryId: 'refrigerator-range' })),
      'refrigerator_double'
    );
    assert.equal(
      inferEquipmentArchetype(makeProduct({ name: 'Commercial Double Bowl Pot Wash Sink', categoryId: 'washing-range' })),
      'sink_unit'
    );
    assert.equal(
      inferEquipmentArchetype(makeProduct({ name: 'Box Type Kitchen Exhaust Hood', categoryId: 'site-work' })),
      'exhaust_hood'
    );
    assert.equal(
      inferEquipmentArchetype(makeProduct({ name: 'Two Deck Commercial Bakery Deck Oven', categoryId: 'bakery-range' })),
      'bakery_oven'
    );
    assert.equal(
      inferPlannerCategory(makeProduct({ name: 'Commercial Double Bowl Pot Wash Sink', categoryId: 'washing-range' })),
      'Washing Equipment'
    );
    assert.equal(
      inferPlannerCategory(makeProduct({ name: 'Four-Tier Storage Shelving Rack', categoryId: 'storage-range' })),
      'Storage & Utility Equipment'
    );
  });
});

describe('detectLayoutWarnings & rotation footprints', () => {
  const room: RoomConfig = {
    lengthM: 6,
    widthM: 4,
    heightM: 3.05,
    openings: [
      { id: 'd1', type: 'door', wall: 'south', offsetM: 2.5, widthM: 1.0, heightM: 2.1, label: 'Main Entry Door' },
      { id: 'w1', type: 'window', wall: 'north', offsetM: 1.0, widthM: 1.2, heightM: 1.0, sillHeightM: 1.1, label: 'North Window' },
    ],
    pillars: [
      { id: 'pil1', kind: 'pillar', xM: 5.0, zM: 2.0, widthM: 0.4, depthM: 0.4, label: 'RCC Column' },
      { id: 'obs1', kind: 'obstruction', xM: 5.5, zM: 0.5, widthM: 0.5, depthM: 0.4, heightM: 1.2, label: 'Utility Shaft' },
    ],
  };

  it('swaps X and Z footprints on 90° and 270° rotation', () => {
    const fp0 = getEffectiveFootprint({ lengthM: 2.0, widthM: 0.8, rotationDeg: 0 });
    const fp90 = getEffectiveFootprint({ lengthM: 2.0, widthM: 0.8, rotationDeg: 90 });
    assert.equal(fp0.sizeX, 2.0);
    assert.equal(fp0.sizeZ, 0.8);
    assert.equal(fp90.sizeX, 0.8);
    assert.equal(fp90.sizeZ, 2.0);
  });

  it('reports zero warnings for cleanly placed equipment and allows overhead exhaust hood above range', () => {
    const items = [
      makePlacedItem({ id: 'a', xM: 1.0, zM: 0.5, lengthM: 1.2, widthM: 0.8 }),
      makePlacedItem({ id: 'b', xM: 2.5, zM: 0.5, lengthM: 1.2, widthM: 0.8 }),
      makePlacedItem({
        id: 'hood',
        productName: 'Kitchen Exhaust Hood',
        plannerCategory: 'Washing Equipment',
        model3dArchetype: 'exhaust_hood',
        xM: 1.75,
        zM: 0.55,
        lengthM: 2.4,
        widthM: 0.9,
        heightM: 0.5,
      }),
    ];
    const warnings = detectLayoutWarnings(room, items);
    assert.equal(warnings.length, 0);
  });

  it('detects out-of-bounds, overlap, pillar/obstruction collision, and door obstruction', () => {
    const items = [
      makePlacedItem({ id: 'oob', productName: 'Work Table', xM: 0.2, zM: 1.5, lengthM: 1.2, widthM: 0.7 }),
      makePlacedItem({ id: 'ovl', productName: 'Sink Unit', xM: 0.8, zM: 1.5, lengthM: 1.0, widthM: 0.7 }),
      makePlacedItem({ id: 'pil', productName: 'Prep Table', xM: 5.0, zM: 2.0, lengthM: 1.0, widthM: 0.7 }),
      makePlacedItem({ id: 'dr', productName: 'Deep Freezer', xM: 3.0, zM: 3.5, lengthM: 1.0, widthM: 0.7 }),
    ];

    const warnings = detectLayoutWarnings(room, items);
    const codes = new Set(warnings.map((w) => w.code));
    assert.ok(codes.has('OUT_OF_BOUNDS'));
    assert.ok(codes.has('EQUIPMENT_OVERLAP'));
    assert.ok(codes.has('PILLAR_COLLISION'));
    assert.ok(codes.has('OPENING_BLOCKED'));
  });

  it('computes indicative working space stats accurately', () => {
    const items = [makePlacedItem({ lengthM: 2, widthM: 1 })];
    const stats = calculateWorkingSpaceStats(room, items);
    assert.equal(stats.roomAreaSqM, 24);
    assert.equal(stats.equipmentAreaSqM, 2);
    assert.equal(stats.pillarsAreaSqM, 0.36);
    assert.equal(stats.openWorkingAreaSqM, 21.64);
  });
});

describe('sanitizeAssetUrl', () => {
  it('allows relative, https, and safe data URLs and blocks javascript:', () => {
    assert.equal(sanitizeAssetUrl('/models/range.glb'), '/models/range.glb');
    assert.equal(sanitizeAssetUrl('https://cdn.example.com/model.glb'), 'https://cdn.example.com/model.glb');
    assert.equal(sanitizeAssetUrl('data:image/png;base64,abc123'), 'data:image/png;base64,abc123');
    assert.equal(sanitizeAssetUrl('data:model/gltf-binary;base64,abc123'), 'data:model/gltf-binary;base64,abc123');
    assert.equal(sanitizeAssetUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeAssetUrl('data:text/html;base64,PHNjcmlwdD4='), '');
  });
});

describe('3D catalog integrity, wall clearances, and integration audit report', () => {
  it('flags unverified dimensions honestly without inventing CAD verification', () => {
    const unverified = makeProduct({ id: 'u1', dimensions: '', model3dUrl: '' });
    const status = getProduct3DIntegrityStatus(unverified);
    assert.equal(status.hasVerifiedDimensions, false);
    assert.equal(status.dimensionStatus, 'unverified_approximate');
    assert.equal(status.hasVerified3dModel, false);
    assert.equal(status.modelStatus, 'parametric_indicative');

    const verified = makeProduct({
      id: 'v1',
      dimensions: '1200 x 750 x 850 mm',
      model3dUrl: '/models/range.glb',
    });
    const vStatus = getProduct3DIntegrityStatus(verified);
    assert.equal(vStatus.hasVerifiedDimensions, true);
    assert.equal(vStatus.dimensionStatus, 'verified_catalog');
    assert.equal(vStatus.hasVerified3dModel, true);
    assert.equal(vStatus.modelStatus, 'verified_glb');
  });

  it('computes exact wall distances, footprint area, nearest neighbor gap, and configured operating clearance warnings', () => {
    const room: RoomConfig = { lengthM: 6, widthM: 4, heightM: 3, openings: [], pillars: [] };
    const a = makePlacedItem({ id: 'a', xM: 1.5, zM: 1.0, lengthM: 1.0, widthM: 0.8, operatingClearanceM: 0.5 });
    const b = makePlacedItem({ id: 'b', productName: 'Work Table', xM: 2.7, zM: 1.0, lengthM: 1.0, widthM: 0.8 });

    const clr = getEquipmentWallClearances(room, a, [a, b]);
    assert.equal(clr.westM, 1.0);
    assert.equal(clr.eastM, 4.0);
    assert.equal(clr.northM, 0.6);
    assert.equal(clr.southM, 2.6);
    assert.equal(clr.footprintAreaSqM, 0.8);
    assert.equal(clr.nearestEquipmentM, 0.2);
    assert.equal(clr.nearestEquipmentName, 'Work Table');

    const warnings = detectLayoutWarnings(room, [a, b]);
    assert.ok(warnings.some((w) => w.code === 'INSUFFICIENT_CLEARANCE'));

    // Without operatingClearanceM configured, no clearance warning is invented
    const noClearanceWarnings = detectLayoutWarnings(room, [{ ...a, operatingClearanceM: undefined }, b]);
    assert.equal(noClearanceWarnings.some((w) => w.code === 'INSUFFICIENT_CLEARANCE'), false);
  });

  it('builds accurate category-wise 3D integration audit totals', () => {
    const cats: Category[] = [
      { id: 'cooking-range', name: 'Cooking Range', slug: 'cooking-range', description: '', itemCount: 1, bannerImage: '' },
      { id: 'custom-fabrication', name: 'Custom Fabrication', slug: 'custom-fabrication', description: '', itemCount: 1, bannerImage: '' },
    ];
    const prods: Product[] = [
      makeProduct({ id: 'p1', categoryId: 'cooking-range', categoryName: 'Cooking Range', dimensions: '48 x 30 x 34 in', model3dUrl: '/models/a.glb' }),
      makeProduct({ id: 'p2', categoryId: 'custom-fabrication', categoryName: 'Custom Fabrication', dimensions: '' }),
    ];
    const report = buildCatalog3DIntegrationReport(prods, cats);
    assert.equal(report.totalWebsiteProducts, 2);
    assert.equal(report.totalLinkedToShowroom, 2);
    assert.equal(report.totalLinkedToPlanner, 2);
    assert.equal(report.totalVerified3dModels, 1);
    assert.equal(report.totalAwaiting3dModels, 1);
    assert.equal(report.totalVerifiedDimensions, 1);
    assert.equal(report.totalAwaitingDimensionVerification, 1);
    assert.equal(report.duplicateIds.length, 0);
    assert.equal(report.byCategory.length, 2);
  });
});
