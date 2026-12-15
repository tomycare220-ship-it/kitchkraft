import { WhatsAppButtonPosition, WhatsAppChatSettings } from '../types';

export const OFFICIAL_WHATSAPP_NUMBER = '+91 9431892187';
export const OFFICIAL_WHATSAPP_DIGITS = '919431892187';
export const OFFICIAL_WHATSAPP_DEFAULT_MESSAGE =
  'Hello KitchKraft Industries, I visited your website and would like to know more about your products and services. Please assist me.';
export const OFFICIAL_WEBSITE_DISPLAY_HOST = 'www.kitchkraft.in';

export const DEFAULT_WHATSAPP_CHAT_SETTINGS: WhatsAppChatSettings = {
  enabled: true,
  phoneNumber: OFFICIAL_WHATSAPP_NUMBER,
  defaultMessage: OFFICIAL_WHATSAPP_DEFAULT_MESSAGE,
  chatTalkAnimationEnabled: true,
  pulseEffectEnabled: true,
  animationSpeedSeconds: 2,
  position: 'bottom-right',
  includePageContext: true,
};

/**
 * Strips spaces, hyphens, parentheses, and leading `+` from a phone number
 * for the official WhatsApp click-to-chat URL format (`https://wa.me/<digits>`).
 * Automatically prepends India country code `91` when a 10-digit local number is supplied.
 */
export function normalizeWhatsAppDigits(rawPhone?: string): string {
  const digitsOnly = String(rawPhone || '').replace(/\D/g, '');
  if (!digitsOnly) return OFFICIAL_WHATSAPP_DIGITS;
  // Strip leading 00 international prefix if entered
  const withoutIntlPrefix = digitsOnly.startsWith('00') ? digitsOnly.slice(2) : digitsOnly;
  // Handle 10-digit Indian mobile numbers or 0-prefixed 11-digit Indian numbers
  if (withoutIntlPrefix.length === 10) {
    return `91${withoutIntlPrefix}`;
  }
  if (withoutIntlPrefix.length === 11 && withoutIntlPrefix.startsWith('0')) {
    return `91${withoutIntlPrefix.slice(1)}`;
  }
  return withoutIntlPrefix;
}

/**
 * Formats a normalized phone string for clean human display (e.g. `+91 9431892187`).
 */
export function formatWhatsAppDisplayNumber(rawPhone?: string): string {
  const trimmed = String(rawPhone || '').trim();
  const digits = normalizeWhatsAppDigits(trimmed);
  if (digits.startsWith('91') && digits.length === 12) {
    return `+91 ${digits.slice(2)}`;
  }
  return `+${digits}`;
}

/**
 * Validates and sanitizes incoming WhatsApp chat settings on both client and server.
 */
