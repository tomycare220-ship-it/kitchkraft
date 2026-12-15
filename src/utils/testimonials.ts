import {
  ClientTestimonial,
  TestimonialsDisplaySettings,
  TestimonialStatus,
} from '../types';

export const TESTIMONIAL_INDUSTRY_CATEGORIES = [
  'Hospitality & Hotels',
  'Restaurants & Fine Dining',
  'Banquets & Convention Centers',
  'Cafés & QSR Chains',
  'Cloud Kitchens',
  'Ice Cream & Dairy Plants',
  'Bakery & Confectionery',
  'Sweets & Savouries',
  'Institutional & Canteen Kitchens',
  'Industrial Food Processing',
  'Catering & Food Courts',
  'Other Commercial Food Business',
] as const;

export const DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS: TestimonialsDisplaySettings = {
  sectionHeading: 'Verified Hospitality & Industrial Clients',
  sectionSubtitle: 'Client Testimonials',
  maxHomepageCount: 6,
  autoplayEnabled: true,
  autoplayIntervalMs: 5000,
};

export const OFFICIAL_ADMIN_ROLES_CONFIG = {
  super_admin: {
    roleTitle: 'Super Admin',
    mobile: '9304383612',
    email: 'kitchkraftindustries@gmail.com',
    username: 'superadmin',
  },
  sales_manager: {
    roleTitle: 'Sales Manager',
    mobile: '9431892177',
    email: 'sales@kitchkraft.in',
    username: 'salesmanager',
  },
  accountant: {
    roleTitle: 'Accounts',
    mobile: '9431892187',
    email: 'accounts@kitchkraft.in',
    username: 'accountant',
  },
} as const;

export const LEGACY_REMOVED_ADMIN_MOBILE_DIGITS = '9431892199';

export function sanitizeTestimonialImageUrl(raw?: string): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  // Allow only safe relative API/asset paths or https/http URLs (block javascript:, data:text/html, etc.)
  if (
    trimmed.startsWith('/api/uploads/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed.slice(0, 1200);
  }
  return undefined;
}

export function normalizeTestimonialStatus(raw?: string): TestimonialStatus {
  if (raw === 'Published' || raw === 'Draft' || raw === 'Unpublished' || raw === 'Archived') {
    return raw;
  }
  return 'Draft';
}

export function buildTestimonialDuplicateKey(input: {
  clientName?: string;
  companyName?: string;
  reviewText?: string;
}): string {
  const norm = (v?: string) =>
    String(v || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return `${norm(input.clientName)}|${norm(input.companyName)}|${norm(input.reviewText).slice(0, 140)}`;
}

export function validateTestimonialInput(
  input: Partial<ClientTestimonial>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  const clientName = String(input.clientName || '').trim();
  const companyName = String(input.companyName || '').trim();
  const location = String(input.location || '').trim();
  const industryCategory = String(input.industryCategory || '').trim();
  const reviewText = String(input.reviewText || '').trim();
  const rating = Number(input.rating);

  if (clientName.length < 2) {
    errors.push('Client / Company Name is required (minimum 2 characters).');
  } else if (clientName.length > 140) {
    errors.push('Client / Company Name must be 140 characters or fewer.');
  }

  if (companyName.length < 2) {
    errors.push('Company / Organization Name is required (minimum 2 characters).');
  } else if (companyName.length > 160) {
    errors.push('Company / Organization Name must be 160 characters or fewer.');
  }

  if (!industryCategory) {
    errors.push('Industry / Business Category is required.');
  }

  if (location.length < 2) {
    errors.push('Client Location is required.');
  } else if (location.length > 120) {
    errors.push('Client Location must be 120 characters or fewer.');
  }

  if (reviewText.length < 10) {
    errors.push('Client Review / Testimonial Text must be at least 10 characters.');
  } else if (reviewText.length > 1500) {
    errors.push('Client Review / Testimonial Text must be 1500 characters or fewer.');
  }

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    errors.push('Rating must be between 1 and 5 stars.');
  }

  if (input.clientPhotoUrl && !sanitizeTestimonialImageUrl(input.clientPhotoUrl)) {
    errors.push('Client Photo URL must be a valid uploaded image path or https:// URL.');
  }

  if (input.companyLogoUrl && !sanitizeTestimonialImageUrl(input.companyLogoUrl)) {
    errors.push('Company Logo URL must be a valid uploaded image path or https:// URL.');
  }

  return { valid: errors.length === 0, errors };
}

export function sanitizeTestimonialsDisplaySettings(
  input: Partial<TestimonialsDisplaySettings> | undefined,
  fallback: TestimonialsDisplaySettings = DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS
): TestimonialsDisplaySettings {
  const maxCount = Number(input?.maxHomepageCount ?? fallback.maxHomepageCount);
  const interval = Number(input?.autoplayIntervalMs ?? fallback.autoplayIntervalMs);

  return {
    sectionHeading:
      String(input?.sectionHeading || fallback.sectionHeading).trim().slice(0, 120) ||
      DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS.sectionHeading,
    sectionSubtitle:
      String(input?.sectionSubtitle || fallback.sectionSubtitle).trim().slice(0, 80) ||
      DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS.sectionSubtitle,
    maxHomepageCount: Number.isFinite(maxCount) ? Math.min(24, Math.max(1, Math.round(maxCount))) : 6,
    autoplayEnabled:
      typeof input?.autoplayEnabled === 'boolean'
        ? input.autoplayEnabled
        : fallback.autoplayEnabled,
    autoplayIntervalMs: Number.isFinite(interval)
      ? Math.min(15000, Math.max(2500, Math.round(interval)))
      : 5000,
    updatedAt: input?.updatedAt ?? fallback.updatedAt,
    updatedBy: input?.updatedBy ?? fallback.updatedBy,
  };
}

export function sortTestimonialsForDisplay(items: ClientTestimonial[]): ClientTestimonial[] {
  return [...items].sort((a, b) => {
    const orderDiff = (Number(a.displayOrder) || 9999) - (Number(b.displayOrder) || 9999);
    if (orderDiff !== 0) return orderDiff;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function filterPublicHomepageTestimonials(
  items: ClientTestimonial[],
  settings: TestimonialsDisplaySettings = DEFAULT_TESTIMONIALS_DISPLAY_SETTINGS
): ClientTestimonial[] {
  const published = sortTestimonialsForDisplay(
    items.filter((t) => t.status === 'Published' && t.showOnHomepage !== false)
  );
  return published.slice(0, Math.max(1, settings.maxHomepageCount || 6));
}
