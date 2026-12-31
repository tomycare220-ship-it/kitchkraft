import { validateRecipientEmail } from './inquiryEmail.ts';

/* ============================================================================
 * KitchKraft Enquiry — input validation, normalisation + duplicate-detection key.
 * Pure, dependency-free helpers shared by the API route and unit tests.
 * ========================================================================== */

export interface InquirySubmissionInput {
  name?: unknown;
  companyName?: unknown;
  email?: unknown;
  phone?: unknown;
  city?: unknown;
  subject?: unknown;
  equipmentInterest?: unknown;
  requirements?: unknown;
  message?: unknown;
  source?: unknown;
  productId?: unknown;
  productName?: unknown;
  estimatedBudget?: unknown;
  quantity?: unknown;
  /** Honeypot field: must stay empty for genuine humans. */
  website?: unknown;
  /** Alternate honeypot name (hidden form field). */
  hp_website?: unknown;
}

export interface NormalizedInquirySubmission {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  city: string;
  subject: string;
  equipmentInterest: string;
  resolvedProductName: string;
  message: string;
  source: CRMLeadSource;
  productId?: string;
  productName?: string;
  estimatedBudget: number;
  quantity: string;
}

/** The only sources accepted by the CRM lead store — anything else falls back to Website Inquiry. */
export const ALLOWED_INQUIRY_SOURCES = [
  'Website Inquiry',
  'Custom Fabrication Enquiry',
  '3D Showroom Enquiry',
  '3D Setup Planner Quotation',
  'Direct Call',
  'WhatsApp',
  'Trade Exhibition',
  'Architect/Consultant Referral',
] as const;

export type CRMLeadSource = (typeof ALLOWED_INQUIRY_SOURCES)[number];

/** Existing frontend labels that map onto the CRM source enum. */
const SOURCE_ALIASES: Record<string, CRMLeadSource> = {
  'Website Inquiry': 'Website Inquiry',
  'Product Enquiry': 'Website Inquiry',
  'Custom Fabrication Enquiry': 'Custom Fabrication Enquiry',
  '3D Showroom Enquiry': '3D Showroom Enquiry',
  'Industrial Machinery Enquiry': 'Website Inquiry',
};

export function normalizeInquirySource(raw: unknown): CRMLeadSource {
  const key = String(raw ?? '').trim();
  if (ALLOWED_INQUIRY_SOURCES.includes(key as CRMLeadSource)) return key as CRMLeadSource;
  return SOURCE_ALIASES[key] || 'Website Inquiry';
}

export interface InquiryValidationResult {
  valid: boolean;
  errors: string[];
  value?: NormalizedInquirySubmission;
}

const MAX_NAME = 120;
const MAX_COMPANY = 160;
const MAX_CITY = 120;
const MAX_SUBJECT = 160;
const MAX_MESSAGE = 4000;
const MAX_PRODUCT_NAME = 200;
const MAX_QUANTITY = 40;

/**
 * Sanitises free-text form input: strips NUL bytes, control characters (keeping
 * newlines and tabs for multi-line messages) and trims surrounding whitespace.
 * HTML is NOT stripped here — it is escaped at render time (email + UI) so the
 * customer's text is preserved faithfully while staying XSS-safe.
 */
function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\0/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

export interface HoneypotCheckResult {
  /** True when a bot filled the hidden honeypot field. */
  spam: boolean;
}

/**
 * Honeypot spam check. Hidden fields named `website` / `hp_website` are invisible
 * to real users (they are visually hidden and skipped by tab order) but bot form
 * fillers commonly populate them. Any non-empty value is treated as spam.
 */
export function checkHoneypot(input: InquirySubmissionInput): HoneypotCheckResult {
  const hp1 = clean(input.website);
  const hp2 = clean(input.hp_website);
  return { spam: Boolean(hp1 || hp2) };
}

/** Normalises an optional product quantity into a display string (digits + short unit). */
export function normalizeQuantity(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  const text = clean(String(raw));
  if (!text) return '';
  // Accept "2", "5 pcs", "10 units", "3 nos" etc. — digits with an optional short unit.
  if (!/^[0-9][0-9\s.,-]*([a-zA-Z]{1,12})?$/.test(text)) return '';
  return text.slice(0, MAX_QUANTITY);
}

/** Accepts Indian 10-digit numbers, +91 prefixed, or any 8-15 digit international number. */
export function normalizePhoneNumber(raw: unknown): { valid: boolean; normalized: string; error?: string } {
  const input = clean(raw);
  if (!input) return { valid: false, normalized: '', error: 'Mobile number is required.' };
  if (/[a-zA-Z]/.test(input)) return { valid: false, normalized: '', error: 'Mobile number should contain digits only.' };
  const digits = input.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) {
    return { valid: false, normalized: '', error: 'Please enter a valid mobile number (8 to 15 digits).' };
  }
  // Indian numbers: normalise 0XXXXXXXXXX and 91XXXXXXXXXX to a 10-digit local form for display;
  // keep an international prefix when the number is clearly non-Indian.
  let normalized = digits;
  if (digits.length === 12 && digits.startsWith('91')) normalized = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) normalized = digits.slice(1);
  return { valid: true, normalized };
}

