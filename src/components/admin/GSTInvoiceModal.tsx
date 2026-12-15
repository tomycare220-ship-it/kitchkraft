import React, { useState } from 'react';
import {
  X,
  Printer,
  Truck,
  Download,
  FileCheck2,
  Lock,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Link2,
  Check,
  Copy,
} from 'lucide-react';
import { DocumentStudioConfig, Invoice, WebsiteSettings } from '../../types';
import { DocumentSheetRenderer } from './DocumentSheetRenderer';
import { downloadInvoicePdf } from '../../utils/invoicePdfExport';
import { formatINRCurrency, resolveInvoiceDepositFields } from '../../utils/invoiceDeposit';
import { api } from '../../utils/api';

interface GSTInvoiceModalProps {
  invoice: Invoice | null;
  settings: WebsiteSettings;
  studioConfig?: DocumentStudioConfig | null;
  isOpen: boolean;
  onClose: () => void;
  onGenerateEWayBill?: (invoice: Invoice) => void;
  onGenerateChallan?: (invoice: Invoice) => void;
  onOpenVerification?: (token: string) => void;
}

export const GSTInvoiceModal: React.FC<GSTInvoiceModalProps> = ({
  invoice,
  settings,
  studioConfig,
  isOpen,
  onClose,
  onGenerateEWayBill,
  onGenerateChallan,
  onOpenVerification,
}) => {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [paymentLinkBanner, setPaymentLinkBanner] = useState<{ url: string; amount: number } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!isOpen || !invoice) return null;

  const isFinalized = !invoice.isDraft && invoice.status !== 'Draft' && invoice.status !== 'Cancelled';
  const canGenerateEwb = Boolean(onGenerateEWayBill) && isFinalized;
  const canGenerateChallan = Boolean(onGenerateChallan) && isFinalized;
  const verificationToken =
    invoice.verificationToken || invoice.documentSnapshot?.qrCode?.verificationToken;
  const depositSummary = resolveInvoiceDepositFields(invoice);

  const handleGeneratePaymentLink = async () => {
    setPdfError('');
    setCreatingLink(true);
    try {
      const res = await api.generateDocumentPaymentLink('invoice', invoice.id);
      setPaymentLinkBanner({ url: res.paymentLinkUrl, amount: res.amount });
    } catch (err: any) {
      setPdfError(err?.message || 'Could not generate Razorpay payment link.');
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

  const handleDownloadPdf = async () => {
    setPdfError('');
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf({ invoice, settings, studioConfig });
    } catch (err: any) {
      setPdfError(err?.message || 'Could not generate PDF file. Use Print to save as PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5 print:p-0 print:bg-white">
      <div className="bg-white rounded-xl max-w-5xl w-full max-h-[96vh] overflow-y-auto shadow-2xl border border-slate-200 print:border-none print:shadow-none print:max-w-none print:max-h-none flex flex-col">
        {/* Top Action Bar (hidden on print) */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-2 print:hidden sticky top-0 z-20">
          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <span className="font-mono font-bold text-sm text-[#0F294D]">
              {invoice.invoiceNumber}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span
              className={`font-bold ${
                depositSummary.paymentStatus === 'Fully Paid'
                  ? 'text-emerald-700'
                  : depositSummary.paymentStatus === 'Partially Paid'
                  ? 'text-amber-700'
                  : 'text-slate-700'
              }`}
            >
              {depositSummary.paymentStatus}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono tabular-nums text-slate-600">
              Deposit ₹{formatINRCurrency(depositSummary.depositAmount)} / Balance ₹{formatINRCurrency(depositSummary.remainingBalance)}
            </span>
            {invoice.documentSnapshot && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span
                  className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1"
                  title={`Historical layout & details locked at ${invoice.documentSnapshot.capturedAt}`}
                >
                  <Lock className="w-3 h-3" />
                  Snapshot Locked
                </span>
              </>
            )}
            {verificationToken && onOpenVerification && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVerification(verificationToken);
                }}
                className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-[#0F294D] border border-indigo-200 font-semibold px-2 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Open live public QR verification page for this invoice"
              >
                <ShieldCheck className="w-3 h-3 text-emerald-700" />
                <span>Verify QR ({verificationToken.slice(0, 8).toUpperCase()})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {canGenerateChallan && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGenerateChallan?.(invoice);
                }}
                className="px-3 py-1.5 bg-[#0F294D] text-white rounded-lg text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Delivery Challan</span>
              </button>
            )}
            {canGenerateEwb && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGenerateEWayBill?.(invoice);
                }}
                className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-900 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>E-Way Bill</span>
              </button>
            )}
            {isFinalized && depositSummary.remainingBalance > 0 && Boolean(onGenerateChallan || onGenerateEWayBill) && (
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
                <span>Payment Link</span>
              </button>
            )}
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-900 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-[#5B2C83] text-white rounded-lg text-xs font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {paymentLinkBanner && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Link2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span className="font-bold shrink-0">
                Balance Payment Link (₹{paymentLinkBanner.amount.toLocaleString('en-IN')}):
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

        {pdfError && (
          <div className="mx-4 mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2 print:hidden">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pdfError}</span>
          </div>
        )}

        {/* Printable Sheet */}
        <div className="p-4 sm:p-6 bg-slate-100/70 print:p-0 print:bg-white">
          <div className="shadow-sm print:shadow-none">
            <DocumentSheetRenderer
              kind="invoice"
              invoice={invoice}
              settings={settings}
              studioConfig={studioConfig}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