export function validateAndSanitizeWhatsAppSettings(
  input: Partial<WhatsAppChatSettings> | undefined,
  fallback: WhatsAppChatSettings = DEFAULT_WHATSAPP_CHAT_SETTINGS
): { valid: boolean; errors: string[]; sanitized: WhatsAppChatSettings } {
  const errors: string[] = [];
  const rawPhone =
    typeof input?.phoneNumber === 'string' ? input.phoneNumber.trim() : fallback.phoneNumber;

  const cleanedDigits = String(rawPhone || '').replace(/\D/g, '');
  const normalizedDigits = normalizeWhatsAppDigits(rawPhone);

  if (!rawPhone || cleanedDigits.length < 10 || normalizedDigits.length < 10 || normalizedDigits.length > 15) {
    errors.push(
      'Please enter a valid WhatsApp Business phone number with country code (e.g. +91 9431892187).'
    );
  }

  // Strip ASCII control chars except newline/tab
  const rawMsg =
    typeof input?.defaultMessage === 'string'
      ? input.defaultMessage.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim()
      : fallback.defaultMessage;

  if (!rawMsg) {
    errors.push('Default welcome message cannot be empty.');
  } else if (rawMsg.length > 600) {
    errors.push('Default welcome message must be 600 characters or fewer.');
  }

  const parsedSpeed =
    input?.animationSpeedSeconds !== undefined
      ? Number(input.animationSpeedSeconds)
      : fallback.animationSpeedSeconds;
  const clampedSpeed = Number.isFinite(parsedSpeed)
    ? Math.min(8, Math.max(1, Number(parsedSpeed.toFixed(1))))
    : DEFAULT_WHATSAPP_CHAT_SETTINGS.animationSpeedSeconds;

  const rawPos = input?.position ?? fallback.position;
  const validPosition: WhatsAppButtonPosition =
    rawPos === 'bottom-left' ? 'bottom-left' : 'bottom-right';

  const sanitized: WhatsAppChatSettings = {
    enabled:
      typeof input?.enabled === 'boolean' ? input.enabled : fallback.enabled,
    phoneNumber:
      errors.length === 0 ? formatWhatsAppDisplayNumber(rawPhone) : fallback.phoneNumber,
    defaultMessage:
      rawMsg && rawMsg.length <= 600 ? rawMsg : fallback.defaultMessage,
    chatTalkAnimationEnabled:
      typeof input?.chatTalkAnimationEnabled === 'boolean'
        ? input.chatTalkAnimationEnabled
        : fallback.chatTalkAnimationEnabled,
    pulseEffectEnabled:
      typeof input?.pulseEffectEnabled === 'boolean'
        ? input.pulseEffectEnabled
        : fallback.pulseEffectEnabled,
    animationSpeedSeconds: clampedSpeed,
    position: validPosition,
    includePageContext:
      typeof input?.includePageContext === 'boolean'
        ? input.includePageContext
        : fallback.includePageContext ?? true,
    updatedAt: input?.updatedAt ?? fallback.updatedAt,
    updatedBy: input?.updatedBy ?? fallback.updatedBy,
  };

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

/**
 * Resolves a human-readable KitchKraft website page name from the active SPA view.
 */
export function resolveWebsitePageName(activeView: string, category?: string): string {
  switch (activeView) {
    case 'home':
      return 'Home';
    case 'about':
      return 'About Us';
    case 'catalog':
      if (category && category !== 'all') {
        const pretty = category
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase());
        return `Products (${pretty})`;
      }
      return 'Products';
    case 'ice-cream-machine':
      return 'Ice Cream Machine';
    case 'industrial-machinery':
      return 'Industrial Machinery';
    case '3d-showcase':
      return '3D Showroom';
    case '3d-planner':
      return '3D Kitchen Setup Planner';
    case 'contact':
      return 'Contact Us';
    case 'projects':
      return 'Turnkey Projects';
    case 'checkout':
      return 'Checkout';
    case 'payment':
      return 'Order Payment';
    case 'customer-portal':
      return 'Customer Portal';
    case 'verify-invoice':
      return 'Invoice Verification';
    default:
      return 'KitchKraft Website';
  }
}

/**
 * Builds the complete prefilled customer message with optional current page name and URL.
 */
export function buildWhatsAppPrefilledMessage(options: {
  baseMessage?: string;
  pageName?: string;
  pageUrl?: string;
  includePageContext?: boolean;
}): string {
  const base = (options.baseMessage || OFFICIAL_WHATSAPP_DEFAULT_MESSAGE).trim();
  if (options.includePageContext === false) {
    return base;
  }

  const lines: string[] = [base];
  const contextLines: string[] = [];

  if (options.pageName && options.pageName.trim()) {
    contextLines.push(`Page: ${options.pageName.trim()}`);
  }
  const cleanUrl = (options.pageUrl || '').trim();
  if (cleanUrl) {
    contextLines.push(`Website: ${cleanUrl}`);
  } else {
    contextLines.push(`Website: ${OFFICIAL_WEBSITE_DISPLAY_HOST}`);
  }

  if (contextLines.length > 0) {
    lines.push('', ...contextLines);
  }
  return lines.join('\n');
}

/**
 * Builds the official WhatsApp click-to-chat URL (`https://wa.me/<countrycode><number>?text=...`)
 * with properly URL-encoded prefilled customer enquiry text.
 */
export function buildWhatsAppChatUrl(options: {
  phoneNumber?: string;
  baseMessage?: string;
  pageName?: string;
  pageUrl?: string;
  includePageContext?: boolean;
}): string {
  const digits = normalizeWhatsAppDigits(options.phoneNumber);
  const fullMessage = buildWhatsAppPrefilledMessage({
    baseMessage: options.baseMessage,
    pageName: options.pageName,
    pageUrl: options.pageUrl,
    includePageContext: options.includePageContext,
  });
  return `https://wa.me/${digits}?text=${encodeURIComponent(fullMessage)}`;
}

/**
 * Safely derives a clean current page URL for the prefilled WhatsApp message.
 * Uses the real browser location when running on a public domain or preview URL,
 * falling back cleanly to `www.kitchkraft.in` for localhost.
 */
export function getCurrentPageDisplayUrl(): string {
  if (typeof window === 'undefined' || !window.location) {
    return OFFICIAL_WEBSITE_DISPLAY_HOST;
  }
  try {
    const { hostname, href } = window.location;
    if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0') {
      return OFFICIAL_WEBSITE_DISPLAY_HOST;
    }
    return href;
  } catch {
    return OFFICIAL_WEBSITE_DISPLAY_HOST;
  }
}
