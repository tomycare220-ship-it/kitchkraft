import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CreditCard, FileCheck2, Landmark, QrCode, RefreshCw, ShieldCheck } from 'lucide-react';
import type { PaymentMethodControl } from '../types';
import { api } from '../utils/api';

const getMethodIcon = (key: PaymentMethodControl['key']) => {
  if (key === 'company_bank_qr' || key === 'razorpay_dynamic_qr') return QrCode;
  if (key === 'bank_transfer') return Landmark;
  if (key === 'manual_submission') return FileCheck2;
  return CreditCard;
};

export const PaymentMethodsView: React.FC = () => {
  const [methods, setMethods] = useState<PaymentMethodControl[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const loadPaymentMethods = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const config = await api.getPublicPaymentConfig();
      setMethods(
        config.methods
          .filter((method) => method.enabled && method.key !== 'manual_submission')
          .sort((a, b) => a.displayOrder - b.displayOrder)
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load payment methods.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPaymentMethods();
  }, [loadPaymentMethods]);

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="relative overflow-hidden bg-[#0B2D5C] px-4 py-14 text-white sm:py-20">
        <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="relative mx-auto max-w-6xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-emerald-100">
            <ShieldCheck className="h-4 w-4" />
            PAYMENT INFORMATION
          </div>
          <h1 className="max-w-3xl text-3xl font-extrabold tracking-tight sm:text-5xl">
            Payment Methods
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">
            View the payment options currently accepted by KitchKraft Industries. This page is informational only;
            it does not collect or process payments.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Available options</h2>
          <p className="mt-1 text-sm text-slate-600">Only payment methods enabled for the website are listed here.</p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading payment methods">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : errorMessage ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" role="alert">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold">Payment methods could not be loaded.</p>
                <p className="mt-1">{errorMessage}</p>
                <button
                  type="button"
                  onClick={() => void loadPaymentMethods()}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-800 px-3 py-2 font-semibold text-white hover:bg-red-900"
                >
                  <RefreshCw className="h-4 w-4" />
                  Try again
                </button>
              </div>
            </div>
          </div>
        ) : methods.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {methods.map((method) => {
              const Icon = getMethodIcon(method.key);
              return (
                <article
                  key={method.key}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{method.label}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{method.description}</p>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No payment methods are currently available. Please contact KitchKraft for assistance.
          </div>
        )}

        <p className="mt-8 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900">
          For your security, confirm payment instructions against your official KitchKraft quotation or invoice.
        </p>
      </section>
    </div>
  );
};
