import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
  Link2,
} from 'lucide-react';
import { api } from '../../../utils/api';
import type { RecordEntityType, RecordLinkSummary } from '../../../utils/recordManagement';

export type ConfirmRecordActionType = 'archive' | 'delete' | 'cancel' | 'void' | 'reverse';

export interface RecordActionConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: RecordEntityType;
  entityId: string;
  recordLabel: string;
  preferredMode?: 'auto' | ConfirmRecordActionType;
  onConfirm: (action: ConfirmRecordActionType, reason: string) => Promise<void>;
}

const ACTION_META: Record<
  ConfirmRecordActionType,
  {
    title: string;
    buttonLabel: string;
    btnClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  archive: {
    title: 'Archive Record',
    buttonLabel: 'Confirm Archive',
    btnClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    icon: Archive,
  },
  delete: {
    title: 'Permanently Delete Record',
    buttonLabel: 'Delete Permanently',
    btnClass: 'bg-red-600 hover:bg-red-700 text-white',
    icon: Trash2,
  },
  cancel: {
    title: 'Controlled Cancellation',
    buttonLabel: 'Confirm Cancellation',
    btnClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    icon: Ban,
  },
  void: {
    title: 'Void Expense Voucher',
    buttonLabel: 'Confirm Void Voucher',
    btnClass: 'bg-orange-600 hover:bg-orange-700 text-white',
    icon: Ban,
  },
  reverse: {
    title: 'Post Controlled Reversal Entry',
    buttonLabel: 'Confirm Reversal',
    btnClass: 'bg-purple-700 hover:bg-purple-800 text-white',
    icon: RotateCcw,
  },
};

