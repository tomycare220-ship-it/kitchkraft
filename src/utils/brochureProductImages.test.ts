import assert from 'node:assert/strict';
import test from 'node:test';
import { getBrochureProductImage, getProductImageSources } from './brochureProductImages';

test('prefers uploaded product images and removes duplicates before brochure fallback', () => {
  const images = getProductImageSources({
    name: 'Train Theme Restaurant',
    categoryId: 'train-themes-resto',
    thumbnailUrl: '/images/train/cover.jpg',
    images: ['/images/train/cover.jpg', '/images/train/gallery.jpg'],
    galleryImages: ['/images/train/gallery.jpg'],
  });

  assert.deepEqual(images, [
    '/images/train/cover.jpg',
    '/images/train/gallery.jpg',
    getBrochureProductImage('Train Theme Restaurant', 'train-themes-resto'),
  ]);
});

test('prefers local product imagery and brochure fallback over remote or unbundled asset paths', () => {
  const fallback = getBrochureProductImage('Cattle Feed Machine', 'industrial-machinery');
  const images = getProductImageSources({
    name: 'Cattle Feed Machine',
    categoryId: 'industrial-machinery',
    thumbnailUrl: '/src/assets/images/cf_cattle_feed_machine.jpg',
    images: ['https://images.example.com/cattle-feed.jpg'],
  });

  assert.deepEqual(images, [fallback, 'https://images.example.com/cattle-feed.jpg']);
});
