import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiProductCard,
  buildCatalogFallbackReply,
  buildComparisonTable,
  detectEnquiryDraft,
  detectLanguage,
  extractConstraints,
  getEffectiveAiPrice,
  searchCatalog,
} from './aiShoppingEngine.ts';

function makeProduct(overrides: Record<string, any> = {}) {
  return {
    id: 'p-veg-cutter',
    name: 'Commercial Vegetable Cutting Machine 30 kg/hr',
    sku: 'KK-VCM-30',
    modelNumber: 'VCM30',
    categoryId: 'bakery-range',
    categoryName: 'Bakery Range',
    subcategory: 'Vegetable Preparation',
    brand: 'KitchKraft',
    hsnCode: '8438',
    price: 62000,
    discountPrice: 48500,
    discountPercent: 21,
    gstRate: 18,
    materialGrade: 'SS 304 (Food Grade)',
    dimensions: '30 x 20 x 24 inches',
    capacity: '30 kg/hr',
    powerFuelType: 'Electric',
    motorPower: '1.5 HP',
    powerSupply: '220V Single Phase',
    sheetThickness: '16 SWG',
    warrantyMonths: 12,
    stockQuantity: 7,
    lowStockThreshold: 2,
    availability: 'In Stock',
    description: 'Heavy duty vegetable cutting machine for restaurants and hotels.',
    specifications: { 'Cutting Capacity': '30 kg per hour', 'Motor': '1.5 HP' },
    images: ['/images/veg-cutter.jpg'],
    archived: false,
    visibility: 'Published',
    ...overrides,
  } as any;
}

test('detectLanguage distinguishes English, Hindi (Devanagari) and Hinglish', () => {
  assert.equal(detectLanguage('Show me a commercial dough kneader'), 'en');
  assert.equal(detectLanguage('मुझे व्यावसायिक सब्ज़ी कटर चाहिए'), 'hi');
  assert.equal(detectLanguage('Mujhe 50000 ke andar vegetable cutting machine chahiye'), 'hinglish');
  assert.equal(detectLanguage('window or a door'), 'en');
});

test('extractConstraints parses Indian budget formats and material', () => {
  const c1 = extractConstraints('Mujhe ₹50,000 ke andar commercial vegetable cutting machine chahiye.');
  assert.equal(c1.maxBudget, 50000);
  const c2 = extractConstraints('Need SS 304 dough kneader under 1.5 lakh in stock');
  assert.equal(c2.maxBudget, 150000);
  assert.equal(c2.material, 'SS 304');
  assert.equal(c2.inStockOnly, true);
  const c3 = extractConstraints('2 hp vegetable cutter');
  assert.equal(c3.minMotorHp, 2);
});

test('extractConstraints detects enquiry / fabrication / service / installation intents', () => {
  assert.equal(extractConstraints('I need a quotation for 5 dough kneaders').intent, 'enquiry');
  assert.equal(extractConstraints('Custom fabrication for a 12 ft commercial kitchen').intent, 'fabrication');
  assert.equal(extractConstraints('Need installation for my restaurant kitchen').intent, 'installation');
  assert.equal(extractConstraints('Service request for my chiller').intent, 'service');
  assert.equal(extractConstraints('Bulk pricing for 20 units').intent, 'bulk');
  assert.equal(extractConstraints('compare two dough kneaders').intent, 'compare');
});

test('getEffectiveAiPrice uses discountPrice / discountPercent honestly', () => {
  assert.equal(getEffectiveAiPrice(makeProduct()), 48500);
  assert.equal(getEffectiveAiPrice(makeProduct({ discountPrice: undefined, discountPercent: undefined })), 62000);
  assert.equal(getEffectiveAiPrice(makeProduct({ price: 0 })), 0);
});

