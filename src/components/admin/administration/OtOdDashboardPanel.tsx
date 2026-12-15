import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Timer,
  X,
} from 'lucide-react';
import { DailyAttendanceRecord, StaffMember, WebsiteSettings } from '../../../types';
import { api } from '../../../utils/api';
import {
  ATTENDANCE_STATUSES,
  STAFF_DEPARTMENTS,
  downloadCsvFile,
  formatInrAmount,
  formatSalaryMonthLabel,
  generateAdminReportPdf,
} from '../../../utils/staffAdmin';

interface OtOdDashboardPanelProps {
  mode: 'ot' | 'od';
  staffList: StaffMember[];
  companySettings: WebsiteSettings;
  canApprove: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface DashboardResponse {
  kind: 'ot' | 'od';
  month: string;
  kpis: {
    month: string;
    todayOtHours: number;
    todayOdDays: number;
    totalCalculatedOtHours: number;
    totalApprovedOtHours: number;
    totalPendingOtHours: number;
    rejectedOtCount: number;
    totalOtDayEquivalent: number;
    totalOtPayable: number;
    totalApprovedOdDays: number;
    totalPendingOdDays: number;
    weeklyOffOdDays: number;
    holidayOdDays: number;
    totalOdPayable: number;
    pendingApprovalsCount: number;
    complianceAlertsCount: number;
    paidCount: number;
    pendingPaymentCount: number;
  };
  records: Array<DailyAttendanceRecord & { paymentStatus?: string; policyName?: string }>;
  employeeSummaries: Array<{
    staffId: string;
    employeeCode: string;
    employeeName: string;
    department: string;
    designation: string;
    policyName: string;
    calculatedOtHours: number;
    approvedOtHours: number;
    pendingOtHours: number;
    weeklyThresholdOtHours: number;
    otConversionHours: number;
    otDayEquivalent: number;
    remainingOtHours: number;
    otPayableAmount: number;
    approvedOdDays: number;
    pendingOdDays: number;
    weeklyOffOdDays: number;
    holidayOdDays: number;
    odPayableAmount: number;
    paymentStatus: string;
    payrollStatus: string;
    complianceFlags: Array<{ code: string; severity: 'warning' | 'error'; message: string; legalReference?: string }>;
  }>;
  departmentSummaries: Array<{
    department: string;
    employeesCount: number;
    approvedOtHours: number;
    pendingOtHours: number;
    otDayEquivalent: number;
    otPayableAmount: number;
    approvedOdDays: number;
    pendingOdDays: number;
    odPayableAmount: number;
  }>;
  holidaySummaries: Array<{
    date: string;
    label: string;
    dayType: string;
    totalOdDays: number;
    approvedOdDays: number;
    pendingOdDays: number;
  }>;
}

export const OtOdDashboardPanel: React.FC<OtOdDashboardPanelProps> = ({
  mode,
  staffList,
  companySettings,
  canApprove,
  onNotify,
}) => {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(defaultMonth);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState('ALL');
  const [approvalStatusFilter, setApprovalStatusFilter] = useState('ALL');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');
  const [activeSubTab, setActiveSubTab] = useState<'records' | 'employees' | 'departments' | 'holidays'>('records');

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Reject / partial approve modal
  const [reviewModal, setReviewModal] = useState<{
    record: DailyAttendanceRecord;
    decision: 'Approved' | 'Rejected';
    approvedOtHours: number;
    odCredit: number;
    remarks: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminOtOdDashboard(mode, {
        month,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        staffId: staffFilter !== 'ALL' ? staffFilter : undefined,
        department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
        attendanceStatus: attendanceStatusFilter !== 'ALL' ? attendanceStatusFilter : undefined,
        approvalStatus: approvalStatusFilter !== 'ALL' ? approvalStatusFilter : undefined,
        paymentStatus: paymentStatusFilter !== 'ALL' ? paymentStatusFilter : undefined,
      });
      setData(res);
    } catch (err: any) {
      onNotify(err?.message || `Failed to load ${mode.toUpperCase()} dashboard.`, 'error');
    } finally {
      setLoading(false);
    }
  }, [
    mode,
    month,
    fromDate,
    toDate,
    staffFilter,
    departmentFilter,
    attendanceStatusFilter,
    approvalStatusFilter,
    paymentStatusFilter,
    onNotify,
  ]);

  useEffect(() => {
    setActiveSubTab('records');
  }, [mode]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleQuickApprove = async (rec: DailyAttendanceRecord) => {
    if (!canApprove) {
      onNotify('You do not have permission to approve OT/OD entries.', 'error');
      return;
    }
    setReviewingId(rec.id);
    try {
      await api.reviewAttendanceOtOd(rec.id, {
        target: mode,
        decision: 'Approved',
        approvedOtHours: mode === 'ot' ? Number(rec.calculatedOtHours || 0) : undefined,
        odCredit: mode === 'od' ? Number(rec.odCredit || 1) : undefined,
        remarks: `Approved via ${mode.toUpperCase()} Dashboard`,
      });
      onNotify(`${mode.toUpperCase()} approved for ${rec.employeeCode} (${rec.date}).`);
      await loadDashboard();
    } catch (err: any) {
      onNotify(err?.message || `Failed to approve ${mode.toUpperCase()}.`, 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSubmitReviewModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setReviewingId(reviewModal.record.id);
    try {
      await api.reviewAttendanceOtOd(reviewModal.record.id, {
        target: mode,
        decision: reviewModal.decision,
        approvedOtHours: mode === 'ot' ? reviewModal.approvedOtHours : undefined,
        odCredit: mode === 'od' ? reviewModal.odCredit : undefined,
        remarks: reviewModal.remarks.trim() || `${reviewModal.decision} by Admin`,
      });
      onNotify(
        `${mode.toUpperCase()} ${reviewModal.decision.toLowerCase()} for ${reviewModal.record.employeeCode} (${reviewModal.record.date}).`
      );
      setReviewModal(null);
      await loadDashboard();
    } catch (err: any) {
      onNotify(err?.message || `Failed to update ${mode.toUpperCase()} decision.`, 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const resetFilters = () => {
    setFromDate('');
    setToDate('');
    setStaffFilter('ALL');
    setDepartmentFilter('ALL');
    setAttendanceStatusFilter('ALL');
    setApprovalStatusFilter('ALL');
    setPaymentStatusFilter('ALL');
  };

  const complianceAlerts = useMemo(() => {
    if (!data) return [];
    const list: Array<{ emp: string; message: string; severity: 'warning' | 'error'; ref?: string }> = [];
    data.employeeSummaries.forEach((emp) => {
      emp.complianceFlags.forEach((flag) => {
        list.push({
          emp: `${emp.employeeCode} (${emp.employeeName})`,
          message: flag.message,
          severity: flag.severity,
          ref: flag.legalReference,
        });
      });
    });
    return list;
  }, [data]);

  const handleExportCsv = () => {
    if (!data) return;
    if (mode === 'ot') {
      const headers = [
        'Date',
        'Employee ID',
        'Employee Name',
        'Department',
        'Register In',
        'Register Out',
        'Edited In',
        'Edited Out',
        'Net Hours',
        'Calculated OT (h)',
        'Approved OT (h)',
        'OT Status',
        'Payment Status',
        'Edit Reason / Remarks',
      ];
      const rows = data.records.map((r) => [
        r.date,
        r.employeeCode,
        r.employeeName,
        r.department,
        r.registerInTime || r.checkInTime || '',
        r.registerOutTime || r.checkOutTime || '',
        r.editedInTime || '',
        r.editedOutTime || '',
        r.actualWorkingHours ?? r.totalWorkingHours ?? 0,
        r.calculatedOtHours ?? 0,
        r.approvedOtHours ?? 0,
        r.otApprovalStatus || 'None',
        r.paymentStatus || 'Pending',
        r.editReason || r.otRequestReason || r.otRejectionReason || r.remarks || '',
      ]);
      downloadCsvFile(`KitchKraft_Overtime_OT_Report_${month}.csv`, headers, rows);
    } else {
      const headers = [
        'Date',
        'Employee ID',
        'Employee Name',
        'Department',
        'Day Type',
        'Register In',
        'Register Out',
        'Net Hours',
        'OD Credit (Days)',
        'OD Status',
        'Payment Status',
        'Remarks',
      ];
      const rows = data.records.map((r) => [
        r.date,
        r.employeeCode,
        r.employeeName,
        r.department,
        r.odDayType || 'Weekly Off',
        r.registerInTime || r.checkInTime || '',
        r.registerOutTime || r.checkOutTime || '',
        r.actualWorkingHours ?? r.totalWorkingHours ?? 0,
        r.odCredit ?? 0,
        r.odStatus || 'None',
        r.paymentStatus || 'Pending',
        r.odReason || r.odRejectionReason || r.remarks || '',
      ]);
      downloadCsvFile(`KitchKraft_Over_Day_OD_Report_${month}.csv`, headers, rows);
    }
  };

  const handleExportPdf = async () => {
    if (!data) return;
    if (mode === 'ot') {
      await generateAdminReportPdf(
        'Overtime (OT) Summary Report',
        formatSalaryMonthLabel(month),
        ['Emp ID', 'Employee', 'Dept', 'Calc OT (h)', 'Approved OT (h)', 'OT Day Eq.', 'Rem. (h)', 'OT Payable (INR)', 'Pay Status'],
        data.employeeSummaries.map((e) => [
          e.employeeCode,
          e.employeeName,
          e.department,
          e.calculatedOtHours.toFixed(2),
          e.approvedOtHours.toFixed(2),
          `${e.otDayEquivalent}d`,
          e.remainingOtHours.toFixed(2),
          formatInrAmount(e.otPayableAmount),
          e.paymentStatus,
        ]),
        companySettings.companyName
      );
    } else {
      await generateAdminReportPdf(
        'Over Day (OD) Summary Report',
        formatSalaryMonthLabel(month),
        ['Emp ID', 'Employee', 'Dept', 'Weekly Off OD', 'Holiday OD', 'Approved OD', 'Pending OD', 'OD Payable (INR)', 'Pay Status'],
        data.employeeSummaries.map((e) => [
          e.employeeCode,
          e.employeeName,
          e.department,
          e.weeklyOffOdDays.toFixed(2),
          e.holidayOdDays.toFixed(2),
          e.approvedOdDays.toFixed(2),
          e.pendingOdDays.toFixed(2),
          formatInrAmount(e.odPayableAmount),
          e.paymentStatus,
        ]),
        companySettings.companyName
      );
    }
  };

  const kpis = data?.kpis;

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      {mode === 'ot' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Today&apos;s OT</div>
            <div className="text-lg font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
              {(kpis?.todayOtHours ?? 0).toFixed(2)}h
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Approved OT (Month)</div>
            <div className="text-lg font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
              {(kpis?.totalApprovedOtHours ?? 0).toFixed(2)}h
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Pending OT Approval</div>
            <div className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {(kpis?.totalPendingOtHours ?? 0).toFixed(2)}h
              <span className="text-[11px] font-normal text-slate-500 ml-1">
                ({kpis?.pendingApprovalsCount ?? 0})
              </span>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">OT Day Equivalent</div>
            <div className="text-lg font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
              {kpis?.totalOtDayEquivalent ?? 0} Day(s)
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Total OT Payable</div>
            <div className="text-lg font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
              ₹{formatInrAmount(kpis?.totalOtPayable ?? 0)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Paid / Pending Staff</div>
            <div className="text-lg font-bold text-slate-800 font-mono tabular-nums mt-0.5">
              {kpis?.paidCount ?? 0} / {kpis?.pendingPaymentCount ?? 0}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Approved OD Days</div>
            <div className="text-lg font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
              {(kpis?.totalApprovedOdDays ?? 0).toFixed(2)}d
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Weekly Off OD</div>
            <div className="text-lg font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
              {(kpis?.weeklyOffOdDays ?? 0).toFixed(2)}d
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Holiday OD</div>
            <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums mt-0.5">
              {(kpis?.holidayOdDays ?? 0).toFixed(2)}d
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Pending OD Approval</div>
            <div className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {(kpis?.totalPendingOdDays ?? 0).toFixed(2)}d
              <span className="text-[11px] font-normal text-slate-500 ml-1">
                ({kpis?.pendingApprovalsCount ?? 0})
              </span>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Total OD Payable</div>
            <div className="text-lg font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
              ₹{formatInrAmount(kpis?.totalOdPayable ?? 0)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Paid / Pending Staff</div>
            <div className="text-lg font-bold text-slate-800 font-mono tabular-nums mt-0.5">
              {kpis?.paidCount ?? 0} / {kpis?.pendingPaymentCount ?? 0}
            </div>
          </div>
        </div>
      )}

      {/* Compliance Warning Strip */}
      {complianceAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Labour Compliance &amp; Audit Alerts ({complianceAlerts.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-amber-900">
            {complianceAlerts.slice(0, 6).map((alert, idx) => (
              <div key={idx} className="bg-white/80 border border-amber-200 rounded px-2.5 py-1.5">
                <strong className="text-slate-900">{alert.emp}:</strong> {alert.message}
                {alert.ref && <span className="text-slate-500 ml-1">({alert.ref})</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0B2D5C]">
            <Filter className="w-3.5 h-3.5 text-[#07834B]" />
            <span>{mode === 'ot' ? 'Overtime (OT) Filters & Reports' : 'Over Day (OD) Filters & Reports'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!data || data.records.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 rounded-md cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (CSV)</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!data || data.employeeSummaries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0B2D5C] hover:bg-[#092347] text-white disabled:opacity-40 rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF Report</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-[#0B2D5C]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Employee</label>
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Employees</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.employeeCode} — {s.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Department</label>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Departments</option>
              {STAFF_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Approval</label>
            <select
              value={approvalStatusFilter}
              onChange={(e) => setApprovalStatusFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Payroll / Pay</label>
            <select
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Payment</option>
              <option value="Pending">Pending</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Fully Paid">Fully Paid</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSubTab('records')}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                activeSubTab === 'records'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {mode === 'ot' ? 'OT Entries & Approvals' : 'OD Entries & Approvals'} ({data?.records.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('employees')}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                activeSubTab === 'employees'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Employee-Wise Summary ({data?.employeeSummaries.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('departments')}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                activeSubTab === 'departments'
                  ? 'bg-[#0B2D5C] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Department-Wise ({data?.departmentSummaries.length ?? 0})
            </button>
            {mode === 'od' && (
              <button
                type="button"
                onClick={() => setActiveSubTab('holidays')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  activeSubTab === 'holidays'
                    ? 'bg-[#0B2D5C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Holiday / Weekly Off Breakdown ({data?.holidaySummaries.length ?? 0})
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Attendance Status:</span>
            <select
              value={attendanceStatusFilter}
              onChange={(e) => setAttendanceStatusFilter(e.target.value)}
              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
            >
              <option value="ALL">Any</option>
              {ATTENDANCE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Content Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Loading {mode === 'ot' ? 'Overtime (OT)' : 'Over Day (OD)'} register...
          </div>
        ) : activeSubTab === 'records' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Register In / Out</th>
                  <th className="py-2.5 px-3">Edited In / Out</th>
                  <th className="py-2.5 px-3 text-right">Net Hours</th>
                  {mode === 'ot' ? (
                    <>
                      <th className="py-2.5 px-3 text-right">Calc OT (h)</th>
                      <th className="py-2.5 px-3 text-right">Appr. OT (h)</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 px-3">Day Type</th>
                      <th className="py-2.5 px-3 text-right">OD Credit</th>
                    </>
                  )}
                  <th className="py-2.5 px-3">Approval Status</th>
                  <th className="py-2.5 px-3">Pay Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!data || data.records.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      No {mode === 'ot' ? 'Overtime (OT)' : 'Over Day (OD)'} records found for the selected period and filters.
                    </td>
                  </tr>
                ) : (
                  data.records.map((rec) => {
                    const approvalStatus = mode === 'ot' ? rec.otApprovalStatus || 'None' : rec.odStatus || 'None';
                    const isPending = approvalStatus === 'Pending';
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {rec.date}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">
                            <span className="font-mono text-[#0B2D5C] mr-1">{rec.employeeCode}</span>
                            {rec.employeeName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.department} • {rec.status}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                          {rec.registerInTime || rec.checkInTime || '—'} → {rec.registerOutTime || rec.checkOutTime || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                          {rec.editedInTime || rec.editedOutTime ? (
                            <div>
                              <span className="text-amber-800 font-semibold">
                                {rec.editedInTime || rec.registerInTime || '—'} → {rec.editedOutTime || rec.registerOutTime || '—'}
                              </span>
                              {rec.editReason && (
                                <div className="text-[10px] text-slate-500 font-sans truncate max-w-[170px]" title={rec.editReason}>
                                  {rec.editReason}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">Original</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {Number(rec.actualWorkingHours ?? rec.totalWorkingHours ?? 0).toFixed(2)}h
                        </td>
                        {mode === 'ot' ? (
                          <>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {Number(rec.calculatedOtHours || 0).toFixed(2)}h
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                              {Number(rec.approvedOtHours || 0).toFixed(2)}h
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="font-semibold text-slate-800">{rec.odDayType || 'Weekly Off'}</span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                              {Number(rec.odCredit || 0).toFixed(2)}d
                            </td>
                          </>
                        )}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[11px] font-bold ${
                              approvalStatus === 'Approved'
                                ? 'text-[#07834B]'
                                : approvalStatus === 'Rejected'
                                ? 'text-red-700'
                                : approvalStatus === 'Pending'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {approvalStatus}
                          </span>
                          {(rec.otApprovedBy || rec.odApprovedBy) && (
                            <div className="text-[10px] text-slate-400">
                              by {mode === 'ot' ? rec.otApprovedBy : rec.odApprovedBy}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-700 whitespace-nowrap">
                          {rec.paymentStatus || 'Pending'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {canApprove ? (
                            <div className="inline-flex items-center gap-1">
                              {isPending && (
                                <button
                                  type="button"
                                  disabled={reviewingId === rec.id}
                                  onClick={() => handleQuickApprove(rec)}
                                  title={`Quick Approve ${mode.toUpperCase()}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#07834B] hover:bg-[#066c3e] text-white rounded cursor-pointer disabled:opacity-50"
                                >
                                  <ThumbsUp className="w-3 h-3" />
                                  <span>Approve</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewModal({
                                    record: rec,
                                    decision: approvalStatus === 'Approved' ? 'Rejected' : 'Approved',
                                    approvedOtHours: Number(rec.approvedOtHours || rec.calculatedOtHours || 0),
                                    odCredit: Number(rec.odCredit || 1),
                                    remarks:
                                      (mode === 'ot'
                                        ? rec.otRequestReason || rec.otRejectionReason
                                        : rec.odReason || rec.odRejectionReason) ||
                                      rec.remarks ||
                                      '',
                                  })
                                }
                                title="Review / Adjust / Reject"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                              >
                                {isPending ? <ThumbsDown className="w-3 h-3 text-red-600" /> : <Clock className="w-3 h-3" />}
                                <span>{isPending ? 'Review' : 'Update'}</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">View Only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : activeSubTab === 'employees' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Emp ID</th>
                  <th className="py-2.5 px-3">Employee &amp; Dept</th>
                  <th className="py-2.5 px-3">Shift Policy</th>
                  {mode === 'ot' ? (
                    <>
                      <th className="py-2.5 px-3 text-right">Calc OT (h)</th>
                      <th className="py-2.5 px-3 text-right">Approved OT (h)</th>
                      <th className="py-2.5 px-3 text-right">Pending OT (h)</th>
                      <th className="py-2.5 px-3 text-right">OT Day Eq.</th>
                      <th className="py-2.5 px-3 text-right">Rem. OT (h)</th>
                      <th className="py-2.5 px-3 text-right">OT Payable</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 px-3 text-right">Weekly Off OD</th>
                      <th className="py-2.5 px-3 text-right">Holiday OD</th>
                      <th className="py-2.5 px-3 text-right">Approved OD</th>
                      <th className="py-2.5 px-3 text-right">Pending OD</th>
                      <th className="py-2.5 px-3 text-right">OD Payable</th>
                    </>
                  )}
                  <th className="py-2.5 px-3">Payroll / Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!data || data.employeeSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      No employee {mode.toUpperCase()} activity recorded for {formatSalaryMonthLabel(month)}.
                    </td>
                  </tr>
                ) : (
                  data.employeeSummaries.map((emp) => (
                    <tr key={emp.staffId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2D5C]">{emp.employeeCode}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{emp.employeeName}</div>
                        <div className="text-[11px] text-slate-500">
                          {emp.department} • {emp.designation}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{emp.policyName}</td>
                      {mode === 'ot' ? (
                        <>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{emp.calculatedOtHours.toFixed(2)}h</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                            {emp.approvedOtHours.toFixed(2)}h
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                            {emp.pendingOtHours.toFixed(2)}h
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#0B2D5C]">
                            {emp.otDayEquivalent}d ({emp.otConversionHours}h/d)
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {emp.remainingOtHours.toFixed(2)}h
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B2D5C]">
                            ₹{formatInrAmount(emp.otPayableAmount)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{emp.weeklyOffOdDays.toFixed(2)}d</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{emp.holidayOdDays.toFixed(2)}d</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                            {emp.approvedOdDays.toFixed(2)}d
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                            {emp.pendingOdDays.toFixed(2)}d
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B2D5C]">
                            ₹{formatInrAmount(emp.odPayableAmount)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[11px] text-slate-800">{emp.paymentStatus}</div>
                        <div className="text-[10px] text-slate-500">{emp.payrollStatus}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : activeSubTab === 'departments' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3 text-right">Employees</th>
                  {mode === 'ot' ? (
                    <>
                      <th className="py-2.5 px-3 text-right">Approved OT (h)</th>
                      <th className="py-2.5 px-3 text-right">Pending OT (h)</th>
                      <th className="py-2.5 px-3 text-right">OT Day Eq.</th>
                      <th className="py-2.5 px-3 text-right">Total OT Payable</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 px-3 text-right">Approved OD (d)</th>
                      <th className="py-2.5 px-3 text-right">Pending OD (d)</th>
                      <th className="py-2.5 px-3 text-right">Total OD Payable</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!data || data.departmentSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No department-wise {mode.toUpperCase()} totals for this period.
                    </td>
                  </tr>
                ) : (
                  data.departmentSummaries.map((dept) => (
                    <tr key={dept.department} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{dept.department}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{dept.employeesCount}</td>
                      {mode === 'ot' ? (
                        <>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                            {dept.approvedOtHours.toFixed(2)}h
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                            {dept.pendingOtHours.toFixed(2)}h
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                            {dept.otDayEquivalent}d
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B2D5C]">
                            ₹{formatInrAmount(dept.otPayableAmount)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                            {dept.approvedOdDays.toFixed(2)}d
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                            {dept.pendingOdDays.toFixed(2)}d
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B2D5C]">
                            ₹{formatInrAmount(dept.odPayableAmount)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Holiday / Weekly Off Name</th>
                  <th className="py-2.5 px-3">Day Type</th>
                  <th className="py-2.5 px-3 text-right">Total OD Days</th>
                  <th className="py-2.5 px-3 text-right">Approved OD</th>
                  <th className="py-2.5 px-3 text-right">Pending OD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {!data || data.holidaySummaries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No holiday or weekly-off OD entries recorded for this period.
                    </td>
                  </tr>
                ) : (
                  data.holidaySummaries.map((h) => (
                    <tr key={h.date} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2D5C]">{h.date}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{h.label}</td>
                      <td className="py-2.5 px-3 text-slate-600">{h.dayType}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{h.totalOdDays.toFixed(2)}d</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#07834B]">
                        {h.approvedOdDays.toFixed(2)}d
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                        {h.pendingOdDays.toFixed(2)}d
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review / Adjust / Reject Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <div className="flex items-center gap-2">
                {mode === 'ot' ? <Timer className="w-4 h-4 text-emerald-300" /> : <CalendarCheck2 className="w-4 h-4 text-emerald-300" />}
                <h3 className="text-sm font-bold">
                  Review {mode.toUpperCase()} — {reviewModal.record.employeeCode} ({reviewModal.record.date})
                </h3>
              </div>
              <button type="button" onClick={() => setReviewModal(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReviewModal} className="p-5 space-y-3.5 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-1">
                <div className="font-semibold text-slate-900">{reviewModal.record.employeeName}</div>
                <div className="font-mono text-[11px] text-slate-600">
                  Register: {reviewModal.record.registerInTime || reviewModal.record.checkInTime || '—'} →{' '}
                  {reviewModal.record.registerOutTime || reviewModal.record.checkOutTime || '—'} | Net:{' '}
                  {Number(reviewModal.record.actualWorkingHours ?? reviewModal.record.totalWorkingHours ?? 0).toFixed(2)}h
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Decision *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewModal({ ...reviewModal, decision: 'Approved' })}
                    className={`py-2 px-3 rounded font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                      reviewModal.decision === 'Approved'
                        ? 'bg-[#07834B] text-white border-[#07834B]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewModal({ ...reviewModal, decision: 'Rejected' })}
                    className={`py-2 px-3 rounded font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                      reviewModal.decision === 'Rejected'
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              {reviewModal.decision === 'Approved' && mode === 'ot' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Approved OT Hours (Calculated: {Number(reviewModal.record.calculatedOtHours || 0).toFixed(2)}h)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.25"
                    value={reviewModal.approvedOtHours}
                    onChange={(e) =>
                      setReviewModal({ ...reviewModal, approvedOtHours: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              )}

              {reviewModal.decision === 'Approved' && mode === 'od' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Approved OD Credit (Days — e.g. 1.0 full day, 0.5 half day)
                  </label>
                  <input
                    type="number"
                    min={0.25}
                    max={1}
                    step="0.25"
                    value={reviewModal.odCredit}
                    onChange={(e) =>
                      setReviewModal({ ...reviewModal, odCredit: Math.min(1, Math.max(0.25, Number(e.target.value))) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Admin Review Remarks</label>
                <textarea
                  rows={2}
                  value={reviewModal.remarks}
                  onChange={(e) => setReviewModal({ ...reviewModal, remarks: e.target.value })}
                  placeholder="Optional approval or rejection reason..."
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  className="px-4 py-2 font-semibold bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reviewingId === reviewModal.record.id}
                  className={`px-4 py-2 font-semibold text-white rounded cursor-pointer ${
                    reviewModal.decision === 'Approved'
                      ? 'bg-[#07834B] hover:bg-[#066c3e]'
                      : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {reviewingId === reviewModal.record.id ? 'Saving...' : `Confirm ${reviewModal.decision}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