export function validateInquirySubmission(input: InquirySubmissionInput): InquiryValidationResult {
  const errors: string[] = [];

  const name = clean(input.name);
  if (!name) errors.push('Your full name is required.');
  else if (name.length < 2) errors.push('Please enter your full name (minimum 2 characters).');
  else if (name.length > MAX_NAME) errors.push(`Name is too long (maximum ${MAX_NAME} characters).`);

  const emailCheck = validateRecipientEmail(clean(input.email));
  if (!clean(input.email)) errors.push('Email address is required.');
  else if (!emailCheck.valid) errors.push(emailCheck.error || 'Please enter a valid email address.');

  const phoneCheck = normalizePhoneNumber(input.phone);
  if (!phoneCheck.valid) errors.push(phoneCheck.error || 'Please enter a valid mobile number.');

  const requirementsRaw = clean(input.requirements) || clean(input.message);
  const resolvedProductName = clean(input.productName) || clean(input.equipmentInterest) || 'Custom Fabrication Equipment';
  const message = requirementsRaw || `Interested in ${resolvedProductName}`;
  if (message.length > MAX_MESSAGE) {
    errors.push(`Message is too long (maximum ${MAX_MESSAGE} characters).`);
  }

  const estimatedBudgetRaw = input.estimatedBudget;
  let estimatedBudget = 0;
  if (estimatedBudgetRaw !== undefined && estimatedBudgetRaw !== null && String(estimatedBudgetRaw).trim() !== '') {
    const parsed = Number(estimatedBudgetRaw);
    estimatedBudget = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    value: {
      name: name.slice(0, MAX_NAME),
      companyName: clean(input.companyName).slice(0, MAX_COMPANY),
      email: emailCheck.normalized,
      phone: phoneCheck.normalized,
      city: clean(input.city).slice(0, MAX_CITY),
      subject: clean(input.subject).slice(0, MAX_SUBJECT),
      equipmentInterest: clean(input.equipmentInterest).slice(0, MAX_PRODUCT_NAME),
      resolvedProductName: resolvedProductName.slice(0, MAX_PRODUCT_NAME),
      message: message.slice(0, MAX_MESSAGE),
      source: normalizeInquirySource(input.source),
      productId: clean(input.productId) || undefined,
      productName: clean(input.productName) || undefined,
      estimatedBudget,
      quantity: normalizeQuantity(input.quantity),
    },
  };
}

/**
 * Deterministic duplicate-detection key for an enquiry.
 * Two submissions with the same email + phone + (normalised) message within the
 * dedupe window are treated as the same enquiry (double-click / retry / refresh).
 * Phone numbers are normalised through normalizePhoneNumber so "+91 98765 43210"
 * and "09876543210" produce the same key.
 */
export function buildInquiryDedupeKey(input: {
  email?: string;
  phone?: string;
  message?: string;
  productId?: string;
}): string {
  const email = String(input.email || '').trim().toLowerCase();
  const phoneCheck = normalizePhoneNumber(input.phone);
  const phone = phoneCheck.valid
    ? phoneCheck.normalized
    : String(input.phone || '').replace(/\D/g, '');
  const message = String(input.message || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  return `${email}|${phone}|${String(input.productId || '').trim()}|${message}`;
}

/**
 * Persistent duplicate check: does a recent CRM lead match this enquiry
 * (same email + normalised phone + same requirements) inside the window?
 * Used alongside the in-memory guard so a PM2 restart can't bypass dedupe.
 */
export function isDuplicateRecentLead(
  leads: Array<{ email?: string; phone?: string; requirements?: string; createdAt?: string }>,
  input: { email: string; phone: string; message: string },
  nowMs: number = Date.now(),
  windowMs: number = 2 * 60 * 1000
): boolean {
  const email = input.email.trim().toLowerCase();
  const phone = normalizePhoneNumber(input.phone).normalized || input.phone.replace(/\D/g, '');
  const message = input.message.trim().toLowerCase();
  return leads.some((l) => {
    const createdMs = new Date(String(l.createdAt || '')).getTime();
    if (!Number.isFinite(createdMs) || nowMs - createdMs > windowMs) return false;
    return (
      String(l.email || '').trim().toLowerCase() === email &&
      String(l.phone || '').replace(/\D/g, '') === phone &&
      String(l.requirements || '').trim().toLowerCase() === message
    );
  });
}
