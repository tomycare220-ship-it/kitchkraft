import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTax, convertNumberToWordsINR } from './tax.ts';
import { formatDocumentNumber, getCurrentFinancialYear, parseDocumentSequence } from './numbering.ts';
import { processPaymentVerification, isValidPaymentDate, isValidUTR } from './payment-rules.ts';

test('Tax calculation: intra-state 18% splits into 9% CGST and 9% SGST', () => {
  const items = [
    {
      id: 'item-1',
      name: 'Four Burner Cooking Range',
      quantity: 1,
      unitPrice: 40000,
      gstRate: 18,
    },
  ];

  const result = calculateTax(items, { isInterState: false, shippingCharge: 1000 });
  // Taxable: 40000 + 1000 = 41000
  // CGST: 41000 * 0.09 = 3690
  // SGST: 41000 * 0.09 = 3690
  // Total GST: 7380
  // Net payable: 48380
  assert.equal(result.taxableAmount, 41000);
  assert.equal(result.cgstAmount, 3690);
  assert.equal(result.sgstAmount, 3690);
  assert.equal(result.igstAmount, 0);
  assert.equal(result.totalGst, 7380);
  assert.equal(result.netPayable, 48380);
  assert.match(result.amountInWords, /Forty Eight Thousand Three Hundred Eighty/);
});

test('Tax calculation: inter-state 18% allocates to IGST', () => {
  const items = [
    {
      id: 'item-2',
      name: 'Commercial Two-Door Refrigerator',
      quantity: 1,
      unitPrice: 65000,
      gstRate: 18,
    },
  ];

  const result = calculateTax(items, { isInterState: true, shippingCharge: 0 });
  assert.equal(result.taxableAmount, 65000);
  assert.equal(result.cgstAmount, 0);
  assert.equal(result.sgstAmount, 0);
  assert.equal(result.igstAmount, 11700);
  assert.equal(result.totalGst, 11700);
  assert.equal(result.netPayable, 76700);
});

test('Number in words INR conversion handles lakhs and crores', () => {
  assert.equal(convertNumberToWordsINR(125400), 'Rupees One Lakh Twenty Five Thousand Four Hundred Only');
  assert.equal(convertNumberToWordsINR(5000), 'Rupees Five Thousand Only');
});

test('Document numbering formats sequential financial year strings', () => {
  const doc = formatDocumentNumber('KK/INV', 12, '2026-27', 4);
  assert.equal(doc, 'KK/INV/2026-27/0012');
  assert.equal(parseDocumentSequence(doc), 12);

  const fy = getCurrentFinancialYear(new Date('2026-07-15'));
  assert.equal(fy, '2026-27');
});

test('Payment verification rules: idempotent approval and short payment check', () => {
  const approved = processPaymentVerification({
    currentOrderStatus: 'Payment Submitted',
    currentPaymentStatus: 'Submitted',
    action: 'approve',
    adminId: 'adm-1',
    adminName: 'Operations Lead',
    orderTotal: 50000,
    submittedAmount: 50000,
  });

  assert.equal(approved.success, true);
  assert.equal(approved.newOrderStatus, 'Processing');
  assert.equal(approved.newPaymentStatus, 'Approved');

  // Double approval must be rejected idempotently
  const reApproved = processPaymentVerification({
    currentOrderStatus: 'Processing',
    currentPaymentStatus: 'Approved',
    action: 'approve',
    adminId: 'adm-1',
    adminName: 'Operations Lead',
    orderTotal: 50000,
    submittedAmount: 50000,
  });
  assert.equal(reApproved.success, false);

  // Short payment check
  const shortPayment = processPaymentVerification({
    currentOrderStatus: 'Payment Submitted',
    currentPaymentStatus: 'Submitted',
    action: 'approve',
    adminId: 'adm-1',
    adminName: 'Operations Lead',
    orderTotal: 50000,
    submittedAmount: 30000,
  });
  assert.equal(shortPayment.success, false);
});

test('UTR validation matches standard transaction reference patterns', () => {
  assert.equal(isValidUTR('AXIS1234567890'), true);
  assert.equal(isValidUTR('SBI49281729104'), true);
  assert.equal(isValidUTR('123'), false); // too short
  assert.equal(isValidUTR(''), false);
});

test('payment date validation rejects invalid calendar dates and future dates', () => {
  const now = new Date(2026, 11, 11);
  assert.equal(isValidPaymentDate('2026-12-11', now), true);
  assert.equal(isValidPaymentDate('2026-02-30', now), false);
  assert.equal(isValidPaymentDate('2026-12-12', now), false);
  assert.equal(isValidPaymentDate('', now), false);
});

