import type { Product } from '../types';

const BROCHURE_PRODUCT_IMAGE_RULES: Array<{ nameParts: string[]; image: string }> = [
  { nameParts: ['cattle feed'], image: '/images/industrial-machinery/cattle-feed-machine.jpg' },
  { nameParts: ['pulverizer'], image: '/images/industrial-machinery/pulverizer-machine.jpg' },
  { nameParts: ['puff snacks rotary roaster'], image: '/images/industrial-machinery/puff-snacks-roaster.jpg' },
  { nameParts: ['namkeen masala'], image: '/images/industrial-machinery/namkeen-masala-machine.jpg' },
  { nameParts: ['mixture machine'], image: '/images/industrial-machinery/mixture-machine.jpg' },
  { nameParts: ['sugarcane machine'], image: '/images/industrial-machinery/sugarcane-machine.jpg' },
  { nameParts: ['noodles making'], image: '/images/industrial-machinery/noodles-making-machine.jpg' },
  { nameParts: ['dairy plant'], image: '/images/industrial-machinery/dairy-plant-setup.jpg' },
  { nameParts: ['aata chakki'], image: '/images/industrial-machinery/aata-chakki.jpg' },
  { nameParts: ['flour mill'], image: '/images/industrial-machinery/flour-mill-machine.jpg' },
  { nameParts: ['chips making'], image: '/images/industrial-machinery/chips-making-machine.jpg' },
  { nameParts: ['kart'], image: '/images/industrial-machinery/food-kart.jpg' },
  {
    nameParts: ['four burner', 'commercial cooking range', 'oven'],
    image: '/images/brochure/brochure-image-024.jpg',
  },
  {
    nameParts: ['twin wok', 'chinese cooking range'],
    image: '/images/brochure/brochure-image-023.jpg',
  },
  {
    nameParts: ['two-door upright', 'stainless steel chiller'],
    image: '/images/brochure/brochure-image-059.jpg',
  },
  {
    nameParts: ['four-door under-counter prep chiller'],
    image: '/images/brochure/brochure-image-062.jpg',
  },
  {
    nameParts: ['four-door deep freezer'],
    image: '/images/brochure/brochure-image-060.jpg',
  },
  {
    nameParts: ['bain-marie', 'food warmer counter'],
    image: '/images/brochure/brochure-image-057.jpg',
  },
  {
    nameParts: ['pastry & cake display counter'],
    image: '/images/brochure/brochure-image-063.jpg',
  },
  {
    nameParts: ['stainless steel 304 work table', 'undershelf'],
    image: '/images/brochure/brochure-image-105.jpg',
  },
  {
    nameParts: ['hood type dishwasher'],
    image: '/images/brochure/brochure-image-095.jpg',
  },
  {
    nameParts: ['buffet chafer food serving counter'],
    image: '/images/brochure/brochure-image-057.jpg',
  },
  {
    nameParts: ['food truck layout'],
    image: '/images/brochure/brochure-image-139.jpg',
  },
];

const brochureImageRange = (start: number, end: number): number[] =>
  Array.from({ length: end - start + 1 }, (_, index) => start + index);

const BROCHURE_CATEGORY_IMAGE_NUMBERS: Record<string, number[]> = {
  'cooking-range': [...brochureImageRange(23, 28), ...brochureImageRange(8, 18)],
  'refrigerator-range': brochureImageRange(52, 66),
  'display-range': brochureImageRange(41, 51),
  'table-trolly-range': brochureImageRange(105, 127),
  'washing-range': brochureImageRange(94, 104),
  'dining-range': [...brochureImageRange(105, 127), 1, 2, 3, 4],
  'bakery-range': brochureImageRange(29, 40),
  'storage-range': [...brochureImageRange(105, 127), ...brochureImageRange(52, 66)],
  'bar-range': [...brochureImageRange(42, 51), 65, 66, 81, 82],
  'food-serving-range': [...brochureImageRange(41, 51), 57, 63],
  'site-work': [...brochureImageRange(128, 136), 1, 3, 4],
  'fastfood-chat-counter': [91, 92, 93, ...brochureImageRange(137, 150), ...brochureImageRange(8, 18)],
  'food-truck': [...brochureImageRange(137, 150), 7],
  'train-themes-resto': [1, 2, 3, 4],
  miscellaneous: brochureImageRange(79, 93),
  'ice-cream-machine': [...brochureImageRange(52, 78), ...brochureImageRange(79, 93)],
};

const ALL_BROCHURE_IMAGE_NUMBERS = [1, 2, 3, 4, 7, ...brochureImageRange(8, 150)];

const hashProductName = (name: string): number => {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return hash;
};

const brochureImagePath = (imageNumber: number): string =>
  `/images/brochure/brochure-image-${String(imageNumber).padStart(3, '0')}.jpg`;

export const INDUSTRIAL_MACHINERY_FALLBACK_IMAGE =
  '/images/manufacturing/stainless-steel-laser-fabrication.jpg';

export const getExactBrochureProductImage = (productName: string): string | undefined => {
  const normalizedName = productName.toLowerCase();
  const exactMatch = BROCHURE_PRODUCT_IMAGE_RULES.find(({ nameParts }) =>
    nameParts.every((part) => normalizedName.includes(part))
  );
  return exactMatch?.image;
};

export const getBrochureProductImage = (productName: string, categoryId: string): string => {
  const exactMatch = getExactBrochureProductImage(productName);
  if (exactMatch) return exactMatch;
  if (categoryId === 'industrial-machinery') {
    return INDUSTRIAL_MACHINERY_FALLBACK_IMAGE;
  }
  const imageNumbers = BROCHURE_CATEGORY_IMAGE_NUMBERS[categoryId] || ALL_BROCHURE_IMAGE_NUMBERS;
  return brochureImagePath(imageNumbers[hashProductName(productName.toLowerCase()) % imageNumbers.length] || 4);
};

export const getProductImageSources = (
  product: Pick<Product, 'name' | 'categoryId' | 'images' | 'galleryImages' | 'thumbnailUrl'>
): string[] => {
  const uploadedImages = [
    product.thumbnailUrl,
    ...(product.images || []),
    ...(product.galleryImages || []),
  ]
    .map((image) => image?.trim())
    .filter((image): image is string => Boolean(image))
    .filter((image) => !image.startsWith('/src/assets/'));
  const localImages = uploadedImages.filter((image) => !/^https?:\/\//i.test(image));
  const remoteImages = uploadedImages.filter((image) => /^https?:\/\//i.test(image));
  const highResolutionCatalogImages = localImages.filter((image) =>
    image.startsWith('/images/products/catalog-4k/')
  );
  const otherLocalImages = localImages.filter((image) =>
    !image.startsWith('/images/products/catalog-4k/')
  );

  return Array.from(
    new Set([
      ...otherLocalImages,
      getBrochureProductImage(product.name, product.categoryId),
      ...highResolutionCatalogImages,
      ...remoteImages,
    ])
  );
};
