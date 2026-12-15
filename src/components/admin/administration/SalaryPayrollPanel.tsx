import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Lock,
  IndianRupee,
  Download,
  FileSpreadsheet,
  Edit3,
  Plus,
  X,
  Save,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import {
  MonthlySalaryRecord,
  PayrollPaymentMode,
  SalaryAdvanceRecord,
  StaffMember,
  WebsiteSettings,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  downloadCsvFile,
  formatInrAmount,
  formatSalaryMonthLabel,
  generateAdminReportPdf,
  generateSalarySlipPdf,
} from '../../../utils/staffAdmin';

interface SalaryPayrollPanelProps {
  staffList: StaffMember[];
  companySettings: WebsiteSettings;
  canApprove: boolean;
  canPay: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const PAYMENT_MODES: PayrollPaymentMode[] = ['Bank Transfer', 'NEFT', 'IMPS', 'UPI', 'Cash', 'Cheque'];

export const SalaryPayrollPanel: React.FC<SalaryPayrollPanelProps> = ({
  staffList,
  companySettings,
  canApprove,
  canPay,
  onNotify,
}) => {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [salaryMonth, setSalaryMonth] = useState(defaultMonth);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [salaries, setSalaries] = useState<MonthlySalaryRecord[]>([]);
  const [advances, setAdvances] = useState<SalaryAdvanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Formula & Snapshot Breakdown modal
  const [breakdownTarget, setBreakdownTarget] = useState<MonthlySalaryRecord | null>(null);

  // In-app Lock Finalization confirmation modal
  const [lockConfirmTarget, setLockConfirmTarget] = useState<MonthlySalaryRecord | null>(null);
  const [lockingId, setLockingId] = useState<string | null>(null);

  // Adjustment modal
  const [adjustTarget, setAdjustTarget] = useState<MonthlySalaryRecord | null>(null);
  const [adjForm, setAdjForm] = useState({
    allowances: 0,
    incentives: 0,
    overtimeHours: 0,
    bonus: 0,
    otherEarnings: 0,
    advanceSalaryDeduction: 0,
    otherDeductions: 0,
    remarks: '',
    correctionReason: '',
  });
  const [savingAdj, setSavingAdj] = useState(false);

  // Payment modal
  const [payTarget, setPayTarget] = useState<MonthlySalaryRecord | null>(null);
  const [payForm, setPayForm] = useState({
    paymentDate: new Date().toISOString().slice(0, 10),
    amount: 0,
    paymentMode: 'Bank Transfer' as PayrollPaymentMode,
    transactionReference: '',
    remarks: '',
  });
  const [savingPay, setSavingPay] = useState(false);

  // Advance Salary modal
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advForm, setAdvForm] = useState({
    staffId: '',
    date: new Date().toISOString().slice(0, 10),
    amount: 0,
    paymentMode: 'Bank Transfer' as PayrollPaymentMode,
    reference: '',
    reason: '',
  });
  const [savingAdvance, setSavingAdvance] = useState(false);

  const staffById = useMemo(() => {
    const map = new Map<string, StaffMember>();
    staffList.forEach((s) => map.set(s.id, s));
    return map;
  }, [staffList]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [salList, advList] = await Promise.all([
        api.getMonthlySalaries({ salaryMonth }),
        api.getSalaryAdvances(),
      ]);
      setSalaries(salList);
      setAdvances(advList);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load payroll data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [salaryMonth]);

  const visibleSalaries = useMemo(() => {
    if (statusFilter === 'ALL') return salaries;
    return salaries.filter((s) => s.paymentStatus === statusFilter);
  }, [salaries, statusFilter]);

  const totals = useMemo(() => {
    return visibleSalaries.reduce(
      (acc, s) => {
        acc.gross += s.grossSalary;
        acc.ot += s.overtimeAmount || 0;
        acc.od += s.odAmount || 0;
        acc.deductions += s.totalDeductions;
        acc.net += s.netPayableSalary;
        acc.paid += s.amountPaid;
        acc.balance += s.balanceAmount;
        return acc;
      },
      { gross: 0, ot: 0, od: 0, deductions: 0, net: 0, paid: 0, balance: 0 }
    );
  }, [visibleSalaries]);