test('About Us data: contains 6 official certificates, 6-step process, vision, mission, and approach', async () => {
  const { initialAboutData } = await import('../data/initialAboutData.ts');
  
  // Verify 6 certificates
  assert.equal(initialAboutData.certificates.items.length, 6);
  const certTitles = initialAboutData.certificates.items.map((c) => c.title);
  assert.ok(certTitles.some((t) => t.includes('ISO 9001:2015')));
  assert.ok(certTitles.some((t) => t.includes('Trademark Registry')));
  assert.ok(certTitles.some((t) => t.includes('MSME - Udyam')));
  assert.ok(certTitles.some((t) => t.includes('Government e-Marketplace')));
  assert.ok(certTitles.some((t) => t.includes('Startup India')));
  assert.ok(certTitles.some((t) => t.includes('Startup Bihar')));

  // Verify all certificates have valid image URLs
  initialAboutData.certificates.items.forEach((c) => {
    assert.ok(c.imageUrl.startsWith('https://'), `Certificate ${c.title} must have https URL`);
    assert.ok(c.enabled, `Certificate ${c.title} must be enabled by default`);
  });

  // Verify 6 work process steps
  assert.equal(initialAboutData.workProcess.steps.length, 6);
  assert.equal(initialAboutData.workProcess.steps[0].title, 'Consultation');
  assert.equal(initialAboutData.workProcess.steps[1].title, 'Design & Planning');
  assert.equal(initialAboutData.workProcess.steps[2].title, 'Fabrication');
  assert.equal(initialAboutData.workProcess.steps[3].title, 'Installation');
  assert.equal(initialAboutData.workProcess.steps[4].title, 'Training & Support');
  assert.equal(initialAboutData.workProcess.steps[5].title, 'Continuous Improvement');

  // Verify Vision & Mission
  assert.ok(initialAboutData.vision.content.length > 50);
  assert.ok(initialAboutData.mission.content.length > 50);
  assert.ok(initialAboutData.vision.imageUrl.startsWith('https://'));
  assert.ok(initialAboutData.mission.imageUrl.startsWith('https://'));

  // Verify Approach cards
  assert.equal(initialAboutData.approach.cards.length, 3);
  assert.equal(initialAboutData.approach.cards[0].title, 'Practical Kitchen Planning');
  assert.equal(initialAboutData.approach.cards[1].title, 'Quality-Focused Fabrication');
  assert.equal(initialAboutData.approach.cards[2].title, 'Customer Support');

  // Verify Reviews
  assert.ok(initialAboutData.reviews.items.length >= 1);
  initialAboutData.reviews.items.forEach((r) => {
    assert.ok(r.rating >= 1 && r.rating <= 5);
    assert.ok(r.customerName.length > 0);
  });
});

test('Industrial Machinery catalog: exactly 29 unique machines, 4 subcategories, no duplicates', async () => {
  const { initialMachineryProducts } = await import('../data/initialMachineryData.ts');

  // Verify exactly 29 machines
  assert.equal(initialMachineryProducts.length, 29, 'Catalog must contain exactly 29 unique machines');

  // Verify unique IDs and SKUs
  const ids = new Set(initialMachineryProducts.map((p) => p.id));
  assert.equal(ids.size, 29, 'Every machine must have a unique ID');

  const skus = new Set(initialMachineryProducts.map((p) => p.sku));
  assert.equal(skus.size, 29, 'Every machine must have a unique SKU');

  // Verify category ID is industrial-machinery
  initialMachineryProducts.forEach((p) => {
    assert.equal(p.categoryId, 'industrial-machinery');
    assert.ok(p.name && p.name.trim().length > 3, `Machine ${p.id} must have a descriptive name`);
    assert.ok(p.specifications && Object.keys(p.specifications).length > 0, `Machine ${p.name} must have specifications`);
    assert.ok(p.price > 0 || p.purchaseMode === 'price_on_request' || p.purchaseMode === 'request_quote', `Machine ${p.name} must have a positive price or quote mode`);
    assert.ok(p.images && p.images.length > 0 && p.images[0].startsWith('https://'), `Machine ${p.name} must have a valid image URL`);
  });

  // Verify counts in each of the 4 subcategories
  const foodMachines = initialMachineryProducts.filter((p) => p.subcategory === 'Food Processing & Agricultural');
  const packagingMachines = initialMachineryProducts.filter((p) => p.subcategory === 'Packaging & Paper');
  const textileMachines = initialMachineryProducts.filter((p) => p.subcategory === 'Textile, Garment & Personal Care');
  const constructionMachines = initialMachineryProducts.filter((p) => p.subcategory === 'Construction Machinery');

  assert.equal(foodMachines.length, 19, 'Food Processing & Agricultural must have 19 machines');
  assert.equal(packagingMachines.length, 4, 'Packaging & Paper must have 4 machines');
  assert.equal(textileMachines.length, 4, 'Textile, Garment & Personal Care must have 4 machines');
  assert.equal(constructionMachines.length, 2, 'Construction Machinery must have 2 machines');
  assert.equal(foodMachines.length + packagingMachines.length + textileMachines.length + constructionMachines.length, 29);
});

