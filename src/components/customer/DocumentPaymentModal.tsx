import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  QrCode,
  Building2,
  CreditCard,
  Upload,
  AlertCircle,
  CheckCircle2,
  Download,
  Clock,
  RefreshCw,
  Loader2,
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
  // Razorpay Dynamic QR states
  const [dynamicQrData, setDynamicQrData] = useState<{
    qrCodeId: string;
    imageUrl: string;
    closeByIso: string;
    amount: number;
    mode: 'test' | 'live';
  } | null>(null);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [checkingQrStatus, setCheckingQrStatus] = useState(false);
  const [qrStatus, setQrStatus] = useState<'idle' | 'pending' | 'success' | 'failed'>('idle');
  const [qrStatusNote, setQrStatusNote] = useState('');
  const qrVerifiedRef = useRef(false);
  const bank = config?.defaultBankAccount;
  const qr = config?.defaultPaymentQr;

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(String(remainingBalance));
    setUtrRef('');
    setScreenshotUrl(undefined);
    setErrorMsg('');
    setDoneMsg('');
    qrVerifiedRef.current = false;
    setDynamicQrData(null);
    setQrStatus('idle');
    setQrStatusNote('');
    api
      .getPublicPaymentConfig()
      .then((cfg) => {
        setConfig(cfg);
        if (cfg.methods.length > 0) setSelectedMethod(cfg.methods[0].key);
      })
      .catch(() => {});
  }, [isOpen, remainingBalance]);

  const handleGenerateDocDynamicQr = async () => {
    setErrorMsg('');
    setDoneMsg('');
    setGeneratingQr(true);
    try {
      const requested = Number(amountInput);
      const qrRes = await api.createDocumentRazorpayDynamicQr(
        entityType,
        entityId,
        Number.isFinite(requested) && requested > 0 ? requested : undefined
      );
      qrVerifiedRef.current = false;
      setDynamicQrData({
        qrCodeId: qrRes.qrCodeId,
        imageUrl: qrRes.imageUrl,
        closeByIso: qrRes.closeByIso,
        amount: qrRes.amount,
        mode: qrRes.mode,
      });
      setQrStatus('pending');
      setQrStatusNote('Waiting for payment. Scan the QR with any UPI app and pay the exact amount.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Razorpay Dynamic QR is currently unavailable.');
    } finally {
      setGeneratingQr(false);
    }
  };

  const handleCheckDocQrStatus = useCallback(async (silent = false) => {
    if (!dynamicQrData || qrVerifiedRef.current) return;
    if (!silent) setCheckingQrStatus(true);
    try {
      const res = await api.checkRazorpayDynamicQrStatus(dynamicQrData.qrCodeId);
      if (res.paid) {
        qrVerifiedRef.current = true;
        setQrStatus('success');
        setQrStatusNote('Payment received from Razorpay and verified.');
        setErrorMsg('');
        setDoneMsg(
          `Payment verified (${res.transaction.receiptNumber || res.transaction.transactionId}).`
        );
        onSubmitted();
      } else if (String(res.status).toLowerCase() === 'failed') {
        setQrStatus('failed');
        setQrStatusNote(
          'Payment failed at Razorpay (e.g. insufficient balance or declined by bank). No amount was captured for this attempt — retry or generate a fresh QR.'
        );
      } else if (String(res.status).toLowerCase() === 'expired' || String(res.status).toLowerCase() === 'closed') {
        setQrStatus('failed');
        setQrStatusNote('This QR has expired and can no longer be paid. Generate a new QR code to retry.');
      } else {
        setQrStatus('pending');
        setQrStatusNote('Payment not received yet. Scan the QR and complete the payment in your UPI app.');
        if (!silent) {
          setErrorMsg(`Payment not captured yet (QR Status: ${res.status}). Please complete scan and check again.`);
        }
      }
    } catch (err: any) {
      if (!silent) setErrorMsg(err.message || 'Could not check QR status.');
    } finally {
      setCheckingQrStatus(false);
    }
  }, [dynamicQrData, onSubmitted]);

  // Auto-poll Razorpay for QR confirmation while the modal is open.
  useEffect(() => {
    if (!isOpen || !dynamicQrData || qrVerifiedRef.current) return;
    if (qrStatus === 'success' || qrStatus === 'failed') return;
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void handleCheckDocQrStatus(true);
    }, 5000);
    return () => window.clearInterval(poll);
  }, [isOpen, dynamicQrData, qrStatus, handleCheckDocQrStatus]);

  // Reset local QR view when switching method (server-side QR stays reusable).
  useEffect(() => {
    if (selectedMethod !== 'razorpay_dynamic_qr') {
      qrVerifiedRef.current = false;
      setDynamicQrData(null);
      setQrStatus('idle');
      setQrStatusNote('');
    }
  }, [selectedMethod]);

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
                    {m.key === 'company_bank_qr' || m.key === 'razorpay_dynamic_qr' ? (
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

              {selectedMethod === 'razorpay_dynamic_qr' ? (
                <div className="space-y-3">
                  {!dynamicQrData ? (
                    <>
                      <p className="text-slate-600">
                        Generates a single-use Razorpay UPI QR pre-locked to ₹
                        {formatInrAmount(Number(amountInput) || remainingBalance)} for this{' '}
                        {entityType === 'invoice' ? 'invoice' : 'quotation'}.
                      </p>
                      <button
                        type="button"
                        disabled={generatingQr}
                        onClick={handleGenerateDocDynamicQr}
                        className="w-full py-2.5 bg-[#0B2D5C] hover:bg-blue-950 text-white font-bold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {generatingQr ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <QrCode className="w-4 h-4" />
                        )}
                        <span>
                          {generatingQr
                            ? 'Generating Dynamic QR...'
                            : `Generate ₹${formatInrAmount(Number(amountInput) || remainingBalance)} Dynamic QR`}
                        </span>
                      </button>
                    </>
                  ) : (
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-center gap-4">
                      <img
                        src={dynamicQrData.imageUrl}
                        alt="Razorpay Dynamic Payment QR"
                        className="w-40 h-40 object-contain bg-white p-2 border border-slate-200 rounded-lg"
                      />
                      <div className="space-y-2 min-w-0">
                        <div className="font-bold text-[#0B2D5C] text-sm">
                          Scan to Pay ₹{formatInrAmount(dynamicQrData.amount)}
                        </div>
                        <div className="text-slate-600 break-all">
                          QR ID: <span className="font-mono">{dynamicQrData.qrCodeId}</span>
                        </div>
                        <div className="text-slate-500">
                          Expires at: {new Date(dynamicQrData.closeByIso).toLocaleTimeString('en-IN')}
                        </div>
                        <div
                          role="status"
                          aria-live="polite"
                          data-testid="razorpay-qr-status"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold ${
                            qrStatus === 'success'
                              ? 'bg-emerald-100 text-emerald-800'
                              : qrStatus === 'failed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {qrStatus === 'success' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : qrStatus === 'failed' ? (
                            <AlertCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Payment Status:{' '}
                            {qrStatus === 'success'
                              ? 'Successful'
                              : qrStatus === 'failed'
                              ? 'Failed'
                              : 'Pending'}
                          </span>
                        </div>
                        {qrStatusNote && (
                          <div
                            className={`text-[11px] leading-relaxed ${
                              qrStatus === 'success'
                                ? 'text-emerald-700'
                                : qrStatus === 'failed'
                                ? 'text-rose-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {qrStatusNote}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          {qrStatus !== 'success' && (
                            <button
                              type="button"
                              disabled={checkingQrStatus || qrStatus === 'failed'}
                              onClick={() => void handleCheckDocQrStatus(false)}
                              className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${checkingQrStatus ? 'animate-spin' : ''}`} />
                              <span>
                                {checkingQrStatus ? 'Checking with Razorpay...' : 'Verify Payment Status'}
                              </span>
                            </button>
                          )}
                          {qrStatus === 'failed' && (
                            <button
                              type="button"
                              disabled={generatingQr}
                              onClick={() => {
                                setDynamicQrData(null);
                                setQrStatus('idle');
                                setQrStatusNote('');
                                setErrorMsg('');
                              }}
                              className="px-4 py-2 bg-[#0B2D5C] hover:bg-blue-950 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Generate New QR</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : selectedMethod === 'razorpay_checkout' ? (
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
