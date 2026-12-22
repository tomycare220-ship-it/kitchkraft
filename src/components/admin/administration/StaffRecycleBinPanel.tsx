import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2, AlertCircle, RefreshCw } from 'lucide-react';
import { StaffMember } from '../../../types';
import { api } from '../../../utils/api';

interface StaffRecycleBinPanelProps {
  canManage: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  /** Called after a record is restored or permanently deleted so the parent register refreshes. */
  onChanged: () => Promise<void>;
}

/**
 * Staff Recycle Bin — soft-deleted staff records with full history preserved.
 * Super Admin can Restore a record back into the Staff Register or Permanently Delete it.
 */
export const StaffRecycleBinPanel: React.FC<StaffRecycleBinPanelProps> = ({
  canManage,
  onNotify,
  onChanged,
}) => {
  const [trash, setTrash] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmPermanent, setConfirmPermanent] = useState<StaffMember | null>(null);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.getAdminStaffTrash();
      setTrash(list);
    } catch (err: any) {
      onNotify(err?.message || 'Could not load staff recycle bin.', 'error');
      setTrash([]);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const handleRestore = async (staff: StaffMember) => {
    setBusyId(staff.id);
    try {
      const restored = await api.restoreAdminStaff(staff.id);
      onNotify(`Restored ${restored.employeeCode} — ${restored.fullName} to the Staff Register.`);
      await Promise.all([loadTrash(), onChanged()]);
    } catch (err: any) {
      onNotify(err?.message || 'Could not restore staff record.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!confirmPermanent) return;
    setBusyId(confirmPermanent.id);
    try {
      await api.permanentlyDeleteAdminStaff(confirmPermanent.id);
      onNotify(
        `Permanently deleted ${confirmPermanent.employeeCode} — ${confirmPermanent.fullName} and all linked history.`
      );
      setConfirmPermanent(null);
      await Promise.all([loadTrash(), onChanged()]);
    } catch (err: any) {
      onNotify(err?.message || 'Could not permanently delete staff record.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900">
          <span className="font-semibold">Recycle Bin — history preserved.</span> Deleted staff records are kept
          here with their attendance, salary and leave history intact. Restore a record to bring it back to the
          Staff Register (it returns as Inactive so you can review it first). Permanent delete removes the record
          and all linked history and cannot be undone.
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div className="text-xs font-semibold text-slate-700">
            {trash.length} record{trash.length === 1 ? '' : 's'} in Recycle Bin
          </div>
          <button
            type="button"
            onClick={loadTrash}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading recycle bin...</div>
        ) : trash.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-700">Recycle Bin is empty.</p>
            <p className="text-xs text-slate-500">
              Staff records you delete from the Staff Register will appear here and can be restored at any time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 font-semibold">Employee ID</th>
                  <th className="py-2.5 px-3 font-semibold">Employee</th>
                  <th className="py-2.5 px-3 font-semibold">Department / Designation</th>
                  <th className="py-2.5 px-3 font-semibold">Deleted On</th>
                  <th className="py-2.5 px-3 font-semibold">Deleted By</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {trash.map((staff) => (
                  <tr key={staff.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2D5C] whitespace-nowrap">
                      {staff.employeeCode}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{staff.fullName}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">{staff.mobile}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800">{staff.department}</div>
                      <div className="text-[11px] text-slate-500">{staff.designation}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {staff.deletedAt ? new Date(staff.deletedAt).toLocaleString('en-IN') : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{staff.deletedBy || '-'}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {canManage && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === staff.id}
                            onClick={() => handleRestore(staff)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 rounded-md cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === staff.id}
                            onClick={() => setConfirmPermanent(staff)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Permanently</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmPermanent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">Permanently Delete Employee?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  This will permanently delete <span className="font-semibold">{confirmPermanent.fullName}</span> (
                  {confirmPermanent.employeeCode}) along with all linked attendance, salary, advance and leave
                  history. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPermanent(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmPermanent.id}
                onClick={handlePermanentDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-md cursor-pointer"
              >
                {busyId === confirmPermanent.id ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
