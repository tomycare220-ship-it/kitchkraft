import React, { useState } from 'react';
import {
  X,
  Printer,
  Download,
  Copy,
  ArrowRightLeft,
  Receipt,
  Lock,
  Link2,
  Loader2,
  Check,
  AlertCircle,
} from 'lucide-react';
import { DocumentStudioConfig, Quotation, WebsiteSettings } from '../../types';
import { DocumentSheetRenderer, downloadRenderedDocumentHtml } from './DocumentSheetRenderer';
import { api } from '../../utils/api';

interface QuotationPrintModalProps {
  quotation: Quotation | null;
  settings: WebsiteSettings;
  studioConfig?: DocumentStudioConfig | null;
  isOpen: boolean;
  onClose: () => void;
  onDuplicate?: (quotation: Quotation) => void;
  onConvertToOrder?: (quotation: Quotation) => void;
  onConvertToInvoice?: (quotation: Quotation) => void;
}

export const QuotationPrintModal: React.FC<QuotationPrintModalProps> = ({
  quotation,
  settings,
  studioConfig,
  isOpen,
  onClose,
  onDuplicate,
  onConvertToOrder,
  onConvertToInvoice,
}) => {
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [paymentLinkBanner, setPaymentLinkBanner] = useState<{ url: string; amount: number } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!isOpen || !quotation) return null;

  const canCreatePaymentLink =
    Boolean(onDuplicate || onConvertToOrder || onConvertToInvoice) &&
    quotation.status !== 'Expired' &&
    quotation.status !== 'Rejected' &&
    quotation.status !== 'Converted';

  const handleGeneratePaymentLink = async () => {
    setLinkError('');
    setCreatingLink(true);
    try {
      const res = await api.generateDocumentPaymentLink('quotation', quotation.id);
      setPaymentLinkBanner({ url: res.paymentLinkUrl, amount: res.amount });
    } catch (err: any) {
      setLinkError(err?.message || 'Could not generate Razorpay advance payment link.');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyPaymentLink = async () => {
    if (!paymentLinkBanner?.url) return;
    try {
      await navigator.clipboard.writeText(paymentLinkBanner.url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 print:p-0 print:bg-white">
      <div className="bg-white rounded-xl max-w-5xl w-full max-h-[96vh] overflow-y-auto shadow-2xl border border-slate-200 print:border-none print:shadow-none print:max-w-none print:max-h-none flex flex-col">
        {/* Top Action Bar (hidden on print) */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-2 print:hidden sticky top-0 z-20">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-mono font-bold text-sm text-slate-900">
              {quotation.quotationNumber}
            </span>
            <span className="text-[11px] bg-slate-200 text-slate-800 font-semibold px-2 py-0.5 rounded">
              {quotation.status}
            </span>
            {quotation.documentSnapshot && (
              <span className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium px-2 py-0.5 rounded inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Snapshot Locked
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {canCreatePaymentLink && (
              <button
                type="button"
                disabled={creatingLink}
                onClick={handleGeneratePaymentLink}
                className="px-3 py-1.5 bg-[#07834B] text-white rounded-lg text-xs font-semibold hover:bg-emerald-800 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {creatingLink ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                <span>Advance Link</span>
              </button>
            )}
            {onDuplicate && (
              <button
                type="button"
                onClick={() => onDuplicate(quotation)}
                className="px-3 py-1.5 bg-white border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
            )}
            {onConvertToOrder && quotation.status !== 'Converted' && (
              <button
                type="button"
                onClick={() => onConvertToOrder(quotation)}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Convert to Order</span>
              </button>
            )}
            {onConvertToInvoice && quotation.status !== 'Converted' && (
              <button
                type="button"
                onClick={() => onConvertToInvoice(quotation)}
                className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-semibold hover:bg-emerald-800 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Convert to Invoice</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadRenderedDocumentHtml('kk-document-print-root', `Quotation_${quotation.quotationNumber}`)
              }
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-[#5B2C83] text-white rounded-lg text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quotation preview"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {paymentLinkBanner && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Link2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span className="font-bold shrink-0">
                Advance Payment Link (₹{paymentLinkBanner.amount.toLocaleString('en-IN')}):
              </span>
              <span className="font-mono truncate">{paymentLinkBanner.url}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyPaymentLink}
              className="px-2.5 py-1 bg-white border border-emerald-300 rounded-md font-bold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        )}

        {linkError && (
          <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 flex items-center gap-2 print:hidden">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{linkError}</span>
          </div>
        )}

        {/* Printable Sheet */}
        <div className="p-4 sm:p-6 bg-slate-100/70 print:p-0 print:bg-white">
          <div className="shadow-sm print:shadow-none">
            <DocumentSheetRenderer
              kind="quotation"
              quotation={quotation}
              settings={settings}
              studioConfig={studioConfig}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
