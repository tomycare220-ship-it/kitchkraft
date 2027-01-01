import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS,
  PRODUCT_REVIEW_MAX_IMAGES,
  PRODUCT_REVIEW_TEXT_MAX,
  PRODUCT_REVIEW_TEXT_MIN,
  PRODUCT_REVIEW_TITLE_MAX,
  buildPublicReviewerDisplayName,
  computeProductReviewSummary,
  filterPublicBrands,
  filterPublicProductReviews,
  hasActiveTrustedBrandName,
  isValidReviewRating,
  placeTrustedBrandAtOrder,
  sanitizeBrandLogoUrl,
  sanitizeReviewImageUrl,
  sanitizeSvgMarkup,
  sanitizeTrustedBrandsDisplaySettings,
  sortTrustedBrands,
  validateBrandLogoFile,
  validateBrandInput,
  validateProductReviewInput,
} from './brandsAndReviews.ts';
import type { ProductReview, TrustedBrand } from '../types/index.ts';

const brand = (over: Partial<TrustedBrand> = {}): TrustedBrand => ({
  id: 'b1',
  name: 'Brand One',
  logoUrl: '/api/uploads/website/logo-1.png',
  status: 'Published',
  displayOrder: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

const review = (over: Partial<ProductReview> = {}): ProductReview =>
  ({
    id: 'r1',
    productId: 'p1',
    productName: 'Product One',
    customerId: 'c1',
    customerName: 'Neha Gupta',
    customerEmail: 'neha@example.com',
    displayName: 'Neha G.',
    rating: 5,
    title: 'Great',
    reviewText: 'Excellent commercial kitchen equipment, works great.',
    images: [],
    status: 'Published',
    verifiedPurchase: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }) as ProductReview;

test('trusted brands default display settings are complete', () => {
  assert.equal(DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS.sectionHeading, 'Trusted by Leading Brands');
  assert.ok(DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS.autoplayIntervalMs >= 1500);
});

test('sanitizeTrustedBrandsDisplaySettings clamps interval and falls back on empty strings', () => {
  const s = sanitizeTrustedBrandsDisplaySettings({
    sectionHeading: '   ',
    sectionSubtitle: 'Our Partners',
    autoplayEnabled: false,
    autoplayIntervalMs: 999999,
  });
  assert.equal(s.sectionHeading, DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS.sectionHeading);
  assert.equal(s.sectionSubtitle, 'Our Partners');
  assert.equal(s.autoplayEnabled, false);
  assert.equal(s.autoplayIntervalMs, 15000);
});

test('sanitizeSvgMarkup strips scripts, handlers and external references', () => {
  const dirty =
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script>' +
    '<foreignObject><body>x</body></foreignObject>' +
    '<a href="javascript:alert(1)"><rect width="1" height="1"/></a>' +
    '<image href="https://evil.example/x.png"/></svg>';
  const clean = sanitizeSvgMarkup(dirty);
  assert.ok(!/<script/i.test(clean));
  assert.ok(!/onload/i.test(clean));
  assert.ok(!/foreignObject/i.test(clean));
  assert.ok(!/javascript:/i.test(clean));
  // Only the xmlns namespace URL may remain; no embedded external refs.
  const withoutXmlns = clean.replace(/xmlns(:\w+)?\s*=\s*"[^"]*"/gi, '');
  assert.ok(!/https?:\/\//i.test(withoutXmlns));
  assert.ok(/<svg/i.test(clean));
});

test('sanitizeSvgMarkup keeps XML declarations but rejects external entity declarations', () => {
  assert.ok(/<svg/i.test(sanitizeSvgMarkup('<?xml version="1.0"?><svg viewBox="0 0 10 10"></svg>')));
  assert.equal(sanitizeSvgMarkup('<!DOCTYPE svg [<!ENTITY x SYSTEM "https://evil.example/x">]><svg>&x;</svg>'), '');
});

test('sanitizeSvgMarkup rejects non-svg input', () => {
  assert.equal(sanitizeSvgMarkup('hello world'), '');
  assert.equal(sanitizeSvgMarkup(''), '');
  assert.equal(sanitizeSvgMarkup('<svg><script>run()</svg>'), '');
});

test('sanitizeSvgMarkup removes CSS imports, unsafe URL references, and active content', () => {
  const clean = sanitizeSvgMarkup(
    '<svg xmlns="http://www.w3.org/2000/svg" style="fill:red; background:url(https://evil.example/x)">' +
      '<style>@import url(https://evil.example/x);</style>' +
      '<rect style="fill:url(#safe);color:red" onclick="run()" />' +
      '<image href="data:image/svg+xml,<svg onload=\'run()\'/>" />' +
      '</svg>'
  );
  assert.ok(!/@import|https:\/\/evil\.example|data:image|onclick|onload/i.test(clean));
  assert.ok(/fill:url\(#safe\)/i.test(clean));
  assert.ok(!/<style/i.test(clean));
});

test('brand logo uploads validate formats, signatures, size and sanitize SVG', () => {
  const gif = validateBrandLogoFile('logo.gif', new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]));
  assert.equal(gif.extension, '.gif');
  assert.throws(() => validateBrandLogoFile('logo.gif', new Uint8Array([1, 2, 3])));
  assert.throws(() => validateBrandLogoFile('logo.png', new Uint8Array([1, 2, 3])));
  assert.throws(() => validateBrandLogoFile('logo.exe', new Uint8Array([1])));
  assert.throws(() => validateBrandLogoFile('large.gif', new Uint8Array(3 * 1024 * 1024 + 1)));

  const svg = new TextEncoder().encode('<svg onload="run()"><script>run()</script><rect /></svg>');
  const sanitized = validateBrandLogoFile('logo.svg', svg);
  assert.equal(sanitized.extension, '.svg');
  assert.ok(!/onload|<script/i.test(new TextDecoder().decode(sanitized.data)));
});

test('sanitizeBrandLogoUrl only accepts safe url shapes', () => {
  assert.equal(sanitizeBrandLogoUrl('/api/uploads/website/a.png'), '/api/uploads/website/a.png');
  assert.equal(sanitizeBrandLogoUrl('/assets/brands/a.svg'), '/assets/brands/a.svg');
  assert.equal(sanitizeBrandLogoUrl('https://cdn.example/a.png'), 'https://cdn.example/a.png');
  assert.equal(sanitizeBrandLogoUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeBrandLogoUrl(''), undefined);
});

test('validateBrandInput requires a name and a valid logo', () => {
  assert.equal(validateBrandInput({ name: 'A', logoUrl: '' }).valid, false);
  assert.equal(validateBrandInput({ name: 'AB', logoUrl: 'data:image/png;base64,xxx' }).valid, false);
  assert.equal(validateBrandInput({ name: 'AB', logoUrl: '/api/uploads/website/x.png' }).valid, true);
  assert.equal(validateBrandInput({ name: 'AB', logoUrl: '/api/uploads/website/x.png', displayOrder: 0 }).valid, false);
  assert.equal(validateBrandInput({ name: 'AB', logoUrl: '/api/uploads/website/x.png', displayOrder: 2 }).valid, true);
});

test('filterPublicBrands returns only published, non-archived brands sorted by display order', () => {
  const items: TrustedBrand[] = [
    brand({ id: 'b2', displayOrder: 3 }),
    brand({ id: 'b1', displayOrder: 1 }),
    brand({ id: 'b3', displayOrder: 2, status: 'Draft' }),
    brand({ id: 'b4', displayOrder: 0, archived: true }),
    brand({ id: 'b5', displayOrder: 4, logoUrl: '' }),
  ];
  const result = filterPublicBrands(items);
  assert.deepEqual(result.map((b) => b.id), ['b1', 'b2']);
});

test('sortTrustedBrands falls back to updatedAt descending when order ties', () => {
  const sorted = sortTrustedBrands([
    brand({ id: 'old', displayOrder: 1, updatedAt: '2025-01-01T00:00:00.000Z' }),
    brand({ id: 'new', displayOrder: 1, updatedAt: '2026-06-01T00:00:00.000Z' }),
  ]);
  assert.deepEqual(sorted.map((b) => b.id), ['new', 'old']);
});

test('trusted brand names are unique and display-order changes keep positions contiguous', () => {
  const brands = [
    brand({ id: 'one', name: 'Acme', displayOrder: 1 }),
    brand({ id: 'two', name: 'Other', displayOrder: 2 }),
    brand({ id: 'archived', name: 'Old', archived: true, displayOrder: 3 }),
  ];
  assert.equal(hasActiveTrustedBrandName(brands, ' acme '), true);
  assert.equal(hasActiveTrustedBrandName(brands, 'Acme', 'one'), false);
  assert.equal(hasActiveTrustedBrandName(brands, 'Old'), false);

  const moved = placeTrustedBrandAtOrder(brands, { ...brands[1], displayOrder: 1 }, 1);
  assert.deepEqual(moved.map((item) => [item.id, item.displayOrder]), [
    ['two', 1],
    ['one', 2],
    ['archived', 3],
  ]);
});

test('review constants and rating validation', () => {
  assert.equal(PRODUCT_REVIEW_TEXT_MIN, 15);
  assert.equal(PRODUCT_REVIEW_TEXT_MAX, 2000);
  assert.equal(PRODUCT_REVIEW_TITLE_MAX, 120);
  assert.equal(PRODUCT_REVIEW_MAX_IMAGES, 4);
  assert.equal(isValidReviewRating(5), true);
  assert.equal(isValidReviewRating(1), true);
  assert.equal(isValidReviewRating(0), false);
  assert.equal(isValidReviewRating(6), false);
  assert.equal(isValidReviewRating(4.5), false);
  assert.equal(isValidReviewRating(undefined), false);
});

test('sanitizeReviewImageUrl only accepts safe url shapes', () => {
  assert.equal(sanitizeReviewImageUrl('/api/uploads/website/r.png'), '/api/uploads/website/r.png');
  assert.equal(sanitizeReviewImageUrl('https://example.com/r.png'), 'https://example.com/r.png');
  assert.equal(sanitizeReviewImageUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeReviewImageUrl(''), undefined);
});

test('buildPublicReviewerDisplayName hides the surname behind an initial', () => {
  assert.equal(buildPublicReviewerDisplayName('Neha Gupta'), 'Neha G.');
  assert.equal(buildPublicReviewerDisplayName('Ravi'), 'Ravi');
  assert.equal(buildPublicReviewerDisplayName('Ravi Kumar Sharma'), 'Ravi S.');
  assert.equal(buildPublicReviewerDisplayName(''), 'Verified Customer');
  assert.equal(buildPublicReviewerDisplayName(undefined), 'Verified Customer');
});

test('filterPublicProductReviews keeps only published, non-deleted reviews for the product, newest first', () => {
  const reviews = [
    review({ id: 'a', createdAt: '2026-01-01T00:00:00.000Z' }),
    review({ id: 'b', createdAt: '2026-03-01T00:00:00.000Z' }),
    review({ id: 'c', status: 'Pending Review' }),
    review({ id: 'd', deleted: true }),
    review({ id: 'e', productId: 'p2' }),
  ];
  assert.deepEqual(filterPublicProductReviews(reviews, 'p1').map((r) => r.id), ['b', 'a']);
});

test('computeProductReviewSummary averages only eligible reviews and rounds to one decimal', () => {
  const reviews = [
    review({ id: '1', rating: 5 }),
    review({ id: '2', rating: 4 }),
    review({ id: '3', rating: 4 }),
    review({ id: '4', rating: 1, status: 'Rejected' }),
    review({ id: '5', rating: 5, deleted: true }),
  ];
  const summary = computeProductReviewSummary(reviews, 'p1');
  assert.equal(summary.reviewCount, 3);
  assert.equal(summary.averageRating, 4.3);
  assert.deepEqual(computeProductReviewSummary(reviews, 'nope'), { averageRating: 0, reviewCount: 0 });
});

test('validateProductReviewInput enforces rating and text bounds', () => {
  const tooShort = validateProductReviewInput({ rating: 5, reviewText: 'short' });
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.errors.some((e) => e.includes(String(PRODUCT_REVIEW_TEXT_MIN))));

  const badRating = validateProductReviewInput({
    rating: 9,
    reviewText: 'A perfectly valid review body for the product.',
  });
  assert.equal(badRating.valid, false);

  const tooLongTitle = validateProductReviewInput({
    rating: 5,
    title: 'x'.repeat(PRODUCT_REVIEW_TITLE_MAX + 1),
    reviewText: 'A perfectly valid review body for the product.',
  });
  assert.equal(tooLongTitle.valid, false);

  const ok = validateProductReviewInput({
    rating: 4,
    title: 'Solid build quality',
    reviewText: 'A perfectly valid review body for the product.',
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.errors, []);
});