import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CINEMATIC_EFFECT_CATALOG,
  CINEMATIC_SECTION_REGISTRY,
  DEFAULT_HEADING_ANIMATION_SETTINGS,
  LOGO_ANIMATION_STYLES,
  canonicalizeHeadingEffect,
  computeCharDelayMs,
  normalizeHeadingAnimationSettings,
  normalizeLogoAnimationSettings,
  resolveHeadingAnimationForPage,
  resolveHeadingAnimationForSection,
  resolveLogoAnimationForSection,
  tokenizeHeadingWords,
  tokenizeSubtitleWords,
} from './headingAnimation';
import {
  buildManagedMachineryCategories,
  parseMachineryQueryFromSearch,
  queryIndustrialMachinery,
  serializeMachineryQueryToParams,
} from './industrialMachinerySearch';
import { IndustrialMachineryCategoryRecord, Product } from '../types';

function makeProduct(overrides: Partial<Product> & { id: string; name: string }): Product {
  return {
    sku: `SKU-${overrides.id}`,
    modelNumber: `MOD-${overrides.id}`,
    categoryId: 'industrial-machinery',
    categoryName: 'Industrial Machinery',
    subcategory: 'Food Processing & Agricultural',
    hsnCode: '8438',
    price: 85000,
    gstRate: 18,
    materialGrade: 'SS 304 (Food Grade)',
    dimensions: '36 x 24 x 42 inches',
    powerFuelType: 'Electric',
    powerSupply: '3-Phase 415V',
    motorPower: '5 HP',
    capacity: '80 kg/hr',
    sheetThickness: '16 SWG',
    warrantyMonths: 12,
    stockQuantity: 4,
    lowStockThreshold: 1,
    availability: 'In Stock',
    visibility: 'Published',
    description: 'Heavy-duty commercial industrial machine.',
    specifications: {},
    images: [],
    createdAt: '2026-01-10T00:00:00.000Z',
    ...overrides,
  };
}

test('Heading animation settings expose all 10 styles, canonicalize legacy aliases, and resolve page/section overrides cleanly', () => {
  assert.equal(CINEMATIC_EFFECT_CATALOG.length, 10);
  assert.equal(LOGO_ANIMATION_STYLES.length, 4);
  assert.ok(CINEMATIC_SECTION_REGISTRY.length >= 25);

  assert.equal(canonicalizeHeadingEffect('cinematic_writing'), 'letter_writing');
  assert.equal(canonicalizeHeadingEffect('writing'), 'letter_writing');
  assert.equal(canonicalizeHeadingEffect('sliding'), '3d_slide_left');
  assert.equal(canonicalizeHeadingEffect('fade'), 'elegant_fade_slide');
  assert.equal(canonicalizeHeadingEffect('light_sweep'), 'metallic_light_sweep');
  assert.equal(canonicalizeHeadingEffect('perspective_flip_in'), 'perspective_flip_in');

  const normalized = normalizeHeadingAnimationSettings({
    speedMs: 5000, // clamped to 2500
    subtitleDelayMs: -10, // clamped to 0
    repeatIntervalMs: 5500,
    depthIntensity: 150, // clamped to 100
    highlightColor: '#07834b',
    pageOverrides: {
      'industrial-machinery': {
        useGlobal: false,
        effect: 'sliding',
        speedMs: 950,
        subtitleEnabled: false,
      },
    },
    sectionOverrides: {
      'about.vision': {
        effect: 'depth_zoom_reveal',
        durationMs: 1350,
        repeatIntervalMs: 6500,
      },
      'home.sectors': {
        enabled: false,
      },
    },
  });

  assert.equal(normalized.speedMs, 2800);
  assert.equal(normalized.subtitleDelayMs, 0);
  assert.equal(normalized.depthIntensity, 100);
  assert.equal(normalized.highlightColor, '#07834B');

  const homeCfg = resolveHeadingAnimationForPage(normalized, 'home');
  assert.equal(homeCfg.effect, canonicalizeHeadingEffect(DEFAULT_HEADING_ANIMATION_SETTINGS.effect));
  assert.equal(homeCfg.subtitleEnabled, true);

  const indCfg = resolveHeadingAnimationForPage(normalized, 'industrial-machinery');
  assert.equal(indCfg.effect, '3d_slide_left');
  assert.equal(indCfg.speedMs, 950);
  assert.equal(indCfg.subtitleEnabled, false);

  // Section override takes highest precedence
  const visionCfg = resolveHeadingAnimationForSection(normalized, 'about', 'about.vision');
  assert.equal(visionCfg.effect, 'depth_zoom_reveal');
  assert.equal(visionCfg.speedMs, 1350);
  assert.equal(visionCfg.repeatIntervalMs, 6500);

  // Section can be individually disabled without disabling the whole page
  const sectorsCfg = resolveHeadingAnimationForSection(normalized, 'home', 'home.sectors');
  assert.equal(sectorsCfg.enabled, false);
  const catsCfg = resolveHeadingAnimationForSection(normalized, 'home', 'home.categories');
  assert.equal(catsCfg.enabled, true);
  assert.equal(catsCfg.effect, '3d_slide_left');

  // Global disable overrides all sections
  const disabledAll = normalizeHeadingAnimationSettings({ ...normalized, enabled: false });
  assert.equal(resolveHeadingAnimationForSection(disabledAll, 'about', 'about.vision').enabled, false);
});

