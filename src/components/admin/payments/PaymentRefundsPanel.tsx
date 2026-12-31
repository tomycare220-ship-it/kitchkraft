import React, { useState, useMemo } from 'react';
import { RotateCcw, Plus, CheckCircle2, XCircle, X, AlertTriangle, Trash2 } from 'lucide-react';
import { CentralPaymentTransaction, PaymentRefundRecord } from '../../../types';
import { api } from '../../../utils/api';
import { formatInrAmount, roundInr } from '../../../utils/centralPayment';

interface PaymentRefundsPanelProps {
  refunds: PaymentRefundRecord[];
  transactions: CentralPaymentTransaction[];
  canRefund: boolean;
  onRefresh: () => Promise<void>;
  onBanner: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export const PaymentRefundsPanel: React.FC<PaymentRefundsPanelProps> = ({
  refunds,
  transactions,
  canRefund,
  onRefresh,
  onBanner,
}) => {
  const [newRefundOpen, setNewRefundOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Process refund modal
  const [processingRefund, setProcessingRefund] = useState<PaymentRefundRecord | null>(null);
  const [bankRefundRef, setBankRefundRef] = useState('');
  const [processRemarks, setProcessRemarks] = useState('');

  // Void / cancel refund request (financial records are never permanently deleted)
  const [voidTarget, setVoidTarget] = useState<PaymentRefundRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidBusy, setVoidBusy] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const handleVoidRefund = async () => {
    if (!voidTarget || voidBusy) return;
    if (voidReason.trim().length < 4) {
      setVoidError('A valid reason (minimum 4 characters) is required to cancel a refund request.');
      return;
    }
    setVoidBusy(true);
    setVoidError(null);
    try {
      await api.processPaymentRefund(voidTarget.id, {
        action: 'reject',
        remarks: voidReason.trim(),
      });
      await onRefresh();
      onBanner(`Refund request ${voidTarget.refundReference} cancelled. Record retained for audit.`, 'info');
      setVoidTarget(null);
      setVoidReason('');
    } catch (err: any) {
      setVoidError(err?.message || 'Could not cancel the refund request.');
    } finally {
      setVoidBusy(false);
    }
  };

  const eligibleTransactions = useMemo(
    () =>
      (transactions || []).filter(
        (t) =>
          t.paymentStatus === 'Paid' &&
          t.verificationStatus === 'Verified' &&
          roundInr(t.amount - (t.refundedAmount || 0)) > 0
      ),
    [transactions]
  );

  const selectedTx = eligibleTransactions.find((t) => t.id === selectedTxId);

  const handleCreateRefundRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTxId) return;
    setSubmitting(true);
    try {
      await api.createPaymentRefundRequest({
        transactionId: selectedTxId,
        refundAmount: Number(refundAmount),
        reason: refundReason,
      });
      await onRefresh();
      setNewRefundOpen(false);
      setSelectedTxId('');
      setRefundAmount('');
      setRefundReason('');
      onBanner(
        'Refund request recorded with status "Requested". Complete bank/Razorpay execution before marking Refunded.',
        'info'
      );
    } catch (err: any) {
      onBanner(err.message || 'Failed to submit refund request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcessRefund = async (action: 'approve_and_execute' | 'reject') => {
    if (!processingRefund) return;
    setSubmitting(true);
    try {
      await api.processPaymentRefund(processingRefund.id, {
        action,
        bankRefundReference: bankRefundRef.trim() || undefined,
        remarks: processRemarks.trim() || undefined,
      });
      await onRefresh();
      setProcessingRefund(null);
      setBankRefundRef('');
      setProcessRemarks('');
      onBanner(
        action === 'reject'
          ? `Refund request ${processingRefund.refundReference} rejected.`
          : `Refund ${processingRefund.refundReference} executed and reconciled.`,
        'success'
      );
    } catch (err: any) {
      onBanner(err.message || 'Refund processing failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#0B2D5C] flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-600" />
            <span>Refund &amp; Payment Reversal Management</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Razorpay refunds execute via Razorpay Refund API. Bank QR / NEFT refunds require actual Bank Refund UTR reference after transfer.
          </p>
        </div>
        {canRefund && (
          <button
            type="button"
            onClick={() => setNewRefundOpen(true)}
            className="px-3.5 py-2 bg-[#0B2D5C] hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Initiate Refund Request</span>
          </button>
        )}
      </div>

      {/* Refunds Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#0B2D5C] text-white text-[11px] uppercase">
              <tr>
                <th className="py-3 px-3">Refund Ref</th>
                <th className="py-3 px-3">Original Tx</th>
                <th className="py-3 px-3">Customer / Document</th>
                <th className="py-3 px-3">Gateway</th>
                <th className="py-3 px-3 text-right">Refund Amount</th>
                <th className="py-3 px-3">Reason</th>
                <th className="py-3 px-3">Approval</th>
                <th className="py-3 px-3">Refund Tx / Bank Ref</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-500">
                    No refund or reversal requests recorded.
                  </td>
                </tr>
              ) : (
                refunds.map((ref) => (
                  <tr key={ref.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-mono font-bold text-[#0B2D5C]">
                      {ref.refundReference}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">{ref.transactionId}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{ref.customerName}</div>
                      <div className="text-[10px] font-mono text-slate-500">{ref.entityNumber}</div>
                    </td>
                    <td className="py-3 px-3">{ref.gateway}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-rose-700">
                      ₹{formatInrAmount(ref.refundAmount)}
                    </td>
                    <td className="py-3 px-3 max-w-[180px] text-slate-600">{ref.reason}</td>
                    <td className="py-3 px-3 font-semibold text-slate-700">{ref.approvalStatus}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                      {ref.razorpayRefundId || ref.bankRefundReference || '—'}
                      {ref.refundDate && (
                        <div className="text-[10px] text-slate-400">{ref.refundDate}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`font-bold ${
                          ref.refundStatus === 'Refunded'
                            ? 'text-[#07834B]'
                            : ref.refundStatus === 'Requested'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {ref.refundStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        {canRefund && ref.refundStatus === 'Requested' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setProcessingRefund(ref);
                              setBankRefundRef('');
                              setProcessRemarks('');
                            }}
                            className="px-2.5 py-1 bg-[#0B2D5C] hover:bg-blue-950 text-white text-[11px] font-semibold rounded cursor-pointer"
                          >
                            Review / Process
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">{ref.processedBy || '—'}</span>
                        )}
                        {canRefund && (ref.refundStatus === 'Requested' || ref.refundStatus === 'Failed') && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(ref);
                              setVoidReason('');
                              setVoidError(null);
                            }}
                            className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Void / cancel refund request (audit preserved)"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Void</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Initiate Refund Modal */}
      {newRefundOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRefundRequest}
            className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0B2D5C]">Initiate Refund Request</h4>
              <button
                type="button"
                onClick={() => setNewRefundOpen(false)}
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {eligibleTransactions.length === 0 ? (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-slate-600">
                No verified Paid transactions with refundable balance are currently available.
              </div>
            ) : (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Select Original Verified Transaction *
                  </label>
                  <select
                    required
                    value={selectedTxId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedTxId(id);
                      const tx = eligibleTransactions.find((t) => t.id === id);
                      if (tx) {
                        setRefundAmount(String(roundInr(tx.amount - (tx.refundedAmount || 0))));
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">— Choose verified transaction —</option>
                    {eligibleTransactions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.transactionId} · {t.customerName} · ₹
                        {formatInrAmount(t.amount - (t.refundedAmount || 0))} refundable ({t.gateway})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedTx && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between">
                    <span>
                      Gateway: <strong>{selectedTx.gateway}</strong>
                    </span>
                    <span className="font-mono">
                      Max Refundable:{' '}
                      <strong>
                        ₹{formatInrAmount(selectedTx.amount - (selectedTx.refundedAmount || 0))}
                      </strong>
                    </span>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Refund Amount (INR) *
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="1"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Refund Reason *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Reason for refund / reversal..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setNewRefundOpen(false)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
              {eligibleTransactions.length > 0 && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#0B2D5C] text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Refund Request'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Process Refund Modal */}
      {processingRefund && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0B2D5C]">
                Process Refund — {processingRefund.refundReference}
              </h4>
              <button
                type="button"
                onClick={() => setProcessingRefund(null)}
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                {processingRefund.gateway === 'Razorpay'
                  ? `Approving will invoke the real Razorpay Refunds API for ₹${formatInrAmount(
                      processingRefund.refundAmount
                    )}.`
                  : `Complete the manual bank refund of ₹${formatInrAmount(
                      processingRefund.refundAmount
                    )} first, then enter the actual Bank Refund UTR / Reference below to finalize.`}
              </span>
            </div>

            {processingRefund.gateway !== 'Razorpay' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Actual Bank Refund UTR / Reference Number *
                </label>
                <input
                  type="text"
                  value={bankRefundRef}
                  onChange={(e) => setBankRefundRef(e.target.value)}
                  placeholder="Enter bank refund UTR after transfer"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
              <textarea
                rows={2}
                value={processRemarks}
                onChange={(e) => setProcessRemarks(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleProcessRefund('reject')}
                className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Request</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleProcessRefund('approve_and_execute')}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Processing...'
                    : processingRefund.gateway === 'Razorpay'
                    ? 'Approve & Refund via Razorpay'
                    : 'Confirm Bank Refund Completed'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void / cancel refund request (never permanently deletes financial records) */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-xl border border-slate-200 text-xs">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-sm font-bold text-rose-700">Cancel Refund Request</h4>
              <button type="button" onClick={() => setVoidTarget(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
              <div><strong>Refund Ref:</strong> <span className="font-mono">{voidTarget.refundReference}</span></div>
              <div><strong>Record ID:</strong> <span className="font-mono">{voidTarget.id}</span></div>
              <div><strong>Amount:</strong> ₹{formatInrAmount(voidTarget.refundAmount)}</div>
              <div className="text-[11px] text-slate-600">Reversibility: audit-trail preserved. The request is marked Rejected; financial records are never permanently erased.</div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Cancellation reason *</label>
              <textarea
                rows={2}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                placeholder="Why is this refund request being cancelled?"
              />
            </div>
            {voidError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{voidError}</div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setVoidTarget(null)} className="px-3 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                Keep
              </button>
              <button
                type="button"
                disabled={voidBusy}
                onClick={() => void handleVoidRefund()}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
              >
                {voidBusy ? 'Cancelling…' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