export const RecordActionConfirmModal: React.FC<RecordActionConfirmModalProps> = ({
  isOpen,
  onClose,
  entityType,
  entityId,
  recordLabel,
  preferredMode = 'auto',
  onConfirm,
}) => {
  const [summary, setSummary] = useState<RecordLinkSummary | null>(null);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [selectedAction, setSelectedAction] = useState<ConfirmRecordActionType>('archive');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !entityId) return;
    let active = true;
    setLoadingLinks(true);
    setError(null);
    setReason('');

    api
      .getRecordLinkSummary(entityType, entityId)
      .then((res) => {
        if (!active) return;
        setSummary(res);
        if (preferredMode !== 'auto') {
          if (preferredMode === 'delete' && !res.allowPermanentDelete) {
            setSelectedAction(res.recommendedAction);
          } else {
            setSelectedAction(preferredMode);
          }
        } else {
          setSelectedAction(res.recommendedAction);
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || 'Unable to check linked records before confirming.');
        setSummary(null);
        setSelectedAction(preferredMode === 'auto' ? 'archive' : preferredMode);
      })
      .finally(() => {
        if (active) setLoadingLinks(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, entityType, entityId, preferredMode]);

  if (!isOpen) return null;

  const requireReason =
    selectedAction === 'cancel' ||
    selectedAction === 'void' ||
    selectedAction === 'reverse' ||
    Boolean(summary?.requireReason);

  const meta = ACTION_META[selectedAction];
  const Icon = meta.icon;

  const canOfferDeleteChoice =
    Boolean(summary?.allowPermanentDelete) &&
    (selectedAction === 'archive' || selectedAction === 'delete') &&
    preferredMode !== 'cancel' &&
    preferredMode !== 'void' &&
    preferredMode !== 'reverse';

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (requireReason && reason.trim().length < 4) {
      setError('Please enter a clear accounting / operational reason (minimum 4 characters).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(selectedAction, reason.trim());
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Action could not be completed. No changes were saved.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-confirm-modal-title"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 id="record-confirm-modal-title" className="text-sm font-bold text-slate-950">
                {meta.title}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Record: <strong className="text-slate-900 font-mono">{summary?.recordLabel || recordLabel || entityId}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Confirmation summary: record ID + reversibility (Module 7.2) */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 leading-relaxed text-slate-700 space-y-1" data-testid="record-delete-confirmation-summary">
            <div className="text-[11px]">
              <strong>Record ID:</strong>{' '}
              <span className="font-mono font-bold text-slate-900" data-testid="record-delete-id">
                {summary?.recordLabel || recordLabel || entityId}
              </span>
              {entityId && summary?.recordLabel ? (
                <span className="text-slate-500"> &nbsp;(internal: <span className="font-mono">{entityId}</span>)</span>
              ) : null}
            </div>
            <div className="text-[11px] text-slate-600" data-testid="record-delete-reversibility">
              {selectedAction === 'delete'
                ? 'Reversibility: PERMANENT — cannot be restored.'
                : selectedAction === 'archive'
                ? 'Reversibility: RESTORABLE — archived records can be restored by authorised staff.'
                : 'Reversibility: RECORDED — original values and audit trail are preserved.'}
            </div>
          </div>

          {loadingLinks ? (
            <div className="py-6 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#0B2D5C]" />
              <span>Checking linked documents &amp; accounting rules...</span>
            </div>
          ) : (
            <>
              {/* Permanent-delete warning (shown when the chosen action is a hard delete) */}
              {selectedAction === 'delete' && (
                <div
                  role="alert"
                  data-testid="order-delete-permanent-warning"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-800 leading-relaxed space-y-1"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>This deletion is PERMANENT and cannot be undone.</span>
                  </div>
                  <p className="text-[11px]">
                    Record ID: <strong className="font-mono">{summary?.recordLabel || recordLabel || entityId}</strong>
                    {entityId && summary?.recordLabel ? (
                      <> &nbsp;•&nbsp; Internal ID: <span className="font-mono">{entityId}</span></>
                    ) : null}
                  </p>
                  <p className="text-[11px]">
                    The record and its linked child records (order items, invoice, payment records,
                    challans, timeline and email logs) will be removed from the database.
                  </p>
                </div>
              )}

              {/* Policy Explanation */}
              {summary?.policyExplanation && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                  {summary.policyExplanation}
                </div>
              )}

              {/* Linked Records Impact */}
              {summary && summary.links.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 shrink-0" />
                    <span>
                      Linked Records Detected ({summary.totalLinkedCount} reference
                      {summary.totalLinkedCount === 1 ? '' : 's'})
                    </span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-amber-900/90">
                    {summary.links.map((link, i) => (
                      <li key={i} className="flex flex-col">
                        <span className="font-semibold">&bull; {link.message}</span>
                        {link.references.length > 0 && (
                          <span className="font-mono text-[10px] text-amber-800 pl-3">
                            Refs: {link.references.slice(0, 5).join(', ')}
                            {link.references.length > 5 ? ` (+${link.references.length - 5} more)` : ''}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Archive vs Permanent Delete Selector (ONLY when policy allows hard delete) */}
              {canOfferDeleteChoice && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-700">Choose Action</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedAction('archive')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedAction === 'archive'
                          ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-500'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Archive className="w-3.5 h-3.5 text-amber-700" />
                        Archive (Recommended)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Hides from active tables. Can be restored anytime.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedAction('delete')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedAction === 'delete'
                          ? 'bg-red-50 border-red-500 ring-1 ring-red-500'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-red-700 flex items-center gap-1.5">
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Permanently
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Removes record permanently from database.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Reason Input */}
              <div>
                <label
                  htmlFor="record-confirm-reason"
                  className="block font-bold text-slate-700 mb-1"
                >
                  Audit Reason {requireReason ? '*' : '(Optional)'}
                </label>
                <textarea
                  id="record-confirm-reason"
                  rows={2}
                  required={requireReason}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    selectedAction === 'cancel'
                      ? 'e.g. Customer revised purchase order / billing error corrected via replacement invoice'
                      : selectedAction === 'reverse'
                      ? 'e.g. Duplicate UTR posted or cheque dishonored — contra entry required'
                      : selectedAction === 'void'
                      ? 'e.g. Duplicate voucher entry or cancelled vendor expense'
                      : 'Enter a short note for the audit trail...'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#0B2D5C] focus:ring-2 focus:ring-[#0B2D5C]/10"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loadingLinks || submitting}
            className={`px-4 py-2 font-bold rounded-lg inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer ${meta.btnClass}`}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Icon className="w-4 h-4" />
            )}
            <span>{submitting ? 'Processing...' : meta.buttonLabel}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
