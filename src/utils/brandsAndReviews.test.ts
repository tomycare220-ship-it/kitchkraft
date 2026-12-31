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
  isValidReviewRating,
  sanitizeBrandLogoUrl,
  sanitizeReviewImageUrl,
  sanitizeSvgMarkup,
  sanitizeTrustedBrandsDisplaySettings,
  sortTrustedBrands,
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

test('sanitizeSvgMarkup keeps legitimate svgs that start with an XML declaration or doctype', () => {
  assert.ok(/<svg/i.test(sanitizeSvgMarkup('<?xml version="1.0"?><svg viewBox="0 0 10 10"></svg>')));
  assert.ok(/<svg/i.test(sanitizeSvgMarkup('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"><svg></svg>')));
});

test('sanitizeSvgMarkup rejects non-svg input', () => {
  assert.equal(sanitizeSvgMarkup('hello world'), '');
  assert.equal(sanitizeSvgMarkup(''), '');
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