test('3D company logo animation settings normalize, clamp bounds, and respect page/section disable', () => {
  const logoNorm = normalizeLogoAnimationSettings({
    enabled: true,
    style: '3d_rotation',
    durationMs: 25000, // clamped to 4500
    repeatIntervalMs: 1000, // clamped to 4000
    depthIntensity: 75,
    glowIntensity: 55,
  });

  assert.equal(logoNorm.durationMs, 3500);
  assert.equal(logoNorm.repeatIntervalMs, 3500);
  assert.equal(logoNorm.depthIntensity, 75);

  const settings = normalizeHeadingAnimationSettings({
    logoAnimation: {
      enabled: true,
      style: 'perspective_tilt',
      durationMs: 2100,
      repeatIntervalMs: 9000,
      depthIntensity: 60,
      glowIntensity: 40,
    },
    sectionOverrides: {
      'footer.logo': { enabled: false },
    },
  });

  const contactLogo = resolveLogoAnimationForSection(settings, 'contact', 'contact.logo');
  assert.equal(contactLogo.enabled, true);
  assert.equal(contactLogo.style, 'perspective_tilt');
  assert.equal(contactLogo.repeatIntervalMs, 9000);

  const footerLogo = resolveLogoAnimationForSection(settings, 'footer', 'footer.logo');
  assert.equal(footerLogo.enabled, false);
});

test('Heading word tokenization preserves word boundaries and computes bounded character delays', () => {
  const { words, totalChars } = tokenizeHeadingWords('Heavy-Duty   Industrial Machinery');
  assert.equal(words.length, 3);
  assert.equal(words[0].word, 'Heavy-Duty');
  assert.equal(words[0].hasTrailingSpace, true);
  assert.equal(words[2].hasTrailingSpace, false);
  assert.equal(totalChars, 'Heavy-Duty'.length + 'Industrial'.length + 'Machinery'.length);

  const firstLtr = computeCharDelayMs(0, totalChars, 1200, 'ltr');
  const lastLtr = computeCharDelayMs(totalChars - 1, totalChars, 1200, 'ltr');
  assert.equal(firstLtr, 0);
  assert.ok(lastLtr > 200 && lastLtr <= 950);

  const firstRtl = computeCharDelayMs(0, totalChars, 1200, 'rtl');
  const lastRtl = computeCharDelayMs(totalChars - 1, totalChars, 1200, 'rtl');
  assert.ok(firstRtl > lastRtl);

  const subWords = tokenizeSubtitleWords('Precision   SS 304  engineering');
  assert.deepEqual(subWords, ['Precision', 'SS', '304', 'engineering']);
});