test('Ice Cream Plant Machinery catalog: all machines seeded with valid specifications, classifications, and unique SKUs', async () => {
  const {
    initialIceCreamProducts,
    initialProcessStages,
    initialComparisonData,
  } = await import('../data/initialIceCreamData.ts');

  // Verify total count
  assert.ok(
    initialIceCreamProducts.length >= 45,
    `Must contain full suite of ice cream equipment, found ${initialIceCreamProducts.length}`
  );

  // Verify uniqueness of IDs and SKUs
  const ids = new Set(initialIceCreamProducts.map((p) => p.id));
  assert.equal(ids.size, initialIceCreamProducts.length, 'All ice cream machine IDs must be unique');

  const skus = new Set(initialIceCreamProducts.map((p) => p.sku));
  assert.equal(skus.size, initialIceCreamProducts.length, 'All ice cream machine SKUs must be unique');

  // Verify categoryId is ice-cream-machine
  initialIceCreamProducts.forEach((p) => {
    assert.equal(p.categoryId, 'ice-cream-machine');
    assert.ok(p.name && p.name.trim().length > 3, `Machine ${p.id} must have a name`);
    assert.ok(p.description && p.description.length > 10, `Machine ${p.name} must have description`);
    assert.ok(p.images && p.images.length > 0, `Machine ${p.name} must have at least one image`);
    assert.ok(p.images[0].startsWith('https://'), `Machine ${p.name} image URL must be HTTPS`);
    assert.ok(
      ['small', 'medium', 'vending', 'both'].includes(p.plantType || ''),
      `Machine ${p.name} must have a valid plantType`
    );
    assert.ok(
      ['essential', 'optional', 'utility'].includes(p.classification || ''),
      `Machine ${p.name} must have a valid classification`
    );
  });

  // Verify dedicated vending section equipment contains the exact 11 reference images
  const vendingProds = initialIceCreamProducts.filter((p) => p.plantType === 'vending');
  assert.ok(vendingProds.length >= 7, 'Must have at least 7 vending/mobile models');

  // Collect all images in vending equipment
  const vendingImages = vendingProds.flatMap((p) => p.images || []);
  assert.equal(
    vendingImages.length,
    11,
    `Vending section must contain exactly the 11 user-provided reference images, found ${vendingImages.length}`
  );

  // Check that all 11 images come from the Google reference host
  vendingImages.forEach((img) => {
    assert.ok(
      img.startsWith('https://lh7-us.googleusercontent.com/sitesv-images-rt/'),
      `Vending image must match user provided Google reference: ${img.slice(0, 70)}...`
    );
  });

  // Verify Continuous Freezer has configurable capacities
  const contFreezer = initialIceCreamProducts.find((p) => p.id === 'prod-ic-cont-freezer-med');
  assert.ok(contFreezer, 'Continuous Freezer model must exist');
  assert.ok(
    contFreezer.supportedCapacities && contFreezer.supportedCapacities.length === 4,
    'Continuous freezer must have 4 capacity tiers'
  );
  assert.deepEqual(contFreezer.supportedCapacities, ['100 LPH', '300 LPH', '500 LPH', '1000 LPH']);

  // Verify 13 Process Flow Stages
  assert.equal(initialProcessStages.length, 13, 'Process flow must contain exactly 13 stages');
  assert.equal(initialProcessStages[0].stageNumber, 1);
  assert.equal(initialProcessStages[12].stageNumber, 13);
  assert.equal(initialProcessStages[0].title, 'Raw Material Receiving & Weighing');
  assert.equal(initialProcessStages[12].title, 'Cold-Chain Dispatch & Vending');
  initialProcessStages.forEach((stage) => {
    assert.ok(stage.title && stage.title.length > 3, `Stage ${stage.stageNumber} must have title`);
    assert.ok(stage.description && stage.description.length > 10, `Stage ${stage.title} must have description`);
  });

  // Verify Comparison Table
  assert.equal(initialComparisonData.rows.length, 8, 'Comparison table must have 8 feature rows');
  assert.ok(initialComparisonData.note && initialComparisonData.note.length > 20, 'Comparison table must have note');
});

