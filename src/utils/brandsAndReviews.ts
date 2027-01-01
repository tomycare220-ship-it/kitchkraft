import {
  TrustedBrand,
  TrustedBrandsDisplaySettings,
  ProductReview,
  ProductReviewStatus,
} from '../types';

export const DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS: TrustedBrandsDisplaySettings = {
  sectionHeading: 'Trusted by Leading Brands',
  sectionSubtitle: 'Authorized Partners & Hospitality Brands',
  autoplayEnabled: true,
  autoplayIntervalMs: 3200,
};

export const TRUSTED_BRAND_LOGO_ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];
export const TRUSTED_BRAND_LOGO_MAX_BYTES = 3 * 1024 * 1024;

export function sanitizeTrustedBrandsDisplaySettings(
  input?: Partial<TrustedBrandsDisplaySettings> | null,
  fallback: TrustedBrandsDisplaySettings = DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS
): TrustedBrandsDisplaySettings {
  const interval = Number(input?.autoplayIntervalMs ?? fallback.autoplayIntervalMs);
  return {
    sectionHeading:
      String(input?.sectionHeading ?? fallback.sectionHeading).trim().slice(0, 120) ||
      DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS.sectionHeading,
    sectionSubtitle:
      String(input?.sectionSubtitle ?? fallback.sectionSubtitle).trim().slice(0, 120) ||
      DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS.sectionSubtitle,
    autoplayEnabled:
      typeof input?.autoplayEnabled === 'boolean' ? input.autoplayEnabled : fallback.autoplayEnabled,
    autoplayIntervalMs: Number.isFinite(interval)
      ? Math.min(15000, Math.max(1500, Math.round(interval)))
      : DEFAULT_TRUSTED_BRANDS_DISPLAY_SETTINGS.autoplayIntervalMs,
    updatedAt: input?.updatedAt ?? fallback.updatedAt,
    updatedBy: input?.updatedBy ?? fallback.updatedBy,
  };
}

/**
 * Sanitizes SVG markup safely: strips scripts, event handlers, foreignObject, external refs, and
 * javascript: URLs. Returns '' when the file is not a safe SVG (so the caller can reject it).
 */