test('Industrial Machinery search excludes unpublished/archived and supports category-scoped & typo/variant search', () => {
  const products: Product[] = [
    makeProduct({
      id: 'p1',
      name: 'Commercial Masala Pulverizer Machine 5HP',
      subcategory: 'Grinding & Milling Machinery',
      price: 92000,
      featured: true,
      capacity: '60 kg/hr',
      createdAt: '2026-03-01T00:00:00.000Z',
    }),
    makeProduct({
      id: 'p2',
      name: 'Automatic Pouch Packaging Machine',
      subcategory: 'Packaging & Paper',
      price: 185000,
      powerSupply: 'Single Phase 220V',
      materialGrade: 'Mild Steel',
      capacity: '1200 pouches/hr',
      availability: 'Made to Order',
      createdAt: '2026-04-01T00:00:00.000Z',
    }),
    makeProduct({
      id: 'p3',
      name: 'Heavy Duty Namkeen Fryer Line',
      subcategory: 'Snack Processing Machinery',
      price: 0, // Price on Request
      createdAt: '2026-02-01T00:00:00.000Z',
    }),
    makeProduct({
      id: 'p4',
      name: 'Unpublished Secret Pulverizer',
      subcategory: 'Grinding & Milling Machinery',
      visibility: 'Unpublished',
    }),
    makeProduct({
      id: 'p5',
      name: 'Archived Legacy Pulverizer',
      subcategory: 'Grinding & Milling Machinery',
      archived: true,
    }),
    makeProduct({
      id: 'p6',
      name: 'Commercial 3 Burner Cooking Range',
      categoryId: 'cooking',
      categoryName: 'Cooking',
      subcategory: 'Ranges',
    }),
  ];

  // All machinery query returns only the 3 active published industrial machinery products
  const allRes = queryIndustrialMachinery(products, [], { category: 'all' });
  assert.equal(allRes.totalCount, 3);
  assert.equal(allRes.allPublishedCount, 3);
  assert.equal(allRes.categories.length, 3);

  // Spelling variant: "pulveriser" matches "Pulverizer"
  const variantRes = queryIndustrialMachinery(products, [], { q: 'pulveriser' });
  assert.equal(variantRes.totalCount, 1);
  assert.equal(variantRes.items[0].id, 'p1');
  assert.equal(variantRes.suggestions.length, 1);

  // Synonym: "packing" matches "Packaging"
  const synonymRes = queryIndustrialMachinery(products, [], { q: 'packing' });
  assert.equal(synonymRes.totalCount, 1);
  assert.equal(synonymRes.items[0].id, 'p2');

  // Category-scoped search returns 0 when keyword belongs to a different category
  const scopedMiss = queryIndustrialMachinery(products, [], {
    category: 'Packaging & Paper',
    q: 'pulverizer',
  });
  assert.equal(scopedMiss.totalCount, 0);

  // Category-scoped search succeeds when matching inside selected category
  const scopedHit = queryIndustrialMachinery(products, [], {
    category: 'Packaging & Paper',
    q: 'pouch',
  });
  assert.equal(scopedHit.totalCount, 1);
  assert.equal(scopedHit.items[0].id, 'p2');

  // Advanced multi-select filters
  const filteredRes = queryIndustrialMachinery(products, [], {
    powerTypes: ['single-phase'],
    availabilities: ['made-to-order'],
  });
  assert.equal(filteredRes.totalCount, 1);
  assert.equal(filteredRes.items[0].id, 'p2');

  // Sort by newest puts p2 (2026-04-01) first
  const newestRes = queryIndustrialMachinery(products, [], { sort: 'newest' });
  assert.equal(newestRes.items[0].id, 'p2');

  // Sort by name A-Z
  const azRes = queryIndustrialMachinery(products, [], { sort: 'name-asc' });
  assert.deepEqual(
    azRes.items.map((i) => i.id),
    ['p2', 'p1', 'p3']
  );

  // Pagination works accurately
  const page2 = queryIndustrialMachinery(products, [], { sort: 'name-asc', page: 2, pageSize: 2 });
  assert.equal(page2.page, 2);
  assert.equal(page2.totalPages, 2);
  assert.equal(page2.items.length, 1);
  assert.equal(page2.items[0].id, 'p3');
});

test('Managed categories respect Super Admin displayOrder and active flag, and URL serialization round-trips', () => {
  const products: Product[] = [
    makeProduct({ id: 'a', name: 'Machine A', subcategory: 'Packaging & Paper' }),
    makeProduct({ id: 'b', name: 'Machine B', subcategory: 'Construction Machinery' }),
  ];

  const stored: IndustrialMachineryCategoryRecord[] = [
    { id: 'c1', name: 'Construction Machinery', slug: 'construction-machinery', displayOrder: 1, active: true },
    { id: 'c2', name: 'Packaging & Paper', slug: 'packaging-and-paper', displayOrder: 2, active: false },
  ];

  const managed = buildManagedMachineryCategories(stored, products);
  assert.equal(managed[0].name, 'Construction Machinery');
  assert.equal(managed[0].productCount, 1);

  // Inactive category is excluded from public search results
  const publicRes = queryIndustrialMachinery(products, stored, { category: 'all' });
  assert.equal(publicRes.totalCount, 1);
  assert.equal(publicRes.items[0].id, 'b');
  assert.equal(publicRes.categories.length, 1);

  // URL serialization round-trip
  const sp = serializeMachineryQueryToParams({
    category: 'Construction Machinery',
    q: 'mixer',
    sort: 'price-asc',
    page: 2,
    powerTypes: ['3-phase', 'diesel-engine'],
    featuredOnly: true,
  });
  const parsed = parseMachineryQueryFromSearch(`?${sp.toString()}`);
  assert.equal(parsed.category, 'Construction Machinery');
  assert.equal(parsed.q, 'mixer');
  assert.equal(parsed.sort, 'price-asc');
  assert.equal(parsed.page, 2);
  assert.deepEqual(parsed.powerTypes, ['3-phase', 'diesel-engine']);
  assert.equal(parsed.featuredOnly, true);
});