test('Ice Cream image resolver maps categories accurately and preserves custom admin URLs', async () => {
  const { resolveIceCreamImage, ICE_CREAM_EQUIPMENT_IMAGES } = await import('./iceCreamImages.ts');

  assert.equal(
    resolveIceCreamImage({
      name: 'Glycol Ice Cream Freezer',
      plantType: 'vending',
      plantSection: 'vending',
      images: ['https://lh7-us.googleusercontent.com/sitesv-images-rt/expired-token'],
    }),
    ICE_CREAM_EQUIPMENT_IMAGES.glycolChurner
  );

  assert.equal(
    resolveIceCreamImage({
      name: 'Ice Cream E-Kart with Freezer',
      plantType: 'vending',
      plantSection: 'vending',
      images: ['https://lh7-us.googleusercontent.com/sitesv-images-rt/expired-token'],
    }),
    ICE_CREAM_EQUIPMENT_IMAGES.vendingEkart
  );

  assert.equal(
    resolveIceCreamImage({
      name: 'Continuous Ice Cream Freezer',
      plantType: 'medium',
      plantSection: 'freezing',
      images: ['https://images.unsplash.com/photo-1581092334651-ddf26d9a09d0?auto=format&fit=crop&w=900&q=80'],
    }),
    ICE_CREAM_EQUIPMENT_IMAGES.continuousFreezer
  );

  assert.equal(
    resolveIceCreamImage({
      name: 'Custom Uploaded Pasteurizer',
      plantType: 'small',
      plantSection: 'mix_prep',
      images: ['https://cdn.kitchkraft.in/machines/custom-pasteurizer.jpg'],
    }),
    'https://cdn.kitchkraft.in/machines/custom-pasteurizer.jpg'
  );
});

test('Wishlist & Compare: email/phone normalization and compare limit clamping', async () => {
  const { normalizeEmail, normalizePhone, clampCompareLimit } = await import('./wishlistCompare.ts');

  assert.equal(normalizeEmail('  Vikram.Rajput@RoyalSpice.IN  '), 'vikram.rajput@royalspice.in');
  assert.equal(normalizePhone('+91 98790-54321'), '9879054321');
  assert.equal(normalizePhone('9879054321'), '9879054321');
  assert.equal(normalizePhone('919879054321'), '9879054321');

  assert.equal(clampCompareLimit(4), 4);
  assert.equal(clampCompareLimit(1), 2);
  assert.equal(clampCompareLimit(10), 6);
  assert.equal(clampCompareLimit(Number.NaN), 4);
});

test('Wishlist & Compare: strict customer isolation and exclusion of archived/unpublished products', async () => {
  const { resolveActiveWishlistProducts } = await import('./wishlistCompare.ts');

  const baseProduct = {
    categoryId: 'cooking-range',
    categoryName: 'Commercial Cooking Range',
    description: 'Heavy duty SS 304 range',
    price: 45000,
    gstRate: 18,
    stockQuantity: 5,
    images: ['https://example.com/p.jpg'],
    specifications: {},
    visibility: 'Published' as const,
  };

  const products = [
    { ...baseProduct, id: 'p1', name: 'Range A', sku: 'KK-1', archived: false },
    { ...baseProduct, id: 'p2', name: 'Range B', sku: 'KK-2', archived: true },
    { ...baseProduct, id: 'p3', name: 'Range C', sku: 'KK-3', visibility: 'Unpublished' as const },
    { ...baseProduct, id: 'p4', name: 'Range D', sku: 'KK-4', archived: false },
  ];

  const entries = [
    { id: 'w1', customerId: 'cust-A', productId: 'p1', addedAt: '2026-06-01T10:00:00Z' },
    { id: 'w2', customerId: 'cust-A', productId: 'p1', addedAt: '2026-06-02T10:00:00Z' },
    { id: 'w3', customerId: 'cust-A', productId: 'p2', addedAt: '2026-06-02T11:00:00Z' },
    { id: 'w4', customerId: 'cust-A', productId: 'p3', addedAt: '2026-06-02T12:00:00Z' },
    { id: 'w5', customerId: 'cust-A', productId: 'p-missing', addedAt: '2026-06-02T13:00:00Z' },
    { id: 'w6', customerId: 'cust-B', productId: 'p4', addedAt: '2026-06-02T14:00:00Z' },
  ];

  const resolvedA = resolveActiveWishlistProducts(entries, 'cust-A', products as any);
  assert.equal(resolvedA.length, 1);
  assert.equal(resolvedA[0].product.id, 'p1');

  const resolvedB = resolveActiveWishlistProducts(entries, 'cust-B', products as any);
  assert.equal(resolvedB.length, 1);
  assert.equal(resolvedB[0].product.id, 'p4');

  const resolvedC = resolveActiveWishlistProducts(entries, 'cust-C', products as any);
  assert.equal(resolvedC.length, 0);
});

