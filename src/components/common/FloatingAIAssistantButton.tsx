import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Loader2, RotateCcw, Send, X } from 'lucide-react';
import { WhatsAppChatSettings } from '../../types';
import { api } from '../../utils/api';
import {
  detectRenderedWhatsAppPlacement,
  FloatingCornerPosition,
  resolveChatbotOppositePosition,
} from '../../utils/floatingPosition';
import { resolveWebsitePageName } from '../../utils/whatsappChat';

interface FloatingAIAssistantButtonProps {
  whatsappConfig?: WhatsAppChatSettings | null;
  activeView?: string;
  activeCategory?: string;
  onNavigate?: (view: string, params?: any) => void;
  /** Hide temporarily while fullscreen welcome overlay is open */
  hidden?: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  failedPrompt?: string;
}

const QUICK_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Commercial Kitchen Ranges',
    prompt: 'What commercial kitchen cooking ranges and SS 304 equipment does KitchKraft manufacture?',
  },
  {
    label: 'Ice Cream Plant Setup',
    prompt: 'Tell me about your Small Scale, Medium Scale, and Mobile Freezer ice cream machinery options.',
  },
  {
    label: 'Quotation & Offices',
    prompt: 'How can I request a custom kitchen layout quotation or contact your factory and offices?',
  },
];

const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'kk-ai-welcome',
  role: 'assistant',
  text: 'Welcome to KitchKraft Industries. Ask me about our AISI 304 commercial kitchen equipment, ice cream plant machinery, turnkey fabrication, or how to request a factory quotation.',
};

/**
 * Custom KitchKraft-branded AI emblem combining a precision industrial gear motif
 * with a clean geometric AI core mark.
 */
export const KitchKraftAIIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Precision industrial gear ring */}
    <path
      d="M14 2.75L15.65 4.85C16.25 4.95 16.82 5.1 17.36 5.32L19.72 4.35L21.55 6.18L20.58 8.54C20.8 9.08 20.95 9.65 21.05 10.25L23.15 11.9V14.5L21.05 16.15C20.95 16.75 20.8 17.32 20.58 17.86L21.55 20.22L19.72 22.05L17.36 21.08C16.82 21.3 16.25 21.45 15.65 21.55L14 23.65H11.4L9.75 21.55C9.15 21.45 8.58 21.3 8.04 21.08L5.68 22.05L3.85 20.22L4.82 17.86C4.6 17.32 4.45 16.75 4.35 16.15L2.25 14.5V11.9L4.35 10.25C4.45 9.65 4.6 9.08 4.82 8.54L3.85 6.18L5.68 4.35L8.04 5.32C8.58 5.1 9.15 4.95 9.75 4.85L11.4 2.75H14Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    {/* Crisp geometric AI star core */}
    <path
      d="M12.7 8.4L13.85 11.75L17.2 12.9L13.85 14.05L12.7 17.4L11.55 14.05L8.2 12.9L11.55 11.75L12.7 8.4Z"
      fill="#34D399"
    />
    {/* Secondary assistant signal node */}
    <circle cx="22.8" cy="22.2" r="2.1" fill="#34D399" />
  </svg>
);

