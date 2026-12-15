import { Product } from '../types';

const PLACEHOLDER_OR_EXPIRED_PATTERNS = [
  'lh7-us.googleusercontent.com/sitesv-images-rt/',
  'photo-1581092334651-ddf26d9a09d0',
  'photo-1581092160607-ee22621dd758',
  'photo-1581092580497-e0d23cbdf1dc',
];

export const ICE_CREAM_EQUIPMENT_IMAGES = {
  mixPasteurizer: '/images/icecream/mix-pasteurizer.jpg',
  continuousFreezer: '/images/icecream/continuous-freezer.jpg',
  fillingPackaging: '/images/icecream/filling-packaging.jpg',
  coldStorage: '/images/icecream/cold-storage.jpg',
  vendingEkart: '/images/icecream/vending-ekart.jpg',
  glycolChurner: '/images/icecream/glycol-churner.jpg',
} as const;

/**
 * Selects an authentic studio photograph for any ice cream plant or vending equipment
 * based on plantType, plantSection, and equipment name.
 */
export function getIceCreamMachineFallbackImage(product: Partial<Product>): string {
  const nameLower = (product.name || '').toLowerCase();
  const subLower = (product.subcategory || '').toLowerCase();

  if (product.plantType === 'vending' || product.plantSection === 'vending') {
    if (
      nameLower.includes('glycol') ||
      nameLower.includes('churner') ||
      nameLower.includes('lolly') ||
      nameLower.includes('brine')
    ) {
      return ICE_CREAM_EQUIPMENT_IMAGES.glycolChurner;
    }
    return ICE_CREAM_EQUIPMENT_IMAGES.vendingEkart;
  }

  if (product.plantSection === 'freezing' || nameLower.includes('freezer') || nameLower.includes('feeder')) {
    return ICE_CREAM_EQUIPMENT_IMAGES.continuousFreezer;
  }

  if (
    product.plantSection === 'filling' ||
    nameLower.includes('filling') ||
    nameLower.includes('filler') ||
    nameLower.includes('candy') ||
    nameLower.includes('wrapper') ||
    nameLower.includes('chocolate') ||
    nameLower.includes('cone') ||
    nameLower.includes('cup') ||
    nameLower.includes('stick')
  ) {
    return ICE_CREAM_EQUIPMENT_IMAGES.fillingPackaging;
  }

  if (
    product.plantSection === 'hardening' ||
    nameLower.includes('hardening') ||
    nameLower.includes('cold') ||
    nameLower.includes('blast') ||
    nameLower.includes('chiller') ||
    nameLower.includes('cooling') ||
    nameLower.includes('storage') ||
    nameLower.includes('refrigeration') ||
    subLower.includes('hardening')
  ) {
    return ICE_CREAM_EQUIPMENT_IMAGES.coldStorage;
  }

  return ICE_CREAM_EQUIPMENT_IMAGES.mixPasteurizer;
}

/**
 * Resolves the display image URL for an ice cream machine.
 * Preserves custom admin-uploaded URLs while replacing expired Google Sites links
 * or generic unrelated stock placeholders with authentic local machinery photos.
 */
export function resolveIceCreamImage(
  product: Partial<Product>,
  imageIndex = 0,
  forceFallback = false
): string {
  if (forceFallback) {
    return getIceCreamMachineFallbackImage(product);
  }

  const candidate = product.images?.[imageIndex] || product.images?.[0] || '';
  if (!candidate) {
    return getIceCreamMachineFallbackImage(product);
  }

  const isPlaceholderOrExpired = PLACEHOLDER_OR_EXPIRED_PATTERNS.some((pattern) =>
    candidate.includes(pattern)
  );
  if (isPlaceholderOrExpired) {
    return getIceCreamMachineFallbackImage(product);
  }

  return candidate;
}