test('searchCatalog finds the right product for Hinglish budget query and respects budget', () => {
  const products = [
    makeProduct(),
    makeProduct({
      id: 'p-kneader',
      name: 'Commercial Spiral Dough Kneader 25 kg',
      sku: 'KK-DK-25',
      price: 78000,
      discountPrice: 72000,
      categoryId: 'bakery-range',
      capacity: '25 kg',
      motorPower: '2 HP',
      specifications: { 'Mixing Capacity': '25 kg dough' },
    }),
    makeProduct({
      id: 'p-range',
      name: 'SS 304 Four Burner Gas Range',
      sku: 'KK-RG-4',
      price: 42000,
      discountPrice: undefined,
      categoryId: 'cooking-range',
      categoryName: 'Cooking Range',
      capacity: '',
      motorPower: '',
    }),
  ];

  const results = searchCatalog(products, 'Mujhe ₹50,000 ke andar commercial vegetable cutting machine chahiye');
  assert.ok(results.length >= 1, 'should return matches');
  assert.equal(results[0].product.id, 'p-veg-cutter');
  assert.ok(results[0].score > 50, 'vegetable cutter should score strongly');
  // Budget respected: the ₹72,000 kneader must rank below the ₹48,500 cutter and carry a lower score
  const kneader = results.find((r) => r.product.id === 'p-kneader');
  if (kneader) assert.ok(kneader.score < results[0].score, 'over-budget product must rank lower');
  assert.ok(results[0].score <= 100);
});

test('searchCatalog returns genuine alternatives and never invents products', () => {
  const products = [
    makeProduct(),
    makeProduct({ id: 'p-kneader', name: 'Commercial Spiral Dough Kneader 25 kg', sku: 'KK-DK-25', price: 78000 }),
  ];
  const results = searchCatalog(products, 'Show me a commercial dough kneader');
  assert.ok(results.length >= 1, 'should find the dough kneader');
  assert.equal(results[0].product.name, 'Commercial Spiral Dough Kneader 25 kg');
  assert.ok(results[0].score > results[1]?.score, 'kneader should rank above weaker matches');
  assert.ok(results.every((r) => r.product.name !== 'Invented Product'), 'only real catalog products are returned');
  // A totally unknown item matches nothing semantically
  const none = searchCatalog(products, 'xyzzy quantum toaster');
  assert.equal(none.length, 0);
});

test('buildAiProductCard exposes only live catalog fields with honest compatibility status', () => {
  const card = buildAiProductCard(makeProduct(), 88, 'name matches');
  assert.equal(card.id, 'p-veg-cutter');
  assert.equal(card.sku, 'KK-VCM-30');
  assert.equal(card.price, 48500);
  assert.equal(card.originalPrice, 62000);
  assert.equal(card.discountPercent, 21);
  assert.equal(card.availability, 'In Stock');
  assert.equal(card.purchasable, true);
  assert.equal(card.matchingScore, 88);
  assert.equal(card.compatibilityStatus, 'Verified in Catalog');
  assert.ok(card.specifications.some((s) => s.label === 'Motor Power' && s.value === '1.5 HP'));

  const sparse = buildAiProductCard(
    makeProduct({ capacity: '', motorPower: '', materialGrade: '', dimensions: '', specifications: {}, warrantyMonths: 0 }),
    40
  );
  assert.equal(sparse.compatibilityStatus, 'Needs Compatibility Verification');
});

test('buildComparisonTable uses only published fields and marks missing ones as —', () => {
  const a = makeProduct();
  const b = makeProduct({
    id: 'p-kneader',
    name: 'Spiral Dough Kneader',
    brand: '',
    capacity: '',
    motorPower: '',
    dimensions: '',
    materialGrade: '',
    specifications: {},
    availability: '',
    warrantyMonths: 0,
  });
  const table = buildComparisonTable([a, b]);
  assert.deepEqual(table.productIds, ['p-veg-cutter', 'p-kneader']);
  const priceRow = table.rows.find((r) => r.label === 'Price');
  assert.deepEqual(priceRow?.values, ['₹48,500', '₹48,500']);
  const capRow = table.rows.find((r) => r.label === 'Capacity');
  assert.equal(capRow?.values[0], '30 kg/hr');
  assert.equal(capRow?.values[1], '—');
});

