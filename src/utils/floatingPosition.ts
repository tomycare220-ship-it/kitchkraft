import { WhatsAppButtonPosition, WhatsAppChatSettings } from '../types';
import { DEFAULT_WHATSAPP_CHAT_SETTINGS } from './whatsappChat';

export type FloatingCornerPosition = 'bottom-left' | 'bottom-right';

/**
 * Returns the exact horizontal opposite corner for a floating widget.
 * - If WhatsApp is bottom-right -> returns bottom-left
 * - If WhatsApp is bottom-left  -> returns bottom-right
 */
export function getOppositeCornerPosition(
  whatsappPosition: FloatingCornerPosition
): FloatingCornerPosition {
  return whatsappPosition === 'bottom-left' ? 'bottom-right' : 'bottom-left';
}

/**
 * Resolves the AI Chatbot's floating corner by inspecting:
 * 1. Actual DOM-measured position of the rendered WhatsApp button (if present),
 * 2. Otherwise the live configured WhatsAppChatSettings position,
 * 3. Otherwise DEFAULT_WHATSAPP_CHAT_SETTINGS.position.
 * Never hardcodes or assumes WhatsApp is always on one side.
 */
export function resolveChatbotOppositePosition(options: {
  whatsappConfig?: Partial<WhatsAppChatSettings> | null;
  domDetectedWhatsAppPosition?: FloatingCornerPosition | null;
}): FloatingCornerPosition {
  if (
    options.domDetectedWhatsAppPosition === 'bottom-left' ||
    options.domDetectedWhatsAppPosition === 'bottom-right'
  ) {
    return getOppositeCornerPosition(options.domDetectedWhatsAppPosition);
  }

  const configured: WhatsAppButtonPosition =
    options.whatsappConfig?.position === 'bottom-left' ||
    options.whatsappConfig?.position === 'bottom-right'
      ? options.whatsappConfig.position
      : DEFAULT_WHATSAPP_CHAT_SETTINGS.position;

  return getOppositeCornerPosition(configured);
}

/**
 * Inspects the actual rendered WhatsApp floating button in the browser DOM
 * and reports which side of the viewport it occupies plus its bottom offset.
 */
export function detectRenderedWhatsAppPlacement(): {
  position: FloatingCornerPosition | null;
  bottomOffsetPx: number | null;
} {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { position: null, bottomOffsetPx: null };
  }

  const waEl = document.querySelector<HTMLElement>('[data-testid="whatsapp-floating-button"]');
  if (!waEl) {
    return { position: null, bottomOffsetPx: null };
  }

  const style = window.getComputedStyle(waEl);
  const bottomVal = parseFloat(style.bottom);
  const stableBottomOffsetPx = Number.isFinite(bottomVal) ? Math.round(bottomVal) : null;

  const rect = waEl.getBoundingClientRect();
  if (rect.width <= 0 && rect.height <= 0) {
    // Fallback to computed CSS left/right if element is currently animating or hidden
    const leftVal = parseFloat(style.left);
    const rightVal = parseFloat(style.right);
    const position: FloatingCornerPosition | null =
      !Number.isNaN(leftVal) && (Number.isNaN(rightVal) || leftVal < rightVal)
        ? 'bottom-left'
        : !Number.isNaN(rightVal)
        ? 'bottom-right'
        : null;
    return {
      position,
      bottomOffsetPx: stableBottomOffsetPx,
    };
  }

  const centerX = rect.left + rect.width / 2;
  const viewportMidX = window.innerWidth / 2;
  const position: FloatingCornerPosition = centerX < viewportMidX ? 'bottom-left' : 'bottom-right';
  const bottomOffsetPx =
    stableBottomOffsetPx !== null
      ? stableBottomOffsetPx
      : Math.max(0, Math.round(window.innerHeight - rect.bottom));

  return { position, bottomOffsetPx };
}