test('Wishlist & Compare: compare list enforces max limit, deduplicates, and cleans archived slots', async () => {
  const { addProductToCompareList, resolveActiveCompareProducts } = await import('./wishlistCompare.ts');

  const makeProd = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    name: `Machine ${id}`,
    sku: `SKU-${id}`,
    categoryId: 'industrial-machinery',
    categoryName: 'Industrial Machinery',
    description: 'Industrial unit',
    price: 90000,
    gstRate: 18,
    stockQuantity: 3,
    images: ['https://example.com/m.jpg'],
    specifications: {},
    visibility: 'Published',
    ...extra,
  });

  const products = [
    makeProd('m1'),
    makeProd('m2'),
    makeProd('m3'),
    makeProd('m4'),
    makeProd('m5'),
    makeProd('m-arch', { archived: true }),
  ] as any[];

  const dupRes = addProductToCompareList(['m1', 'm2'], 'm1', products, 4);
  assert.equal(dupRes.success, true);
  assert.equal(dupRes.reason, 'already_added');
  assert.deepEqual(dupRes.productIds, ['m1', 'm2']);

  const invRes = addProductToCompareList(['m1'], 'm-arch', products, 4);
  assert.equal(invRes.success, false);
  assert.equal(invRes.reason, 'invalid_product');

  const cleanRes = addProductToCompareList(['m1', 'm-arch'], 'm2', products, 2);
  assert.equal(cleanRes.success, true);
  assert.deepEqual(cleanRes.productIds, ['m1', 'm2']);

  const limitRes = addProductToCompareList(['m1', 'm2'], 'm3', products, 2);
  assert.equal(limitRes.success, false);
  assert.equal(limitRes.reason, 'limit_reached');
  assert.equal(limitRes.maxLimit, 2);

  const resolved = resolveActiveCompareProducts(
    {
      id: 'cmp-1',
      customerId: 'cust-A',
      productIds: ['m1', 'm-arch', 'm2', 'm3'],
      addedAt: '2026-06-01T00:00:00Z',
      updatedAt: '2026-06-01T00:00:00Z',
    },
    products,
    2
  );
  assert.deepEqual(
    resolved.map((p) => p.id),
    ['m1', 'm2']
  );
});

test('Wishlist & Compare: strict comparison rows include ONLY admin-entered specs and never invent missing values', async () => {
  const { buildStrictComparisonRows } = await import('./wishlistCompare.ts');

  const p1 = {
    id: 'p1',
    name: 'Pulverizer 5HP',
    sku: 'KK-PULV-5',
    categoryId: 'industrial-machinery',
    categoryName: 'Industrial Machinery',
    description: 'Heavy duty stainless steel pulverizer.',
    price: 85000,
    gstRate: 18,
    stockQuantity: 4,
    images: [],
    motorPower: '5 HP Three Phase',
    specifications: {
      'Chamber Material': 'SS 304 Food Grade',
      'Empty Spec': '   ',
    },
  } as any;

  const p2 = {
    id: 'p2',
    name: 'Pulverizer 10HP',
    sku: 'KK-PULV-10',
    categoryId: 'industrial-machinery',
    categoryName: 'Industrial Machinery',
    description: 'High output industrial pulverizer.',
    price: 135000,
    gstRate: 18,
    stockQuantity: 0,
    images: [],
    capacity: '120 kg/hr',
    specifications: {
      'Chamber Material': 'SS 304 Heavy Gauge',
      'RPM': '2880 RPM',
    },
  } as any;

  const rows = buildStrictComparisonRows([p1, p2]);
  const keys = rows.map((r) => r.key);

  assert.ok(keys.includes('motorPower'));
  assert.ok(keys.includes('capacity'));
  assert.ok(rows.some((r) => r.label === 'Chamber Material'));
  assert.ok(rows.some((r) => r.label === 'RPM'));

  assert.equal(keys.includes('weight'), false);
  assert.equal(keys.includes('sheetThickness'), false);
  assert.equal(keys.includes('shipping'), false);
  assert.equal(rows.some((r) => r.label === 'Empty Spec'), false);

  const rpmRow = rows.find((r) => r.label === 'RPM');
  assert.deepEqual(rpmRow?.values, [null, '2880 RPM']);

  const motorRow = rows.find((r) => r.key === 'motorPower');
  assert.deepEqual(motorRow?.values, ['5 HP Three Phase', null]);
});

