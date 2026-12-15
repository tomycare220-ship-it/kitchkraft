import React, { useState, useMemo } from 'react';
import {
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  MessageSquarePlus,
  Download,
  FileSpreadsheet,
  FileText,
  X,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { CentralPaymentTransaction, WebsiteSettings } from '../../../types';
import { api } from '../../../utils/api';
import { buildTransactionsCsv, formatInrAmount } from '../../../utils/centralPayment';
import {
  downloadPaymentReceiptPdf,
  downloadTransactionsReportPdf,
} from '../../../utils/paymentReceiptPdf';

interface PaymentTransactionsPanelProps {
  transactions: CentralPaymentTransaction[];
  settings: WebsiteSettings;
  canVerify: boolean;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onBanner: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export const PaymentTransactionsPanel: React.FC<PaymentTransactionsPanelProps> = ({
  transactions,
  settings,
  canVerify,
  loading,
  onRefresh,
  onBanner,
}) => {
  // All 9 required filters + Test/Live mode filter
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [orderFilter, setOrderFilter] = useState('');
  const [invoiceFilter, setInvoiceFilter] = useState('');
  const [quotationFilter, setQuotationFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [gatewayFilter, setGatewayFilter] = useState('ALL');
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');

  // Modals
  const [viewingTx, setViewingTx] = useState<CentralPaymentTransaction | null>(null);
  const [verifyingTx, setVerifyingTx] = useState<CentralPaymentTransaction | null>(null);
  const [verifyRemark, setVerifyRemark] = useState('');
  const [rejectingTx, setRejectingTx] = useState<CentralPaymentTransaction | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [remarkTx, setRemarkTx] = useState<CentralPaymentTransaction | null>(null);
  const [remarkInput, setRemarkInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    return (transactions || []).filter((t) => {
      const txDate = t.paymentDate || t.createdAt.slice(0, 10);
      if (dateFrom && txDate < dateFrom) return false;
      if (dateTo && txDate > dateTo) return false;
      if (customerFilter.trim()) {
        const q = customerFilter.trim().toLowerCase();
        if (
          !t.customerName.toLowerCase().includes(q) &&
          !t.customerMobile.toLowerCase().includes(q) &&
          !t.customerEmail.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (orderFilter.trim() && !(t.orderNumber || '').toLowerCase().includes(orderFilter.trim().toLowerCase())) {
        return false;
      }
      if (invoiceFilter.trim() && !(t.invoiceNumber || '').toLowerCase().includes(invoiceFilter.trim().toLowerCase())) {
        return false;
      }
      if (quotationFilter.trim() && !(t.quotationNumber || '').toLowerCase().includes(quotationFilter.trim().toLowerCase())) {
        return false;
      }
      if (methodFilter !== 'ALL' && t.paymentMethodKey !== methodFilter) return false;
      if (statusFilter !== 'ALL' && t.paymentStatus !== statusFilter) return false;
      if (gatewayFilter !== 'ALL' && t.gateway !== gatewayFilter) return false;
      if (verificationFilter !== 'ALL' && t.verificationStatus !== verificationFilter) return false;
      if (modeFilter !== 'ALL' && t.mode !== modeFilter) return false;
      return true;
    });
  }, [
    transactions,
    dateFrom,
    dateTo,
    customerFilter,
    orderFilter,
    invoiceFilter,
    quotationFilter,
    methodFilter,
    statusFilter,
    gatewayFilter,
    verificationFilter,
    modeFilter,
  ]);

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setCustomerFilter('');
    setOrderFilter('');
    setInvoiceFilter('');
    setQuotationFilter('');
    setMethodFilter('ALL');
    setStatusFilter('ALL');
    setGatewayFilter('ALL');
    setVerificationFilter('ALL');
    setModeFilter('ALL');
  };

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KitchKraft_Transactions_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onBanner(`Exported ${filtered.length} transactions to Excel-compatible CSV.`, 'info');
  };

  const handleExportPdf = () => {
    downloadTransactionsReportPdf(filtered, settings, `Filtered Ledger (${filtered.length} rows)`);
    onBanner('Payment transactions PDF report downloaded.', 'info');
  };

  const handleConfirmVerify = async () => {
    if (!verifyingTx) return;
    setSubmitting(true);
    try {
      await api.verifyCentralPayment(verifyingTx.id, verifyRemark);
      await onRefresh();
      setVerifyingTx(null);
      setVerifyRemark('');
      onBanner(
        `Verified payment ${verifyingTx.transactionId}. Ledger, balance, and customer receipt updated.`,
        'success'
      );
    } catch (err: any) {
      onBanner(err.message || 'Verification failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingTx) return;
    setSubmitting(true);
    try {
      await api.rejectCentralPayment(rejectingTx.id, rejectReason);
      await onRefresh();
      setRejectingTx(null);
      setRejectReason('');
      onBanner(`Rejected payment submission ${rejectingTx.transactionId}.`, 'info');
    } catch (err: any) {
      onBanner(err.message || 'Rejection failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRemark = async () => {
    if (!remarkTx || !remarkInput.trim()) return;
    setSubmitting(true);
    try {
      await api.addCentralPaymentRemark(remarkTx.id, remarkInput.trim());
      await onRefresh();
      setRemarkTx(null);
      setRemarkInput('');
      onBanner('Payment remark added to audit trail.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Could not save remark.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const statusTone = (status: string) => {
    if (status === 'Paid' || status === 'Verified') return 'text-[#07834B] font-bold';
    if (status === 'Verification Pending' || status === 'Pending Verification' || status === 'Partially Paid') {
      return 'text-amber-700 font-bold';
    }
    if (status === 'Failed' || status === 'Rejected' || status === 'Refunded') {
      return 'text-rose-700 font-bold';
    }
    return 'text-slate-600 font-semibold';
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0B2D5C]">
              Central Payment Transactions &amp; Reconciliation Ledger
            </h3>
            <p className="text-xs text-slate-500">
              Showing {filtered.length} of {transactions.length} recorded transactions across Orders, Invoices &amp; Quotations
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel (CSV)</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3 py-1.5 bg-[#0B2D5C] hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* 9+ Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs pt-2 border-t border-slate-100">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Date From"
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Date To"
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              placeholder="Customer / Mobile"
              className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg"
            />
          </div>
          <input
            type="text"
            value={orderFilter}
            onChange={(e) => setOrderFilter(e.target.value)}
            placeholder="Order No."
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            value={invoiceFilter}
            onChange={(e) => setInvoiceFilter(e.target.value)}
            placeholder="Invoice No."
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            value={quotationFilter}
            onChange={(e) => setQuotationFilter(e.target.value)}
            placeholder="Quotation No."
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
          />
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Methods</option>
            <option value="company_bank_qr">Company Bank / UPI QR</option>
            <option value="razorpay_checkout">Razorpay Checkout</option>
            <option value="razorpay_dynamic_qr">Razorpay Dynamic QR</option>
            <option value="razorpay_payment_link">Razorpay Payment Link</option>
            <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
            <option value="manual_submission">Manual Submission</option>
          </select>
          <select
            value={gatewayFilter}
            onChange={(e) => setGatewayFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Gateways</option>
            <option value="Company Bank QR">Company Bank QR</option>
            <option value="Razorpay">Razorpay</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Manual">Manual</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Payment Statuses</option>
            <option value="Verification Pending">Verification Pending</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Failed">Failed</option>
            <option value="Refunded">Refunded</option>
          </select>
          <select
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Verifications</option>
            <option value="Pending Verification">Pending Verification</option>
            <option value="Verified">Verified</option>
            <option value="Rejected">Rejected</option>
          </select>
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Live &amp; Test Modes</option>
            <option value="live">Live Only</option>
            <option value="test">Test Only</option>
          </select>
          <button
            type="button"
            onClick={resetFilters}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wide">
              <tr>
                <th className="py-3 px-3 whitespace-nowrap">Transaction ID</th>
                <th className="py-3 px-3 whitespace-nowrap">Order / Invoice / Quote</th>
                <th className="py-3 px-3 whitespace-nowrap">Customer</th>
                <th className="py-3 px-3 whitespace-nowrap">Method / Gateway</th>
                <th className="py-3 px-3 whitespace-nowrap">UTR / Razorpay Ref</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">Amount</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Payment Status</th>
                <th className="py-3 px-3 whitespace-nowrap">Verification</th>
                <th className="py-3 px-3 whitespace-nowrap">Refund</th>
                <th className="py-3 px-3 whitespace-nowrap">Verified By</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500">
                    No payment transactions match the current filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const isPending =
                    tx.verificationStatus === 'Pending Verification' ||
                    tx.paymentStatus === 'Verification Pending';
                  const isPaid = tx.paymentStatus === 'Paid' && tx.verificationStatus === 'Verified';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0B2D5C]">{tx.transactionId}</div>
                        {tx.receiptNumber && (
                          <div className="text-[10px] font-mono text-[#07834B]">
                            {tx.receiptNumber}
                          </div>
                        )}
                        {tx.mode === 'test' && (
                          <span className="text-[10px] font-bold text-amber-700">TEST MODE</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {tx.orderNumber && (
                          <div className="font-mono text-slate-800">Ord: {tx.orderNumber}</div>
                        )}
                        {tx.invoiceNumber && (
                          <div className="font-mono text-slate-800">Inv: {tx.invoiceNumber}</div>
                        )}
                        {tx.quotationNumber && (
                          <div className="font-mono text-[#0B2D5C]">
                            Qt: {tx.quotationNumber}{' '}
                            <span className="text-[10px] text-slate-500">(Advance)</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{tx.customerName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {tx.customerMobile}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{tx.paymentMethodLabel}</div>
                        <div className="text-[10px] text-slate-500">{tx.gateway}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                        {tx.utrReference && <div>UTR: {tx.utrReference}</div>}
                        {tx.razorpayOrderId && (
                          <div className="text-[10px] text-slate-500">
                            Rzp Ord: {tx.razorpayOrderId}
                          </div>
                        )}
                        {tx.razorpayPaymentId && (
                          <div className="text-[10px] text-[#07834B]">
                            Rzp Pay: {tx.razorpayPaymentId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        ₹{formatInrAmount(tx.amount)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        {tx.paymentDate}
                      </td>
                      <td className={`py-3 px-3 whitespace-nowrap ${statusTone(tx.paymentStatus)}`}>
                        {tx.paymentStatus}
                      </td>
                      <td className={`py-3 px-3 whitespace-nowrap ${statusTone(tx.verificationStatus)}`}>
                        {tx.verificationStatus}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        {tx.refundStatus}
                        {tx.refundedAmount > 0 && (
                          <div className="text-[10px] font-mono text-rose-700">
                            ₹{formatInrAmount(tx.refundedAmount)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        <div>{tx.verifiedBy || '—'}</div>
                        {tx.remarks && (
                          <div className="text-[10px] text-slate-400 max-w-[140px] truncate">
                            {tx.remarks}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingTx(tx)}
                            title="View Details"
                            className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canVerify && isPending && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setVerifyingTx(tx);
                                  setVerifyRemark('');
                                }}
                                title="Verify Manual Payment"
                                className="px-2 py-1 bg-[#07834B] hover:bg-emerald-700 text-white text-[11px] font-semibold rounded inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Verify</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingTx(tx);
                                  setRejectReason('');
                                }}
                                title="Reject Submission"
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                          {canVerify && (
                            <button
                              type="button"
                              onClick={() => {
                                setRemarkTx(tx);
                                setRemarkInput('');
                              }}
                              title="Add Payment Remark"
                              className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => downloadPaymentReceiptPdf(tx, settings)}
                              title="Download Verified PDF Receipt"
                              className="p-1.5 text-[#07834B] hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Transaction Detail Modal */}
      {viewingTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="px-5 py-4 bg-[#0B2D5C] text-white flex items-center justify-between sticky top-0">
              <div>
                <h4 className="text-sm font-bold">{viewingTx.transactionId}</h4>
                <p className="text-[11px] text-blue-100">
                  {viewingTx.paymentMethodLabel} · {viewingTx.gateway} ({viewingTx.mode.toUpperCase()} Mode)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingTx(null)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Amount</span>
                  <strong className="text-base font-mono text-[#0B2D5C]">
                    ₹{formatInrAmount(viewingTx.amount)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Payment Status</span>
                  <span className={statusTone(viewingTx.paymentStatus)}>
                    {viewingTx.paymentStatus}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Verification</span>
                  <span className={statusTone(viewingTx.verificationStatus)}>
                    {viewingTx.verificationStatus}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Customer</span>
                  <strong>{viewingTx.customerName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Contact</span>
                  <span className="font-mono">{viewingTx.customerMobile}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">UTR / Reference</span>
                  <strong className="font-mono">
                    {viewingTx.utrReference || viewingTx.razorpayPaymentId || '—'}
                  </strong>
                </div>
              </div>

              {viewingTx.screenshotUrl && (
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-700">Customer Uploaded Payment Proof</div>
                  <div className="p-2 border border-slate-200 rounded-xl bg-slate-50">
                    <img
                      src={viewingTx.screenshotUrl}
                      alt="Payment proof screenshot"
                      className="max-h-64 mx-auto object-contain rounded"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="font-bold text-slate-700">Transaction Audit Trail</div>
                <div className="space-y-1.5">
                  {(viewingTx.auditTrail || []).map((entry, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between gap-3"
                    >
                      <div>
                        <span className="font-bold text-[#0B2D5C]">{entry.action}</span>
                        <span className="text-slate-500"> · {entry.actor}</span>
                        {entry.note && <div className="text-slate-600 mt-0.5">{entry.note}</div>}
                      </div>
                      <span className="text-[10px] text-slate-400 whitespace-nowrap">
                        {new Date(entry.at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                {viewingTx.paymentStatus === 'Paid' && (
                  <button
                    type="button"
                    onClick={() => downloadPaymentReceiptPdf(viewingTx, settings)}
                    className="px-3.5 py-2 bg-[#07834B] text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF Receipt</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingTx(null)}
                  className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Verify Payment Modal */}
      {verifyingTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200 text-xs">
            <h4 className="text-sm font-bold text-[#0B2D5C]">
              Verify Bank Receipt — {verifyingTx.transactionId}
            </h4>
            <p className="text-slate-600">
              Confirm that <strong>₹{formatInrAmount(verifyingTx.amount)}</strong> (Ref:{' '}
              <strong className="font-mono">{verifyingTx.utrReference}</strong>) has actually been credited in the KitchKraft bank statement.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Verification Remarks (Optional)
              </label>
              <textarea
                rows={2}
                value={verifyRemark}
                onChange={(e) => setVerifyRemark(e.target.value)}
                placeholder="e.g. Verified in ICICI statement credit ref..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyingTx(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmVerify}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Verifying...' : 'Confirm & Mark Verified'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Payment Modal */}
      {rejectingTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200 text-xs">
            <h4 className="text-sm font-bold text-rose-700">
              Reject Payment Submission — {rejectingTx.transactionId}
            </h4>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Rejection Reason *
              </label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. UTR not found in bank statement / amount mismatch..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingTx(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || rejectReason.trim().length < 3}
                onClick={handleConfirmReject}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Remark Modal */}
      {remarkTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200 text-xs">
            <h4 className="text-sm font-bold text-[#0B2D5C]">
              Add Payment Remark — {remarkTx.transactionId}
            </h4>
            <textarea
              rows={3}
              value={remarkInput}
              onChange={(e) => setRemarkInput(e.target.value)}
              placeholder="Enter accounts note or reconciliation remark..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemarkTx(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || !remarkInput.trim()}
                onClick={handleSaveRemark}
                className="px-4 py-2 bg-[#0B2D5C] text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              >
                Save Remark
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
