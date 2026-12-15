import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getOppositeCornerPosition,
  resolveChatbotOppositePosition,
} from './floatingPosition';

describe('floatingPosition opposite-side resolver', () => {
  it('places AI chatbot bottom-left when WhatsApp is bottom-right', () => {
    assert.equal(getOppositeCornerPosition('bottom-right'), 'bottom-left');
    assert.equal(
      resolveChatbotOppositePosition({
        whatsappConfig: { position: 'bottom-right' },
      }),
      'bottom-left'
    );
  });

  it('places AI chatbot bottom-right when WhatsApp is bottom-left', () => {
    assert.equal(getOppositeCornerPosition('bottom-left'), 'bottom-right');
    assert.equal(
      resolveChatbotOppositePosition({
        whatsappConfig: { position: 'bottom-left' },
      }),
      'bottom-right'
    );
  });

  it('prioritizes actual DOM-detected WhatsApp position over config fallback', () => {
    assert.equal(
      resolveChatbotOppositePosition({
        whatsappConfig: { position: 'bottom-right' },
        domDetectedWhatsAppPosition: 'bottom-left',
      }),
      'bottom-right'
    );
    assert.equal(
      resolveChatbotOppositePosition({
        whatsappConfig: { position: 'bottom-left' },
        domDetectedWhatsAppPosition: 'bottom-right',
      }),
      'bottom-left'
    );
  });

  it('falls back cleanly when config is undefined', () => {
    assert.equal(
      resolveChatbotOppositePosition({
        whatsappConfig: undefined,
        domDetectedWhatsAppPosition: null,
      }),
      'bottom-left'
    );
  });
});