test('Wishlist & Compare: admin analytics accurately computes popularity and deduplicates counts', async () => {
  const { computeWishlistCompareAnalytics } = await import('./wishlistCompare.ts');

  const products = [
    {
      id: 'p1',
      name: 'Four Burner Range',
      sku: 'KK-R4',
      categoryId: 'cooking-range',
      categoryName: 'Cooking Range',
      description: '',
      price: 42000,
      gstRate: 18,
      stockQuantity: 5,
      images: [],
      specifications: {},
      visibility: 'Published',
    },
    {
      id: 'p2',
      name: 'Two Door Freezer',
      sku: 'KK-FR2',
      categoryId: 'refrigeration',
      categoryName: 'Refrigeration',
      description: '',
      price: 68000,
      gstRate: 18,
      stockQuantity: 2,
      images: [],
      specifications: {},
      visibility: 'Published',
    },
  ] as any[];

  const customers = [
    { id: 'c1', name: 'Vikram', email: 'v@a.in', phone: '9876543210', companyName: 'Royal', createdAt: '' },
    { id: 'c2', name: 'Priya', email: 'p@b.in', phone: '9876543211', companyName: 'Fresh', createdAt: '' },
  ] as any[];

  const wishlists = [
    { id: 'w1', customerId: 'c1', productId: 'p1', addedAt: '2026-06-01T10:00:00Z' },
    { id: 'w2', customerId: 'c1', productId: 'p1', addedAt: '2026-06-01T11:00:00Z' },
    { id: 'w3', customerId: 'c2', productId: 'p1', addedAt: '2026-06-02T10:00:00Z' },
    { id: 'w4', customerId: 'c2', productId: 'p2', addedAt: '2026-06-02T12:00:00Z' },
  ];

  const comparisons = [
    {
      id: 'cmp-c1',
      customerId: 'c1',
      productIds: ['p1', 'p2'],
      addedAt: '2026-06-03T08:00:00Z',
      updatedAt: '2026-06-03T08:00:00Z',
    },
  ];

  const report = computeWishlistCompareAnalytics(wishlists, comparisons, products, customers, {
    maxCompareItems: 4,
    allowCrossCategory: true,
    updatedAt: '2026-06-01T00:00:00Z',
    updatedBy: 'Admin',
  });

  assert.equal(report.summary.totalWishlistAdditions, 3);
  assert.equal(report.summary.uniqueWishlistedProducts, 2);
  assert.equal(report.summary.activeWishlistCustomers, 2);
  assert.equal(report.summary.totalCompareEntries, 2);
  assert.equal(report.summary.activeCompareCustomers, 1);

  assert.equal(report.popularityReport[0].productId, 'p1');
  assert.equal(report.popularityReport[0].wishlistCount, 2);
  assert.equal(report.popularityReport[0].compareCount, 1);
  assert.equal(report.popularityReport[0].totalInterestScore, 3);

  assert.equal(report.customerActivities.length, 2);
});

test('Company Profile: official logo, exact 3 separate addresses, and clickable contact links', async () => {
  const {
    OFFICIAL_LOGO_URL,
    OFFICIAL_COMPANY_PROFILE,
    toTelHref,
    toMailtoHref,
    resolveLogoUrl,
    getCompanyOffices,
  } = await import('./companyProfile.ts');
  const { initialSettings } = await import('../data/initialData.ts');

  assert.equal(
    OFFICIAL_LOGO_URL,
    '/assets/aistudio/IMG-20220827-WA0004-removebg-preview_9e30a3a8.png'
  );
  assert.equal(initialSettings.logoUrl, OFFICIAL_LOGO_URL);
  assert.equal(resolveLogoUrl(''), OFFICIAL_LOGO_URL);
  assert.equal(resolveLogoUrl('  '), OFFICIAL_LOGO_URL);
  assert.equal(resolveLogoUrl('/custom/logo.png'), '/custom/logo.png');

  assert.equal(
    OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress,
    'KitchKraft Industries Pvt. Ltd.\nHarprasad, Jandaha, Vaishali, Bihar – 844505, India.'
  );
  assert.equal(
    OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress,
    'Sadhna Sadan, Anishabad, Patna, Bihar, India.'
  );
  assert.equal(
    OFFICIAL_COMPANY_PROFILE.branchOfficeAddress,
    'IKE, 215, Smarak Park / Ground Floor, Khasra No. 215-216/12, Lal Dora, Main Rohtak Road (Near Metro Pillar No. 534), Mundka, New Delhi – 110041, India.'
  );

  assert.equal(
    initialSettings.manufacturingUnitAddress,
    OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress
  );
  assert.equal(
    initialSettings.corporateOfficeAddress,
    OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress
  );
  assert.equal(
    initialSettings.branchOfficeAddress,
    OFFICIAL_COMPANY_PROFILE.branchOfficeAddress
  );

  assert.equal(initialSettings.phone, '+91 9431892187');
  assert.equal(initialSettings.altPhone, '+91 9431892177');
  assert.equal(initialSettings.email, 'officekitchkraft@gmail.com');

  assert.equal(toTelHref(initialSettings.phone), 'tel:+919431892187');
  assert.equal(toTelHref(initialSettings.altPhone), 'tel:+919431892177');
  assert.equal(toMailtoHref(initialSettings.email), 'mailto:officekitchkraft@gmail.com');

  const offices = getCompanyOffices(initialSettings);
  assert.equal(offices.length, 3);
  assert.deepEqual(
    offices.map((o) => o.heading),
    ['Manufacturing Unit', 'Corporate Office', 'Branch Office']
  );
  assert.equal(offices[0].address, OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress);
  assert.equal(offices[1].address, OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress);
  assert.equal(offices[2].address, OFFICIAL_COMPANY_PROFILE.branchOfficeAddress);
});

