import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MEDIA_SIZE_GUIDE,
  checkMediaDeletionSafety,
  computeAspectRatioLabel,
  formatFileSize,
  inferMediaCategoryFromContext,
  parseImageBinaryDimensions,
  validateMediaAgainstGuide,
} from './mediaLibrary';

test('DEFAULT_MEDIA_SIZE_GUIDE defines all 18 required media types with exact dimensions', () => {
  assert.equal(DEFAULT_MEDIA_SIZE_GUIDE.length, 18);
  const hero = DEFAULT_MEDIA_SIZE_GUIDE.find((g) => g.key === 'main_hero_banner');
  assert.ok(hero);
  assert.equal(hero.recommendedWidth, 1920);
  assert.equal(hero.recommendedHeight, 700);
  assert.equal(hero.aspectRatio, '2.74:1');

  const mobileHero = DEFAULT_MEDIA_SIZE_GUIDE.find((g) => g.key === 'hero_banner_mobile');
  assert.ok(mobileHero);
  assert.equal(mobileHero.recommendedWidth, 750);
  assert.equal(mobileHero.recommendedHeight, 1000);
  assert.equal(mobileHero.aspectRatio, '3:4');

  const favicon = DEFAULT_MEDIA_SIZE_GUIDE.find((g) => g.key === 'website_favicon');
  assert.ok(favicon);
  assert.equal(favicon.recommendedWidth, 64);
  assert.equal(favicon.recommendedHeight, 64);

  const videos = DEFAULT_MEDIA_SIZE_GUIDE.filter((g) => g.assetType === 'video');
  assert.equal(videos.length, 4);
});

test('computeAspectRatioLabel calculates accurate standard and custom ratios', () => {
  assert.equal(computeAspectRatioLabel(1200, 1200), '1:1');
  assert.equal(computeAspectRatioLabel(1920, 1080), '16:9');
  assert.equal(computeAspectRatioLabel(1080, 1920), '9:16');
  assert.equal(computeAspectRatioLabel(1920, 700), '2.74:1');
  assert.equal(computeAspectRatioLabel(1200, 800), '3:2');
  assert.equal(computeAspectRatioLabel(1200, 900), '4:3');
  assert.equal(computeAspectRatioLabel(null, null), 'Unknown');
});

test('formatFileSize renders bytes, KB, MB, and Not Measured accurately', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(45 * 1024), '45.0 KB');
  assert.equal(formatFileSize(2.5 * 1024 * 1024), '2.50 MB');
  assert.equal(formatFileSize(null), 'Not Measured');
});

test('parseImageBinaryDimensions parses real PNG, GIF, and SVG headers accurately', () => {
  // Valid minimal PNG IHDR header with 1200x800 dimensions
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  png[16] = (1200 >>> 24) & 0xff;
  png[17] = (1200 >>> 16) & 0xff;
  png[18] = (1200 >>> 8) & 0xff;
  png[19] = 1200 & 0xff;
  png[20] = (800 >>> 24) & 0xff;
  png[21] = (800 >>> 16) & 0xff;
  png[22] = (800 >>> 8) & 0xff;
  png[23] = 800 & 0xff;
  const parsedPng = parseImageBinaryDimensions(png, '.png');
  assert.deepEqual(parsedPng, { width: 1200, height: 800, format: 'PNG' });

  // Valid GIF89a header with 640x480
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x80, 0x02, 0xe0, 0x01]);
  assert.deepEqual(parseImageBinaryDimensions(gif, '.gif'), { width: 640, height: 480, format: 'GIF' });

  // Valid SVG with viewBox
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 200"></svg>');
  assert.deepEqual(parseImageBinaryDimensions(svg, '.svg'), { width: 500, height: 200, format: 'SVG' });

  // Corrupt random bytes return null (never guessed)
  assert.equal(parseImageBinaryDimensions(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])), null);
});

test('validateMediaAgainstGuide flags Dimension Mismatch, File Size Too Large, and Optimal Fit', () => {
  const optimal = validateMediaAgainstGuide({
    actualWidth: 1200,
    actualHeight: 1200,
    fileSizeBytes: 180 * 1024,
    categoryKey: 'product_main_image',
    isOptimized: true,
  });
  assert.equal(optimal.hasDimensionMismatch, false);
  assert.equal(optimal.isFileSizeTooLarge, false);
  assert.ok(optimal.statusTags.includes('Optimal Fit'));
  assert.ok(optimal.statusTags.includes('Image Successfully Optimized'));

  const mismatchAndBig = validateMediaAgainstGuide({
    actualWidth: 800,
    actualHeight: 1200,
    fileSizeBytes: 2 * 1024 * 1024,
    categoryKey: 'main_hero_banner',
  });
  assert.equal(mismatchAndBig.hasDimensionMismatch, true);
  assert.equal(mismatchAndBig.isFileSizeTooLarge, true);
  assert.ok(mismatchAndBig.statusTags.includes('Dimension Mismatch'));
  assert.ok(mismatchAndBig.statusTags.includes('File Size Too Large'));
});

test('checkMediaDeletionSafety blocks hard delete when usages exist and allows when unreferenced', () => {
  const blocked = checkMediaDeletionSafety({
    name: 'Hero Banner',
    usages: [
      {
        id: 'u1',
        entityType: 'website_page',
        entityId: 'home',
        entityName: 'Home Page',
        pageBucket: 'home',
        pageLabel: 'Home Page',
        fieldPath: 'heroImageUrl',
        deviceTarget: 'desktop',
      },
    ],
  });
  assert.equal(blocked.canHardDelete, false);
  assert.equal(blocked.dependencyCount, 1);
  assert.ok(blocked.warningMessage?.includes('Cannot permanently delete'));

  const safe = checkMediaDeletionSafety({ name: 'Unused Poster', usages: [] });
  assert.equal(safe.canHardDelete, true);
  assert.equal(safe.dependencyCount, 0);
  assert.equal(safe.warningMessage, null);
});

test('inferMediaCategoryFromContext maps page and field paths accurately', () => {
  assert.equal(inferMediaCategoryFromContext('header-footer', 'logoUrl', 'image'), 'website_logo');
  assert.equal(inferMediaCategoryFromContext('testimonials', 'companyLogoUrl', 'image'), 'client_company_logo');
  assert.equal(inferMediaCategoryFromContext('products', 'demoVideoUrl', 'video'), 'product_demo_video');
  assert.equal(inferMediaCategoryFromContext('home', 'heroImageUrl', 'image'), 'main_hero_banner');
});