export const FloatingAIAssistantButton: React.FC<FloatingAIAssistantButtonProps> = ({
  whatsappConfig,
  activeView = 'home',
  activeCategory,
  onNavigate,
  hidden = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME_MESSAGE]);

  const [domWhatsAppSide, setDomWhatsAppSide] = useState<FloatingCornerPosition | null>(null);
  const [domBottomOffsetPx, setDomBottomOffsetPx] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const pageName = useMemo(
    () => resolveWebsitePageName(activeView, activeCategory),
    [activeView, activeCategory]
  );

  // Inspect actual rendered WhatsApp button in the DOM to dynamically guarantee opposite-side placement
  const syncWithRenderedWhatsApp = useCallback(() => {
    const detected = detectRenderedWhatsAppPlacement();
    setDomWhatsAppSide(detected.position);
    setDomBottomOffsetPx(detected.bottomOffsetPx);
  }, []);

  useEffect(() => {
    syncWithRenderedWhatsApp();
    const rafId = window.requestAnimationFrame(syncWithRenderedWhatsApp);

    const handleResize = () => syncWithRenderedWhatsApp();
    window.addEventListener('resize', handleResize);

    const observer = new MutationObserver(() => {
      syncWithRenderedWhatsApp();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      observer.disconnect();
    };
  }, [syncWithRenderedWhatsApp, whatsappConfig?.position, whatsappConfig?.enabled, activeView]);

  const chatbotCorner: FloatingCornerPosition = useMemo(
    () =>
      resolveChatbotOppositePosition({
        whatsappConfig,
        domDetectedWhatsAppPosition: domWhatsAppSide,
      }),
    [whatsappConfig, domWhatsAppSide]
  );

  const isBottomLeft = chatbotCorner === 'bottom-left';

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: trimmed,
      };

      const historyPayload = messages
        .filter((m) => !m.isError && m.id !== INITIAL_WELCOME_MESSAGE.id)
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userMsg]);
      setInputValue('');
      setIsSending(true);

      try {
        const result = await api.askKitchKraftAssistant({
          message: trimmed,
          history: historyPayload,
          pageContext: pageName,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: result.reply,
          },
        ]);
      } catch (err: any) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text:
              err?.message ||
              'Unable to reach KitchKraft AI right now. Please try again or contact our team on WhatsApp.',
            isError: true,
            failedPrompt: trimmed,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [isSending, messages, pageName]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue);
  };

  const handleResetChat = () => {
    setMessages([INITIAL_WELCOME_MESSAGE]);
    setInputValue('');
  };

  if (hidden) {
    return null;
  }

  // Match WhatsApp's exact bottom offset and edge spacing on opposite corner
  const triggerPositionClass = isBottomLeft
    ? 'fixed bottom-4 left-4 sm:bottom-5 sm:left-5 md:bottom-6 md:left-6 z-40'
    : 'fixed bottom-4 right-4 sm:bottom-5 sm:right-5 md:bottom-6 md:right-6 z-40';

  const panelPositionClass = isBottomLeft
    ? 'fixed bottom-[72px] left-4 sm:bottom-[82px] sm:left-5 md:bottom-[90px] md:left-6 z-40'
    : 'fixed bottom-[72px] right-4 sm:bottom-[82px] sm:right-5 md:bottom-[90px] md:right-6 z-40';

  // Keep consistent bottom height if WhatsApp's measured bottom offset differs subtly
  const triggerInlineStyle: React.CSSProperties | undefined =
    domBottomOffsetPx !== null && domBottomOffsetPx >= 12 && domBottomOffsetPx <= 48
      ? { bottom: `${domBottomOffsetPx}px` }
      : undefined;

  return (
    <>
      {/* Expandable KitchKraft AI Chat Panel (Anchored cleanly on the AI button's side) */}
      {isOpen && (
        <section
          id="kitchkraft-ai-chat-panel"
          role="dialog"
          aria-label="KitchKraft AI Assistant Chat"
          data-testid="kitchkraft-ai-chat-panel"
          data-position={chatbotCorner}
          className={`${panelPositionClass} w-[min(368px,calc(100vw-2rem))] max-h-[min(520px,calc(100vh-148px))] flex flex-col rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#0B2D5C] text-white border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/10 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <KitchKraftAIIcon className="w-5 h-5 text-white" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold tracking-tight text-white truncate leading-tight">
                  KitchKraft AI Assistant
                </h2>
                <p className="text-[11px] text-slate-300 truncate leading-tight mt-0.5">
                  Equipment, Plant Setup &amp; Quotes
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                aria-label="Start new conversation"
                title="Reset conversation"
                className="w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close KitchKraft AI chat"
                data-testid="kitchkraft-ai-close-btn"
                className="w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-[#07834B] text-white rounded-br-sm'
                        : msg.isError
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800 rounded-bl-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-bl-sm shadow-2xs'
                    }`}
                  >
                    {msg.text}
                    {msg.isError && msg.failedPrompt && (
                      <div className="mt-2 pt-2 border-t border-rose-200/70 dark:border-rose-800/70">
                        <button
                          type="button"
                          onClick={() => void sendMessage(msg.failedPrompt!)}
                          className="text-xs font-semibold text-rose-700 dark:text-rose-300 underline hover:no-underline cursor-pointer"
                        >
                          Retry message
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#07834B]" />
                  <span>Preparing answer...</span>
                </div>
              </div>
            )}

            {/* Quick-start suggestions on first open */}
            {messages.length === 1 && !isSending && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Quick questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendMessage(item.prompt)}
                      className="text-left text-xs font-medium px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-[#07834B] hover:text-[#07834B] dark:hover:text-emerald-400 transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Page Shortcuts */}
          {onNavigate && (
            <div className="px-3.5 py-2 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Explore:
              </span>
              <div className="flex items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('products');
                    setIsOpen(false);
                  }}
                  className="inline-flex items-center gap-0.5 font-semibold text-[#0B2D5C] dark:text-slate-200 hover:text-[#07834B] whitespace-nowrap cursor-pointer"
                >
                  Catalog <ArrowUpRight className="w-3 h-3" />
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('ice-cream-machinery');
                    setIsOpen(false);
                  }}
                  className="inline-flex items-center gap-0.5 font-semibold text-[#0B2D5C] dark:text-slate-200 hover:text-[#07834B] whitespace-nowrap cursor-pointer"
                >
                  Ice Cream Plant <ArrowUpRight className="w-3 h-3" />
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('contact');
                    setIsOpen(false);
                  }}
                  className="inline-flex items-center gap-0.5 font-semibold text-[#07834B] dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Request Quote <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about machines, specs, quotes..."
              maxLength={1000}
              disabled={isSending}
              aria-label="Type your message to KitchKraft AI Assistant"
              data-testid="kitchkraft-ai-input"
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 text-xs sm:text-[13px] border border-transparent focus:border-[#07834B] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={isSending || !inputValue.trim()}
              aria-label="Send message"
              data-testid="kitchkraft-ai-send-btn"
              className="w-10 h-10 rounded-xl bg-[#07834B] hover:bg-[#066B3D] disabled:opacity-45 disabled:cursor-not-allowed text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </section>
      )}

      {/* Floating Trigger Button — Automatically positioned on the EXACT OPPOSITE corner of WhatsApp */}
      <div
        className={triggerPositionClass}
        style={triggerInlineStyle}
        data-testid="kitchkraft-ai-floating-root"
        data-position={chatbotCorner}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="kitchkraft-ai-chat-panel"
          aria-label={isOpen ? 'Close Ask KitchKraft AI' : 'Ask KitchKraft AI'}
          data-testid="kitchkraft-ai-floating-button"
          className="group h-[46px] sm:h-[50px] md:h-[54px] px-3 sm:px-4 md:px-[18px] rounded-full bg-gradient-to-r from-[#0B2D5C] to-[#0E3A73] hover:from-[#08244A] hover:to-[#07834B] text-white border border-emerald-400/50 shadow-[0_8px_24px_rgba(11,45,92,0.34)] hover:shadow-[0_10px_28px_rgba(7,131,75,0.36)] inline-flex items-center gap-2 sm:gap-2.5 transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07834B] focus-visible:ring-offset-2 select-none cursor-pointer"
        >
          <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/12 border border-white/20 inline-flex items-center justify-center shrink-0">
            {isOpen ? (
              <X className="w-4 h-4 text-white" />
            ) : (
              <KitchKraftAIIcon className="w-4 h-4 sm:w-[19px] sm:h-[19px] text-white" />
            )}
          </span>
          <span className="text-[11px] sm:text-xs md:text-[13px] font-bold tracking-[0.02em] text-white whitespace-nowrap shrink-0 leading-none">
            Ask KitchKraft AI
          </span>
        </button>
      </div>
    </>
  );
};