test('Company Profile: migrateLegacyCompanySettings upgrades legacy Ahmedabad data while preserving future admin edits', async () => {
  const { migrateLegacyCompanySettings, OFFICIAL_LOGO_URL } = await import('./companyProfile.ts');
  const { initialSettings } = await import('../data/initialData.ts');

  const legacyPersisted: any = {
    companyName: 'KitchKraft Industries Pvt. Ltd.',
    phone: '+91 98250 12345',
    altPhone: '+91 79 4000 8899',
    email: 'kitchkraftindustries@gmail.com',
    factoryAddress: 'Plot No. 402, Phase-IV, Vatva GIDC, Ahmedabad, Gujarat - 382445',
    address: 'Plot No. 402, Phase-IV, Vatva GIDC, Ahmedabad',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '382445',
    branch: 'Vatva Industrial Area, Ahmedabad',
    gstin: '24AABCK4829E1Z7',
    defaultTerms: ['Subject to Ahmedabad Jurisdiction only.'],
  };

  const migrated = migrateLegacyCompanySettings(legacyPersisted, initialSettings);
  assert.equal(migrated.logoUrl, OFFICIAL_LOGO_URL);
  assert.equal(migrated.phone, '+91 9431892187');
  assert.equal(migrated.altPhone, '+91 9431892177');
  assert.equal(migrated.email, 'officekitchkraft@gmail.com');
  assert.equal(migrated.manufacturingUnitAddress, initialSettings.manufacturingUnitAddress);
  assert.equal(migrated.corporateOfficeAddress, initialSettings.corporateOfficeAddress);
  assert.equal(migrated.branchOfficeAddress, initialSettings.branchOfficeAddress);
  assert.equal(migrated.state, 'Bihar');
  assert.equal(migrated.pincode, '844505');
  assert.equal(migrated.gstin, '10AAJCK7521N1ZF');
  assert.ok(!migrated.defaultTerms.some((t) => t.toLowerCase().includes('ahmedabad')));

  const customAdminSettings = {
    ...migrated,
    phone: '+91 9431899999',
    corporateOfficeAddress: 'Custom New Patna Tower, Bihar, India.',
    logoUrl: 'data:image/png;base64,abc123',
  };
  const preserved = migrateLegacyCompanySettings(customAdminSettings, initialSettings);
  assert.equal(preserved.phone, '+91 9431899999');
  assert.equal(preserved.corporateOfficeAddress, 'Custom New Patna Tower, Bihar, India.');
  assert.equal(preserved.logoUrl, 'data:image/png;base64,abc123');
});