export function sanitizeSvgMarkup(raw: string): string {
  let svg = String(raw || '').replace(/^\uFEFF/, '').trim();
  if (!svg) return '';
  if (/<!DOCTYPE|<!ENTITY/i.test(svg)) return '';
  svg = svg.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!/^<svg(?:\s|>)/i.test(svg) || !/<\/svg\s*>$/i.test(svg)) return '';
  svg = svg
    .replace(
      /<(script|foreignObject|iframe|object|embed|audio|video|style|animate|animateTransform|animateMotion|set)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      ''
    )
    .replace(/<(script|foreignObject|iframe|object|embed|audio|video|style|animate|animateTransform|animateMotion|set)\b[^>]*\/\s*>/gi, '')
    .replace(/\s+on[a-z][\w:.-]*\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+src\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /\s+(xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
      (attribute) => {
        const value = attribute.slice(attribute.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
        return /^#[\w:.-]+$/.test(value) ? attribute : '';
      }
    )
    .replace(/url\(([^)]*)\)/gi, (match, target: string) => {
      const reference = target.trim().replace(/^["']|["']$/g, '').trim();
      return reference.startsWith('#') ? match : 'none';
    })
    .replace(
      /\s+style\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
      (attribute) => {
        const value = attribute.slice(attribute.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
        return /@import|expression\s*\(|javascript:|data:|behavior\s*:|-moz-binding|[\\&]/i.test(value)
          ? ''
          : attribute;
      }
    );
  if (/<\/?(script|foreignObject|iframe|object|embed|audio|video|style|animate|animateTransform|animateMotion|set)\b|\son[a-z][\w:.-]*\s*=/i.test(svg)) {
    return '';
  }
  return svg;
}

export function validateBrandLogoFile(
  fileName: string,
  bytes: Uint8Array
): { extension: string; data: Uint8Array } {
  const name = String(fileName || '').split(/[\\/]/).pop() || '';
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
  if (!TRUSTED_BRAND_LOGO_ALLOWED_EXTS.includes(extension)) {
    throw new Error(`Unsupported file type "${extension || 'unknown'}". Allowed: ${TRUSTED_BRAND_LOGO_ALLOWED_EXTS.join(', ')}.`);
  }
  if (!bytes.length) throw new Error('File payload is empty.');
  if (bytes.length > TRUSTED_BRAND_LOGO_MAX_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${Math.round(TRUSTED_BRAND_LOGO_MAX_BYTES / (1024 * 1024))} MB.`);
  }

  const startsWith = (...signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);
  if (extension === '.png' && !startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    throw new Error('Invalid PNG image file header.');
  }
  if ((extension === '.jpg' || extension === '.jpeg') && !startsWith(0xff, 0xd8, 0xff)) {
    throw new Error('Invalid JPEG image file header.');
  }
  if (
    extension === '.webp' &&
    !(bytes.length >= 12 && startsWith(0x52, 0x49, 0x46, 0x46) &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
  ) {
    throw new Error('Invalid WebP image file header.');
  }
  if (
    extension === '.gif' &&
    !(
      startsWith(0x47, 0x49, 0x46, 0x38, 0x37, 0x61) ||
      startsWith(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)
    )
  ) {
    throw new Error('Invalid GIF image file header.');
  }
  if (extension === '.svg') {
    let markup: string;
    try {
      markup = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('SVG logo must be valid UTF-8.');
    }
    const safe = sanitizeSvgMarkup(markup);
    if (!safe) throw new Error('Invalid or unsafe SVG logo file.');
    return { extension, data: new TextEncoder().encode(safe) };
  }
  return { extension, data: bytes };
}

export function sanitizeBrandLogoUrl(raw?: string): string | undefined {
  const value = String(raw || '').trim();
  if (!value) return undefined;
  if (
    value.startsWith('/api/uploads/') ||
    value.startsWith('/assets/') ||
    value.startsWith('/src/assets/') ||
    /^https?:\/\//i.test(value)
  ) {
    return value.slice(0, 1500);
  }
  return undefined;
}

export function sortTrustedBrands(items: TrustedBrand[]): TrustedBrand[] {
  return [...items].sort((a, b) => {
    const orderDiff = (Number(a.displayOrder) || 9999) - (Number(b.displayOrder) || 9999);
    if (orderDiff !== 0) return orderDiff;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function hasActiveTrustedBrandName(
  items: TrustedBrand[],
  name: string,
  exceptId?: string
): boolean {
  const normalizedName = String(name || '').trim().toLowerCase();
  return (items || []).some(
    (brand) =>
      brand.id !== exceptId &&
      !brand.archived &&
      brand.name.trim().toLowerCase() === normalizedName
  );
}

export function placeTrustedBrandAtOrder(
  items: TrustedBrand[],
  brand: TrustedBrand,
  displayOrder: number
): TrustedBrand[] {
  const ordered = sortTrustedBrands((items || []).filter((item) => item.id !== brand.id));
  const requestedOrder = Number.isSafeInteger(displayOrder) && displayOrder > 0
    ? displayOrder
    : ordered.length + 1;
  ordered.splice(Math.min(ordered.length, requestedOrder - 1), 0, brand);
  return ordered.map((item, index) => ({ ...item, displayOrder: index + 1 }));
}

export function filterPublicBrands(items: TrustedBrand[]): TrustedBrand[] {
  return sortTrustedBrands(
    (items || []).filter((b) => b.status === 'Published' && !b.archived && sanitizeBrandLogoUrl(b.logoUrl))
  );
}

export function validateBrandInput(input: Partial<TrustedBrand>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const name = String(input.name || '').trim();
  if (name.length < 2) errors.push('Brand name is required (minimum 2 characters).');
  else if (name.length > 120) errors.push('Brand name must be 120 characters or fewer.');
  if (!sanitizeBrandLogoUrl(input.logoUrl)) {
    errors.push('A valid uploaded brand logo image is required.');
  }
  if (
    input.displayOrder !== undefined &&
    input.displayOrder !== null &&
    String(input.displayOrder).trim() !== '' &&
    (!Number.isSafeInteger(Number(input.displayOrder)) || Number(input.displayOrder) < 1)
  ) {
    errors.push('Display order must be a positive whole number.');
  }
  return { valid: errors.length === 0, errors };
}

// ===================== Product Reviews =====================

export const PRODUCT_REVIEW_STATUSES: ProductReviewStatus[] = [
  'Pending Review',
  'Published',
  'Rejected',
  'Hidden',
  'Reported / Under Investigation',
];

export const PRODUCT_REVIEW_TEXT_MIN = 15;
export const PRODUCT_REVIEW_TEXT_MAX = 2000;
export const PRODUCT_REVIEW_TITLE_MAX = 120;
export const PRODUCT_REVIEW_MAX_IMAGES = 4;
export const PRODUCT_REVIEW_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function isValidReviewRating(r?: number): boolean {
  const n = Number(r);
  return Number.isFinite(n) && n >= 1 && n <= 5 && Math.floor(n) === n;
}

export function sanitizeReviewImageUrl(raw?: string): string | undefined {
  const value = String(raw || '').trim();
  if (!value) return undefined;
  if (value.startsWith('/api/uploads/') || /^https?:\/\//i.test(value)) return value.slice(0, 1500);
  return undefined;
}

/**
 * Builds the public-facing display name while respecting privacy (first name + initial).
 */
export function buildPublicReviewerDisplayName(fullName?: string): string {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Verified Customer';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export function filterPublicProductReviews(reviews: ProductReview[], productId: string): ProductReview[] {
  return (reviews || [])
    .filter(
      (r) =>
        r.productId === productId &&
        !r.deleted &&
        (r.status === 'Published')
    )
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

/**
 * Computes genuine average rating and count from eligible published reviews.
 */
export function computeProductReviewSummary(
  reviews: ProductReview[],
  productId: string
): { averageRating: number; reviewCount: number } {
  const visible = filterPublicProductReviews(reviews, productId);
  if (visible.length === 0) return { averageRating: 0, reviewCount: 0 };
  const sum = visible.reduce((s, r) => s + (Number(r.rating) || 0), 0);
  return {
    averageRating: Math.round((sum / visible.length) * 10) / 10,
    reviewCount: visible.length,
  };
}

export function validateProductReviewInput(input: {
  rating?: number;
  title?: string;
  reviewText?: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!isValidReviewRating(input.rating)) errors.push('Please select a star rating from 1 to 5.');
  const text = String(input.reviewText || '').trim();
  if (text.length < PRODUCT_REVIEW_TEXT_MIN) {
    errors.push(`Review text must be at least ${PRODUCT_REVIEW_TEXT_MIN} characters.`);
  } else if (text.length > PRODUCT_REVIEW_TEXT_MAX) {
    errors.push(`Review text must be ${PRODUCT_REVIEW_TEXT_MAX} characters or fewer.`);
  }
  if (input.title && String(input.title).trim().length > PRODUCT_REVIEW_TITLE_MAX) {
    errors.push(`Review title must be ${PRODUCT_REVIEW_TITLE_MAX} characters or fewer.`);
  }
  return { valid: errors.length === 0, errors };
}