test('budget number tokens are excluded from keyword search and over-budget items rank lower', () => {
  const products = [
    makeProduct(),
    makeProduct({
      id: 'p-kneader',
      name: 'Spiral Dough Kneader 40L',
      sku: 'KK-DK-40',
      price: 92000,
      discountPrice: undefined,
      discountPercent: undefined,
      categoryId: 'bakery-range',
      capacity: '40 L',
      motorPower: '2 HP',
      specifications: { 'Stitch Rate': '50000 stitches per minute', Motor: '2 HP' },
    }),
    makeProduct({
      id: 'p-sewing',
      name: 'Industrial Sewing Machine',
      sku: 'KK-SEW-1',
      price: 39000,
      discountPrice: undefined,
      discountPercent: undefined,
      categoryId: 'industrial-machinery',
      categoryName: 'Industrial Machinery',
      capacity: '',
      specifications: { 'Stitch Rate': '50000 stitches per minute' },
    }),
  ];
  const ranked = searchCatalog(products, 'Show me a commercial dough kneader under 50000 INR', { limit: 3 });
  assert.equal(ranked[0].product.id, 'p-kneader', 'the real dough kneader must rank first');
  assert.ok(/over .*budget/i.test(ranked[0].reason), 'over-budget reason must be honest');
  const sewing = ranked.find((r) => r.product.id === 'p-sewing');
  assert.ok(!sewing, 'a price token (50000) must not match a spec (50000 stitches) — sewing machine is not a kneader');
});

test('Hindi (Devanagari) queries retrieve real English-named catalog products', () => {
  const products = [
    makeProduct(),
    makeProduct({
      id: 'p-icecream',
      name: 'Ice Cream Churner 60 L',
      sku: 'KK-IC-60',
      categoryId: 'ice-cream-machine',
      categoryName: 'Ice Cream Machinery',
      price: 55000,
      discountPrice: undefined,
      discountPercent: undefined,
      capacity: '60 L',
      motorPower: '2 HP',
      specifications: { Capacity: '60 L' },
    }),
  ];
  const ice = searchCatalog(products, 'मुझे आइस क्रीम मशीन के बारे में बताइए', { limit: 3 });
  assert.equal(ice[0]?.product.id, 'p-icecream', 'Hindi ice-cream query must find the ice cream churner');
  const veg = searchCatalog(products, 'मुझे सब्ज़ी कटर चाहिए', { limit: 3 });
  assert.equal(veg[0]?.product.id, 'p-veg-cutter', 'Hindi vegetable-cutter query must find the vegetable cutter');
});

test('buildCatalogFallbackReply uses only real catalog cards, never invents data', () => {
  const card = buildAiProductCard(makeProduct(), 88);
  const reply = buildCatalogFallbackReply({ language: 'en', cards: [card], reason: 'quota' });
  assert.ok(reply.includes('Commercial Vegetable Cutting Machine 30 kg/hr'), 'must name the real product');
  assert.ok(reply.includes('₹48,500'), 'must use the real effective price');
  assert.ok(reply.includes('KK-VCM-30'), 'must include the real SKU');
  assert.ok(reply.includes('KitchKraft'), 'must include the real brand');

  const none = buildCatalogFallbackReply({ language: 'en', cards: [], reason: 'timeout' });
  assert.ok(/could not find/i.test(none));
  const hindi = buildCatalogFallbackReply({ language: 'hi', cards: [], reason: 'quota' });
  assert.ok(/कैटलॉग/.test(hindi) || /मिली/.test(hindi));
});

test('detectEnquiryDraft builds confirmation payloads for bulk / fabrication / quotation', () => {
  const product = makeProduct();
  const bulk = detectEnquiryDraft('I need bulk pricing for 20 vegetable cutting machines', product);
  assert.equal(bulk?.kind, 'bulk');
  assert.equal(bulk?.productId, 'p-veg-cutter');
  const fab = detectEnquiryDraft('Custom fabrication of a stainless steel counter required');
  assert.equal(fab?.kind, 'fabrication');
  const none = detectEnquiryDraft('Show me a dough kneader');
  assert.equal(none, null);
});
