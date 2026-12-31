import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  GitCompareArrows,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  WhatsAppChatSettings,
  Category,
  Product,
  UserSession,
} from '../../types';
import { api } from '../../utils/api';
import {
  detectRenderedWhatsAppPlacement,
  FloatingCornerPosition,
  resolveChatbotOppositePosition,
} from '../../utils/floatingPosition';
import { resolveWebsitePageName } from '../../utils/whatsappChat';
import {
  AiComparisonTable,
  AiEnquiryDraft,
  AiLanguage,
  AiProductCard,
  detectLanguage,
} from '../../utils/aiShoppingEngine';

interface FloatingAIAssistantButtonProps {
  whatsappConfig?: WhatsAppChatSettings | null;
  activeView?: string;
  activeCategory?: string;
  onNavigate?: (view: string, params?: any) => void;
  /** Hide temporarily while fullscreen welcome overlay is open */
  hidden?: boolean;
  /** Live catalog + user context so every action connects to existing KitchKraft systems */
  products?: Product[];
  categories?: Category[];
  currentUser?: UserSession | null;
  onAddToCart?: (product: Product, quantity?: number) => void | Promise<void>;
  onBuyNow?: (product: Product, quantity?: number) => void | Promise<void>;
  onViewProduct?: (product: Product) => void;
  onToggleCompare?: (product: Product) => void;
  compareIds?: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  failedPrompt?: string;
  language?: AiLanguage;
  products?: AiProductCard[];
  comparison?: AiComparisonTable | null;
  enquiryDraft?: AiEnquiryDraft | null;
  attachedImagePreview?: string;
  spoken?: boolean;
  /** Reply came from the live catalog fallback (AI model quota/timeout) */
  fallback?: boolean;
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

const WELCOME_TEXT_BY_LANG: Record<AiLanguage, string> = {
  en: 'Welcome to KitchKraft Industries. I am your AI Shopping Assistant — ask me about commercial kitchen equipment, bakery machinery, ice cream plants, refrigeration or custom fabrication. You can type, speak, upload a photo or use your camera.',
  hi: 'किचक्राफ्ट इंडस्ट्रीज़ में आपका स्वागत है। मैं आपका AI शॉपिंग असिस्टेंट हूँ — कमर्शियल किचन उपकरण, बेकरी मशीन, आइस क्रीम प्लांट, रेफ्रिजरेशन या कस्टम फैब्रिकेशन के बारे में पूछिए। आप टाइप कर सकते हैं, बोल सकते हैं, फोटो अपलोड कर सकते हैं या कैमरा इस्तेमाल कर सकते हैं।',
  hinglish:
    'KitchKraft Industries mein aapka swagat hai. Main aapka AI Shopping Assistant hoon — commercial kitchen equipment, bakery machines, ice cream plants, refrigeration ya custom fabrication ke baare mein puchhiye. Aap type kar sakte hain, bol sakte hain, photo upload kar sakte hain ya camera use kar sakte hain.',
};

const LANGUAGE_OPTIONS: Array<{ code: AiLanguage; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'hinglish', label: 'Hinglish' },
];

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function fileToBase64(file: File): Promise<{ mimeType: string; dataBase64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      resolve({
        mimeType: file.type === 'image/jpg' ? 'image/jpeg' : file.type,
        dataBase64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '',
        dataUrl,
      });
    };
    reader.readAsDataURL(file);
  });
}

function formatInr(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

function getSpeechRecognitionCtor(): any | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  return window.speechSynthesis;
}

function htmlLangFor(language: AiLanguage): string {
  if (language === 'hi') return 'hi-IN';
  if (language === 'hinglish') return 'hi-IN';
  return 'en-IN';
}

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
    <path
      d="M14 2.75L15.65 4.85C16.25 4.95 16.82 5.1 17.36 5.32L19.72 4.35L21.55 6.18L20.58 8.54C20.8 9.08 20.95 9.65 21.05 10.25L23.15 11.9V14.5L21.05 16.15C20.95 16.75 20.8 17.32 20.58 17.86L21.55 20.22L19.72 22.05L17.36 21.08C16.82 21.3 16.25 21.45 15.65 21.55L14 23.65H11.4L9.75 21.55C9.15 21.45 8.58 21.3 8.04 21.08L5.68 22.05L3.85 20.22L4.82 17.86C4.6 17.32 4.45 16.75 4.35 16.15L2.25 14.5V11.9L4.35 10.25C4.45 9.65 4.6 9.08 4.82 8.54L3.85 6.18L5.68 4.35L8.04 5.32C8.58 5.1 9.15 4.95 9.75 4.85L11.4 2.75H14Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path
      d="M12.7 8.4L13.85 11.75L17.2 12.9L13.85 14.05L12.7 17.4L11.55 14.05L8.2 12.9L11.55 11.75L12.7 8.4Z"
      fill="#34D399"
    />
    <circle cx="22.8" cy="22.2" r="2.1" fill="#34D399" />
  </svg>
);