test('Custom Fabrication catalog: exact 12 machines, strict category isolation, zero invented prices/specs, unique images', async () => {
  const { initialCustomFabricationProducts } = await import('../data/initialCustomFabricationData.ts');
  const {
    CUSTOM_FABRICATION_CATEGORY_ID,
    REQUIRED_CUSTOM_FABRICATION_NAMES,
    isPriceOnRequest,
    formatMachinePrice,
    getVisibleCustomFabricationProducts,
    getEnteredSpecifications,
  } = await import('./customFabrication.ts');
  const { initialCategories } = await import('../data/initialData.ts');

  assert.equal(initialCustomFabricationProducts.length, 12, 'Must seed exactly 12 Custom Fabrication machines');

  const names = initialCustomFabricationProducts.map((p) => p.name);
  assert.deepEqual(names, [...REQUIRED_CUSTOM_FABRICATION_NAMES]);
  assert.ok(names.includes('Pulverizer'), 'Exact spelling "Pulverizer" required');
  assert.ok(names.includes('Noodles Making Machine'), 'Exact spelling "Noodles Making Machine" required');

  const ids = new Set(initialCustomFabricationProducts.map((p) => p.id));
  const skus = new Set(initialCustomFabricationProducts.map((p) => p.sku));
  const images = new Set(initialCustomFabricationProducts.map((p) => p.images[0]));
  assert.equal(ids.size, 12, 'All 12 machines must have unique IDs');
  assert.equal(skus.size, 12, 'All 12 machines must have unique SKUs');
  assert.equal(images.size, 12, 'All 12 machines must have 12 distinct product images');

  initialCustomFabricationProducts.forEach((p, idx) => {
    assert.equal(p.categoryId, 'industrial-machinery');
    assert.equal(p.categoryName, 'Industrial Machinery');
    assert.equal(p.sortOrder, idx + 1);
    assert.equal(p.price, 0, `${p.name} must not invent a price`);
    assert.equal(isPriceOnRequest(p), true, `${p.name} must default to Price on Request`);
    assert.equal(formatMachinePrice(p), 'Price on Request');
    assert.equal(getEnteredSpecifications(p).length, 0, `${p.name} must not invent technical specifications`);
    assert.ok(p.images[0].startsWith('/src/assets/images/cf_'), `${p.name} must use its unique generated studio photo`);
  });

  // Ensure Custom Fabrication category is removed and all 17 categories remain intact with Industrial Machinery
  assert.equal(initialCategories.length, 17);
  assert.equal(initialCategories.some((c) => c.id === 'custom-fabrication'), false);
  assert.ok(initialCategories.some((c) => c.id === 'industrial-machinery'));

  // Visibility filter returns legacy custom-fabrication products when explicitly tagged as custom-fabrication
  const legacyTagged = initialCustomFabricationProducts.map((p) => ({
    ...p,
    categoryId: CUSTOM_FABRICATION_CATEGORY_ID,
    visibility: p.id === 'cf-kart' ? ('Unpublished' as const) : p.visibility,
  }));
  const visible = getVisibleCustomFabricationProducts(legacyTagged);
  assert.equal(visible.length, 11);
  assert.equal(visible[0].name, 'Cattle Feed Machine');
});

test('Custom Fabrication logic: reordering, price formatting, and enquiry filtering', async () => {
  const { initialCustomFabricationProducts } = await import('../data/initialCustomFabricationData.ts');
  const {
    CUSTOM_FABRICATION_CATEGORY_ID,
    formatMachinePrice,
    isPriceOnRequest,
    reorderCustomFabricationProducts,
    filterCustomFabricationEnquiries,
  } = await import('./customFabrication.ts');

  const priced = { ...initialCustomFabricationProducts[0], price: 75000, isQuotationOnly: false, purchaseMode: 'add_to_cart' as const };
  assert.equal(isPriceOnRequest(priced), false);
  assert.equal(formatMachinePrice(priced), '₹75,000');

  const discounted = { ...priced, discountPrice: 68500 };
  assert.equal(formatMachinePrice(discounted), '₹68,500');

  const legacyList = initialCustomFabricationProducts.map((p) => ({
    ...p,
    categoryId: CUSTOM_FABRICATION_CATEGORY_ID,
  }));
  const reordered = reorderCustomFabricationProducts(
    legacyList,
    'cf-cattle-feed-machine',
    'up'
  );
  assert.equal(reordered[0].id, 'cf-cattle-feed-machine');
  assert.equal(reordered[0].sortOrder, 1);
  assert.equal(reordered[1].id, 'cf-kart');
  assert.equal(reordered[1].sortOrder, 2);

  const leads: any[] = [
    {
      id: 'l1',
      title: 'Custom Fabrication Enquiry: Pulverizer',
      source: 'Custom Fabrication Enquiry',
      productId: 'cf-pulverizer',
      productName: 'Pulverizer',
      requirements: 'Need 50 kg/hr spice pulverizer',
    },
    {
      id: 'l2',
      title: 'Hotel Kitchen Exhaust Hood',
      source: 'Website Inquiry',
      requirements: 'Need 4 burner range and exhaust duct',
    },
    {
      id: 'l3',
      title: 'Inquiry: Dairy Plant Setup',
      source: 'Website Inquiry',
      requirements: 'Looking for 1000 LPD dairy unit',
    },
  ];
  const filtered = filterCustomFabricationEnquiries(leads, initialCustomFabricationProducts);
  assert.deepEqual(
    filtered.map((l) => l.id),
    ['l1', 'l3']
  );
});



