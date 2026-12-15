import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  ArrowLeft,
  Building2,
  FileText,
  Calendar,
  Clock,
  User,
  IndianRupee,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { PublicInvoiceVerification } from '../types';
import { api } from '../utils/api';
import { Logo } from '../components/brand/Logo';

interface InvoiceVerificationViewProps {
  token: string;
  onGoHome: () => void;
}

function formatDisplayDate(raw?: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const InvoiceVerificationView: React.FC<InvoiceVerificationViewProps> = ({
  token,
  onGoHome,
}) => {
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<PublicInvoiceVerification | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setRecord(null);

    api
      .verifyInvoiceByToken(token)
      .then((res) => {
        if (!active) return;
        setRecord(res);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(
          err?.message ||
            'No authentic finalized KitchKraft Industries Tax Invoice matches this verification code.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Corporate Header */}
      <header className="bg-[#0F294D] text-white border-b border-slate-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-lg px-2.5 py-1.5">
              <Logo size="sm" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight">KitchKraft Industries Pvt. Ltd.</div>
              <div className="text-[11px] text-slate-300">Official Invoice Authenticity Verification</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoHome}
            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Visit Website
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm">
            <Loader2 className="w-8 h-8 text-[#0F294D] animate-spin mx-auto mb-3" />
            <h1 className="text-base font-bold text-slate-900">Verifying Tax Invoice Record...</h1>
            <p className="text-xs text-slate-500 mt-1">
              Checking digital invoice registry for verification token{' '}
              <span className="font-mono text-slate-700">{token.slice(0, 10).toUpperCase()}</span>
            </p>
          </div>
        ) : error || !record ? (
          <div className="bg-white border border-rose-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="bg-rose-50 border-b border-rose-200 px-6 py-5 flex items-start gap-3.5">
              <XCircle className="w-7 h-7 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-lg font-extrabold text-rose-950">Invoice Could Not Be Verified</h1>
                <p className="text-sm text-rose-800 mt-1">{error}</p>
              </div>
            </div>
            <div className="p-6 space-y-4 text-xs text-slate-600">
              <p>
                If you scanned a printed Tax Invoice from KitchKraft Industries Pvt. Ltd., ensure the invoice has
                been finalized and the QR link has not been modified. For assistance, contact KitchKraft Accounts
                with your Invoice Number.
              </p>
              <button
                type="button"
                onClick={onGoHome}
                className="px-4 py-2.5 bg-[#0F294D] hover:opacity-95 text-white font-semibold rounded-xl cursor-pointer"
              >
                Return to KitchKraft Industries
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            {/* Status Banner */}
            <div
              className={`px-6 py-5 border-b flex flex-wrap items-center justify-between gap-4 ${
                record.isCancelled
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-emerald-50/80 border-emerald-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {record.isCancelled ? (
                  <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    {record.isCancelled ? 'Cancelled Document Notice' : 'Verified Official Document'}
                  </div>
                  <h1
                    className={`text-lg font-extrabold mt-0.5 ${
                      record.isCancelled ? 'text-amber-950' : 'text-emerald-950'
                    }`}
                  >
                    {record.isCancelled
                      ? 'This Tax Invoice Has Been Cancelled'
                      : 'Authentic KitchKraft Tax Invoice'}
                  </h1>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Current Invoice Status</div>
                <div
                  className={`text-sm font-extrabold mt-0.5 flex items-center justify-end gap-1.5 ${
                    record.isCancelled ? 'text-amber-800' : 'text-emerald-800'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {record.status}
                </div>
              </div>
            </div>

            {/* Verified Public Summary Fields Only */}
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <Building2 className="w-3.5 h-3.5 text-[#0F294D]" />
                    Issuing Company
                  </div>
                  <div className="text-sm font-bold text-[#0F294D] mt-1">{record.companyName}</div>
                  <div className="text-xs font-mono text-slate-700 mt-1">GSTIN: {record.gstin}</div>
                </div>

                <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <FileText className="w-3.5 h-3.5 text-[#5B2C83]" />
                    Invoice Number
                  </div>
                  <div className="text-base font-extrabold font-mono text-slate-900 mt-1">
                    {record.invoiceNumber}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Ref ID: <span className="font-mono">{token.slice(0, 10).toUpperCase()}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <Calendar className="w-3.5 h-3.5 text-[#0F294D]" />
                    Invoice Date &amp; Time
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1">
                    {formatDisplayDate(record.invoiceDate)}
                  </div>
                  {record.invoiceTime && (
                    <div className="text-xs font-mono text-slate-600 mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {record.invoiceTime}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <User className="w-3.5 h-3.5 text-[#0F294D]" />
                    Customer Name
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1">{record.customerName}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Private contact &amp; billing details hidden for privacy
                  </div>
                </div>
              </div>

              {/* Total With Tax Highlight */}
              <div className="p-5 rounded-xl bg-[#FEF3C7] border border-amber-300 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F294D]">
                  <IndianRupee className="w-4 h-4" />
                  Verified Invoice Total (With Tax)
                </div>
                <div className="text-2xl font-black font-mono tabular-nums text-slate-950">
                  ₹{(Number(record.grandTotal) || 0).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Verified live against KitchKraft Industries ERP ledger on{' '}
                  {new Date(record.verifiedAt).toLocaleString('en-IN')}
                </span>
                <span className="font-mono text-slate-600">Verification QR System</span>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
