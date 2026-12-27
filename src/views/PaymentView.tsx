import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  QrCode,
  Building2,
  CreditCard,
  Upload,
  AlertCircle,
  Clock,
  ArrowLeft,
  ShieldCheck,
  FileText,
  Download,
  Maximize2,
  X,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  CentralPaymentMethodKey,
  CentralPaymentPublicConfig,
  Order,
  WebsiteSettings,
} from '../types';
import { api } from '../utils/api';
import { formatInrAmount } from '../utils/centralPayment';
import { isValidPaymentDate, isValidUTR } from '../utils/payment-rules';

interface PaymentViewProps {
  order: Order;
  settings: WebsiteSettings;
  onPaymentSubmitted: (updatedOrder: Order) => void;
  onNavigateOrders: () => void;
  onNavigateHome: () => void;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function getLocalDateInputValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const PaymentView: React.FC<PaymentViewProps> = ({
  order,
  settings,
  onPaymentSubmitted,
  onNavigateOrders,
  onNavigateHome,
}) => {
  const [paymentConfig, setPaymentConfig] = useState<CentralPaymentPublicConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [selectedMethod, setSelectedMethod] = useState<CentralPaymentMethodKey | null>(null);

  // Manual submission states
  const [utrNumber, setUtrNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(getLocalDateInputValue);
  const [remarks, setRemarks] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);
  // Partial payment support: defaults to the full payable amount, editable so a
  // customer can pay a part now (e.g. 40%) with a verified receipt per payment.
  const [payAmountInput, setPayAmountInput] = useState<string>(String(order.netPayable || ''));

  // Razorpay Checkout & Dynamic QR states
  const [launchingRazorpay, setLaunchingRazorpay] = useState(false);
  const [dynamicQrData, setDynamicQrData] = useState<{
    qrCodeId: string;
    imageUrl: string;
    closeByIso: string;
    amount: number;
    mode: 'test' | 'live';
  } | null>(null);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [checkingQrStatus, setCheckingQrStatus] = useState(false);
  // Dynamic QR payment status: pending (waiting for scan) | success | failed
  const [qrStatus, setQrStatus] = useState<'idle' | 'pending' | 'success' | 'failed'>('idle');
  const [qrStatusNote, setQrStatusNote] = useState('');
  const qrVerifiedRef = useRef(false);

  // UI feedback states
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [enlargeQrOpen, setEnlargeQrOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const bank = paymentConfig?.defaultBankAccount;
  const qr = paymentConfig?.defaultPaymentQr;

  useEffect(() => {
    let active = true;
    setLoadingConfig(true);
    api
      .getPublicPaymentConfig()
      .then((cfg) => {
        if (!active) return;
        setPaymentConfig(cfg);
        if (cfg.methods.length > 0) {
          const preferredMethod =
            cfg.methods.find((method) => method.key === 'razorpay_dynamic_qr') || cfg.methods[0];
          setSelectedMethod(preferredMethod.key);
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message || 'Unable to load payment options.');
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Screenshot file size must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setScreenshotDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleDownloadQr = () => {
    if (!qr?.imageUrl) return;
    const link = document.createElement('a');
    link.href = qr.imageUrl;
    link.download = qr.fileName || 'KitchKraft_Company_Payment_QR.png';
    link.click();
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMethod) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!isValidUTR(utrNumber)) {
      setErrorMsg('Enter a valid bank or UPI transaction reference using 8 to 30 letters or numbers.');
      return;
    }
    if (!isValidPaymentDate(paymentDate)) {
      setErrorMsg('Enter a valid payment date that is not in the future.');
      return;
    }
    const requestedAmount = Number(payAmountInput);
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      setErrorMsg('Enter the payment amount received (greater than ₹0).');
      return;
    }
    if (requestedAmount > order.netPayable + 0.01) {
      setErrorMsg(`Payment amount cannot exceed ₹${formatInrAmount(order.netPayable)}.`);
      return;
    }

    setSubmittingManual(true);
    try {
      const tx = await api.submitOrderManualPayment(order.id, {
        paymentMethodKey: selectedMethod,
        utrReference: utrNumber.trim(),
        requestedAmount,
        paymentDate,
        remarks: remarks.trim() || undefined,
        screenshotUrl: screenshotDataUrl || undefined,
      });

      const refreshedOrders = await api.getOrders(order.customer.email).catch(() => []);
      const refreshed = refreshedOrders.find((o) => o.id === order.id);
      const updatedOrder: Order = refreshed || {
        ...order,
        orderStatus: 'Payment Submitted',
        paymentStatus: 'Submitted',
        paymentProof: {
          id: tx.id,
          orderId: order.id,
          customerName: order.customer.fullName,
          customerEmail: order.customer.email,
          customerPhone: order.customer.phone,
          amount: tx.amount,
          utrNumber: utrNumber.trim(),
          paymentMethod: selectedMethod === 'company_bank_qr' ? 'UPI' : 'Direct Bank Transfer',
          screenshotUrl: screenshotDataUrl || undefined,
          submittedAt: tx.submittedAt,
          status: 'Pending',
        },
      };
      setSuccessMsg(
        `Payment submitted (${tx.transactionId}). Status is Payment Verification Pending until confirmed by KitchKraft Accounts.`
      );
      onPaymentSubmitted(updatedOrder);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not submit payment reference.');
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleStartRazorpayCheckout = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setLaunchingRazorpay(true);
    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded) {
        throw new Error('Could not load Razorpay Checkout script. Please check internet connectivity.');
      }

      const init = await api.createOrderRazorpayOrder(order.id, requestedRazorpayAmount);
      const RazorpayCtor = (window as any).Razorpay;
      const rzp = new RazorpayCtor({
        key: init.keyId,
        amount: init.amountPaise,
        currency: init.currency,
        name: init.displayName || settings.companyName,
        description: `Order #${order.orderNumber}`,
        order_id: init.razorpayOrderId,
        prefill: {
          name: order.customer.fullName,
          email: order.customer.email,
          contact: order.customer.phone,
        },
        notes: {
          orderNumber: order.orderNumber,
          transactionId: init.transaction.transactionId,
        },
        theme: { color: '#0B2D5C' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifiedTx = await api.verifyOrderRazorpayPayment(order.id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            const refreshedOrders = await api.getOrders(order.customer.email).catch(() => []);
            const refreshed = refreshedOrders.find((o) => o.id === order.id);
            setSuccessMsg(
              `Razorpay payment verified (${verifiedTx.receiptNumber || verifiedTx.transactionId}). Order confirmed!`
            );
            onPaymentSubmitted(
              refreshed || {
                ...order,
                paymentStatus: 'Approved',
                orderStatus: 'Confirmed',
              }
            );
          } catch (verifyErr: any) {
            setErrorMsg(
              verifyErr.message ||
                'Payment signature could not be verified. Please contact KitchKraft Accounts.'
            );
          }
        },
        modal: {
          ondismiss: () => {
            setErrorMsg('Razorpay payment window was closed before completing payment.');
          },
        },
      });
      rzp.on('payment.failed', (resp: any) => {
        setErrorMsg(resp?.error?.description || 'Razorpay payment failed. You may retry or choose another payment method.');
      });
      rzp.open();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not launch Razorpay Checkout.');
    } finally {
      setLaunchingRazorpay(false);
    }
  };

  const handleGenerateDynamicQr = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setGeneratingQr(true);
    try {
      const qr = await api.createOrderRazorpayDynamicQr(order.id);
      qrVerifiedRef.current = false;
      setDynamicQrData({
        qrCodeId: qr.qrCodeId,
        imageUrl: qr.imageUrl,
        closeByIso: qr.closeByIso,
        amount: qr.amount,
        mode: qr.mode,
      });
      setQrStatus('pending');
      setQrStatusNote('Waiting for payment. Scan the QR with any UPI app and pay the exact amount.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Razorpay Dynamic QR is currently unavailable.');
    } finally {
      setGeneratingQr(false);
    }
  };

  // `silent` is used by the auto-poller so a pending QR does not flicker the button spinner
  // or surface an error banner on every tick.
  const handleCheckDynamicQrStatus = useCallback(async (silent = false) => {
    if (!dynamicQrData || qrVerifiedRef.current) return;
    if (!silent) setCheckingQrStatus(true);
    try {
      const res = await api.checkRazorpayDynamicQrStatus(dynamicQrData.qrCodeId);
      if (res.paid) {
        qrVerifiedRef.current = true;
        setQrStatus('success');
        setQrStatusNote('Payment received from Razorpay and verified. Your order is confirmed.');
        setErrorMsg('');
        const refreshedOrders = await api.getOrders(order.customer.email).catch(() => []);
        const refreshed = refreshedOrders.find((o) => o.id === order.id);
        setSuccessMsg('Razorpay Dynamic QR payment verified! Your order is confirmed.');
        onPaymentSubmitted(
          refreshed || {
            ...order,
            paymentStatus: 'Approved',
            orderStatus: 'Confirmed',
          }
        );
      } else if (String(res.status).toLowerCase() === 'failed') {
        setQrStatus('failed');
        setQrStatusNote(
          'Payment failed at Razorpay (e.g. insufficient balance or declined by bank). No amount was captured for this attempt — retry the payment or generate a fresh QR.'
        );
      } else if (String(res.status).toLowerCase() === 'expired' || String(res.status).toLowerCase() === 'closed') {
        setQrStatus('failed');
        setQrStatusNote(
          'This QR has expired and can no longer be paid. Generate a new QR code to retry.'
        );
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
  }, [dynamicQrData, order, onPaymentSubmitted]);

  // Auto-poll Razorpay for QR payment confirmation (also covers the case where webhooks are slow).
  useEffect(() => {
    if (!dynamicQrData || qrVerifiedRef.current) return;
    if (qrStatus === 'success' || qrStatus === 'failed') return;
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void handleCheckDynamicQrStatus(true);
    }, 5000);
    return () => window.clearInterval(poll);
  }, [dynamicQrData, qrStatus, handleCheckDynamicQrStatus]);

  // Switching away from Dynamic QR (or unmounting) resets the local QR view. The server-side
  // transaction is untouched, and re-opening Dynamic QR reuses the same unexpired QR.
  useEffect(() => {
    if (selectedMethod !== 'razorpay_dynamic_qr') {
      qrVerifiedRef.current = false;
      setDynamicQrData(null);
      setQrStatus('idle');
      setQrStatusNote('');
    }
  }, [selectedMethod]);

  const isPaymentSubmitted =
    order.paymentStatus === 'Submitted' || order.orderStatus === 'Payment Submitted';
  const isPaymentApproved = order.paymentStatus === 'Approved';
  const enabledMethods = paymentConfig?.methods || [];
  const requestedRazorpayAmount =
    payAmountInput && Number(payAmountInput) > 0 && Number(payAmountInput) <= order.netPayable + 0.01
      ? Number(payAmountInput)
      : undefined;

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        <button
          type="button"
          onClick={onNavigateOrders}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-[#0B2D5C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to My Orders &amp; Payments</span>
        </button>

        {/* Order Payment Header Banner */}
        <div className="bg-[#0B2D5C] rounded-2xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-4 border-[#C89B3C]">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#C89B3C]">
              KitchKraft Secure Payment Gateway
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              Order #{order.orderNumber}
            </h1>
            <p className="text-xs text-blue-100">
              {order.customer.fullName} · {order.customer.phone} · {order.customer.email}
            </p>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-xl px-5 py-3 text-right">
            <div className="text-[11px] text-blue-100 uppercase tracking-wide">
              Exact Payable Amount (Incl. GST)
            </div>
            <div className="text-2xl font-mono font-bold tabular-nums text-white mt-0.5">
              ₹{formatInrAmount(order.netPayable)}
            </div>
            <button
              type="button"
              onClick={() => handleCopy(String(order.netPayable), 'exactAmount')}
              className="mt-1 text-[11px] text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedField === 'exactAmount' ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Amount Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Exact Amount</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Verified or Pending Verification State Banners */}
        {isPaymentApproved && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#07834B] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-emerald-950">
                  Payment Verified &amp; Order Confirmed
                </h2>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Your payment of ₹{formatInrAmount(order.netPayable)} has been verified. Your official receipt and GST invoice are available in your Customer Portal.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateOrders}
              className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Orders &amp; Receipt</span>
            </button>
          </div>
        )}

