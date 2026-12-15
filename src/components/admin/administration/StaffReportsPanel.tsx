import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  DailyAttendanceRecord,
  LeaveRequestRecord,
  MonthlyAttendanceSummaryRow,
  MonthlySalaryRecord,
  ProjectSiteAssignment,
  StaffLoginHistoryRecord,
  StaffMember,
  WebsiteSettings,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  downloadCsvFile,
  formatInrAmount,
  generateAdminReportPdf,
} from '../../../utils/staffAdmin';

interface StaffReportsPanelProps {
  staffList: StaffMember[];
  companySettings: WebsiteSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type ReportKey =
  | 'all_staff'
  | 'active_inactive'
  | 'department_wise'
  | 'location_wise'
  | 'daily_attendance'
  | 'monthly_attendance'
  | 'absent_staff'
  | 'leave_report'
  | 'monthly_salary'
  | 'pending_salary'
  | 'paid_salary'
  | 'login_activity'
  | 'website_login_access'
  | 'project_site_staff';

const REPORT_OPTIONS: Array<{ key: ReportKey; label: string }> = [
  { key: 'all_staff', label: '1. All Staff Register Report' },
  { key: 'active_inactive', label: '2. Active & Inactive Staff Report' },
  { key: 'department_wise', label: '3. Department-wise Staff Report' },
  { key: 'location_wise', label: '4. Work Location-wise Staff Report' },
  { key: 'daily_attendance', label: '5. Daily Attendance Report' },
  { key: 'monthly_attendance', label: '6. Monthly Attendance Report' },
  { key: 'absent_staff', label: '7. Absent Staff Report' },
  { key: 'leave_report', label: '8. Leave Report' },
  { key: 'monthly_salary', label: '9. Monthly Salary Register Report' },
  { key: 'pending_salary', label: '10. Pending Salary Report' },
  { key: 'paid_salary', label: '11. Paid Salary Report' },
  { key: 'login_activity', label: '12. Staff Login Activity Report' },
  { key: 'website_login_access', label: '13. Website Staff Login Access Report' },
  { key: 'project_site_staff', label: '14. Project / Site-wise Staff Report' },
];

export const StaffReportsPanel: React.FC<StaffReportsPanelProps> = ({
  staffList,
  companySettings,
  onNotify,
}) => {
  const [reportKey, setReportKey] = useState<ReportKey>('all_staff');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const [dailyRecords, setDailyRecords] = useState<DailyAttendanceRecord[]>([]);
  const [monthlyRows, setMonthlyRows] = useState<MonthlyAttendanceSummaryRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestRecord[]>([]);
  const [salaries, setSalaries] = useState<MonthlySalaryRecord[]>([]);
  const [loginHistory, setLoginHistory] = useState<StaffLoginHistoryRecord[]>([]);
  const [projectSites, setProjectSites] = useState<ProjectSiteAssignment[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [y, m] = selectedMonth.split('-').map(Number);
        const [dRec, mRows, lvs, sals, hist, sites] = await Promise.all([
          api.getDailyAttendance({ date: selectedDate }),
          api.getMonthlyAttendance(y, m),
          api.getAdminLeaves(),
          api.getMonthlySalaries({ salaryMonth: selectedMonth }),
          api.getStaffLoginHistory(),
          api.getAdminProjectSites(),
        ]);
        setDailyRecords(dRec);
        setMonthlyRows(mRows);
        setLeaves(lvs);
        setSalaries(sals);
        setLoginHistory(hist);
        setProjectSites(sites);
      } catch (err: any) {
        onNotify(err?.message || 'Failed to load report data.', 'error');
      }
    };
    load();
  }, [selectedDate, selectedMonth]);

  const reportData = useMemo<{ title: string; headers: string[]; rows: Array<Array<string | number>> }>(() => {
    switch (reportKey) {
      case 'all_staff':
        return {
          title: 'All Staff Register Report',
          headers: ['Emp ID', 'Name', 'Mobile', 'Department', 'Designation', 'Category', 'Work Location', 'Salary Type', 'Base Rate', 'Status'],
          rows: staffList.map((s) => [
            s.employeeCode,
            s.fullName,
            s.mobile,
            s.department,
            s.designation,
            s.staffCategory,
            s.workLocation,
            s.salaryType,
            s.salaryType === 'Monthly' ? formatInrAmount(s.monthlySalary) : formatInrAmount(s.dailyWage),
            s.status,
          ]),
        };
      case 'active_inactive':
        return {
          title: 'Active & Inactive Staff Report',
          headers: ['Status', 'Emp ID', 'Name', 'Department', 'Work Location', 'Joining Date', 'Website Login'],
          rows: [...staffList]
            .sort((a, b) => a.status.localeCompare(b.status))
            .map((s) => [
              s.status,
              s.employeeCode,
              s.fullName,
              s.department,
              s.workLocation,
              s.joiningDate,
              s.loginAccessEnabled ? 'Enabled' : 'Disabled',
            ]),
        };
      case 'department_wise':
        return {
          title: 'Department-wise Staff Report',
          headers: ['Department', 'Emp ID', 'Name', 'Designation', 'Work Location', 'Status'],
          rows: [...staffList]
            .sort((a, b) => a.department.localeCompare(b.department))
            .map((s) => [s.department, s.employeeCode, s.fullName, s.designation, s.workLocation, s.status]),
        };
      case 'location_wise':
        return {
          title: 'Work Location-wise Staff Report',
          headers: ['Work Location', 'Emp ID', 'Name', 'Department', 'Mobile', 'Status'],
          rows: [...staffList]
            .sort((a, b) => a.workLocation.localeCompare(b.workLocation))
            .map((s) => [s.workLocation, s.employeeCode, s.fullName, s.department, s.mobile, s.status]),
        };
      case 'daily_attendance':
        return {
          title: `Daily Attendance Report (${selectedDate})`,
          headers: ['Emp ID', 'Name', 'Department', 'Status', 'Check-In', 'Check-Out', 'Hours', 'Work Location', 'Remarks'],
          rows: dailyRecords.map((r) => [
            r.employeeCode,
            r.employeeName,
            r.department,
            r.status,
            r.checkInTime || '-',
            r.checkOutTime || '-',
            r.totalWorkingHours,
            r.workLocation,
            r.remarks || '-',
          ]),
        };
      case 'monthly_attendance':
        return {
          title: `Monthly Attendance Report (${selectedMonth})`,
          headers: ['Emp ID', 'Name', 'Department', 'Present', 'Absent', 'Half Day', 'Paid Leave', 'Unpaid Leave', 'WO', 'Holidays', 'Payable Days'],
          rows: monthlyRows.map((r) => [
            r.employeeCode,
            r.employeeName,
            r.department,
            r.presentDays,
            r.absentDays,
            r.halfDays,
            r.paidLeaves,
            r.unpaidLeaves,
            r.weeklyOffs,
            r.holidays,
            r.totalPayableDays,
          ]),
        };
      case 'absent_staff':
        return {
          title: `Absent Staff Report (${selectedDate})`,
          headers: ['Emp ID', 'Name', 'Department', 'Status', 'Work Location', 'Remarks'],
          rows: dailyRecords
            .filter((r) => r.status === 'Absent' || r.status === 'Unpaid Leave')
            .map((r) => [r.employeeCode, r.employeeName, r.department, r.status, r.workLocation, r.remarks || '-']),
        };
      case 'leave_report':
        return {
          title: 'Leave Report',
          headers: ['Emp ID', 'Name', 'Leave Type', 'From', 'To', 'Days', 'Status', 'Reason'],
          rows: leaves.map((l) => [
            l.employeeCode,
            l.employeeName,
            l.leaveType,
            l.fromDate,
            l.toDate,
            l.totalDays,
            l.status,
            l.reason,
          ]),
        };
      case 'monthly_salary':
        return {
          title: `Monthly Salary Register Report (${selectedMonth})`,
          headers: ['Emp ID', 'Name', 'Payable Days', 'Gross', 'Deductions', 'Net Payable', 'Paid', 'Balance', 'Payment Status'],
          rows: salaries.map((s) => [
            s.employeeCode,
            s.employeeName,
            s.totalPayableDays,
            formatInrAmount(s.grossSalary),
            formatInrAmount(s.totalDeductions),
            formatInrAmount(s.netPayableSalary),
            formatInrAmount(s.amountPaid),
            formatInrAmount(s.balanceAmount),
            s.paymentStatus,
          ]),
        };
      case 'pending_salary':
        return {
          title: `Pending Salary Report (${selectedMonth})`,
          headers: ['Emp ID', 'Name', 'Department', 'Net Payable', 'Paid', 'Pending Balance', 'Status'],
          rows: salaries
            .filter((s) => s.balanceAmount > 0)
            .map((s) => [
              s.employeeCode,
              s.employeeName,
              s.department,
              formatInrAmount(s.netPayableSalary),
              formatInrAmount(s.amountPaid),
              formatInrAmount(s.balanceAmount),
              s.paymentStatus,
            ]),
        };
      case 'paid_salary':
        return {
          title: `Paid Salary Report (${selectedMonth})`,
          headers: ['Emp ID', 'Name', 'Amount Paid', 'Payment Date', 'Mode', 'UTR / Reference', 'Status'],
          rows: salaries
            .filter((s) => s.amountPaid > 0)
            .map((s) => [
              s.employeeCode,
              s.employeeName,
              formatInrAmount(s.amountPaid),
              s.paymentDate || '-',
              s.paymentMode || '-',
              s.transactionReference || '-',
              s.paymentStatus,
            ]),
        };
      case 'login_activity':
        return {
          title: 'Staff Login Activity Report',
          headers: ['Emp ID', 'Name', 'Work Location', 'Login Time', 'Logout Time', 'Status', 'Details'],
          rows: loginHistory.map((h) => [
            h.employeeCode || h.identifier,
            h.staffName || '-',
            h.selectedWorkLocation || h.assignedWorkLocation || '-',
            new Date(h.loginAt).toLocaleString('en-IN'),
            h.logoutAt ? new Date(h.logoutAt).toLocaleString('en-IN') : '-',
            h.activityStatus,
            h.details,
          ]),
        };
      case 'website_login_access':
        return {
          title: 'Website Staff Login Access Report',
          headers: ['Emp ID', 'Name', 'Work Location', 'Username', 'Website Access', 'Override', 'Status'],
          rows: staffList.map((s) => [
            s.employeeCode,
            s.fullName,
            s.workLocation,
            s.loginUsername || '-',
            s.loginAccessEnabled ? 'Enabled' : 'Disabled',
            s.websiteLoginOverride ? 'Authorized' : 'No',
            s.status,
          ]),
        };
      case 'project_site_staff':
        return {
          title: 'Project / Site-wise Staff Report',
          headers: ['Project Name', 'Customer', 'Site Address', 'Status', 'Incharge', 'Assigned Staff'],
          rows: projectSites.map((site) => [
            site.projectName,
            site.customerName,
            site.siteAddress,
            site.status,
            site.siteIncharge || '-',
            site.assignedStaffIds
              .map((id) => {
                const st = staffList.find((s) => s.id === id);
                return st ? `${st.employeeCode} ${st.fullName}` : id;
              })
              .join('; ') || 'None',
          ]),
        };
    }
  }, [reportKey, staffList, dailyRecords, monthlyRows, leaves, salaries, loginHistory, projectSites, selectedDate, selectedMonth]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={reportKey}
            onChange={(e) => setReportKey(e.target.value as ReportKey)}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white text-[#0B2D5C] min-w-[260px]"
          >
            {REPORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          {(reportKey === 'daily_attendance' || reportKey === 'absent_staff') && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          )}
          {(reportKey === 'monthly_attendance' ||
            reportKey === 'monthly_salary' ||
            reportKey === 'pending_salary' ||
            reportKey === 'paid_salary') && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCsvFile(`KitchKraft_${reportKey}`, reportData.headers, reportData.rows)}
            disabled={reportData.rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() =>
              generateAdminReportPdf(
                reportData.title,
                `Generated ${new Date().toLocaleDateString('en-IN')}`,
                reportData.headers,
                reportData.rows,
                companySettings.companyName
              )
            }
            disabled={reportData.rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0B2D5C] text-white rounded-md disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h4 className="text-xs font-bold text-[#0B2D5C] uppercase tracking-wider">{reportData.title}</h4>
          <span className="text-xs font-mono text-slate-500">{reportData.rows.length} row(s)</span>
        </div>
        {reportData.rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No records available for the selected report criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px]">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2 px-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
