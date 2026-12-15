import React, { useMemo } from 'react';
import { WhatsAppChatSettings } from '../../types';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_CHAT_SETTINGS,
  formatWhatsAppDisplayNumber,
  getCurrentPageDisplayUrl,
  resolveWebsitePageName,
} from '../../utils/whatsappChat';

interface FloatingWhatsAppButtonProps {
  config?: WhatsAppChatSettings | null;
  activeView?: string;
  activeCategory?: string;
  /** When true, renders inside a relative Super Admin preview canvas instead of fixed to viewport */
  previewMode?: boolean;
  /** Optional explicit page name override for preview */
  previewPageName?: string;
}

/**
 * Recognizable official WhatsApp vector emblem (pure white glyph).
 */
export const OfficialWhatsAppIcon: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M16.004 2.667C8.647 2.667 2.667 8.647 2.667 16c0 2.353.615 4.651 1.782 6.678L2.667 29.333l6.826-1.79A13.277 13.277 0 0 0 16.004 29.333c7.357 0 13.329-5.98 13.329-13.333 0-7.353-5.972-13.333-13.329-13.333Zm0 24.415a11.04 11.04 0 0 1-5.635-1.545l-.404-.24-4.051 1.062 1.081-3.949-.263-.419a11.028 11.028 0 0 1-1.693-5.887c0-6.106 4.971-11.073 11.08-11.073 2.957 0 5.736 1.153 7.826 3.245a11.003 11.003 0 0 1 3.243 7.832c-.002 6.107-4.973 11.074-11.084 11.074Zm6.078-8.294c-.333-.167-1.971-.973-2.276-1.084-.305-.111-.528-.167-.75.167-.222.333-.861 1.084-1.055 1.306-.195.222-.389.25-.722.083-.333-.167-1.407-.519-2.68-1.653-.991-.884-1.66-1.975-1.854-2.309-.195-.333-.021-.514.146-.68.15-.149.333-.389.5-.583.167-.195.222-.333.333-.556.111-.222.056-.417-.028-.583-.083-.167-.75-1.806-1.028-2.473-.271-.65-.546-.562-.75-.572-.194-.01-.417-.012-.639-.012-.222 0-.583.083-.889.417-.305.333-1.166 1.14-1.166 2.779 0 1.639 1.194 3.223 1.361 3.445.167.222 2.35 3.588 5.694 5.032.796.344 1.417.549 1.901.703.799.254 1.526.218 2.1.132.641-.096 1.971-.806 2.249-1.584.278-.778.278-1.445.194-1.584-.083-.139-.305-.222-.638-.389Z"
      fill="currentColor"
    />
  </svg>
);

export const FloatingWhatsAppButton: React.FC<FloatingWhatsAppButtonProps> = ({
  config,
  activeView = 'home',
  activeCategory,
  previewMode = false,
  previewPageName,
}) => {
  const effective: WhatsAppChatSettings = useMemo(
    () => ({
      ...DEFAULT_WHATSAPP_CHAT_SETTINGS,
      ...(config || {}),
    }),
    [config]
  );

  const pageName = useMemo(
    () => previewPageName || resolveWebsitePageName(activeView, activeCategory),
    [previewPageName, activeView, activeCategory]
  );

  const chatUrl = useMemo(() => {
    const pageUrl = previewMode ? 'www.kitchkraft.in' : getCurrentPageDisplayUrl();
    return buildWhatsAppChatUrl({
      phoneNumber: effective.phoneNumber,
      baseMessage: effective.defaultMessage,
      pageName,
      pageUrl,
      includePageContext: effective.includePageContext !== false,
    });
  }, [
    effective.phoneNumber,
    effective.defaultMessage,
    effective.includePageContext,
    pageName,
    previewMode,
  ]);

  if (!effective.enabled && !previewMode) {
    return null;
  }

  const isLeft = effective.position === 'bottom-left';
  const showChatTalkAnim = Boolean(effective.chatTalkAnimationEnabled);
  const showPulse = Boolean(effective.pulseEffectEnabled);
  const halfSeconds = Math.min(8, Math.max(1, Number(effective.animationSpeedSeconds) || 2));
  const fullCycleSeconds = Number((halfSeconds * 2).toFixed(2));
  const displayPhone = formatWhatsAppDisplayNumber(effective.phoneNumber);

  const positionClass = previewMode
    ? isLeft
      ? 'absolute bottom-4 left-4 z-20'
      : 'absolute bottom-4 right-4 z-20'
    : isLeft
    ? 'fixed bottom-4 left-4 sm:bottom-5 sm:left-5 md:bottom-6 md:left-6 z-40'
    : 'fixed bottom-4 right-4 sm:bottom-5 sm:right-5 md:bottom-6 md:right-6 z-40';

  return (
    <div
      className={`kk-wa-floating-root ${positionClass}`}
      style={{ '--kk-wa-cycle': `${fullCycleSeconds}s` } as React.CSSProperties}
      data-testid={previewMode ? 'whatsapp-floating-preview' : 'whatsapp-floating-button'}
    >
      <a
        href={chatUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Chat with KitchKraft Industries on WhatsApp (${displayPhone})`}
        title={`Chat on WhatsApp (${displayPhone})`}
        className={`kk-wa-stage ${isLeft ? 'kk-wa-stage--left' : 'kk-wa-stage--right'} group select-none cursor-pointer`}
      >
        {/* STATE 1: OFFICIAL WHATSAPP LOGO CIRCLE */}
        <span className={`kk-wa-layer ${showChatTalkAnim ? 'kk-wa-anim-logo' : ''}`}>
          <span
            className={`kk-wa-logo-btn w-[50px] h-[50px] sm:w-[56px] sm:h-[56px] md:w-[60px] md:h-[60px] text-white ${
              showPulse ? 'kk-wa-glow-blink' : ''
            }`}
          >
            {showPulse && <span className="kk-wa-pulse-halo" aria-hidden="true" />}
            <OfficialWhatsAppIcon className="w-[27px] h-[27px] sm:w-[30px] sm:h-[30px] md:w-[32px] md:h-[32px] relative z-10 drop-shadow-sm" />
          </span>
        </span>

        {/* STATE 2: CHAT TALK PREMIUM GREEN & WHITE CHAT BUBBLE */}
        {showChatTalkAnim && (
          <span className="kk-wa-layer kk-wa-anim-chat">
            <span
              className={`kk-wa-chat-bubble ${
                isLeft ? 'kk-wa-chat-bubble--left' : 'kk-wa-chat-bubble--right'
              } ${
                showPulse ? 'kk-wa-glow-blink' : ''
              } h-[46px] sm:h-[50px] md:h-[54px] px-3.5 sm:px-4 md:px-[18px]`}
            >
              {showPulse && <span className="kk-wa-pulse-halo" aria-hidden="true" />}
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white text-[#128C4A] inline-flex items-center justify-center shrink-0 shadow-xs relative z-10">
                <OfficialWhatsAppIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </span>
              <span className="text-[11px] sm:text-xs md:text-[13px] font-extrabold tracking-[0.06em] uppercase text-white whitespace-nowrap leading-none relative z-10">
                CHAT TALK
              </span>
            </span>
          </span>
        )}
      </a>
    </div>
  );
};
