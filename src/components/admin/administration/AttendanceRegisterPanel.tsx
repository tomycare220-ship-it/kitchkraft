import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Save,
  CheckCircle2,
  RefreshCw,
  X,
  Clock,
  History,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  Edit3,
} from 'lucide-react';
import {
  AdministrationSettings,
  AttendanceStatus,
  DailyAttendanceRecord,
  MonthlyAttendanceSummaryRow,
  StaffMember,
  StaffWorkLocation,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  ATTENDANCE_STATUSES,
  STAFF_WORK_LOCATIONS,
  getAttendanceShortCode,
} from '../../../utils/staffAdmin';
import {
  calculateElapsedMinutes,
  convertOtHoursToDays,
  getNormalizedDefaultShiftPolicy,
  resolveShiftPolicyForStaff,
  round2,
} from '../../../utils/otOdPayroll';

interface AttendanceRegisterPanelProps {
  mode: 'daily' | 'monthly';
  staffList: StaffMember[];
  settings?: AdministrationSettings;
  canApproveOtOd?: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface DraftRow {
  staffId: string;
  status: AttendanceStatus;
  checkInTime: string;
  checkOutTime: string;
  workLocation: StaffWorkLocation;
  remarks: string;
  otConsentConfirmed: boolean;
  existingRecord?: DailyAttendanceRecord;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function statusCellStyle(status: AttendanceStatus | ''): string {
  switch (status) {
    case 'Present':
    case 'Work From Site':
    case 'Work From Office':
    case 'Work From Manufacturing Unit':
    case 'Work From Market':
      return 'bg-emerald-50 text-[#07834B] font-semibold';
    case 'Absent':
      return 'bg-red-50 text-red-700 font-semibold';
    case 'Half Day':
      return 'bg-amber-50 text-amber-800 font-semibold';
    case 'Paid Leave':
      return 'bg-blue-50 text-[#0B2D5C] font-semibold';
    case 'Unpaid Leave':
      return 'bg-orange-50 text-orange-800 font-semibold';
    case 'Weekly Off':
    case 'Holiday':
      return 'bg-slate-100 text-slate-600';
    default:
      return 'text-slate-300';
  }
}

export const AttendanceRegisterPanel: React.FC<AttendanceRegisterPanelProps> = ({
  mode,
  staffList,
  settings,
  canApproveOtOd = true,
  onNotify,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [dailyViewMode, setDailyViewMode] = useState<'entry' | 'register'>('entry');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dailyDrafts, setDailyDrafts] = useState<Record<string, DraftRow>>({});
  const [savedDailyRecords, setSavedDailyRecords] = useState<DailyAttendanceRecord[]>([]);
  const [loadingDaily, setLoadingDaily] = useState(false);
  const [savingDaily, setSavingDaily] = useState(false);

  // Edit Time & Audit Modal state (preserves original Register In/Out immutably)
  const [editTarget, setEditTarget] = useState<DailyAttendanceRecord | null>(null);
  const [editForm, setEditForm] = useState({
    editedInTime: '',
    editedOutTime: '',
    status: 'Present' as AttendanceStatus,
    editReason: '',
    remarks: '',
    otConsentConfirmed: false,
  });
  const [savingEditTime, setSavingEditTime] = useState(false);

  // OT / OD quick approval loading state
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Monthly Attendance state
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [monthlyRows, setMonthlyRows] = useState<MonthlyAttendanceSummaryRow[]>([]);
  const [loadingMonthly, setLoadingMonthly] = useState(false);
  const [drilldownRow, setDrilldownRow] = useState<MonthlyAttendanceSummaryRow | null>(null);
  const [correctingDay, setCorrectingDay] = useState<{
    existingId?: string;
    date: string;
    status: AttendanceStatus;
    registerInTime?: string;
    registerOutTime?: string;
    checkInTime: string;
    checkOutTime: string;
    workLocation: StaffWorkLocation;
    editReason: string;
    remarks: string;
  } | null>(null);
  const [savingCorrection, setSavingCorrection] = useState(false);

  const defaultPolicy = useMemo(() => getNormalizedDefaultShiftPolicy(settings), [settings]);

  const activeStaff = useMemo(
    () => staffList.filter((s) => s.status === 'Active' || s.status === 'On Leave'),
    [staffList]
  );

  const departments = useMemo(
    () => Array.from(new Set(staffList.map((s) => s.department).filter(Boolean))),
    [staffList]
  );

  const loadDailyData = async () => {
    setLoadingDaily(true);
    try {
      const records = await api.getDailyAttendance({ date: selectedDate });
      setSavedDailyRecords(records);
      const byStaff = new Map<string, DailyAttendanceRecord>();
      records.forEach((r) => byStaff.set(r.staffId, r));

      const nextDrafts: Record<string, DraftRow> = {};
      for (const s of activeStaff) {
        const existing = byStaff.get(s.id);
        const pol = resolveShiftPolicyForStaff(s, settings);
        nextDrafts[s.id] = {
          staffId: s.id,
          status: existing?.status || 'Present',
          checkInTime: existing?.editedInTime || existing?.checkInTime || pol.shiftStartTime || '09:00',
          checkOutTime: existing?.editedOutTime || existing?.checkOutTime || pol.shiftEndTime || '18:00',
          workLocation: existing?.workLocation || s.workLocation,
          remarks: existing?.remarks || '',
          otConsentConfirmed: Boolean(existing?.otConsentConfirmed),
          existingRecord: existing,
        };
      }
      setDailyDrafts(nextDrafts);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load daily attendance.', 'error');
    } finally {
      setLoadingDaily(false);
    }
  };

  const loadMonthlyData = async () => {
    setLoadingMonthly(true);
    try {
      const rows = await api.getMonthlyAttendance(year, month, {
        department: deptFilter !== 'ALL' ? deptFilter : undefined,
      });
      setMonthlyRows(rows);
      if (drilldownRow) {
        const refreshed = rows.find((r) => r.staffId === drilldownRow.staffId) || null;
        setDrilldownRow(refreshed);
      }
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load monthly attendance register.', 'error');
    } finally {
      setLoadingMonthly(false);
    }
  };

  useEffect(() => {
    if (mode === 'daily') {
      loadDailyData();
    } else {
      loadMonthlyData();
    }
  }, [mode, selectedDate, year, month, deptFilter, staffList.length]);

  const visibleDailyStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStaff.filter((s) => {
      if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q)
      );
    });
  }, [activeStaff, deptFilter, searchQuery]);

  const visibleSavedRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedDailyRecords.filter((rec) => {
      if (deptFilter !== 'ALL' && rec.department !== deptFilter) return false;
      if (!q) return true;
      return (
        rec.employeeName.toLowerCase().includes(q) ||
        rec.employeeCode.toLowerCase().includes(q) ||
        rec.department.toLowerCase().includes(q)
      );
    });
  }, [savedDailyRecords, deptFilter, searchQuery]);

  const dailySummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let totalOtHrs = 0;
    let totalOdUnits = 0;
    let pendingApprovals = 0;
    for (const s of visibleDailyStaff) {
      const d = dailyDrafts[s.id];
      if (!d) continue;
      if (
        d.status === 'Present' ||
        d.status === 'Work From Site' ||
        d.status === 'Work From Office' ||
        d.status === 'Work From Manufacturing Unit' ||
        d.status === 'Work From Market'
      ) {
        present += 1;
      } else if (d.status === 'Absent') {
        absent += 1;
      }
      if (d.existingRecord) {
        totalOtHrs += Number(d.existingRecord.calculatedOtHours || 0);
        totalOdUnits += Number(d.existingRecord.odCredit || 0);
        if (d.existingRecord.otApprovalStatus === 'Pending' || d.existingRecord.odStatus === 'Pending') {
          pendingApprovals += 1;
        }
      }
    }
    return {
      present,
      absent,
      totalOtHrs: round2(totalOtHrs),
      totalOdUnits: round2(totalOdUnits),
      pendingApprovals,
    };
  }, [visibleDailyStaff, dailyDrafts]);

  const handleSaveDailyBatch = async () => {
    if (visibleDailyStaff.length === 0) return;
    setSavingDaily(true);
    try {
      const entries = visibleDailyStaff.map((s) => {
        const d = dailyDrafts[s.id];
        const noTime =
          d?.status === 'Absent' ||
          d?.status === 'Paid Leave' ||
          d?.status === 'Unpaid Leave' ||
          d?.status === 'Weekly Off' ||
          d?.status === 'Holiday';
        return {
          staffId: s.id,
          date: selectedDate,
          status: d?.status || 'Present',
          checkInTime: noTime ? undefined : d?.checkInTime || undefined,
          checkOutTime: noTime ? undefined : d?.checkOutTime || undefined,
          workLocation: d?.workLocation || s.workLocation,
          remarks: d?.remarks || '',
          otConsentConfirmed: Boolean(d?.otConsentConfirmed),
        };
      });
      await api.saveDailyAttendanceBatch(entries);
      await loadDailyData();
      onNotify(`Saved attendance for ${entries.length} employee(s) on ${selectedDate} with automatic OT & OD calculation.`);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save attendance.', 'error');
    } finally {
      setSavingDaily(false);
    }
  };

  const openEditTimeModal = (rec: DailyAttendanceRecord) => {
    setEditTarget(rec);
    setEditForm({
      editedInTime: rec.editedInTime || rec.checkInTime || rec.registerInTime || '09:00',
      editedOutTime: rec.editedOutTime || rec.checkOutTime || rec.registerOutTime || '18:00',
      status: rec.status,
      editReason: '',
      remarks: rec.remarks || '',
      otConsentConfirmed: Boolean(rec.otConsentConfirmed),
    });
  };

  const handleSaveEditTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editForm.editReason.trim()) {
      onNotify('Edit Reason is mandatory to preserve audit compliance.', 'error');
      return;
    }
    setSavingEditTime(true);
    try {
      await api.editAttendanceTime(editTarget.id, {
        editedInTime: editForm.editedInTime,
        editedOutTime: editForm.editedOutTime,
        status: editForm.status,
        editReason: editForm.editReason.trim(),
        remarks: editForm.remarks.trim(),
        otConsentConfirmed: editForm.otConsentConfirmed,
      });
      setEditTarget(null);
      if (mode === 'daily') await loadDailyData();
      else await loadMonthlyData();
      onNotify(
        `Updated edited time for ${editTarget.employeeCode} (${editTarget.date}). Original Register Time preserved and OT/OD recalculated.`
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to edit attendance time.', 'error');
    } finally {
      setSavingEditTime(false);
    }
  };

  const handleQuickReview = async (
    rec: DailyAttendanceRecord,
    target: 'ot' | 'od',
    decision: 'Approved' | 'Rejected'
  ) => {
    setReviewingId(`${rec.id}-${target}`);
    try {
      await api.reviewAttendanceOtOd(rec.id, {
        target,
        decision,
        otConsentConfirmed: target === 'ot' && decision === 'Approved' ? true : undefined,
      });
      if (mode === 'daily') await loadDailyData();
      else await loadMonthlyData();
      onNotify(
        `${target.toUpperCase()} ${decision} for ${rec.employeeCode} (${rec.date}). Pending Draft Payroll automatically synced.`
      );
    } catch (err: any) {
      onNotify(err?.message || `Failed to ${decision.toLowerCase()} ${target.toUpperCase()}.`, 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSaveDayCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drilldownRow || !correctingDay) return;
    setSavingCorrection(true);
    try {
      if (correctingDay.existingId && correctingDay.editReason.trim()) {
        await api.editAttendanceTime(correctingDay.existingId, {
          editedInTime: correctingDay.checkInTime || undefined,
          editedOutTime: correctingDay.checkOutTime || undefined,
          status: correctingDay.status,
          editReason: correctingDay.editReason.trim(),
          remarks: correctingDay.remarks,
        });
      } else {
        await api.saveDailyAttendanceBatch([
          {
            staffId: drilldownRow.staffId,
            date: correctingDay.date,
            status: correctingDay.status,
            checkInTime: correctingDay.checkInTime || undefined,
            checkOutTime: correctingDay.checkOutTime || undefined,
            workLocation: correctingDay.workLocation,
            remarks: correctingDay.remarks,
            editReason: correctingDay.editReason.trim() || undefined,
          },
        ]);
      }
      await loadMonthlyData();
      setCorrectingDay(null);
      onNotify(`Updated ${drilldownRow.employeeCode} attendance for ${correctingDay.date}.`);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update attendance entry.', 'error');
    } finally {
      setSavingCorrection(false);
    }
  };

  if (mode === 'daily') {
    return (
      <div className="space-y-4">
        {/* Daily Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Present / On Duty</div>
            <div className="text-2xl font-bold text-[#07834B] font-mono tabular-nums mt-0.5">{dailySummary.present}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Absent</div>
            <div className="text-2xl font-bold text-red-600 font-mono tabular-nums mt-0.5">{dailySummary.absent}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Calculated OT (Day)</div>
            <div className="text-2xl font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">{dailySummary.totalOtHrs}h</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Over Day (OD) Credits</div>
            <div className="text-2xl font-bold text-[#07834B] font-mono tabular-nums mt-0.5">{dailySummary.totalOdUnits}d</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Pending OT/OD Approvals</div>
            <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-0.5">{dailySummary.pendingApprovals}</div>
          </div>
        </div>

        {/* Daily Controls & Mode Toggle */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 border border-slate-300 rounded-md px-2.5 py-1.5 bg-white">
              <Calendar className="w-4 h-4 text-[#0B2D5C]" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="text-xs font-semibold text-slate-800 focus:outline-none font-mono"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter employee..."
              className="px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <div className="inline-flex border border-slate-300 rounded-md overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setDailyViewMode('entry')}
                className={`px-3 py-1.5 font-semibold cursor-pointer ${
                  dailyViewMode === 'entry' ? 'bg-[#0B2D5C] text-white' : 'bg-white text-slate-700'
                }`}
              >
                Daily Entry
              </button>
              <button
                type="button"
                onClick={() => setDailyViewMode('register')}
                className={`px-3 py-1.5 font-semibold cursor-pointer border-l border-slate-300 ${
                  dailyViewMode === 'register' ? 'bg-[#0B2D5C] text-white' : 'bg-white text-slate-700'
                }`}
              >
                Full OT/OD Register (23 Cols)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadDailyData}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDaily ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {dailyViewMode === 'entry' && (
              <button
                type="button"
                disabled={savingDaily || visibleDailyStaff.length === 0}
                onClick={handleSaveDailyBatch}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 rounded-md cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{savingDaily ? 'Saving Attendance...' : 'Save Daily Attendance'}</span>
              </button>
            )}
          </div>
        </div>

        {/* VIEW 1: Daily Batch Entry with OT/OD Live Preview & Edit-Time Trigger */}
        {dailyViewMode === 'entry' ? (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {visibleDailyStaff.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No active employees available for attendance marking. Add employees in Staff Register first.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">Emp ID</th>
                      <th className="py-2.5 px-3">Employee &amp; Shift</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Register / In</th>
                      <th className="py-2.5 px-3">Register / Out</th>
                      <th className="py-2.5 px-3 text-right">Net Hrs</th>
                      <th className="py-2.5 px-3 text-right">OT / OD</th>
                      <th className="py-2.5 px-3">Work Location</th>
                      <th className="py-2.5 px-3">Remarks</th>
                      <th className="py-2.5 px-3 text-right">Audit &amp; Approval</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {visibleDailyStaff.map((staff) => {
                      const pol = resolveShiftPolicyForStaff(staff, settings);
                      const row = dailyDrafts[staff.id] || {
                        staffId: staff.id,
                        status: 'Present' as AttendanceStatus,
                        checkInTime: pol.shiftStartTime,
                        checkOutTime: pol.shiftEndTime,
                        workLocation: staff.workLocation,
                        remarks: '',
                        otConsentConfirmed: false,
                      };
                      const noTimeNeeded =
                        row.status === 'Absent' ||
                        row.status === 'Paid Leave' ||
                        row.status === 'Unpaid Leave' ||
                        row.status === 'Weekly Off' ||
                        row.status === 'Holiday';
                      const elapsed = noTimeNeeded ? 0 : calculateElapsedMinutes(row.checkInTime, row.checkOutTime);
                      const appliedBreak = elapsed >= Math.max(300, pol.breakDurationMinutes + 60) ? pol.breakDurationMinutes : 0;
                      const netHours = round2(Math.max(0, (elapsed - appliedBreak) / 60));
                      const rec = row.existingRecord;

                      return (
                        <tr key={staff.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-semibold text-[#0B2D5C] whitespace-nowrap">
                            {staff.employeeCode}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{staff.fullName}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {staff.department} • {pol.shiftStartTime}–{pol.shiftEndTime} ({pol.breakDurationMinutes}m brk)
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={row.status}
                              onChange={(e) =>
                                setDailyDrafts((prev) => ({
                                  ...prev,
                                  [staff.id]: { ...row, status: e.target.value as AttendanceStatus },
                                }))
                              }
                              className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white font-medium"
                            >
                              {ATTENDANCE_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="time"
                              disabled={noTimeNeeded}
                              value={noTimeNeeded ? '' : row.checkInTime}
                              onChange={(e) =>
                                setDailyDrafts((prev) => ({
                                  ...prev,
                                  [staff.id]: { ...row, checkInTime: e.target.value },
                                }))
                              }
                              className="px-2 py-1 text-xs border border-slate-300 rounded font-mono disabled:bg-slate-100"
                            />
                            {rec?.editedInTime && rec.registerInTime && rec.registerInTime !== rec.editedInTime && (
                              <div className="text-[10px] font-mono text-amber-700 mt-0.5">
                                Reg: {rec.registerInTime}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="time"
                              disabled={noTimeNeeded}
                              value={noTimeNeeded ? '' : row.checkOutTime}
                              onChange={(e) =>
                                setDailyDrafts((prev) => ({
                                  ...prev,
                                  [staff.id]: { ...row, checkOutTime: e.target.value },
                                }))
                              }
                              className="px-2 py-1 text-xs border border-slate-300 rounded font-mono disabled:bg-slate-100"
                            />
                            {rec?.editedOutTime && rec.registerOutTime && rec.registerOutTime !== rec.editedOutTime && (
                              <div className="text-[10px] font-mono text-amber-700 mt-0.5">
                                Reg: {rec.registerOutTime}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                            {netHours.toFixed(2)}h
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {rec?.odEligible && (rec.odCredit || 0) > 0 ? (
                              <div className="text-[#07834B] font-bold">
                                OD: {rec.odCredit}d
                                <div className="text-[10px] font-sans font-semibold text-slate-600">
                                  {rec.odDayType} ({rec.odStatus})
                                </div>
                              </div>
                            ) : rec && (rec.calculatedOtHours || 0) > 0 ? (
                              <div className="text-[#0B2D5C] font-bold">
                                OT: {rec.calculatedOtHours}h
                                <div className="text-[10px] font-sans font-semibold text-slate-600">
                                  {rec.otApprovalStatus === 'Approved'
                                    ? `Appr ${rec.approvedOtHours}h`
                                    : rec.otApprovalStatus}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={row.workLocation}
                              onChange={(e) =>
                                setDailyDrafts((prev) => ({
                                  ...prev,
                                  [staff.id]: { ...row, workLocation: e.target.value as StaffWorkLocation },
                                }))
                              }
                              className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white max-w-[155px]"
                            >
                              {STAFF_WORK_LOCATIONS.map((loc) => (
                                <option key={loc} value={loc}>
                                  {loc}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={row.remarks}
                              onChange={(e) =>
                                setDailyDrafts((prev) => ({
                                  ...prev,
                                  [staff.id]: { ...row, remarks: e.target.value },
                                }))
                              }
                              placeholder="Optional remarks"
                              className="px-2 py-1 text-xs border border-slate-300 rounded w-32"
                            />
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {rec ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditTimeModal(rec)}
                                  title="Edit Time with Immutable Register Preservation & Audit Log"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-slate-300 rounded text-[#0B2D5C] hover:bg-slate-100 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit Time</span>
                                </button>
                                {canApproveOtOd && rec.otApprovalStatus === 'Pending' && (rec.calculatedOtHours || 0) > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={reviewingId === `${rec.id}-ot`}
                                      onClick={() => handleQuickReview(rec, 'ot', 'Approved')}
                                      title="Approve OT Hours"
                                      className="p-1.5 bg-[#07834B] text-white rounded hover:bg-[#066c3e] cursor-pointer"
                                    >
                                      <ThumbsUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={reviewingId === `${rec.id}-ot`}
                                      onClick={() => handleQuickReview(rec, 'ot', 'Rejected')}
                                      title="Reject OT Hours"
                                      className="p-1.5 bg-red-600 text-white rounded hover:bg-red-700 cursor-pointer"
                                    >
                                      <ThumbsDown className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                {canApproveOtOd && rec.odStatus === 'Pending' && rec.odEligible && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={reviewingId === `${rec.id}-od`}
                                      onClick={() => handleQuickReview(rec, 'od', 'Approved')}
                                      title="Approve Over Day (OD)"
                                      className="p-1.5 bg-[#07834B] text-white rounded hover:bg-[#066c3e] cursor-pointer"
                                    >
                                      <ThumbsUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={reviewingId === `${rec.id}-od`}
                                      onClick={() => handleQuickReview(rec, 'od', 'Rejected')}
                                      title="Reject Over Day (OD)"
                                      className="p-1.5 bg-red-600 text-white rounded hover:bg-red-700 cursor-pointer"
                                    >
                                      <ThumbsDown className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                {(rec.complianceFlags?.length || 0) > 0 && (
                                  <span
                                    title={rec.complianceFlags!.map((f) => f.message).join(' | ')}
                                    className="text-amber-600 p-1"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Unsaved</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* VIEW 2: Full 23-Column Attendance + OT + OD Audit Register */
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {visibleSavedRecords.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No saved attendance records for {selectedDate} yet. Switch to &ldquo;Daily Entry&rdquo; and save attendance first.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#0B2D5C] text-white uppercase tracking-wider whitespace-nowrap">
                      <th className="py-2.5 px-2.5 sticky left-0 bg-[#0B2D5C] z-10">Emp ID</th>
                      <th className="py-2.5 px-2.5">Employee Name</th>
                      <th className="py-2.5 px-2.5">Department</th>
                      <th className="py-2.5 px-2.5">Date</th>
                      <th className="py-2.5 px-2.5">Register In</th>
                      <th className="py-2.5 px-2.5">Register Out</th>
                      <th className="py-2.5 px-2.5">Edited In</th>
                      <th className="py-2.5 px-2.5">Edited Out</th>
                      <th className="py-2.5 px-2.5">Scheduled Shift</th>
                      <th className="py-2.5 px-2.5 text-right">Actual Hrs</th>
                      <th className="py-2.5 px-2.5 text-right">Break</th>
                      <th className="py-2.5 px-2.5 text-right">Normal Hrs</th>
                      <th className="py-2.5 px-2.5 text-right">Extra Hrs</th>
                      <th className="py-2.5 px-2.5 text-right">Approved OT</th>
                      <th className="py-2.5 px-2.5 text-right">OT Day Eq.</th>
                      <th className="py-2.5 px-2.5 text-right">Rem. OT Bal.</th>
                      <th className="py-2.5 px-2.5">OD Status</th>
                      <th className="py-2.5 px-2.5 text-right">OD Credit</th>
                      <th className="py-2.5 px-2.5">Attendance Status</th>
                      <th className="py-2.5 px-2.5">Approval Status</th>
                      <th className="py-2.5 px-2.5">Remarks</th>
                      <th className="py-2.5 px-2.5">Edited By</th>
                      <th className="py-2.5 px-2.5">Approved By</th>
                      <th className="py-2.5 px-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 whitespace-nowrap">
                    {visibleSavedRecords.map((rec) => {
                      const conv = convertOtHoursToDays(
                        rec.approvedOtHours || 0,
                        defaultPolicy.otConversionHours
                      );
                      const approvalLabel = rec.odEligible
                        ? `OD: ${rec.odStatus || 'None'}`
                        : (rec.calculatedOtHours || 0) > 0
                        ? `OT: ${rec.otApprovalStatus || 'None'}`
                        : 'Normal';
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50">
                          <td className="py-2 px-2.5 font-mono font-semibold text-[#0B2D5C] sticky left-0 bg-white">
                            {rec.employeeCode}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-900">{rec.employeeName}</td>
                          <td className="py-2 px-2.5 text-slate-600">{rec.department}</td>
                          <td className="py-2 px-2.5 font-mono">{rec.date}</td>
                          <td className="py-2 px-2.5 font-mono text-slate-700">{rec.registerInTime || rec.checkInTime || '—'}</td>
                          <td className="py-2 px-2.5 font-mono text-slate-700">{rec.registerOutTime || rec.checkOutTime || '—'}</td>
                          <td className="py-2 px-2.5 font-mono text-amber-800 font-semibold">{rec.editedInTime || '—'}</td>
                          <td className="py-2 px-2.5 font-mono text-amber-800 font-semibold">{rec.editedOutTime || '—'}</td>
                          <td className="py-2 px-2.5 font-mono text-slate-600">{rec.scheduledShiftLabel || '09:00–18:00'}</td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold">
                            {Number(rec.actualWorkingHours ?? rec.totalWorkingHours ?? 0).toFixed(2)}h
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600">
                            {rec.breakDurationMinutes ?? 0}m
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                            {Number(rec.normalWorkingHours || 8).toFixed(2)}h
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#0B2D5C]">
                            {Number(rec.extraWorkingHours || 0).toFixed(2)}h
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#07834B]">
                            {Number(rec.approvedOtHours || 0).toFixed(2)}h
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums">{conv.otDayEquivalent}</td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums">{conv.remainingOtHours.toFixed(2)}h</td>
                          <td className="py-2 px-2.5">{rec.odEligible ? `${rec.odDayType} (${rec.odStatus})` : '—'}</td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#07834B]">
                            {Number(rec.odCredit || 0).toFixed(2)}
                          </td>
                          <td className="py-2 px-2.5 font-semibold">{rec.status}</td>
                          <td className="py-2 px-2.5 font-semibold">{approvalLabel}</td>
                          <td className="py-2 px-2.5 max-w-[180px] truncate text-slate-600" title={rec.remarks || ''}>
                            {rec.remarks || '—'}
                          </td>
                          <td className="py-2 px-2.5 text-slate-600">{rec.editedBy || '—'}</td>
                          <td className="py-2 px-2.5 text-slate-600">{rec.otApprovedBy || rec.odApprovedBy || '—'}</td>
                          <td className="py-2 px-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => openEditTimeModal(rec)}
                              className="px-2 py-1 border border-slate-300 rounded text-[#0B2D5C] font-semibold hover:bg-slate-100 cursor-pointer"
                            >
                              Edit / Audit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Non-Destructive Edit Time & Audit History Modal */}
        {editTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
              <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-300" />
                    Edit Attendance Time — {editTarget.employeeCode} ({editTarget.date})
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Original Register Time is permanently preserved. All edits require a reason and are logged in audit history.
                  </p>
                </div>
                <button type="button" onClick={() => setEditTarget(null)} className="p-1 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditTime} className="p-5 space-y-4 text-xs">
                {/* Immutable Register Time Banner */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Original Register In (Immutable)</div>
                    <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                      {editTarget.registerInTime || editTarget.checkInTime || 'Not Punched'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Original Register Out (Immutable)</div>
                    <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                      {editTarget.registerOutTime || editTarget.checkOutTime || 'Not Punched'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Scheduled Shift</div>
                    <div className="text-sm font-mono font-bold text-[#0B2D5C] mt-0.5">
                      {editTarget.scheduledShiftLabel || '09:00–18:00'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Edited In Time *</label>
                    <input
                      type="time"
                      required
                      value={editForm.editedInTime}
                      onChange={(e) => setEditForm({ ...editForm, editedInTime: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Edited Out Time *</label>
                    <input
                      type="time"
                      required
                      value={editForm.editedOutTime}
                      onChange={(e) => setEditForm({ ...editForm, editedOutTime: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Attendance Status</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value as AttendanceStatus })}
                      className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                    >
                      {ATTENDANCE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mandatory Edit Reason (Audit Trail) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.editReason}
                    onChange={(e) => setEditForm({ ...editForm, editReason: e.target.value })}
                    placeholder="e.g., Verified dispatch loading overtime with factory supervisor"
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
                    <input
                      type="text"
                      value={editForm.remarks}
                      onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <label className="flex items-center gap-2 font-semibold text-slate-700 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.otConsentConfirmed}
                      onChange={(e) => setEditForm({ ...editForm, otConsentConfirmed: e.target.checked })}
                    />
                    <span>Employee OT Consent Confirmed</span>
                  </label>
                </div>

                {/* Edit Audit History */}
                {(editTarget.editHistory?.length || 0) > 0 && (
                  <div className="border-t border-slate-200 pt-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-[#0B2D5C] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      <span>Time Edit Audit History ({editTarget.editHistory!.length})</span>
                    </div>
                    <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded">
                      {editTarget.editHistory!.map((h, i) => (
                        <div key={i} className="p-2.5 text-[11px]">
                          <div className="font-semibold text-slate-900">
                            {h.previousInTime || '--'}–{h.previousOutTime || '--'} →{' '}
                            <span className="font-mono text-[#0B2D5C]">
                              {h.newInTime || '--'}–{h.newOutTime || '--'}
                            </span>{' '}
                            (Actual: {h.recalculatedActualHours}h | Calc OT: {h.recalculatedOtHours}h | OD: {h.recalculatedOdCredit})
                          </div>
                          <div className="text-slate-600 mt-0.5">Reason: {h.reason}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            By {h.editedBy} on {new Date(h.editedAt).toLocaleString('en-IN')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditTarget(null)}
                    className="px-4 py-2 font-semibold bg-slate-100 rounded cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEditTime}
                    className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#07834B] text-white rounded cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingEditTime ? 'Saving & Recalculating...' : 'Save Edited Time'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Monthly Attendance Calendar Mode with OT Hours, OT Day Equivalent, and OD Days
  const daysInSelectedMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dayNumbers = Array.from({ length: daysInSelectedMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white text-[#0B2D5C]"
          >
            {MONTHS.map((mName, idx) => (
              <option key={mName} value={idx + 1}>
                {mName}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white text-[#0B2D5C]"
          >
            {[year - 1, year, year + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span>P=Present</span>
          <span>A=Absent</span>
          <span>HD=Half Day</span>
          <span>PL=Paid Leave</span>
          <span>WO=Weekly Off</span>
          <span>H=Holiday</span>
          <span className="font-semibold text-[#0B2D5C]">OT=Approved OT Hrs</span>
          <span className="font-semibold text-[#07834B]">OD=Approved Over Days</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loadingMonthly ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading monthly register...</div>
        ) : monthlyRows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No employee records found for {MONTHS[month - 1]} {year}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#0B2D5C] text-white">
                  <th className="py-2.5 px-2.5 sticky left-0 bg-[#0B2D5C] z-10 whitespace-nowrap">Emp ID</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap min-w-[140px]">Employee Name</th>
                  {dayNumbers.map((d) => (
                    <th key={d} className="py-2 px-1.5 text-center font-mono min-w-[28px]">
                      {d}
                    </th>
                  ))}
                  <th className="py-2.5 px-2 text-right font-mono">P</th>
                  <th className="py-2.5 px-2 text-right font-mono">A</th>
                  <th className="py-2.5 px-2 text-right font-mono">HD</th>
                  <th className="py-2.5 px-2 text-right font-mono">PL</th>
                  <th className="py-2.5 px-2 text-right font-mono">WO</th>
                  <th className="py-2.5 px-2 text-right font-mono">H</th>
                  <th className="py-2.5 px-2 text-right font-mono">OT(h)</th>
                  <th className="py-2.5 px-2 text-right font-mono">OT Eq.</th>
                  <th className="py-2.5 px-2 text-right font-mono">OD(d)</th>
                  <th className="py-2.5 px-2 text-right font-mono bg-[#07834B]">Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {monthlyRows.map((row) => (
                  <tr
                    key={row.staffId}
                    onClick={() => setDrilldownRow(row)}
                    className="hover:bg-slate-50 cursor-pointer"
                    title="Click to inspect daily entries, edit times, or approve OT/OD"
                  >
                    <td className="py-2 px-2.5 font-mono font-semibold text-[#0B2D5C] sticky left-0 bg-white whitespace-nowrap">
                      {row.employeeCode}
                    </td>
                    <td className="py-2 px-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      {row.employeeName}
                    </td>
                    {dayNumbers.map((d) => {
                      const st = row.dayStatusMap[d] || '';
                      const rec = row.dayRecordMap[d];
                      const marker = rec?.odEligible && (rec.odCredit || 0) > 0
                        ? 'OD'
                        : getAttendanceShortCode(st);
                      return (
                        <td
                          key={d}
                          className={`py-1.5 px-1 text-center font-mono border-l border-slate-100 ${
                            marker === 'OD' ? 'bg-emerald-100 text-[#07834B] font-bold' : statusCellStyle(st)
                          }`}
                        >
                          {marker}
                        </td>
                      );
                    })}
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-[#07834B]">
                      {row.presentDays}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-red-600">
                      {row.absentDays}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{row.halfDays}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{row.paidLeaves}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{row.weeklyOffs}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{row.holidays}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-[#0B2D5C]">
                      {Number(row.approvedOtHours ?? row.overtimeHours ?? 0).toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                      {row.otDayEquivalent || 0}d
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-[#07834B]">
                      {Number(row.approvedOdDays || 0).toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-[#0B2D5C] bg-emerald-50">
                      {row.totalPayableDays}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Employee Monthly Drilldown & Audited Correction Modal */}
      {drilldownRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <div>
                <h3 className="text-sm font-bold">
                  {drilldownRow.employeeCode} — {drilldownRow.employeeName} ({MONTHS[month - 1]} {year})
                </h3>
                <p className="text-xs text-slate-300 font-mono">
                  Payable: {drilldownRow.totalPayableDays}/{drilldownRow.daysInMonth} • Hours: {drilldownRow.totalHoursWorked}h •
                  Approved OT: {drilldownRow.approvedOtHours ?? drilldownRow.overtimeHours}h ({drilldownRow.otDayEquivalent || 0}d Eq, {drilldownRow.remainingOtHours || 0}h rem) •
                  Approved OD: {drilldownRow.approvedOdDays || 0}d
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrilldownRow(null);
                  setCorrectingDay(null);
                }}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {correctingDay && (
                <form
                  onSubmit={handleSaveDayCorrection}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-[#0B2D5C]">
                      Edit / Correct Attendance for {correctingDay.date}
                    </div>
                    {correctingDay.registerInTime && (
                      <div className="text-[11px] font-mono text-slate-600">
                        Original Register: {correctingDay.registerInTime}–{correctingDay.registerOutTime || '--'}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <select
                      value={correctingDay.status}
                      onChange={(e) =>
                        setCorrectingDay({ ...correctingDay, status: e.target.value as AttendanceStatus })
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    >
                      {ATTENDANCE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      value={correctingDay.checkInTime}
                      onChange={(e) => setCorrectingDay({ ...correctingDay, checkInTime: e.target.value })}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono"
                    />
                    <input
                      type="time"
                      value={correctingDay.checkOutTime}
                      onChange={(e) => setCorrectingDay({ ...correctingDay, checkOutTime: e.target.value })}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono"
                    />
                    <input
                      type="text"
                      required={Boolean(correctingDay.existingId)}
                      value={correctingDay.editReason}
                      onChange={(e) => setCorrectingDay({ ...correctingDay, editReason: e.target.value })}
                      placeholder="Mandatory edit reason *"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={correctingDay.remarks}
                      onChange={(e) => setCorrectingDay({ ...correctingDay, remarks: e.target.value })}
                      placeholder="Remarks"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrectingDay(null)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingCorrection}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#07834B] rounded cursor-pointer"
                    >
                      {savingCorrection ? 'Saving...' : 'Save Audited Correction'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {dayNumbers.map((day) => {
                  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const st = drilldownRow.dayStatusMap[day] || '';
                  const rec = drilldownRow.dayRecordMap[day];
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setCorrectingDay({
                          existingId: rec?.id,
                          date: iso,
                          status: (rec?.status || st || 'Present') as AttendanceStatus,
                          registerInTime: rec?.registerInTime,
                          registerOutTime: rec?.registerOutTime,
                          checkInTime: rec?.editedInTime || rec?.checkInTime || '09:00',
                          checkOutTime: rec?.editedOutTime || rec?.checkOutTime || '18:00',
                          workLocation: rec?.workLocation || drilldownRow.workLocation,
                          editReason: '',
                          remarks: rec?.remarks || '',
                        })
                      }
                      className={`p-2 rounded border border-slate-200 text-left hover:border-[#0B2D5C] cursor-pointer ${statusCellStyle(st)}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span>Day {day}</span>
                        <span>{rec?.odEligible ? 'OD' : getAttendanceShortCode(st)}</span>
                      </div>
                      <div className="text-[10px] truncate mt-0.5">{st || 'Unmarked'}</div>
                      {rec?.checkInTime && (
                        <div className="text-[9px] font-mono text-slate-600">
                          {rec.checkInTime}–{rec.checkOutTime || '--'}
                        </div>
                      )}
                      {rec && (rec.calculatedOtHours || 0) > 0 && (
                        <div className="text-[9px] font-mono font-bold text-[#0B2D5C]">
                          OT: {rec.calculatedOtHours}h ({rec.otApprovalStatus})
                        </div>
                      )}
                      {rec?.odEligible && (
                        <div className="text-[9px] font-mono font-bold text-[#07834B]">
                          OD: {rec.odCredit}d ({rec.odStatus})
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
