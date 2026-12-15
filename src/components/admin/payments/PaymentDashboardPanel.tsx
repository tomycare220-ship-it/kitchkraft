import React from 'react';
import {
  IndianRupee,
  Clock,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  CreditCard,
  Landmark,
  FileText,
  Receipt,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { PaymentDashboardMetrics } from '../../../types';
import { formatInrAmount } from '../../../utils/centralPayment';

interface PaymentDashboardPanelProps {
  metrics: PaymentDashboardMetrics | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: 'pay-transactions' | 'pay-bank-settings' | 'pay-razorpay-settings' | 'pay-refunds') => void;
  canConfig: boolean;
  canRefund: boolean;
}

export const PaymentDashboardPanel: React.FC<PaymentDashboardPanelProps> = ({
  metrics,
  loading,
  onRefresh,
  onNavigateTab,
  canConfig,
  canRefund,
}) => {
  if (loading && !metrics) {
    return (
      <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500">
        Loading real-time payment ledger metrics...
      </div>
    );
  }

  const m = metrics;
  const maxMethodTotal = Math.max(
    1,
    ...(m?.methodBreakdown || []).map((b) => b.verifiedAmount + b.pendingAmount)
  );

  return (
    <div className="space-y-5">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0B2D5C] text-white rounded-xl px-5 py-4">
        <div>
          <h2 className="text-base font-bold tracking-tight">Central Payment Ledger Overview</h2>
          <p className="text-xs text-blue-100 mt-0.5">
            Live verified collections across Online Orders, GST Invoices, and Quotation Advances.
            {m && m.testModeTransactionsCount > 0
              ? ` (${m.testModeTransactionsCount} Test Mode record${m.testModeTransactionsCount === 1 ? '' : 's'} segregated from live totals.)`
              : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('pay-transactions')}
            className="px-3 py-1.5 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Open Transactions
          </button>
        </div>
      </div>

      {/* Primary Revenue KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 border-l-4 border-l-[#07834B]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Payments Received</span>
            <IndianRupee className="w-4 h-4 text-[#07834B]" />
          </div>
          <div className="text-2xl font-bold text-[#0B2D5C] font-mono tabular-nums mt-2">
            ₹{formatInrAmount(m?.totalPaymentsReceived || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Net verified live collections ({m?.reconciledCount || 0} reconciled)
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Today&apos;s Collections</span>
            <CheckCircle2 className="w-4 h-4 text-[#07834B]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            ₹{formatInrAmount(m?.todayCollections || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Monthly Collections: <strong className="font-mono text-slate-800">₹{formatInrAmount(m?.monthlyCollections || 0)}</strong>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('pay-transactions')}
          className="bg-white rounded-xl border border-amber-200 hover:border-amber-400 p-4 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>Pending Bank Verification</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-900 font-mono tabular-nums mt-2">
            ₹{formatInrAmount(m?.pendingVerificationAmount || 0)}
          </div>
          <div className="text-[11px] text-amber-700 mt-1 font-medium">
            {m?.pendingVerificationCount || 0} submission{(m?.pendingVerificationCount || 0) === 1 ? '' : 's'} awaiting Accounts approval
          </div>
        </button>
      </div>

      {/* Channel Collections & Document Receivables */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Razorpay Collections</span>
            <CreditCard className="w-4 h-4 text-[#0B2D5C]" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            ₹{formatInrAmount(m?.razorpayCollections || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Verified gateway settlements</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Company Bank QR Collections</span>
            <QrCode className="w-4 h-4 text-[#07834B]" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            ₹{formatInrAmount(m?.companyBankQrCollections || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Verified UPI / Company QR</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Bank Transfer / NEFT / IMPS</span>
            <Landmark className="w-4 h-4 text-[#0B2D5C]" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            ₹{formatInrAmount(m?.bankTransferCollections || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Direct corporate bank credits</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Reconciliation Status</span>
            <ShieldCheck className="w-4 h-4 text-[#07834B]" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {m?.reconciledCount || 0} Reconciled
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {m?.unreconciledCount || 0} pending · {m?.failedTransactionsCount || 0} failed/rejected
          </div>
        </div>
      </div>

      {/* Invoices, Quotations & Refunds Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Partially Paid Invoices</span>
            <Receipt className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {m?.partiallyPaidInvoicesCount || 0} Invoices
          </div>
          <div className="text-[11px] text-slate-600 font-mono mt-0.5">
            Remaining: ₹{formatInrAmount(m?.partiallyPaidInvoicesBalance || 0)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Unpaid Invoices</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {m?.unpaidInvoicesCount || 0} Invoices
          </div>
          <div className="text-[11px] text-slate-600 font-mono mt-0.5">
            Outstanding: ₹{formatInrAmount(m?.unpaidInvoicesBalance || 0)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Pending Quotation Advances</span>
            <FileText className="w-4 h-4 text-[#0B2D5C]" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {m?.pendingQuotationAdvancesCount || 0} Quotations
          </div>
          <div className="text-[11px] text-slate-600 font-mono mt-0.5">
            Due Advances: ₹{formatInrAmount(m?.pendingQuotationAdvancesAmount || 0)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Completed Refunds</span>
            <RotateCcw className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            ₹{formatInrAmount(m?.refundsAmount || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {m?.refundsCount || 0} completed refund{(m?.refundsCount || 0) === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Payment Method Breakdown */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0B2D5C]">Breakdown by Payment Method</h3>
            <p className="text-xs text-slate-500">
              Real live transaction totals grouped by central payment rail
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canConfig && (
              <button
                type="button"
                onClick={() => onNavigateTab('pay-bank-settings')}
                className="text-xs font-semibold text-[#0B2D5C] hover:underline cursor-pointer"
              >
                Manage Bank &amp; QR
              </button>
            )}
            {canConfig && (
              <button
                type="button"
                onClick={() => onNavigateTab('pay-razorpay-settings')}
                className="text-xs font-semibold text-[#07834B] hover:underline cursor-pointer"
              >
                Razorpay Settings
              </button>
            )}
            {canRefund && (
              <button
                type="button"
                onClick={() => onNavigateTab('pay-refunds')}
                className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
              >
                Refunds
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-3.5">
          {(m?.methodBreakdown || []).map((row) => {
            const total = row.verifiedAmount + row.pendingAmount;
            const pct = Math.min(100, Math.round((total / maxMethodTotal) * 100));
            return (
              <div key={row.methodKey} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">
                    {row.label}{' '}
                    <span className="text-slate-400 font-normal">({row.count} tx)</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    Verified: <strong className="text-[#07834B]">₹{formatInrAmount(row.verifiedAmount)}</strong>
                    {row.pendingAmount > 0 && (
                      <span className="text-amber-700 ml-2">
                        · Pending: ₹{formatInrAmount(row.pendingAmount)}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0B2D5C] rounded-full transition-all"
                    style={{ width: `${total > 0 ? Math.max(4, pct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
