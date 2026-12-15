import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultIceCreamPageConfig,
  formatVideoDuration,
  formatVideoFileSize,
  getOrderedVisibleSections,
  isMobileFreezerProduct,
  isVendingCartProduct,
  parseAndValidateVideoEmbedUrl,
  sanitizeIceCreamMediaUrl,
  sanitizeIceCreamPageLayoutConfig,
} from './iceCreamPageConfig';

test('default config places Vending Cart, Mobile Freezer, and Request Complete Plant Setup in sequence', () => {
  const cfg = createDefaultIceCreamPageConfig();
  assert.deepEqual(
    cfg.navButtons.map((b) => b.id),
    ['small_scale', 'medium_scale', 'vending_cart', 'mobile_freezer', 'complete_plant']
  );
  assert.equal(cfg.navButtons[2].label, 'Vending Cart');
  assert.equal(cfg.navButtons[3].label, 'Mobile Freezer');
  assert.equal(cfg.navButtons[4].label, 'Request Complete Plant Setup');
  assert.equal(cfg.navButtons[4].prominent, true);
  assert.equal(cfg.navButtons[4].destination, 'quotation:custom');
});

test('three video slots are independent and default to poster fallback without fake stock videos', () => {
  const cfg = createDefaultIceCreamPageConfig();
  assert.equal(cfg.sections.small_scale.video.sourceType, 'none');
  assert.equal(cfg.sections.medium_scale.video.sourceType, 'none');
  assert.equal(cfg.sections.vending_mobile.video.sourceType, 'none');
  assert.notEqual(
    cfg.sections.small_scale.video.desktopPosterUrl,
    cfg.sections.medium_scale.video.desktopPosterUrl
  );
  assert.notEqual(
    cfg.sections.medium_scale.video.desktopPosterUrl,
    cfg.sections.vending_mobile.video.desktopPosterUrl
  );

  // Updating small_scale video does not affect medium_scale or vending_mobile
  const updated = sanitizeIceCreamPageLayoutConfig(
    {
      sections: {
        ...cfg.sections,
        small_scale: {
          ...cfg.sections.small_scale,
          video: {
            ...cfg.sections.small_scale.video,
            sourceType: 'uploaded',
            videoUrl: '/api/uploads/cinematic-videos/small-plant-demo.mp4',
            format: 'MP4',
            autoplay: true,
            muted: false, // Must be forced true when autoplay is enabled
          },
        },
      },
    },
    cfg
  );

  assert.equal(updated.sections.small_scale.video.sourceType, 'uploaded');
  assert.equal(updated.sections.small_scale.video.muted, true, 'Autoplay must force muted playback');
  assert.equal(updated.sections.medium_scale.video.sourceType, 'none');
  assert.equal(updated.sections.vending_mobile.video.sourceType, 'none');
});

test('parseAndValidateVideoEmbedUrl converts valid YouTube/Vimeo links and blocks untrusted hosts or scripts', () => {
  const yt = parseAndValidateVideoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt.valid, true);
  assert.equal(yt.provider, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');

  const ytShort = parseAndValidateVideoEmbedUrl('https://youtu.be/abc123DEF_9');
  assert.equal(ytShort.valid, true);
  assert.equal(ytShort.provider, 'youtube');

  const vimeo = parseAndValidateVideoEmbedUrl('https://vimeo.com/123456789');
  assert.equal(vimeo.valid, true);
  assert.equal(vimeo.provider, 'vimeo');
  assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/123456789?dnt=1');

  assert.equal(parseAndValidateVideoEmbedUrl('javascript:alert(1)').valid, false);
  assert.equal(parseAndValidateVideoEmbedUrl('http://youtube.com/watch?v=dQw4w9WgXcQ').valid, false);
  assert.equal(parseAndValidateVideoEmbedUrl('https://evil.example.com/embed/123').valid, false);
});

test('sanitizeIceCreamMediaUrl rejects path traversal and dangerous schemes', () => {
  assert.equal(sanitizeIceCreamMediaUrl('/api/uploads/cinematic-videos/plant.mp4'), '/api/uploads/cinematic-videos/plant.mp4');
  assert.equal(sanitizeIceCreamMediaUrl('/images/icecream/mix-pasteurizer.jpg'), '/images/icecream/mix-pasteurizer.jpg');
  assert.equal(sanitizeIceCreamMediaUrl('/api/uploads/../../../etc/passwd'), '');
  assert.equal(sanitizeIceCreamMediaUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeIceCreamMediaUrl('data:text/html,<script>alert(1)</script>'), '');
});

test('section ordering, visibility toggling, product classification, and formatters work cleanly', () => {
  const cfg = createDefaultIceCreamPageConfig();
  const reordered = sanitizeIceCreamPageLayoutConfig(
    {
      sectionOrder: ['medium_scale', 'vending_mobile', 'small_scale'],
      sections: {
        ...cfg.sections,
        small_scale: { ...cfg.sections.small_scale, enabled: false },
      },
    },
    cfg
  );
  const visible = getOrderedVisibleSections(reordered);
  assert.deepEqual(
    visible.map((s) => s.key),
    ['medium_scale', 'vending_mobile']
  );

  assert.equal(isVendingCartProduct({ plantType: 'vending', name: 'Battery E-Kart Vending Cart' }), true);
  assert.equal(isMobileFreezerProduct({ plantType: 'vending', name: 'Glycol Eutectic Mobile Freezer' }), true);
  assert.equal(formatVideoFileSize(2 * 1024 * 1024), '2.00 MB');
  assert.equal(formatVideoDuration(75), '1:15');
});
