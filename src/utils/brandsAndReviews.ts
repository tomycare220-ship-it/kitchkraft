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

export const TRUSTED_BRAND_LOGO_ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];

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
  let svg = String(raw || '').trim();
  if (!svg) return '';
  // Strip the XML declaration / doctype BEFORE the root check so legitimate
  // files that start with <?xml ...?> or <!DOCTYPE svg ...> are not rejected.
  svg = svg
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .trim();
  if (!/^<svg[\s>]/i.test(svg) && !/<svg[\s>]/i.test(svg)) return '';
  // Strip dangerous blocks entirely
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '');
  // Remove event handler attributes & javascript: hrefs
  svg = svg.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  svg = svg.replace(/(href|xlink:href)\s*=\s*("|')\s*javascript:[^"']*(\2)/gi, '$1="#"');
  // Block external references (including embedded external image URLs)
  svg = svg.replace(/\s(src|href|xlink:href)\s*=\s*("|')\s*https?:\/\/[^"']*(\2)/gi, '');
  return svg;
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