/* ----------------------------------------------------------------------------
 * Enquiry confirmation form (always requires explicit customer confirmation)
 * -------------------------------------------------------------------------- */
const EnquiryConfirmationForm: React.FC<{
  draft: AiEnquiryDraft;
  defaultContact?: { name?: string; email?: string; phone?: string; companyName?: string };
  onSubmitted?: (message: string) => void;
  onCancel?: () => void;
}> = ({ draft, defaultContact, onSubmitted, onCancel }) => {
  const [name, setName] = useState(defaultContact?.name || '');
  const [email, setEmail] = useState(defaultContact?.email || '');
  const [phone, setPhone] = useState(defaultContact?.phone || '');
  const [companyName, setCompanyName] = useState(defaultContact?.companyName || '');
  const [city, setCity] = useState('');
  const [message, setMessage] = useState(draft.summary.replace(/^Customer message:\s*/i, ''));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError('Please enter your name, email and mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitProductInquiry({
        name: name.trim(),
        companyName: companyName.trim() || undefined,
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim() || undefined,
        equipmentInterest: draft.productName || draft.subject,
        productId: draft.productId,
        productName: draft.productName,
        source: 'Product Enquiry',
        requirements: `[${draft.kindLabel}] ${draft.subject}\n${message.trim()}`,
        website: websiteHoneypot,
      });
      setSubmitted(true);
      const emailSent = res.emailNotification?.status === 'sent';
      onSubmitted?.(
        emailSent
          ? 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.'
          : 'Thank you for contacting Kitchkraft. Our team will get back to you shortly. (Your enquiry is saved and visible to our sales team.)'
      );
    } catch (err: any) {
      // Preserve the entered details so the customer can retry.
      setError(
        err?.duplicate
          ? err.message || 'This enquiry was already submitted moments ago.'
          : err?.status === 429
          ? 'Too many enquiries from this connection. Please wait a moment and try again.'
          : err?.message || 'Could not submit your enquiry. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="mx-3 mt-1 mb-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-800">
        Thank you — your {draft.kindLabel.toLowerCase()} has been received and our team will contact you shortly.
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-3 mt-1 mb-1 rounded-xl border border-amber-300 bg-amber-50/90 p-2.5 space-y-2 text-[11px] text-slate-800"
      data-testid="ai-enquiry-confirmation-form"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-[#0B2D5C]">
          Confirm {draft.kindLabel} — {draft.subject}
        </p>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
            aria-label="Cancel enquiry"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <p className="text-[10.5px] text-slate-600">
        Review your details below. Nothing is sent until you press <strong>Confirm &amp; Send Enquiry</strong>.
      </p>
      {/* Honeypot field — hidden from real users. */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden opacity-0 pointer-events-none">
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={websiteHoneypot}
          onChange={(e) => setWebsiteHoneypot(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name *"
          maxLength={100}
          className="col-span-1 h-8 px-2 rounded-lg border border-slate-300 bg-white focus:border-[#07834B] focus:outline-none"
          required
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Mobile *"
          maxLength={20}
          className="col-span-1 h-8 px-2 rounded-lg border border-slate-300 bg-white focus:border-[#07834B] focus:outline-none"
          required
        />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email *"
          type="email"
          maxLength={120}
          className="col-span-2 h-8 px-2 rounded-lg border border-slate-300 bg-white focus:border-[#07834B] focus:outline-none"
          required
        />
        <input
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="Business name (optional)"
          maxLength={120}
          className="col-span-1 h-8 px-2 rounded-lg border border-slate-300 bg-white focus:border-[#07834B] focus:outline-none"
        />
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="City (optional)"
          maxLength={80}
          className="col-span-1 h-8 px-2 rounded-lg border border-slate-300 bg-white focus:border-[#07834B] focus:outline-none"
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={2}
          maxLength={800}
          placeholder="Requirements (optional details)"
          className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white focus:border-[#07834B] focus:outline-none resize-none"
        />
      </div>
      {error && <p className="text-[11px] text-rose-600 font-medium">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07834B] hover:bg-[#066B3D] disabled:opacity-50 text-white font-bold cursor-pointer"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
          Confirm &amp; Send Enquiry
        </button>
      </div>
    </form>
  );
};

/* ----------------------------------------------------------------------------
 * Product recommendation card
 * -------------------------------------------------------------------------- */
const AiProductCardView: React.FC<{
  card: AiProductCard;
  catalogProduct?: Product;
  isCompared?: boolean;
  onView?: () => void;
  onAddToCart?: () => void;
  onBuyNow?: () => void;
  onCompare?: () => void;
  onFindSimilar?: (card: AiProductCard) => void;
  onListen?: (card: AiProductCard) => void;
}> = ({ card, isCompared, onView, onAddToCart, onBuyNow, onCompare, onFindSimilar, onListen }) => {
  const verified = card.compatibilityStatus === 'Verified in Catalog';
  return (
    <div
      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden shadow-2xs"
      data-testid="ai-product-card"
      data-product-id={card.id}
    >
      <div className="flex gap-2.5 p-2.5">
        <div className="w-[74px] h-[74px] rounded-lg bg-slate-100 dark:bg-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
          {card.image ? (
            <img
              src={card.image}
              alt={card.name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="text-[10px] text-slate-400">No image</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
              {card.name}
            </p>
            <span
              title="Honest keyword + constraint matching score from the live catalog"
              className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200"
            >
              {card.matchingScore}% match
            </span>
          </div>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {card.brand} · SKU {card.sku} · {card.category}
          </p>
          <div className="flex items-baseline gap-1.5 mt-1 flex-wrap">
            {card.priceOnRequest ? (
              <span className="text-[12px] font-extrabold text-[#0B2D5C] dark:text-sky-300">
                Price on Request
              </span>
            ) : (
              <>
                <span className="text-[13px] font-extrabold text-[#0B2D5C] dark:text-sky-300">
                  {formatInr(card.price)}
                </span>
                {card.originalPrice > 0 && (
                  <span className="text-[10.5px] text-slate-400 line-through">
                    {formatInr(card.originalPrice)}
                  </span>
                )}
                {card.discountPercent > 0 && (
                  <span className="text-[10px] font-bold text-rose-600">
                    {card.discountPercent}% off
                  </span>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                card.availability === 'In Stock'
                  ? 'bg-emerald-50 text-emerald-700'
                  : card.availability === 'Out of Stock'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {card.availability}
              {card.availability === 'In Stock' ? ` · ${card.availableStock} available` : ''}
            </span>
            <span
              title={card.compatibilityNote}
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                verified ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {verified ? '✓ Verified in Catalog' : '⚠ Needs Compatibility Check'}
            </span>
          </div>
        </div>
      </div>

      {card.specifications.length > 0 && (
        <div className="px-2.5 pb-2 flex flex-wrap gap-1">
          {card.specifications.slice(0, 5).map((s) => (
            <span
              key={`${card.id}-${s.label}`}
              className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600"
            >
              <span className="font-semibold">{s.label}:</span> {s.value}
            </span>
          ))}
        </div>
      )}

      {/* Action buttons wired to existing KitchKraft systems */}
      <div className="px-2.5 pb-2.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={onView}
          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-[#0B2D5C] hover:bg-[#0A2549] text-white cursor-pointer"
        >
          View Product
        </button>
        {card.purchasable ? (
          <>
            <button
              type="button"
              onClick={onAddToCart}
              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-[#07834B] hover:bg-[#066B3D] text-white cursor-pointer"
            >
              Add to Cart
            </button>
            <button
              type="button"
              onClick={onBuyNow}
              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
            >
              Buy Now
            </button>
          </>
        ) : (
          <span className="text-[10.5px] px-2 py-1.5 text-amber-700 dark:text-amber-400 font-semibold">
            Enquiry only — request a quotation
          </span>
        )}
        <button
          type="button"
          onClick={onCompare}
          className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer inline-flex items-center gap-1 ${
            isCompared
              ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
              : 'border-slate-300 text-slate-700 dark:text-slate-200 hover:border-[#07834B]'
          }`}
        >
          <GitCompareArrows className="w-3 h-3" />
          {isCompared ? 'In Compare' : 'Compare'}
        </button>
        <button
          type="button"
          onClick={() => onFindSimilar?.(card)}
          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 dark:text-slate-200 hover:border-[#07834B] cursor-pointer"
        >
          Find Similar
        </button>
        <button
          type="button"
          onClick={() => onListen?.(card)}
          className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 dark:text-slate-200 hover:border-[#07834B] cursor-pointer inline-flex items-center gap-1"
        >
          <Volume2 className="w-3 h-3" />
          Listen
        </button>
      </div>
    </div>
  );
};

/* ----------------------------------------------------------------------------
 * Comparison table
 * -------------------------------------------------------------------------- */
const AiComparisonTableView: React.FC<{ table: AiComparisonTable }> = ({ table }) => (
  <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto" data-testid="ai-comparison-table">
    <table className="w-full text-[10.5px] border-collapse">
      <thead>
        <tr className="bg-slate-50">
          <th className="text-left font-bold text-slate-500 px-2 py-1.5 sticky left-0 bg-slate-50">
            Feature
          </th>
          {table.productNames.map((n, i) => (
            <th key={i} className="text-left font-bold text-slate-800 px-2 py-1.5 min-w-[110px]">
              {n}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.label} className="border-t border-slate-100">
            <td className="px-2 py-1.5 font-semibold text-slate-500 sticky left-0 bg-white whitespace-nowrap">
              {row.label}
            </td>
            {row.values.map((v, i) => (
              <td key={i} className="px-2 py-1.5 text-slate-700 align-top">
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    <p className="px-2 py-1 text-[9.5px] text-slate-400 border-t border-slate-100">
      Comparison shows only published KitchKraft catalog data. “—” means not published.
    </p>
  </div>
);

/* ----------------------------------------------------------------------------
 * Main floating assistant
 * -------------------------------------------------------------------------- */
export const FloatingAIAssistantButton: React.FC<FloatingAIAssistantButtonProps> = ({
  whatsappConfig,
  activeView = 'home',
  activeCategory,
  onNavigate,
  hidden = false,
  products = [],
  categories = [],
  currentUser = null,
  onAddToCart,
  onBuyNow,
  onViewProduct,
  onToggleCompare,
  compareIds = [],
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [language, setLanguage] = useState<AiLanguage>('en');
  const [languageTouched, setLanguageTouched] = useState(false);

  // Multimodal state
  const [pendingImage, setPendingImage] = useState<{
    mimeType: string;
    dataBase64: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(false);

  // Enquiry confirmation state (per message)
  const [activeEnquiryDraft, setActiveEnquiryDraft] = useState<AiEnquiryDraft | null>(null);

  const [domWhatsAppSide, setDomWhatsAppSide] = useState<FloatingCornerPosition | null>(null);
  const [domBottomOffsetPx, setDomBottomOffsetPx] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);

  const pageName = useMemo(
    () => resolveWebsitePageName(activeView, activeCategory),
    [activeView, activeCategory]
  );

  const catalogNameOf = useCallback(
    (id: string) => products.find((p) => p.id === id)?.name || '',
    [products]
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

  // Cleanup camera stream, recognition & speech synthesis on unmount
  useEffect(() => {
    return () => {
      try {
        cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      try {
        getSpeechSynthesis()?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    try {
      getSpeechSynthesis()?.cancel();
    } catch {
      // ignore
    }
    setSpeakingMessageId(null);
  }, []);

  const speakText = useCallback(
    (text: string, messageId: string | null, lang: AiLanguage) => {
      const synth = getSpeechSynthesis();
      if (!synth) {
        setSpeechError('Voice output is not supported in this browser.');
        return;
      }
      synth.cancel();
      const clean = String(text || '')
        .replace(/\*\*/g, '')
        .replace(/#+\s/g, '')
        .slice(0, 900);
      if (!clean) return;
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = htmlLangFor(lang);
      utterance.rate = 0.98;
      const voices = synth.getVoices?.() || [];
      const preferred =
        voices.find((v) => v.lang?.toLowerCase() === htmlLangFor(lang).toLowerCase()) ||
        voices.find((v) => (lang === 'en' ? /^en-IN/i.test(v.lang) : /^hi/i.test(v.lang))) ||
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utterance.voice = preferred;
      utterance.onend = () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr));
      utterance.onerror = () => setSpeakingMessageId((curr) => (curr === messageId ? null : curr));
      setSpeechError(null);
      setSpeakingMessageId(messageId || 'manual');
      synth.speak(utterance);
    },
    []
  );

  // Build the greeting message lazily so switching languages before chatting updates it
  const greetingMessage = useMemo<ChatMessage>(
    () => ({
      id: 'kk-ai-welcome',
      role: 'assistant',
      text: WELCOME_TEXT_BY_LANG[language],
      language,
      products: [],
      comparison: null,
    }),
    [language]
  );

  const visibleMessages = useMemo(
    () => (messages.length === 0 ? [greetingMessage] : messages),
    [messages, greetingMessage]
  );

  const sendMessage = useCallback(
    async (rawText: string, override?: { image?: typeof pendingImage | null; explicitLanguage?: AiLanguage }) => {
      const trimmed = rawText.trim();
      const attachedImage = override?.image !== undefined ? override.image : pendingImage;
      if ((!trimmed && !attachedImage) || isSending) return;

      const effectiveLanguage: AiLanguage = override?.explicitLanguage || (languageTouched || attachedImage ? language : trimmed ? detectLanguage(trimmed) : language);

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: trimmed || 'Please identify the equipment in this photo.',
        attachedImagePreview: attachedImage?.previewUrl,
      };

      const historySource = messages.length === 0 ? [greetingMessage] : messages;
      const historyPayload = historySource
        .filter((m) => !m.isError && m.id !== 'kk-ai-welcome')
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...(prev.length === 0 ? [greetingMessage] : prev), userMsg]);
      setInputValue('');
      setPendingImage(null);
      setImageError(null);
      setSpeechError(null);
      setIsSending(true);
      setActiveEnquiryDraft(null);

      try {
        const result = await api.askKitchKraftAssistant({
          message: trimmed,
          history: historyPayload,
          pageContext: pageName,
          language: effectiveLanguage,
          image: attachedImage
            ? { mimeType: attachedImage.mimeType, dataBase64: attachedImage.dataBase64 }
            : null,
        });

        if (result.language && !languageTouched) {
          setLanguage(result.language);
        }

        const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const assistantMsg: ChatMessage = {
          id: assistantId,
          role: 'assistant',
          text: result.reply,
          language: result.language,
          products: result.products || [],
          comparison: result.comparison || null,
          enquiryDraft: result.enquiryDraft || null,
          fallback: Boolean(result.fallback),
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (result.enquiryDraft) {
          setActiveEnquiryDraft(result.enquiryDraft);
        }

        if (aiVoiceEnabled) {
          speakText(result.reply, assistantId, result.language);
        }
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
    [isSending, messages, pageName, pendingImage, language, languageTouched, aiVoiceEnabled, greetingMessage, speakText]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue);
  };

  const handleResetChat = () => {
    setMessages([]);
    setInputValue('');
    setPendingImage(null);
    setImageError(null);
    setActiveEnquiryDraft(null);
    stopSpeaking();
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore
    }
    setListening(false);
  };

  /* ----------------------------- Language switch ----------------------------- */
  const handleSelectLanguage = (next: AiLanguage) => {
    setLanguage(next);
    setLanguageTouched(true);
    // Do not lose conversation context: keep all previous messages exactly as they were.
    // Only the greeting (before the first user turn) is re-rendered in the new language.
  };

  /* ------------------------------- Image upload ------------------------------- */
  const handleImageFile = async (file: File | null | undefined, source: 'upload' | 'camera-input') => {
    setImageError(null);
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError('Please use a JPG, JPEG, PNG or WEBP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError('Image is too large. Please upload an image under 3 MB.');
      return;
    }
    try {
      const b64 = await fileToBase64(file);
      if (!b64.dataBase64) {
        setImageError('Could not read the selected image.');
        return;
      }
      setPendingImage({
        mimeType: b64.mimeType,
        dataBase64: b64.dataBase64,
        previewUrl: b64.dataUrl,
        fileName: file.name || (source === 'camera-input' ? 'camera-photo.jpg' : 'image'),
      });
    } catch (err: any) {
      setImageError(err?.message || 'Could not read the selected image.');
    }
  };

  /* ------------------------------ Camera capture ------------------------------ */
  const closeCamera = useCallback(() => {
    try {
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    cameraStreamRef.current = null;
    setIsCameraOpen(false);
  }, []);

  const openCamera = async () => {
    setCameraError(null);
    setImageError(null);
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md || !md.getUserMedia) {
      // Fallback: use native camera input on devices/browsers without getUserMedia
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await md.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      }, 30);
    } catch {
      setCameraError('Camera permission was not available. You can still upload a photo instead.');
      cameraInputRef.current?.click();
    }
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const w = video.videoWidth || 1024;
      const h = video.videoHeight || 768;
      const maxDim = 1440;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const commaIdx = dataUrl.indexOf(',');
      setPendingImage({
        mimeType: 'image/jpeg',
        dataBase64: dataUrl.slice(commaIdx + 1),
        previewUrl: dataUrl,
        fileName: 'camera-photo.jpg',
      });
      closeCamera();
    } catch {
      setCameraError('Could not capture the photo. Please try uploading an image instead.');
    }
  };

  /* ------------------------------- Voice input -------------------------------- */
  const toggleVoiceInput = () => {
    setSpeechError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError('Voice input is not supported in this browser. Please type your question.');
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.lang = language === 'en' ? 'en-IN' : 'hi-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInputValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.onerror = (event: any) => {
        const code = String(event?.error || '');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setSpeechError('Microphone permission was denied. Please allow microphone access or type instead.');
        } else if (code && code !== 'no-speech' && code !== 'aborted') {
          setSpeechError('Voice input could not be captured. Please try again.');
        }
        setListening(false);
      };
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      setSpeechError('Voice input could not start. Please type your question.');
      setListening(false);
    }
  };

  /* --------------------------- Product card actions --------------------------- */
  const resolveCatalogProduct = (card: AiProductCard): Product | undefined =>
    products.find((p) => p.id === card.id);

  const handleCardAddToCart = (card: AiProductCard) => {
    const p = resolveCatalogProduct(card);
    if (p && onAddToCart) void onAddToCart(p, 1);
  };
  const handleCardBuyNow = (card: AiProductCard) => {
    const p = resolveCatalogProduct(card);
    if (p && onBuyNow) void onBuyNow(p, 1);
  };
  const handleCardView = (card: AiProductCard) => {
    const p = resolveCatalogProduct(card);
    if (p && onViewProduct) onViewProduct(p);
    else if (onNavigate) {
      onNavigate('catalog', { search: card.name });
      setIsOpen(false);
    }
  };
  const handleCardCompare = (card: AiProductCard) => {
    const p = resolveCatalogProduct(card);
    if (p && onToggleCompare) onToggleCompare(p);
  };
  const handleFindSimilar = (card: AiProductCard) => {
    void sendMessage(`Find products similar to ${card.name} (SKU ${card.sku}) from the KitchKraft catalog.`);
  };
  const handleListenCard = (card: AiProductCard) => {
    const bottle = card.priceOnRequest
      ? 'Price on request'
      : `${formatInr(card.price)}${card.discountPercent ? `, ${card.discountPercent} percent off` : ''}`;
    const text = `${card.name}. Brand ${card.brand}. SKU ${card.sku}. ${bottle}. ${card.availability}. ${card.specifications
      .map((s) => `${s.label} ${s.value}`)
      .join(', ')}.`;
    speakText(text, `card-${card.id}`, language);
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

  const triggerInlineStyle: React.CSSProperties | undefined =
    domBottomOffsetPx !== null && domBottomOffsetPx >= 12 && domBottomOffsetPx <= 48
      ? { bottom: `${domBottomOffsetPx}px` }
      : undefined;

  return (
    <>
      {isOpen && (
        <section
          id="kitchkraft-ai-chat-panel"
          role="dialog"
          aria-label="KitchKraft AI Shopping Assistant Chat"
          data-testid="kitchkraft-ai-chat-panel"
          data-position={chatbotCorner}
          className={`${panelPositionClass} w-[min(400px,calc(100vw-1.5rem))] max-h-[min(640px,calc(100vh-132px))] flex flex-col rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden`}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 px-4 py-3 bg-[#0B2D5C] text-white border-b border-white/10 shrink-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/10 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <KitchKraftAIIcon className="w-5 h-5 text-white" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold tracking-tight text-white leading-tight">
                  KitchKraft AI Shopping Assistant
                </h2>
                <p className="text-[10.5px] text-slate-300 leading-snug mt-0.5">
                  Your Intelligent Commercial Kitchen Equipment Shopping Expert
                </p>
                <p className="text-[10px] text-emerald-300 font-semibold mt-0.5 leading-none">
                  India (Domestic) (INR) • Live Catalog Connected
                </p>
                {/* Language switcher — switching keeps conversation context intact */}
                <div className="flex items-center gap-1 mt-1.5" role="group" aria-label="Assistant language">
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleSelectLanguage(opt.code)}
                      aria-pressed={language === opt.code}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                        language === opt.code
                          ? 'bg-emerald-500 border-emerald-400 text-white'
                          : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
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
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
            {visibleMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}
                >
                  {msg.attachedImagePreview && (
                    <img
                      src={msg.attachedImagePreview}
                      alt="Uploaded equipment photo"
                      className="max-h-32 max-w-[60%] rounded-xl border border-slate-200 object-cover self-end"
                    />
                  )}
                  {msg.text && (
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-line ${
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
                      {!isUser && !msg.isError && msg.fallback && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" aria-hidden="true" />
                          Live catalog answer (AI model busy) — verified KitchKraft products
                        </div>
                      )}
                      {!isUser && !msg.isError && msg.text && (
                        <div className="mt-1.5 flex items-center gap-2">
                          {speakingMessageId === msg.id ? (
                            <button
                              type="button"
                              onClick={stopSpeaking}
                              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                              <Square className="w-3 h-3" /> Stop voice
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => speakText(msg.text, msg.id, msg.language || language)}
                              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0B2D5C] dark:text-sky-300 hover:underline cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" /> Listen
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Product recommendation cards */}
                  {!isUser && msg.products && msg.products.length > 0 && (
                    <div className="w-full space-y-2">
                      {msg.products.map((card) => (
                        <AiProductCardView
                          key={`${msg.id}-${card.id}`}
                          card={card}
                          isCompared={compareIds.includes(card.id)}
                          onView={() => handleCardView(card)}
                          onAddToCart={() => handleCardAddToCart(card)}
                          onBuyNow={() => handleCardBuyNow(card)}
                          onCompare={() => handleCardCompare(card)}
                          onFindSimilar={handleFindSimilar}
                          onListen={handleListenCard}
                        />
                      ))}
                    </div>
                  )}

                  {/* Comparison table */}
                  {!isUser && msg.comparison && (
                    <div className="w-full">
                      <AiComparisonTableView table={msg.comparison} />
                    </div>
                  )}
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#07834B]" />
                  <span>Searching live catalog &amp; preparing answer...</span>
                </div>
              </div>
            )}

            {/* Enquiry confirmation form — shown only after AI suggests an enquiry; never auto-submitted */}
            {activeEnquiryDraft && (
              <EnquiryConfirmationForm
                draft={activeEnquiryDraft}
                defaultContact={{
                  name: currentUser?.name,
                  email: currentUser?.email,
                  phone: currentUser?.phone,
                  companyName: currentUser?.companyName,
                }}
                onCancel={() => setActiveEnquiryDraft(null)}
                onSubmitted={(message) => {
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: `enq-${Date.now()}`,
                      role: 'assistant',
                      text: message,
                    },
                  ]);
                  setActiveEnquiryDraft(null);
                }}
              />
            )}

            {/* Quick-start suggestions on first open */}
            {messages.length === 0 && !isSending && (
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

          {/* Camera live preview overlay */}
          {isCameraOpen && (
            <div className="absolute inset-0 z-50 bg-black/90 flex flex-col items-center justify-center gap-3 p-4">
              <video ref={videoRef} playsInline muted className="w-full max-h-[70%] object-contain rounded-xl bg-black" />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="px-4 py-2 rounded-xl bg-[#07834B] text-white font-bold text-xs cursor-pointer"
                >
                  Capture Photo
                </button>
                <button
                  type="button"
                  onClick={closeCamera}
                  className="px-4 py-2 rounded-xl bg-white/15 text-white font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Pending image preview */}
          {pendingImage && (
            <div className="px-3 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
              <img
                src={pendingImage.previewUrl}
                alt="Selected equipment photo"
                className="w-11 h-11 rounded-lg object-cover border border-slate-200"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                  {pendingImage.fileName}
                </p>
                <p className="text-[10px] text-slate-500">Attached — press send to analyse</p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                className="text-slate-500 hover:text-slate-800 p-1 cursor-pointer"
                aria-label="Remove attached image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(imageError || cameraError || speechError) && (
            <div className="px-3 py-1.5 bg-amber-50 text-amber-800 text-[10.5px] border-t border-amber-200 shrink-0">
              {imageError || cameraError || speechError}
            </div>
          )}

          {/* Quick Page Shortcuts */}
          {onNavigate && (
            <div className="px-3.5 py-2 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">Explore:</span>
              <div className="flex items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('catalog', { category: 'all' });
                    setIsOpen(false);
                  }}
                  className="inline-flex items-center gap-0.5 font-semibold text-[#0B2D5C] dark:text-slate-200 hover:text-[#07834B] whitespace-nowrap cursor-pointer"
                >
                  Catalog <ArrowUpRight className="w-3 h-3" />
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('ice-cream-machine');
                    setIsOpen(false);
                  }}
                  className="inline-flex items-center gap-0.5 font-semibold text-[#0B2D5C] dark:text-slate-200 hover:text-[#07834B] whitespace-nowrap cursor-pointer"
                >
                  Ice Cream Plant <ArrowUpRight className="w-3 h-3" />
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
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

          {/* Input Composer with multimodal controls */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 shrink-0"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                void handleImageFile(e.target.files?.[0], 'upload');
                e.target.value = '';
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleImageFile(e.target.files?.[0], 'camera-input');
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload equipment photo"
              title="Upload equipment photo (JPG, PNG, WEBP)"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#07834B] hover:text-[#07834B] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void openCamera()}
              aria-label="Capture equipment photo with camera"
              title="Camera"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#07834B] hover:text-[#07834B] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              title={listening ? 'Stop listening' : 'Voice input (Hindi / English)'}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer ${
                listening
                  ? 'bg-rose-500 border-rose-500 text-white animate-pulse'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#07834B] hover:text-[#07834B]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'मशीन, स्पेक्स या कोटेशन पूछें...'
                  : language === 'hinglish'
                  ? 'Machine, price ya quote ke baare mein puchhiye...'
                  : 'Ask about machines, specs, quotes...'
              }
              maxLength={1000}
              disabled={isSending}
              aria-label="Type your message to KitchKraft AI Shopping Assistant"
              data-testid="kitchkraft-ai-input"
              className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 text-xs sm:text-[12.5px] border border-transparent focus:border-[#07834B] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => {
                const next = !aiVoiceEnabled;
                setAiVoiceEnabled(next);
                if (!next) stopSpeaking();
              }}
              aria-label={aiVoiceEnabled ? 'Turn off AI voice responses' : 'Turn on AI voice responses'}
              title={aiVoiceEnabled ? 'AI voice replies: ON' : 'AI voice replies: OFF'}
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer ${
                aiVoiceEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-[#07834B]'
              }`}
            >
              {aiVoiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="submit"
              disabled={isSending || (!inputValue.trim() && !pendingImage)}
              aria-label="Send message"
              data-testid="kitchkraft-ai-send-btn"
              className="w-9 h-9 rounded-xl bg-[#07834B] hover:bg-[#066B3D] disabled:opacity-45 disabled:cursor-not-allowed text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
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
          aria-label={isOpen ? 'Close KitchKraft AI Shopping Assistant' : 'Open KitchKraft AI Shopping Assistant'}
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
            AI Shopping Assistant
          </span>
        </button>
      </div>
    </>
  );
};