        {isPaymentSubmitted && !isPaymentApproved && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-5 flex items-start gap-3">
            <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-amber-950">
                Payment Verification Pending
              </h2>
              <p className="text-xs text-amber-900">
                Thank you! Your payment reference{' '}
                {order.paymentProof?.utrNumber ? (
                  <strong className="font-mono">{order.paymentProof.utrNumber}</strong>
                ) : null}{' '}
                has been received and queued for KitchKraft Accounts bank reconciliation. Manual Bank QR / NEFT submissions are marked <strong>Paid</strong> only after Accounts verifies the actual bank credit.
              </p>
              <button
                type="button"
                onClick={onNavigateOrders}
                className="mt-2 px-3.5 py-1.5 bg-[#0B2D5C] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Track Status in Customer Portal
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#07834B]" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Active Payment Method Selection & Execution */}
        {!isPaymentApproved && !isPaymentSubmitted && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Enabled Payment Methods Selector */}
            <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                Select Payment Method
              </h2>
              {loadingConfig ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Loading available payment methods...
                </div>
              ) : enabledMethods.length === 0 ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  No online payment methods are currently active. Please contact KitchKraft Sales on {settings.phone}.
                </div>
              ) : (
                enabledMethods.map((method) => {
                  const active = selectedMethod === method.key;
                  return (
                    <button
                      key={method.key}
                      type="button"
                      onClick={() => {
                        setSelectedMethod(method.key);
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'border-[#0B2D5C] bg-blue-50/50 ring-1 ring-[#0B2D5C]'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        {method.key === 'company_bank_qr' || method.key === 'razorpay_dynamic_qr' ? (
                          <QrCode className="w-4 h-4 text-[#07834B]" />
                        ) : method.requiresRazorpay ? (
                          <CreditCard className="w-4 h-4 text-[#0B2D5C]" />
                        ) : (
                          <Building2 className="w-4 h-4 text-[#0B2D5C]" />
                        )}
                        <span>{method.label}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {method.description}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right: Selected Payment Rail UI */}
            <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
              {/* OPTION 1: COMPANY BANK / UPI QR */}
              {selectedMethod === 'company_bank_qr' && qr && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start border-b border-slate-100 pb-5">
                    <div className="w-52 shrink-0 text-center space-y-2">
                      <div className="bg-white border-2 border-[#0B2D5C]/20 rounded-xl p-3 shadow-xs">
                        <img
                          src={qr.imageUrl}
                          alt={qr.displayName}
                          className="w-44 h-44 mx-auto object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEnlargeQrOpen(true)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Maximize2 className="w-3 h-3" />
                          <span>Enlarge QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadQr}
                          className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#0B2D5C] text-white rounded-lg hover:bg-blue-950 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download QR</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 space-y-3 text-xs">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#07834B]">
                          Official Company UPI / Bank QR
                        </div>
                        <h3 className="text-base font-bold text-[#0B2D5C] mt-0.5">
                          {qr.displayName}
                        </h3>
                        <p className="text-slate-600 mt-1">{qr.paymentInstructions}</p>
                      </div>

                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                        <strong>Important:</strong> This company QR is static. Enter the exact order amount of{' '}
                        <strong className="font-mono">₹{formatInrAmount(order.netPayable)}</strong>{' '}
                        manually in your UPI app and include Order{' '}
                        <strong className="font-mono">{order.orderNumber}</strong> in remarks.
                      </div>

                      {enabledMethods.some((method) => method.key === 'razorpay_dynamic_qr') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMethod('razorpay_dynamic_qr');
                            setErrorMsg('');
                          }}
                          className="text-left text-xs font-semibold text-[#0B2D5C] underline cursor-pointer"
                        >
                          Use Razorpay Dynamic QR to auto-fill and lock the amount
                        </button>
                      )}

                      {bank?.upiId && (
                        <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                          <span>
                            UPI ID: <strong className="font-mono text-[#07834B]">{bank.upiId}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(bank.upiId, 'upi')}
                            className="text-[11px] font-semibold text-[#0B2D5C] hover:underline cursor-pointer"
                          >
                            {copiedField === 'upi' ? 'Copied' : 'Copy UPI'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Manual Verification Proof Form */}
                  <form onSubmit={handleManualSubmit} className="space-y-3.5 text-xs">
                    <h4 className="font-bold text-[#0B2D5C] text-sm">
                      Submit UTR / UPI Transaction Reference for Verification
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Payment Amount Received (₹) *
                        </label>
                        <input
                          required
                          type="number"
                          min={1}
                          step={0.01}
                          max={order.netPayable}
                          value={payAmountInput}
                          onChange={(e) => setPayAmountInput(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                        <p className="text-[10px] text-slate-500 mt-1">
                          Pay the full ₹{formatInrAmount(order.netPayable)} or a part (e.g. 40% advance). Each verified payment gets its own receipt.
                        </p>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          UTR / UPI / Bank Reference *
                        </label>
                        <input
                          required
                          type="text"
                          minLength={8}
                          maxLength={30}
                          pattern="[A-Za-z0-9]{8,30}"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="8–30 letters or numbers"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Payment Date
                        </label>
                        <input
                          required
                          type="date"
                          max={getLocalDateInputValue()}
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Payment Screenshot / Receipt (Optional, PNG/JPG)
                        </label>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleFileChange}
                          className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submittingManual}
                      className="w-full sm:w-auto px-5 py-2.5 bg-[#07834B] hover:bg-emerald-700 text-white font-bold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {submittingManual
                          ? 'Submitting for Verification...'
                          : 'Submit Payment for Accounts Verification'}
                      </span>
                    </button>
                  </form>
                </div>
              )}

