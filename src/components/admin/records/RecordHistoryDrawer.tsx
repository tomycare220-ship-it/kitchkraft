import React, { useEffect, useState } from 'react';
import {
  X,
  History,
  User,
  Clock,
  ArrowRight,
  Loader2,
  AlertCircle,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../../utils/api';
import type {
  RecordEntityType,
  RecordHistoryAction,
  RecordHistoryEntry,
} from '../../../utils/recordManagement';

export interface RecordHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: RecordEntityType;
  entityId: string;
  recordLabel: string;
}

const ACTION_BADGE_MAP: Record<RecordHistoryAction, { label: string; className: string }> = {
  created: { label: 'Created', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  updated: { label: 'Updated', className: 'bg-blue-50 text-[#0B2D5C] border-blue-200' },
  archived: { label: 'Archived', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  restored: { label: 'Restored', className: 'bg-teal-50 text-teal-800 border-teal-200' },
  deleted: { label: 'Deleted', className: 'bg-red-50 text-red-700 border-red-200' },
  cancelled: { label: 'Cancelled', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  voided: { label: 'Voided', className: 'bg-orange-50 text-orange-800 border-orange-200' },
  reversed: { label: 'Reversed', className: 'bg-purple-50 text-purple-800 border-purple-200' },
  status_changed: { label: 'Status Changed', className: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
};

function formatIstDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const RecordHistoryDrawer: React.FC<RecordHistoryDrawerProps> = ({
  isOpen,
  onClose,
  entityType,
  entityId,
  recordLabel,
}) => {
  const [entries, setEntries] = useState<RecordHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = async () => {
    if (!entityId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRecordHistory({ entityType, entityId, limit: 100 });
      setEntries(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load record audit history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && entityId) {
      loadHistory();
    }
  }, [isOpen, entityType, entityId]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-[1px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-history-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B2D5C] text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
              <History className="w-3.5 h-3.5" />
              <span>Audit &amp; Modification History</span>
            </div>
            <h3
              id="record-history-drawer-title"
              className="text-base font-bold text-white truncate mt-0.5"
            >
              {recordLabel || entityId}
            </h3>
            <p className="text-xs text-slate-300 font-mono mt-0.5">
              Entity: {entityType.replace(/_/g, ' ').toUpperCase()} &bull; ID: {entityId}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadHistory}
              disabled={loading}
              title="Refresh History"
              className="p-2 rounded-lg text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history drawer"
              className="p-2 rounded-lg text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/70 space-y-4">
          {loading && (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B2D5C]" />
              <span>Loading complete modification trail...</span>
            </div>
          )}

          {!loading && error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Could not retrieve history</div>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {!loading && !error && entries.length === 0 && (
            <div className="py-14 text-center bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">No Revision Entries Recorded Yet</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Future updates, status changes, cancellations, reversals, or archive actions on this record will automatically appear here with full field-by-field diffs.
              </p>
            </div>
          )}

          {!loading && !error && entries.length > 0 && (
            <div className="space-y-4">
              {entries.map((entry) => {
                const badge = ACTION_BADGE_MAP[entry.action] || {
                  label: entry.action,
                  className: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                return (
                  <div
                    key={entry.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold rounded border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{entry.summary}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatIstDateTime(entry.timestamp)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {entry.actorName}
                      </span>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded font-mono uppercase text-[10px]">
                        {entry.actorRole}
                      </span>
                    </div>

                    {entry.reason && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        <span className="font-bold">Recorded Reason: </span>
                        {entry.reason}
                      </div>
                    )}

                    {entry.changes && entry.changes.length > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="px-3 py-2 font-bold w-1/3">Field</th>
                              <th className="px-3 py-2 font-bold">Previous Value</th>
                              <th className="px-2 py-2 w-6"></th>
                              <th className="px-3 py-2 font-bold">Updated Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {entry.changes.map((diff, idx) => (
                              <tr key={`${entry.id}-${diff.field}-${idx}`}>
                                <td className="px-3 py-2 font-semibold text-slate-700 align-top">
                                  {diff.label}
                                </td>
                                <td className="px-3 py-2 text-rose-700 bg-rose-50/40 font-mono break-words align-top">
                                  {diff.before}
                                </td>
                                <td className="px-2 py-2 text-slate-400 align-top text-center">
                                  <ArrowRight className="w-3.5 h-3.5 inline" />
                                </td>
                                <td className="px-3 py-2 text-emerald-800 bg-emerald-50/40 font-mono font-semibold break-words align-top">
                                  {diff.after}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-500 tabular-nums">
            {entries.length} recorded {entries.length === 1 ? 'event' : 'events'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-lg transition-colors cursor-pointer"
          >
            Close History
          </button>
        </div>
      </div>
    </div>
  );
};