  const handleGeneratePayroll = async () => {
    setGenerating(true);
    try {
      const res = await api.generateMonthlySalaries(salaryMonth);
      setSalaries(res.salaries);
      onNotify(
        `Generated payroll for ${formatSalaryMonthLabel(salaryMonth)}: ${res.generatedCount} employee(s) processed${
          res.skippedLockedCount ? ` (${res.skippedLockedCount} locked preserved)` : ''
        }.`
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to generate monthly salary register.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const openAdjustModal = (rec: MonthlySalaryRecord) => {
    setAdjustTarget(rec);
    setAdjForm({
      allowances: rec.allowances,
      incentives: rec.incentives,
      overtimeHours: rec.overtimeHours,
      bonus: rec.bonus,
      otherEarnings: rec.otherEarnings,
      advanceSalaryDeduction: rec.advanceSalaryDeduction,
      otherDeductions: rec.otherDeductions,
      remarks: rec.remarks || '',
      correctionReason: '',
    });
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSavingAdj(true);
    try {
      await api.updateMonthlySalary(adjustTarget.id, adjForm);
      await loadData();
      setAdjustTarget(null);
      onNotify(`Saved salary adjustment for ${adjustTarget.employeeCode}.`);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save adjustment.', 'error');
    } finally {
      setSavingAdj(false);
    }
  };

  const handleStatusTransition = async (rec: MonthlySalaryRecord, status: 'Approved' | 'Locked') => {
    if (status === 'Locked') {
      setLockConfirmTarget(rec);
      return;
    }
    try {
      await api.updatePayrollStatus(rec.id, status);
      await loadData();
      onNotify(`Payroll for ${rec.employeeCode} marked as ${status}.`);
    } catch (err: any) {
      onNotify(err?.message || 'Could not update payroll status.', 'error');
    }
  };

  const handleConfirmLockPayroll = async () => {
    if (!lockConfirmTarget) return;
    setLockingId(lockConfirmTarget.id);
    try {
      await api.updatePayrollStatus(lockConfirmTarget.id, 'Locked');
      await loadData();
      onNotify(`Payroll for ${lockConfirmTarget.employeeCode} finalized & locked with immutable calculation snapshot.`);
      setLockConfirmTarget(null);
    } catch (err: any) {
      onNotify(err?.message || 'Could not lock payroll.', 'error');
    } finally {
      setLockingId(null);
    }
  };

  const openPaymentModal = (rec: MonthlySalaryRecord) => {
    setPayTarget(rec);
    setPayForm({
      paymentDate: new Date().toISOString().slice(0, 10),
      amount: rec.balanceAmount,
      paymentMode: 'Bank Transfer',
      transactionReference: '',
      remarks: '',
    });
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSavingPay(true);
    try {
      const updated = await api.recordSalaryPayment(payTarget.id, payForm);
      await loadData();
      setPayTarget(updated);
      onNotify(`Recorded payment of ₹${formatInrAmount(payForm.amount)} for ${payTarget.employeeCode}.`);
      if (updated.balanceAmount <= 0) {
        setPayTarget(null);
      } else {
        setPayForm((p) => ({ ...p, amount: updated.balanceAmount, transactionReference: '', remarks: '' }));
      }
    } catch (err: any) {
      onNotify(err?.message || 'Failed to record payment.', 'error');
    } finally {
      setSavingPay(false);
    }
  };

  const handleSaveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advForm.staffId || advForm.amount <= 0) {
      onNotify('Select an employee and enter a valid advance amount.', 'error');
      return;
    }
    setSavingAdvance(true);
    try {
      await api.createSalaryAdvance(advForm);
      await loadData();
      setAdvanceModalOpen(false);
      setAdvForm({
        staffId: '',
        date: new Date().toISOString().slice(0, 10),
        amount: 0,
        paymentMode: 'Bank Transfer',
        reference: '',
        reason: '',
      });
      onNotify('Salary advance recorded. It will automatically adjust in the next payroll generation.');
    } catch (err: any) {
      onNotify(err?.message || 'Could not save salary advance.', 'error');
    } finally {
      setSavingAdvance(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Employee ID',
      'Employee Name',
      'Department',
      'Designation',
      'Month',
      'Payable Days',
      'Basic',
      'Allowances',
      'Incentives',
      'Approved OT Hours',
      'OT Day Equivalent',
      'OT Wages (INR)',
      'Approved OD Days',
      'OD Wages (INR)',
      'Bonus',
      'Gross Salary',
      'Absent Ded.',
      'Unpaid Leave Ded.',
      'Advance Ded.',
      'Other Ded.',
      'Total Deductions',
      'Net Payable',
      'Amount Paid',
      'Balance',
      'Payment Status',
      'Payroll Status',
    ];
    const rows = visibleSalaries.map((s) => [
      s.employeeCode,
      s.employeeName,
      s.department,
      s.designation,
      s.salaryMonth,
      s.totalPayableDays,
      s.basicSalary,
      s.allowances,
      s.incentives,
      s.calculationSnapshot?.approvedOtHours ?? s.overtimeHours,
      s.otDayEquivalent ?? 0,
      s.overtimeAmount,
      s.approvedOdDays ?? 0,
      s.odAmount ?? 0,
      s.bonus,
      s.grossSalary,
      s.absentDeduction,
      s.unpaidLeaveDeduction,
      s.advanceSalaryDeduction,
      s.otherDeductions,
      s.totalDeductions,
      s.netPayableSalary,
      s.amountPaid,
      s.balanceAmount,
      s.paymentStatus,
      s.payrollStatus,
    ]);
    downloadCsvFile(`KitchKraft_Salary_Register_${salaryMonth}.csv`, headers, rows);
  };

  const handleExportPdf = async () => {
    await generateAdminReportPdf(
      'Monthly Salary Register (with OT & OD)',
      formatSalaryMonthLabel(salaryMonth),
      [
        'Emp ID',
        'Name',
        'Payable',
        'OT (h/INR)',
        'OD (d/INR)',
        'Gross (INR)',
        'Deductions',
        'Net Payable',
        'Paid',
        'Balance',
        'Status',
      ],
      visibleSalaries.map((s) => [
        s.employeeCode,
        s.employeeName,
        `${s.totalPayableDays}/${s.daysInMonth}`,
        `${Number(s.calculationSnapshot?.approvedOtHours ?? s.overtimeHours ?? 0).toFixed(1)}h / ${formatInrAmount(s.overtimeAmount)}`,
        `${Number(s.approvedOdDays ?? 0).toFixed(1)}d / ${formatInrAmount(s.odAmount || 0)}`,
        formatInrAmount(s.grossSalary),
        formatInrAmount(s.totalDeductions),
        formatInrAmount(s.netPayableSalary),
        formatInrAmount(s.amountPaid),
        formatInrAmount(s.balanceAmount),
        s.paymentStatus,
      ]),
      companySettings.companyName
    );
  };

  return (
    <div className="space-y-4">
      {/* Payroll Summary Totals */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Gross Payroll</div>
          <div className="text-base font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.gross)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">OT Wages</div>
          <div className="text-base font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.ot)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">OD Wages</div>
          <div className="text-base font-bold text-indigo-700 font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.od)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Deductions</div>
          <div className="text-base font-bold text-slate-700 font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.deductions)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Net Payable</div>
          <div className="text-base font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.net)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Total Paid</div>
          <div className="text-base font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.paid)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Pending Balance</div>
          <div className="text-base font-bold text-amber-700 font-mono tabular-nums mt-0.5">
            ₹{formatInrAmount(totals.balance)}
          </div>
        </div>
      </div>

      {/* Payroll Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={salaryMonth}
            onChange={(e) => setSalaryMonth(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md text-[#0B2D5C]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Payment Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Fully Paid">Fully Paid</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canPay && (
            <button
              type="button"
              onClick={() => setAdvanceModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Advance</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visibleSalaries.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 rounded-md cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel (CSV)</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={visibleSalaries.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF Register</span>
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={handleGeneratePayroll}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2D5C] hover:bg-[#092347] disabled:opacity-50 rounded-md cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>{generating ? 'Calculating...' : 'Generate Monthly Salary'}</span>
          </button>
        </div>
      </div>

      {/* Salary Register Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading payroll register...</div>
        ) : visibleSalaries.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">
              No salary register generated for {formatSalaryMonthLabel(salaryMonth)} yet.
            </p>
            <p className="text-xs text-slate-500">
              Click &ldquo;Generate Monthly Salary&rdquo; to auto-compute attendance-linked payroll and open salary advances.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Emp ID</th>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3 text-right">Payable</th>
                  <th className="py-2.5 px-3 text-right">Basic</th>
                  <th className="py-2.5 px-3 text-right">OT (h / ₹)</th>
                  <th className="py-2.5 px-3 text-right">OT Day Eq.</th>
                  <th className="py-2.5 px-3 text-right">OD (d / ₹)</th>
                  <th className="py-2.5 px-3 text-right">Gross</th>
                  <th className="py-2.5 px-3 text-right">Deductions</th>
                  <th className="py-2.5 px-3 text-right">Net Payable</th>
                  <th className="py-2.5 px-3 text-right">Paid / Bal</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleSalaries.map((rec) => {
                  const otHours = rec.calculationSnapshot?.approvedOtHours ?? rec.overtimeHours ?? 0;
                  const odDays = rec.approvedOdDays ?? 0;
                  const isFrozen = rec.payrollStatus === 'Locked' && Boolean(rec.calculationSnapshot?.locked || rec.lockedAt);
                  return (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2D5C] whitespace-nowrap">
                      {rec.employeeCode}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{rec.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {rec.department} • {rec.salaryType}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {rec.totalPayableDays}/{rec.daysInMonth}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      ₹{formatInrAmount(rec.basicSalary)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[#07834B]">₹{formatInrAmount(rec.overtimeAmount)}</div>
                      <div className="text-[10px] text-slate-500">{Number(otHours).toFixed(2)}h</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[#0B2D5C]">{rec.otDayEquivalent ?? 0}d</div>
                      <div className="text-[10px] text-slate-500">
                        +{Number(rec.remainingOtHours ?? 0).toFixed(1)}h rem
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-indigo-700">₹{formatInrAmount(rec.odAmount || 0)}</div>
                      <div className="text-[10px] text-slate-500">{Number(odDays).toFixed(2)}d</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      ₹{formatInrAmount(rec.grossSalary)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700 whitespace-nowrap">
                      ₹{formatInrAmount(rec.totalDeductions)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B2D5C] whitespace-nowrap">
                      ₹{formatInrAmount(rec.netPayableSalary)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="text-[#07834B] font-semibold">₹{formatInrAmount(rec.amountPaid)}</div>
                      <div className="text-[10px] text-amber-700">Bal ₹{formatInrAmount(rec.balanceAmount)}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-semibold text-[11px] text-slate-800">{rec.paymentStatus}</div>
                      <div className="text-[10px] text-slate-500">
                        {rec.payrollStatus}
                        {isFrozen ? ' • Frozen' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setBreakdownTarget(rec)}
                          title="View OT/OD Formula & Payroll Snapshot"
                          className="p-1.5 text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdjustModal(rec)}
                          title="Edit Allowances / Deductions"
                          className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {canApprove && rec.payrollStatus === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => handleStatusTransition(rec, 'Approved')}
                            title="Approve Salary"
                            className="p-1.5 text-[#07834B] hover:bg-emerald-50 rounded cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canApprove && rec.payrollStatus === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => handleStatusTransition(rec, 'Locked')}
                            title="Lock Finalized Payroll"
                            className="p-1.5 text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canPay && (
                          <button
                            type="button"
                            onClick={() => openPaymentModal(rec)}
                            title="Record Payment & History"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#07834B] text-white rounded hover:bg-[#066c3e] cursor-pointer"
                          >
                            <IndianRupee className="w-3 h-3" />
                            <span>Pay</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            generateSalarySlipPdf(rec, staffById.get(rec.staffId), {
                              companyName: companySettings.companyName,
                              address: companySettings.manufacturingUnitAddress || companySettings.address,
                              phone: companySettings.phone,
                              email: companySettings.email,
                              gstin: companySettings.gstin,
                            })
                          }
                          title="Download PDF Salary Slip"
                          className="p-1.5 text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Open Advances Summary */}
      {advances.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">
            Advance Salary Ledger ({advances.filter((a) => a.status === 'Open').length} Open)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px]">
                  <th className="py-2 px-2.5">Date</th>
                  <th className="py-2 px-2.5">Employee</th>
                  <th className="py-2 px-2.5">Mode / Ref</th>
                  <th className="py-2 px-2.5">Reason</th>
                  <th className="py-2 px-2.5 text-right">Amount</th>
                  <th className="py-2 px-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {advances.slice(0, 10).map((adv) => (
                  <tr key={adv.id}>
                    <td className="py-2 px-2.5 font-mono">{adv.date}</td>
                    <td className="py-2 px-2.5 font-semibold">
                      {adv.employeeCode} — {adv.employeeName}
                    </td>
                    <td className="py-2 px-2.5">
                      {adv.paymentMode} {adv.reference ? `(${adv.reference})` : ''}
                    </td>
                    <td className="py-2 px-2.5 text-slate-600">{adv.reason}</td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold">
                      ₹{formatInrAmount(adv.amount)}
                    </td>
                    <td className="py-2 px-2.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          adv.status === 'Deducted' ? 'text-[#07834B]' : 'text-amber-700'
                        }`}
                      >
                        {adv.status}
                        {adv.deductedInMonth ? ` (${adv.deductedInMonth})` : ''}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Adjust Salary Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-xl shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">
                Adjust Payroll — {adjustTarget.employeeCode} ({formatSalaryMonthLabel(adjustTarget.salaryMonth)})
              </h3>
              <button type="button" onClick={() => setAdjustTarget(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjustment} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Allowances (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.allowances}
                    onChange={(e) => setAdjForm({ ...adjForm, allowances: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Incentives (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.incentives}
                    onChange={(e) => setAdjForm({ ...adjForm, incentives: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Overtime Hours</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={adjForm.overtimeHours}
                    onChange={(e) => setAdjForm({ ...adjForm, overtimeHours: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bonus (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.bonus}
                    onChange={(e) => setAdjForm({ ...adjForm, bonus: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Other Earnings (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.otherEarnings}
                    onChange={(e) => setAdjForm({ ...adjForm, otherEarnings: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Advance Deduction (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.advanceSalaryDeduction}
                    onChange={(e) => setAdjForm({ ...adjForm, advanceSalaryDeduction: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Other Deductions (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.otherDeductions}
                    onChange={(e) => setAdjForm({ ...adjForm, otherDeductions: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={adjForm.remarks}
                    onChange={(e) => setAdjForm({ ...adjForm, remarks: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded"
                  />
                </div>
              </div>
              {adjustTarget.payrollStatus === 'Locked' && (
                <div>
                  <label className="block font-semibold text-red-700 mb-1">
                    Audit Correction Reason (Required for Locked Payroll) *
                  </label>
                  <input
                    type="text"
                    required
                    value={adjForm.correctionReason}
                    onChange={(e) => setAdjForm({ ...adjForm, correctionReason: e.target.value })}
                    className="w-full px-3 py-1.5 border border-red-300 rounded"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 font-semibold bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdj}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#07834B] text-white rounded cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingAdj ? 'Saving...' : 'Save Adjustment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment & Payment History Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <div>
                <h3 className="text-sm font-bold">
                  Salary Payment — {payTarget.employeeCode} ({payTarget.employeeName})
                </h3>
                <p className="text-xs text-slate-300 font-mono tabular-nums">
                  Net: ₹{formatInrAmount(payTarget.netPayableSalary)} • Paid: ₹
                  {formatInrAmount(payTarget.amountPaid)} • Balance: ₹{formatInrAmount(payTarget.balanceAmount)}
                </p>
              </div>
              <button type="button" onClick={() => setPayTarget(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {payTarget.balanceAmount > 0 && (
                <form onSubmit={handleSavePayment} className="space-y-3 bg-slate-50 border border-slate-200 p-4 rounded-lg">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Date *</label>
                      <input
                        type="date"
                        required
                        value={payForm.paymentDate}
                        onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Amount Paid (₹) *</label>
                      <input
                        type="number"
                        required
                        min={1}
                        max={payTarget.balanceAmount}
                        step="0.01"
                        value={payForm.amount}
                        onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Payment Mode *</label>
                      <select
                        value={payForm.paymentMode}
                        onChange={(e) => setPayForm({ ...payForm, paymentMode: e.target.value as PayrollPaymentMode })}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {PAYMENT_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Transaction / UTR Reference *</label>
                      <input
                        type="text"
                        required
                        value={payForm.transactionReference}
                        onChange={(e) => setPayForm({ ...payForm, transactionReference: e.target.value })}
                        placeholder="UTR / Cheque / Receipt No."
                        className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
                    <input
                      type="text"
                      value={payForm.remarks}
                      onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingPay}
                      className="px-4 py-2 font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] rounded cursor-pointer"
                    >
                      {savingPay ? 'Recording...' : 'Record Payment'}
                    </button>
                  </div>
                </form>
              )}

              <div>
                <h4 className="font-bold text-[#0B2D5C] mb-2">Recorded Payment History</h4>
                {payTarget.payments.length === 0 ? (
                  <div className="text-slate-500 py-4 text-center border border-slate-200 rounded">
                    No salary payments recorded for this month yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded">
                    {payTarget.payments.map((p) => (
                      <div key={p.id} className="p-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {p.paymentMode} — <span className="font-mono">{p.transactionReference}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.paymentDate} • By {p.recordedBy} {p.remarks ? `• ${p.remarks}` : ''}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-[#07834B] tabular-nums">
                          ₹{formatInrAmount(p.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Advance Salary Modal */}
      {advanceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">Record Staff Salary Advance</h3>
              <button type="button" onClick={() => setAdvanceModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAdvance} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Employee *</label>
                <select
                  required
                  value={advForm.staffId}
                  onChange={(e) => setAdvForm({ ...advForm, staffId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                >
                  <option value="">Select Employee</option>
                  {staffList
                    .filter((s) => s.status === 'Active')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.employeeCode} — {s.fullName}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={advForm.date}
                    onChange={(e) => setAdvForm({ ...advForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={advForm.amount}
                    onChange={(e) => setAdvForm({ ...advForm, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={advForm.paymentMode}
                    onChange={(e) => setAdvForm({ ...advForm, paymentMode: e.target.value as PayrollPaymentMode })}
                    className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UTR / Reference</label>
                  <input
                    type="text"
                    value={advForm.reference}
                    onChange={(e) => setAdvForm({ ...advForm, reference: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={advForm.reason}
                  onChange={(e) => setAdvForm({ ...advForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdvanceModalOpen(false)}
                  className="px-4 py-2 font-semibold bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdvance}
                  className="px-4 py-2 font-semibold bg-[#07834B] text-white rounded cursor-pointer"
                >
                  {savingAdvance ? 'Saving...' : 'Save Advance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Formula & Calculation Snapshot Breakdown Modal */}
      {breakdownTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <div>
                <h3 className="text-sm font-bold">
                  Payroll Formula &amp; OT/OD Breakdown — {breakdownTarget.employeeCode} ({breakdownTarget.employeeName})
                </h3>
                <p className="text-xs text-slate-300">
                  {formatSalaryMonthLabel(breakdownTarget.salaryMonth)} • Status: {breakdownTarget.payrollStatus}
                </p>
              </div>
              <button type="button" onClick={() => setBreakdownTarget(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {/* Separate Earnings & Deductions Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-[#0B2D5C] border-b border-slate-100 pb-1">
                    Separate Earning Components
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Basic / Base Salary</span>
                    <span className="font-mono tabular-nums font-semibold">₹{formatInrAmount(breakdownTarget.basicSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Allowances &amp; Incentives</span>
                    <span className="font-mono tabular-nums">
                      ₹{formatInrAmount(breakdownTarget.allowances + breakdownTarget.incentives)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#07834B]">
                    <span className="font-semibold">Overtime (OT) Wages</span>
                    <span className="font-mono tabular-nums font-bold">₹{formatInrAmount(breakdownTarget.overtimeAmount)}</span>
                  </div>
                  <div className="flex justify-between text-indigo-700">
                    <span className="font-semibold">Over Day (OD) Wages</span>
                    <span className="font-mono tabular-nums font-bold">₹{formatInrAmount(breakdownTarget.odAmount || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Bonus &amp; Other Earnings</span>
                    <span className="font-mono tabular-nums">
                      ₹{formatInrAmount(breakdownTarget.bonus + breakdownTarget.otherEarnings)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-[#0B2D5C]">
                    <span>Gross Earnings</span>
                    <span className="font-mono tabular-nums">₹{formatInrAmount(breakdownTarget.grossSalary)}</span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-red-800 border-b border-slate-100 pb-1">
                    Deductions &amp; Net Payable
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Absent / Unpaid Leave Deduction</span>
                    <span className="font-mono tabular-nums text-red-700">
                      ₹{formatInrAmount(breakdownTarget.absentDeduction + breakdownTarget.unpaidLeaveDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Advance Salary Deduction</span>
                    <span className="font-mono tabular-nums text-red-700">
                      ₹{formatInrAmount(breakdownTarget.advanceSalaryDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Other Deductions</span>
                    <span className="font-mono tabular-nums text-red-700">
                      ₹{formatInrAmount(breakdownTarget.otherDeductions)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 font-semibold text-red-700">
                    <span>Total Deductions</span>
                    <span className="font-mono tabular-nums">₹{formatInrAmount(breakdownTarget.totalDeductions)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-[#0B2D5C]">
                    <span>Net Payable Salary</span>
                    <span className="font-mono tabular-nums">₹{formatInrAmount(breakdownTarget.netPayableSalary)}</span>
                  </div>
                </div>
              </div>

              {/* OT & OD Exact Formulas */}
              {(() => {
                const snap = breakdownTarget.calculationSnapshot;
                const otHours = snap?.approvedOtHours ?? breakdownTarget.overtimeHours ?? 0;
                const effectiveOtRate =
                  snap && snap.ordinaryHourlyRate > 0
                    ? snap.ordinaryHourlyRate * (snap.otMultiplier || 2)
                    : otHours > 0
                    ? breakdownTarget.overtimeAmount / otHours
                    : 0;
                const weeklyOffOd = breakdownTarget.odWeeklyOffDays ?? snap?.odWeeklyOffDays ?? 0;
                const holidayOd = breakdownTarget.odHolidayDays ?? snap?.odHolidayDays ?? 0;
                const warnings = snap?.complianceWarnings || [];
                const isLocked = breakdownTarget.payrollStatus === 'Locked';
                const finalizedTimestamp = snap?.finalizedAt || breakdownTarget.lockedAt;
                const finalizedFormatted = finalizedTimestamp
                  ? new Date(finalizedTimestamp).toLocaleString('en-IN')
                  : 'Recorded';
                const computedFormatted = snap?.computedAt
                  ? new Date(snap.computedAt).toLocaleString('en-IN')
                  : '';

                return (
                  <>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-[#0B2D5C]">OT &amp; OD Calculation Formulas</div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <div className="font-semibold text-slate-800">Overtime (OT) Breakdown</div>
                          <div className="text-slate-600 font-mono text-[11px] mt-0.5 leading-relaxed">
                            {snap?.otFormulaSummary ||
                              `${Number(otHours).toFixed(2)}h × ₹${formatInrAmount(effectiveOtRate)}/hr = ₹${formatInrAmount(
                                breakdownTarget.overtimeAmount
                              )}`}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-1">
                            OT Day Equivalent: <strong>{breakdownTarget.otDayEquivalent ?? 0} Day(s)</strong> (Remainder:{' '}
                            <strong>{Number(breakdownTarget.remainingOtHours ?? 0).toFixed(2)}h</strong>) • Policy:{' '}
                            <span className="font-mono">{breakdownTarget.otDayEquivalentPolicy || 'informational'}</span>
                          </div>
                          <div className="text-[10px] text-[#07834B] font-semibold mt-0.5">
                            Zero double-payment invariant enforced: OT Day Equivalent never double-pays hours already paid as OT wages.
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-800">Over Day (OD) Breakdown</div>
                          <div className="text-slate-600 font-mono text-[11px] mt-0.5 leading-relaxed">
                            {snap?.odFormulaSummary ||
                              `${Number(breakdownTarget.approvedOdDays ?? 0).toFixed(2)} day(s) = ₹${formatInrAmount(
                                breakdownTarget.odAmount || 0
                              )}`}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-1">
                            Weekly Off OD: <strong>{Number(weeklyOffOd).toFixed(2)}d</strong> • Holiday OD:{' '}
                            <strong>{Number(holidayOd).toFixed(2)}d</strong>
                          </div>
                          <div className="text-[10px] text-[#07834B] font-semibold mt-0.5">
                            OD days are strictly separated from regular payable attendance and OT hours.
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Immutable Lock Snapshot Metadata (Frozen ONLY when Locked; Live Basis when Draft/Approved) */}
                    {snap && isLocked ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 space-y-1">
                        <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Frozen Payroll Calculation Snapshot</span>
                        </div>
                        <div className="text-[11px] text-emerald-800 font-mono">
                          Policy: {snap.policyName || 'Default Shift Policy'} • Locked At: {finalizedFormatted} • By:{' '}
                          {snap.finalizedBy || breakdownTarget.lockedBy || 'Super Admin'}
                        </div>
                        <div className="text-[11px] text-emerald-900">
                          Future shift setting edits will not alter this finalized salary record.
                        </div>
                      </div>
                    ) : snap ? (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="font-semibold text-slate-800">
                          Live Calculation Basis ({breakdownTarget.payrollStatus})
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono">
                          Policy: {snap.policyName || 'Default Shift Policy'} • Basis: {snap.basisDays} days / {snap.normalWorkingHours}h normal
                          {computedFormatted ? ` • Computed: ${computedFormatted}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Approve and Lock this payroll record to freeze an immutable calculation snapshot.
                        </div>
                      </div>
                    ) : null}

                    {/* Compliance Warnings if any */}
                    {warnings.length > 0 && (
                      <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-1">
                        <div className="font-bold text-amber-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Compliance Warnings</span>
                        </div>
                        {warnings.map((w, i) => (
                          <div key={i} className="text-[11px] text-amber-900">
                            • {w.message} {w.date ? `(${w.date})` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    generateSalarySlipPdf(breakdownTarget, staffById.get(breakdownTarget.staffId), {
                      companyName: companySettings.companyName,
                      address: companySettings.manufacturingUnitAddress || companySettings.address,
                      phone: companySettings.phone,
                      email: companySettings.email,
                      gstin: companySettings.gstin,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07834B] text-white font-semibold rounded cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBreakdownTarget(null)}
                  className="px-4 py-2 bg-slate-100 font-semibold rounded cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-App Finalize & Lock Confirmation Modal */}
      {lockConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-300" />
                <h3 className="text-sm font-bold">Confirm Payroll Finalization &amp; Lock</h3>
              </div>
              <button type="button" onClick={() => setLockConfirmTarget(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-700 leading-relaxed">
                You are about to finalize and lock payroll for{' '}
                <strong>
                  {lockConfirmTarget.employeeCode} — {lockConfirmTarget.employeeName}
                </strong>{' '}
                ({formatSalaryMonthLabel(lockConfirmTarget.salaryMonth)}).
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-1 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span>OT Wages ({Number(lockConfirmTarget.calculationSnapshot?.approvedOtHours ?? lockConfirmTarget.overtimeHours ?? 0).toFixed(2)}h):</span>
                  <span className="font-bold text-[#07834B]">₹{formatInrAmount(lockConfirmTarget.overtimeAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>OD Wages ({Number(lockConfirmTarget.approvedOdDays ?? 0).toFixed(2)}d):</span>
                  <span className="font-bold text-indigo-700">₹{formatInrAmount(lockConfirmTarget.odAmount || 0)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 text-xs font-bold text-[#0B2D5C]">
                  <span>Net Payable Salary:</span>
                  <span>₹{formatInrAmount(lockConfirmTarget.netPayableSalary)}</span>
                </div>
              </div>
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2.5">
                Locking freezes an immutable calculation snapshot so future shift/OT/OD policy changes cannot alter this month&apos;s salary. Any later override requires an explicit audit reason.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLockConfirmTarget(null)}
                  className="px-4 py-2 font-semibold bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={lockingId === lockConfirmTarget.id}
                  onClick={handleConfirmLockPayroll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#0B2D5C] hover:bg-[#092347] text-white rounded cursor-pointer disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{lockingId === lockConfirmTarget.id ? 'Locking...' : 'Finalize & Lock Payroll'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
