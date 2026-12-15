import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, X, Plus, Trash2 } from 'lucide-react';
import {
  AdministrationSettings,
  HolidayRecord,
  LeaveRequestRecord,
  LeaveType,
  StaffMember,
} from '../../../types';
import { api } from '../../../utils/api';
import { LEAVE_TYPES } from '../../../utils/staffAdmin';

interface LeaveHolidayPanelProps {
  staffList: StaffMember[];
  settings: AdministrationSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const LeaveHolidayPanel: React.FC<LeaveHolidayPanelProps> = ({
  staffList,
  settings,
  onNotify,
}) => {
  const [tab, setTab] = useState<'leaves' | 'balances' | 'holidays'>('leaves');
  const [leaves, setLeaves] = useState<LeaveRequestRecord[]>([]);
  const [holidays, setHolidays] = useState<HolidayRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [year, setYear] = useState(new Date().getFullYear());

  const [leaveForm, setLeaveForm] = useState({
    staffId: '',
    leaveType: 'Paid Leave' as LeaveType,
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
    autoApprove: true,
  });
  const [savingLeave, setSavingLeave] = useState(false);

  const [holidayForm, setHolidayForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    name: '',
    type: 'Festival' as HolidayRecord['type'],
    isPaid: true,
    remarks: '',
  });
  const [savingHoliday, setSavingHoliday] = useState(false);

  const loadData = async () => {
    try {
      const [lv, hol] = await Promise.all([api.getAdminLeaves(), api.getAdminHolidays(year)]);
      setLeaves(lv);
      setHolidays(hol);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load leave & holiday data.', 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [year]);

  const visibleLeaves = useMemo(() => {
    if (statusFilter === 'ALL') return leaves;
    return leaves.filter((l) => l.status === statusFilter);
  }, [leaves, statusFilter]);

  const leaveBalances = useMemo(() => {
    return staffList.map((staff) => {
      const approved = leaves.filter(
        (l) => l.staffId === staff.id && l.status === 'Approved' && l.fromDate.startsWith(`${year}-`)
      );
      const paidUsed = approved
        .filter((l) => l.leaveType === 'Paid Leave')
        .reduce((s, l) => s + l.totalDays, 0);
      const casualUsed = approved
        .filter((l) => l.leaveType === 'Casual Leave')
        .reduce((s, l) => s + l.totalDays, 0);
      const sickUsed = approved
        .filter((l) => l.leaveType === 'Sick Leave')
        .reduce((s, l) => s + l.totalDays, 0);
      const unpaidUsed = approved
        .filter((l) => l.leaveType === 'Unpaid Leave')
        .reduce((s, l) => s + l.totalDays, 0);
      return {
        staff,
        paidUsed,
        paidBal: Math.max(0, settings.annualPaidLeaveQuota - paidUsed),
        casualUsed,
        casualBal: Math.max(0, settings.annualCasualLeaveQuota - casualUsed),
        sickUsed,
        sickBal: Math.max(0, settings.annualSickLeaveQuota - sickUsed),
        unpaidUsed,
      };
    });
  }, [staffList, leaves, year, settings]);

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveForm.staffId) {
      onNotify('Select an employee.', 'error');
      return;
    }
    setSavingLeave(true);
    try {
      await api.createAdminLeave(leaveForm);
      await loadData();
      setLeaveForm((p) => ({ ...p, reason: '' }));
      onNotify(
        leaveForm.autoApprove
          ? 'Leave recorded, approved, and synced into Daily & Monthly Attendance Registers.'
          : 'Leave request recorded as Pending.'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to record leave.', 'error');
    } finally {
      setSavingLeave(false);
    }
  };

  const handleDecision = async (id: string, decision: 'Approved' | 'Rejected') => {
    try {
      await api.decideAdminLeave(id, decision);
      await loadData();
      onNotify(
        decision === 'Approved'
          ? 'Leave approved and synced to Daily & Monthly Attendance.'
          : 'Leave request rejected.'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to process leave decision.', 'error');
    }
  };

  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHoliday(true);
    try {
      await api.saveAdminHoliday(holidayForm);
      await loadData();
      setHolidayForm((p) => ({ ...p, name: '', remarks: '' }));
      onNotify('Holiday saved to company calendar.');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save holiday.', 'error');
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    try {
      await api.deleteAdminHoliday(id);
      await loadData();
      onNotify('Holiday removed from calendar.');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to delete holiday.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('leaves')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'leaves' ? 'bg-[#0B2D5C] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Leave Requests & Approvals ({leaves.filter((l) => l.status === 'Pending').length} Pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('balances')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'balances' ? 'bg-[#0B2D5C] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Employee Leave Balances
          </button>
          <button
            type="button"
            onClick={() => setTab('holidays')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'holidays' ? 'bg-[#0B2D5C] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            Holiday Calendar ({holidays.length})
          </button>
        </div>
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white text-[#0B2D5C]"
        >
          {[year - 1, year, year + 1].map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>
      </div>

      {tab === 'leaves' && (
        <div className="space-y-4">
          {/* Quick Record Leave Form */}
          <form
            onSubmit={handleCreateLeave}
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
          >
            <div className="font-bold text-[#0B2D5C]">Record / Grant Staff Leave</div>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
              <select
                required
                value={leaveForm.staffId}
                onChange={(e) => setLeaveForm({ ...leaveForm, staffId: e.target.value })}
                className="px-2.5 py-2 border border-slate-300 rounded bg-white md:col-span-2"
              >
                <option value="">Select Employee</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.employeeCode} — {s.fullName}
                  </option>
                ))}
              </select>
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as LeaveType })}
                className="px-2.5 py-2 border border-slate-300 rounded bg-white"
              >
                {LEAVE_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={leaveForm.fromDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })}
                className="px-2.5 py-2 border border-slate-300 rounded"
              />
              <input
                type="date"
                required
                value={leaveForm.toDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })}
                className="px-2.5 py-2 border border-slate-300 rounded"
              />
              <button
                type="submit"
                disabled={savingLeave}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#07834B] text-white font-semibold rounded cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingLeave ? 'Saving...' : 'Save Leave'}</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                required
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                placeholder="Reason for leave *"
                className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded"
              />
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={leaveForm.autoApprove}
                  onChange={(e) => setLeaveForm({ ...leaveForm, autoApprove: e.target.checked })}
                />
                <span>Approve immediately & update Attendance Register</span>
              </label>
            </div>
          </form>

