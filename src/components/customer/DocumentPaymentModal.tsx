import React, { useState, useEffect } from 'react';
import {
  X,
  QrCode,
  Building2,
  CreditCard,
  Upload,
  AlertCircle,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { CentralPaymentMethodKey, CentralPaymentPublicConfig } from '../../types';
import { api } from '../../utils/api';
import { formatInrAmount } from '../../utils/centralPayment';
import { isValidUTR } from '../../utils/payment-rules';

interface DocumentPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: 'invoice' | 'quotation';
  entityId: string;
  entityNumber: string;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  onSubmitted: () => void;
}

export const DocumentPaymentModal: React.FC<DocumentPaymentModalProps> = ({
  isOpen,
  onClose,
  entityType,
  entityId,
  entityNumber,
  totalAmount,
  paidAmount,
  remainingBalance,
  customerName,
  customerEmail,
  customerPhone,
  onSubmitted,
}) => {
  const [config, setConfig] = useState<CentralPaymentPublicConfig | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<CentralPaymentMethodKey>('company_bank_qr');
  const [amountInput, setAmountInput] = useState(String(remainingBalance));
  const [utrRef, setUtrRef] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const bank = config?.defaultBankAccount;
  const qr = config?.defaultPaymentQr;

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(String(remainingBalance));
    setUtrRef('');
    setScreenshotUrl(undefined);
    setErrorMsg('');
    setDoneMsg('');
    api
      .getPublicPaymentConfig()
      .then((cfg) => {
        setConfig(cfg);
        if (cfg.methods.length > 0) setSelectedMethod(cfg.methods[0].key);
      })
      .catch(() => {});
  }, [isOpen, remainingBalance]);

  if (!isOpen) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setScreenshotUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!isValidUTR(utrRef)) {
      setErrorMsg('Enter a valid bank or UPI transaction reference using 8 to 30 letters or numbers.');
      return;
    }
    setSubmitting(true);
    try {
      const tx = await api.submitDocumentManualPayment(entityType, entityId, {
        paymentMethodKey: selectedMethod,
        utrReference: utrRef.trim(),
        requestedAmount: Number(amountInput),
        screenshotUrl,
      });
      setDoneMsg(
        `Submitted (${tx.transactionId}). Status: Payment Verification Pending until confirmed by Accounts.`
      );
      onSubmitted();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not submit payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpayDocCheckout = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Razorpay Checkout.'));
          document.body.appendChild(s);
        });
      }
      const init = await api.createDocumentRazorpayOrder(
        entityType,
        entityId,
        Number(amountInput)
      );
      const rzp = new (window as any).Razorpay({
        key: init.keyId,
        amount: init.amountPaise,
        currency: init.currency,
        name: init.displayName,
        description: `${entityType === 'invoice' ? 'Invoice Balance' : 'Quotation Advance'} #${entityNumber}`,
        order_id: init.razorpayOrderId,
        prefill: { name: customerName, email: customerEmail, contact: customerPhone },
        theme: { color: '#0B2D5C' },
        handler: async (resp: any) => {
          try {
            const tx = await api.verifyDocumentRazorpayPayment(entityType, entityId, {
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            setDoneMsg(`Payment verified (${tx.receiptNumber || tx.transactionId}).`);
            onSubmitted();
          } catch (err: any) {
            setErrorMsg(err.message || 'Verification failed.');
          }
        },
      });
      rzp.open();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not launch Razorpay.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
        <div className="px-5 py-4 bg-[#0B2D5C] text-white flex items-center justify-between sticky top-0">
          <div>
            <h3 className="text-sm font-bold">
              {entityType === 'invoice'
                ? `Pay Invoice Balance — ${entityNumber}`
                : `Pay Quotation Advance — ${entityNumber}`}
            </h3>
            <p className="text-[11px] text-blue-100">
              {entityType === 'quotation'
                ? 'Recorded strictly as a Quotation Advance Receipt (does not auto-issue a GST Tax Invoice).'
                : 'Dynamically calculated for remaining invoice balance.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-white/80 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Balance Breakdown */}
          <div className="grid grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono tabular-nums">
            <div>
              <div className="text-[10px] font-sans text-slate-500">Document Total</div>
              <div className="font-bold text-slate-900">₹{formatInrAmount(totalAmount)}</div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-500">Previously Paid</div>
              <div className="font-bold text-[#07834B]">₹{formatInrAmount(paidAmount)}</div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-500">
                {entityType === 'invoice' ? 'Remaining Balance' : 'Advance Due'}
              </div>
              <div className="font-bold text-[#0B2D5C]">₹{formatInrAmount(remainingBalance)}</div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {doneMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#07834B]" />
              <span>{doneMsg}</span>
            </div>
          )}

          {!doneMsg && (
            <>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Payment Amount (INR) — Max ₹{formatInrAmount(remainingBalance)}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={remainingBalance}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-[#0B2D5C]"
                />
              </div>

              {/* Method Tabs */}
              <div className="flex flex-wrap gap-2">
                {(config?.methods || []).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSelectedMethod(m.key)}
                    className={`px-3 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      selectedMethod === m.key
                        ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {m.key === 'company_bank_qr' ? (
                      <QrCode className="w-3.5 h-3.5" />
                    ) : m.requiresRazorpay ? (
                      <CreditCard className="w-3.5 h-3.5" />
                    ) : (
                      <Building2 className="w-3.5 h-3.5" />
                    )}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              {selectedMethod === 'company_bank_qr' && qr && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-center gap-4">
                  <img
                    src={qr.imageUrl}
                    alt={qr.displayName}
                    className="w-36 h-36 object-contain bg-white p-1.5 border border-slate-200 rounded-lg"
                  />
                  <div className="space-y-1.5">
                    <div className="font-bold text-[#0B2D5C]">{qr.displayName}</div>
                    <p className="text-[11px] text-slate-600">{qr.paymentInstructions}</p>
                    <p className="text-[11px] text-amber-800 font-medium">
                      This is the official static QR. Enter ₹{formatInrAmount(Number(amountInput) || remainingBalance)} manually in your UPI app.
                    </p>
                    <a
                      href={qr.imageUrl}
                      download={qr.fileName || 'KitchKraft_QR.png'}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B2D5C] hover:underline"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download QR</span>
                    </a>
                  </div>
                </div>
              )}

              {(selectedMethod === 'bank_transfer' || selectedMethod === 'manual_submission') && bank && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500">Bank:</span> <strong>{bank.bankName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">IFSC:</span>{' '}
                    <strong className="font-mono">{bank.ifscCode}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500">Account No.:</span>{' '}
                    <strong className="font-mono">{bank.accountNumber}</strong> ({bank.accountHolderName})
                  </div>
                </div>
              )}

              {selectedMethod === 'razorpay_checkout' ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRazorpayDocCheckout}
                  className="w-full py-2.5 bg-[#0B2D5C] hover:bg-blue-950 text-white font-bold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Launching Razorpay...'
                    : `Pay ₹${formatInrAmount(Number(amountInput) || remainingBalance)} via Razorpay`}
                </button>
              ) : (
                <form onSubmit={handleSubmitManual} className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      UTR / UPI / Bank Transaction Reference *
                    </label>
                    <input
                      required
                      type="text"
                      minLength={8}
                      maxLength={30}
                      pattern="[A-Za-z0-9]{8,30}"
                      value={utrRef}
                      onChange={(e) => setUtrRef(e.target.value)}
                      placeholder="8-30 letters or numbers"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Payment Screenshot (Optional)
                    </label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFile}
                      className="w-full text-xs text-slate-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-[#07834B] hover:bg-emerald-700 text-white font-bold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{submitting ? 'Submitting...' : 'Submit for Accounts Verification'}</span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