              {/* OPTION 2: RAZORPAY ONLINE CHECKOUT */}
              {selectedMethod === 'razorpay_checkout' && paymentConfig?.razorpay && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#07834B]">
                        Instant Verified Payment Gateway
                      </div>
                      <h3 className="text-base font-bold text-[#0B2D5C] mt-0.5">
                        {paymentConfig.razorpay.displayName}
                      </h3>
                      <p className="text-slate-600 mt-1">
                        Pay ₹{formatInrAmount(order.netPayable)} securely via UPI apps such as Google Pay, PhonePe, or Paytm where available, Debit/Credit Cards, NetBanking, or supported Wallets. Your order is verified cryptographically in real time.
                      </p>
                    </div>
                    {paymentConfig.razorpay.mode === 'test' && (
                      <span className="px-2 py-1 bg-amber-100 text-amber-800 font-bold rounded text-[10px]">
                        TEST MODE
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5 text-slate-700">
                    <ShieldCheck className="w-5 h-5 text-[#07834B] shrink-0" />
                    <span>
                      Payable amount is calculated and locked on the KitchKraft server. Payment confirmation is updated only after HMAC-SHA256 signature verification.
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={launchingRazorpay}
                    onClick={handleStartRazorpayCheckout}
                    className="w-full sm:w-auto px-6 py-3 bg-[#0B2D5C] hover:bg-blue-950 text-white font-bold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {launchingRazorpay ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                    <span>
                      {launchingRazorpay
                        ? 'Initializing Razorpay...'
                        : `Pay ₹${formatInrAmount(order.netPayable)} with Razorpay`}
                    </span>
                  </button>
                </div>
              )}

              {/* OPTION 3: RAZORPAY DYNAMIC QR */}
              {selectedMethod === 'razorpay_dynamic_qr' && paymentConfig?.razorpay && (
                <div className="space-y-4 text-xs">
                  <div>
                    <h3 className="text-base font-bold text-[#0B2D5C]">
                      Razorpay Dynamic Single-Use Payment QR
                    </h3>
                    <p className="text-slate-600 mt-1">
                      Generates a dynamic UPI QR code pre-locked to the exact payable amount of ₹{formatInrAmount(order.netPayable)} for Order #{order.orderNumber}.
                    </p>
                  </div>

                  {!dynamicQrData ? (
                    <button
                      type="button"
                      disabled={generatingQr}
                      onClick={handleGenerateDynamicQr}
                      className="px-5 py-2.5 bg-[#0B2D5C] hover:bg-blue-950 text-white font-bold rounded-lg inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {generatingQr ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <QrCode className="w-4 h-4" />
                      )}
                      <span>
                        {generatingQr
                          ? 'Generating Dynamic QR...'
                          : `Generate ₹${formatInrAmount(order.netPayable)} Dynamic QR`}
                      </span>
                    </button>
                  ) : (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-center gap-5">
                      <img
                        src={dynamicQrData.imageUrl}
                        alt="Razorpay Dynamic Payment QR"
                        className="w-44 h-44 object-contain bg-white p-2 border border-slate-200 rounded-lg"
                      />
                      <div className="space-y-2">
                        <div className="font-bold text-[#0B2D5C] text-sm">
                          Scan to Pay ₹{formatInrAmount(dynamicQrData.amount)}
                        </div>
                        <div className="text-slate-600">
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
                              onClick={() => void handleCheckDynamicQrStatus(false)}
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
              )}

              {/* OPTION 4/5/6: BANK TRANSFER / NEFT / IMPS / MANUAL SUBMISSION */}
              {(selectedMethod === 'bank_transfer' ||
                selectedMethod === 'manual_submission' ||
                selectedMethod === 'razorpay_payment_link') && (
                <div className="space-y-5 text-xs">
                  {bank && (
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="px-4 py-2.5 bg-[#0B2D5C] text-white font-bold flex items-center justify-between">
                        <span>{bank.displayName}</span>
                        <span className="text-[11px] font-normal text-blue-100">
                          {bank.accountType} Account
                        </span>
                      </div>
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/70">
                        <div>
                          <span className="text-slate-500 block">Account Holder</span>
                          <strong className="text-slate-900">{bank.accountHolderName}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Bank &amp; Branch</span>
                          <strong className="text-slate-900">
                            {bank.bankName} — {bank.branchName}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200">
                          <div>
                            <span className="text-slate-500 block text-[10px]">Account Number</span>
                            <strong className="font-mono text-slate-900">{bank.accountNumber}</strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(bank.accountNumber, 'accNo')}
                            className="text-[11px] font-semibold text-[#0B2D5C] cursor-pointer"
                          >
                            {copiedField === 'accNo' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200">
                          <div>
                            <span className="text-slate-500 block text-[10px]">IFSC Code</span>
                            <strong className="font-mono text-slate-900">{bank.ifscCode}</strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(bank.ifscCode, 'ifsc')}
                            className="text-[11px] font-semibold text-[#0B2D5C] cursor-pointer"
                          >
                            {copiedField === 'ifsc' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>
                      {bank.paymentInstructions && (
                        <div className="px-4 py-2.5 bg-white border-t border-slate-200 text-slate-600">
                          {bank.paymentInstructions}
                        </div>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleManualSubmit} className="space-y-3.5">
                    <h4 className="font-bold text-[#0B2D5C] text-sm">
                      Submit Bank Transfer / Manual Payment Reference
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Transfer Amount Received (₹) *
                        </label>
                        <input
                          required
                          type="number"
                          min={1}
                          step={0.01}
                          max={order.netPayable}
                          value={payAmountInput}
                          onChange={(e) => setPayAmountInput(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                        <p className="text-[10px] text-slate-500 mt-1">
                          Full ₹{formatInrAmount(order.netPayable)} or a part (e.g. 40% advance). Each verified payment gets its own receipt.
                        </p>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          UTR / NEFT / IMPS / Reference No. *
                        </label>
                        <input
                          required
                          type="text"
                          minLength={8}
                          maxLength={30}
                          pattern="[A-Za-z0-9]{8,30}"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="Enter bank UTR or transaction ref"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Transfer Date
                        </label>
                        <input
                          required
                          type="date"
                          max={getLocalDateInputValue()}
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Payment Receipt Screenshot (Optional)
                        </label>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleFileChange}
                          className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Remarks (Optional)
                        </label>
                        <input
                          type="text"
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          placeholder="Sender bank name or payment note"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submittingManual}
                      className="px-5 py-2.5 bg-[#07834B] hover:bg-emerald-700 text-white font-bold rounded-lg inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {submittingManual
                          ? 'Submitting...'
                          : 'Submit Reference for Accounts Verification'}
                      </span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onNavigateHome}
            className="text-xs font-semibold text-slate-500 hover:text-[#0B2D5C] cursor-pointer"
          >
            Return to KitchKraft Storefront
          </button>
        </div>
      </div>

      {/* Enlarge Company Payment QR Modal */}
      {enlargeQrOpen && qr && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0B2D5C]">{qr.displayName}</h4>
              <button
                type="button"
                onClick={() => setEnlargeQrOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex justify-center">
              <img src={qr.imageUrl} alt={qr.displayName} className="max-h-80 object-contain" />
            </div>
            <div className="text-center text-xs space-y-1">
              <div className="font-bold text-[#0B2D5C] font-mono text-base">
                Exact Amount: ₹{formatInrAmount(order.netPayable)}
              </div>
              <div className="text-slate-500">Order Ref: {order.orderNumber}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