          {/* Leave Requests Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B2D5C]">Leave History & Requests</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            {visibleLeaves.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">No leave requests found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase">
                      <th className="py-2.5 px-3">Emp ID</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Dates</th>
                      <th className="py-2.5 px-3 text-right">Days</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleLeaves.map((lv) => (
                      <tr key={lv.id}>
                        <td className="py-2 px-3 font-mono font-semibold text-[#0B2D5C]">{lv.employeeCode}</td>
                        <td className="py-2 px-3 font-semibold">{lv.employeeName}</td>
                        <td className="py-2 px-3">{lv.leaveType}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          {lv.fromDate} → {lv.toDate}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                          {lv.totalDays}
                        </td>
                        <td className="py-2 px-3 text-slate-600">{lv.reason}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`text-[11px] font-semibold ${
                              lv.status === 'Approved'
                                ? 'text-[#07834B]'
                                : lv.status === 'Rejected'
                                ? 'text-red-600'
                                : 'text-amber-700'
                            }`}
                          >
                            {lv.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {lv.status === 'Pending' ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDecision(lv.id, 'Approved')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#07834B] text-white rounded cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDecision(lv.id, 'Rejected')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">{lv.decidedBy || '-'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'balances' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase">
                  <th className="py-2.5 px-3">Emp ID</th>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Weekly Off</th>
                  <th className="py-2.5 px-3 text-right">Paid Leave (Used / Bal)</th>
                  <th className="py-2.5 px-3 text-right">Casual (Used / Bal)</th>
                  <th className="py-2.5 px-3 text-right">Sick (Used / Bal)</th>
                  <th className="py-2.5 px-3 text-right">Unpaid Taken</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {leaveBalances.map((row) => (
                  <tr key={row.staff.id}>
                    <td className="py-2 px-3 font-mono font-semibold text-[#0B2D5C]">
                      {row.staff.employeeCode}
                    </td>
                    <td className="py-2 px-3 font-semibold">{row.staff.fullName}</td>
                    <td className="py-2 px-3">{row.staff.weeklyOff}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {row.paidUsed} / <strong className="text-[#07834B]">{row.paidBal}</strong>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {row.casualUsed} / <strong className="text-[#07834B]">{row.casualBal}</strong>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {row.sickUsed} / <strong className="text-[#07834B]">{row.sickBal}</strong>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700 font-semibold">
                      {row.unpaidUsed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'holidays' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveHoliday}
            className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5 text-xs items-end"
          >
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={holidayForm.date}
                onChange={(e) => setHolidayForm({ ...holidayForm, date: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-300 rounded"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Holiday Name *</label>
              <input
                type="text"
                required
                value={holidayForm.name}
                onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
                placeholder="e.g. Republic Day / Diwali"
                className="w-full px-2.5 py-2 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={holidayForm.type}
                onChange={(e) => setHolidayForm({ ...holidayForm, type: e.target.value as any })}
                className="w-full px-2.5 py-2 border border-slate-300 rounded bg-white"
              >
                <option value="National">National</option>
                <option value="Festival">Festival</option>
                <option value="Company">Company</option>
              </select>
            </div>
            <label className="flex items-center gap-2 py-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={holidayForm.isPaid}
                onChange={(e) => setHolidayForm({ ...holidayForm, isPaid: e.target.checked })}
              />
              <span>Paid Holiday</span>
            </label>
            <button
              type="submit"
              disabled={savingHoliday}
              className="px-3.5 py-2 bg-[#07834B] text-white font-semibold rounded cursor-pointer"
            >
              {savingHoliday ? 'Saving...' : 'Add Holiday'}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {holidays.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <CalendarDays className="w-6 h-6 mx-auto text-slate-300 mb-1" />
                No holidays configured for {year}.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Holiday Name</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Paid</th>
                    <th className="py-2.5 px-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {holidays.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 px-3 font-mono font-semibold text-[#0B2D5C]">{h.date}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{h.name}</td>
                      <td className="py-2 px-3">{h.type}</td>
                      <td className="py-2 px-3">{h.isPaid ? 'Paid' : 'Unpaid'}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(h.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
