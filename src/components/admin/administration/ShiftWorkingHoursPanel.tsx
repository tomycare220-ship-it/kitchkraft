import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Plus, Save, ShieldCheck, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  AdministrationSettings,
  EstablishmentType,
  OdPaymentMode,
  OtDayEquivalentPolicy,
  ShiftPolicyConfig,
  StaffMember,
  StaffWorkLocation,
  WeeklyOffDay,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  DEFAULT_SHIFT_POLICY,
  computeScheduledShiftHours,
  getNormalizedDefaultShiftPolicy,
} from '../../../utils/otOdPayroll';
import { STAFF_DEPARTMENTS, STAFF_WORK_LOCATIONS, WEEKLY_OFF_DAYS } from '../../../utils/staffAdmin';

interface ShiftWorkingHoursPanelProps {
  settings: AdministrationSettings;
  staffList: StaffMember[];
  onUpdated: (next: AdministrationSettings) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ShiftWorkingHoursPanel: React.FC<ShiftWorkingHoursPanelProps> = ({
  settings,
  staffList,
  onUpdated,
  onNotify,
}) => {
  const [defaultPolicy, setDefaultPolicy] = useState<ShiftPolicyConfig>(() =>
    getNormalizedDefaultShiftPolicy(settings)
  );
  const [overrides, setOverrides] = useState<ShiftPolicyConfig[]>(() => settings.shiftPolicies || []);
  const [payrollStartDay, setPayrollStartDay] = useState<number>(settings.payrollPeriodStartDay || 1);
  const [payrollEndDay, setPayrollEndDay] = useState<number>(settings.payrollPeriodEndDay || 31);
  const [otCarryForwardEnabled, setOtCarryForwardEnabled] = useState<boolean>(
    settings.otCarryForwardEnabled !== false
  );
  const [weeklyOffPaid, setWeeklyOffPaid] = useState<boolean>(settings.weeklyOffPaid !== false);
  const [holidayPaid, setHolidayPaid] = useState<boolean>(settings.holidayPaid !== false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setDefaultPolicy(getNormalizedDefaultShiftPolicy(settings));
    setOverrides(settings.shiftPolicies || []);
    setPayrollStartDay(settings.payrollPeriodStartDay || 1);
    setPayrollEndDay(settings.payrollPeriodEndDay || 31);
    setOtCarryForwardEnabled(settings.otCarryForwardEnabled !== false);
    setWeeklyOffPaid(settings.weeklyOffPaid !== false);
    setHolidayPaid(settings.holidayPaid !== false);
  }, [settings]);

  const shiftPreview = useMemo(
    () =>
      computeScheduledShiftHours(
        defaultPolicy.shiftStartTime,
        defaultPolicy.shiftEndTime,
        defaultPolicy.breakDurationMinutes
      ),
    [defaultPolicy.shiftStartTime, defaultPolicy.shiftEndTime, defaultPolicy.breakDurationMinutes]
  );

  const toggleWeeklyOff = (day: WeeklyOffDay) => {
    if (day === 'None') {
      setDefaultPolicy((p) => ({ ...p, weeklyOffDays: [] }));
      return;
    }
    setDefaultPolicy((p) => {
      const current = new Set(p.weeklyOffDays || []);
      if (current.has(day)) current.delete(day);
      else current.add(day);
      return { ...p, weeklyOffDays: Array.from(current) };
    });
  };

  const addOverridePolicy = () => {
    const next: ShiftPolicyConfig = {
      ...defaultPolicy,
      id: `shift-ovr-${Date.now()}`,
      name: `Department Shift Override #${overrides.length + 1}`,
      scope: 'department',
      targetDepartment: STAFF_DEPARTMENTS[1] || 'Manufacturing & Fabrication',
      targetLocation: undefined,
      targetStaffId: undefined,
      isActive: true,
    };
    setOverrides((prev) => [...prev, next]);
  };

  const updateOverride = (idx: number, patch: Partial<ShiftPolicyConfig>) => {
    setOverrides((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const removeOverride = (idx: number) => {
    setOverrides((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      const updated = await api.updateShiftSettings({
        defaultShiftStart: defaultPolicy.shiftStartTime,
        defaultShiftEnd: defaultPolicy.shiftEndTime,
        standardDailyHours: defaultPolicy.normalWorkingHours,
        overtimeHourlyMultiplier: defaultPolicy.otMultiplier,
        weeklyOffPaid,
        holidayPaid,
        payrollPeriodStartDay: payrollStartDay,
        payrollPeriodEndDay: payrollEndDay,
        otCarryForwardEnabled,
        defaultShiftPolicy: defaultPolicy,
        shiftPolicies: overrides,
      });
      onUpdated(updated);
      setSavedNotice('Shift, Working Hours, OT/OD & Labour Compliance settings saved to database.');
      onNotify('Shift & Working Hours settings saved and applied across Attendance & Payroll.');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save shift settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 text-xs">
      {savedNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 flex items-center gap-2 text-emerald-900 font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-[#07834B] shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Live Shift Formula Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-500">Configured Shift Window</div>
          <div className="text-base font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
            {defaultPolicy.shiftStartTime} – {defaultPolicy.shiftEndTime}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            {shiftPreview.elapsedHours.toFixed(2)}h elapsed
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-500">Unpaid Break Deduction</div>
          <div className="text-base font-bold text-slate-800 font-mono tabular-nums mt-0.5">
            {defaultPolicy.breakDurationMinutes} min
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            ({shiftPreview.breakHours.toFixed(2)}h excluded)
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-500">Net Scheduled Work Time</div>
          <div className="text-base font-bold text-[#07834B] font-mono tabular-nums mt-0.5">
            {shiftPreview.scheduledWorkingHours.toFixed(2)} hrs / day
          </div>
          <div className="text-[11px] text-slate-500">
            Normal threshold: <span className="font-mono">{defaultPolicy.normalWorkingHours}h</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-500">OT Rate &amp; Conversion</div>
          <div className="text-base font-bold text-[#0B2D5C] font-mono tabular-nums mt-0.5">
            {defaultPolicy.otMultiplier}x • {defaultPolicy.otConversionHours}h = 1 Day
          </div>
          <div className="text-[11px] text-slate-500">
            {defaultPolicy.otDayEquivalentPolicy === 'informational'
              ? 'Day Eq. Informational (No Double Pay)'
              : 'Split Day + Remaining Hour (No Double Pay)'}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase text-slate-500">OD Compensation Policy</div>
          <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
            WO {defaultPolicy.odWeeklyOffMultiplier}x / Hol {defaultPolicy.odHolidayMultiplier}x
          </div>
          <div className="text-[11px] text-slate-500">
            {defaultPolicy.odEnabled ? 'Over Day Active' : 'Over Day Disabled'}
          </div>
        </div>
      </div>

      {/* Section 1: Company Default Shift & Working Hours */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0B2D5C]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">
              1. Company Default Shift, Break &amp; Working Days
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              setDefaultPolicy((p) => ({
                ...p,
                normalWorkingHours: shiftPreview.scheduledWorkingHours || 8,
                dailyOtThresholdHours: shiftPreview.scheduledWorkingHours || 8,
              }))
            }
            className="text-[11px] font-semibold text-[#07834B] hover:underline cursor-pointer"
          >
            Sync Normal Hours to Net Shift ({shiftPreview.scheduledWorkingHours}h)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Shift Start Time</label>
            <input
              type="time"
              value={defaultPolicy.shiftStartTime}
              onChange={(e) => setDefaultPolicy({ ...defaultPolicy, shiftStartTime: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Shift End Time</label>
            <input
              type="time"
              value={defaultPolicy.shiftEndTime}
              onChange={(e) => setDefaultPolicy({ ...defaultPolicy, shiftEndTime: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Unpaid Break Duration (Minutes)</label>
            <input
              type="number"
              min={0}
              max={240}
              step={5}
              value={defaultPolicy.breakDurationMinutes}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, breakDurationMinutes: Math.max(0, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Normal Working Hours (After Break)</label>
            <input
              type="number"
              min={1}
              max={16}
              step="0.25"
              value={defaultPolicy.normalWorkingHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, normalWorkingHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Weekly Working Days</label>
            <input
              type="number"
              min={1}
              max={7}
              value={defaultPolicy.weeklyWorkingDays}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, weeklyWorkingDays: Math.min(7, Math.max(1, Number(e.target.value))) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payroll Period Start Day</label>
            <input
              type="number"
              min={1}
              max={28}
              value={payrollStartDay}
              onChange={(e) => setPayrollStartDay(Math.min(28, Math.max(1, Number(e.target.value))))}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payroll Period End Day</label>
            <input
              type="number"
              min={1}
              max={31}
              value={payrollEndDay}
              onChange={(e) => setPayrollEndDay(Math.min(31, Math.max(1, Number(e.target.value))))}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div className="flex flex-col justify-center gap-2 pt-2">
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={weeklyOffPaid}
                onChange={(e) => setWeeklyOffPaid(e.target.checked)}
              />
              <span>Weekly Off Days Paid</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={holidayPaid}
                onChange={(e) => setHolidayPaid(e.target.checked)}
              />
              <span>Declared Paid Holidays Paid</span>
            </label>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1.5">Company Weekly Off Days</label>
          <div className="flex flex-wrap gap-1.5">
            {WEEKLY_OFF_DAYS.filter((d) => d !== 'None').map((day) => {
              const active = (defaultPolicy.weeklyOffDays || []).includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleWeeklyOff(day)}
                  className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-[#0B2D5C]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 2: Overtime (OT) Rules & 9-Hour Conversion */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-2">
          2. Overtime (OT) Thresholds, Statutory Rate &amp; 9-Hour Conversion
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Daily OT Threshold (Hours)</label>
            <input
              type="number"
              min={1}
              max={16}
              step="0.25"
              value={defaultPolicy.dailyOtThresholdHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, dailyOtThresholdHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Weekly OT Threshold (Hours)</label>
            <input
              type="number"
              min={1}
              max={84}
              step="0.5"
              value={defaultPolicy.weeklyOtThresholdHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, weeklyOtThresholdHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">OT Wage Multiplier (Statutory 2x Default)</label>
            <input
              type="number"
              min={1}
              max={5}
              step="0.25"
              value={defaultPolicy.otMultiplier}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, otMultiplier: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
            {defaultPolicy.otMultiplier < 2 && (
              <div className="text-[10px] text-amber-700 mt-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>Verify compliance: statutory Indian OT rate is commonly 2.0x ordinary wages.</span>
              </div>
            )}
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">OT Hour-to-Day Conversion (Hours = 1 Day)</label>
            <input
              type="number"
              min={1}
              max={24}
              step="0.5"
              value={defaultPolicy.otConversionHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, otConversionHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">OT Day Equivalent Payroll Policy</label>
            <select
              value={defaultPolicy.otDayEquivalentPolicy}
              onChange={(e) =>
                setDefaultPolicy({
                  ...defaultPolicy,
                  otDayEquivalentPolicy: e.target.value as OtDayEquivalentPolicy,
                })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            >
              <option value="informational">
                Informational Tracking Only (All approved OT paid hourly — prevents double payment)
              </option>
              <option value="additional_paid_day">
                Split Payout (Converted OT Days + Remaining OT Hours separately — zero double payment)
              </option>
            </select>
          </div>
          <div className="md:col-span-2 flex flex-col justify-center gap-2 pt-2">
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={defaultPolicy.otApprovalRequired}
                onChange={(e) => setDefaultPolicy({ ...defaultPolicy, otApprovalRequired: e.target.checked })}
              />
              <span>Require Manager / Super Admin Approval before OT enters Payroll</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={defaultPolicy.otConsentRequired}
                onChange={(e) => setDefaultPolicy({ ...defaultPolicy, otConsentRequired: e.target.checked })}
              />
              <span>Flag missing Employee OT Consent confirmation</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={otCarryForwardEnabled}
                onChange={(e) => setOtCarryForwardEnabled(e.target.checked)}
              />
              <span>Carry Forward Remaining OT Hours to Next Month Conversion Balance</span>
            </label>
          </div>
        </div>
      </div>

      {/* Section 3: Over Day (OD) Policy */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-2">
          3. Over Day (OD) Eligibility &amp; Compensation Rules (Weekly Off &amp; Holiday Work)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div className="flex flex-col justify-center gap-2">
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={defaultPolicy.odEnabled}
                onChange={(e) => setDefaultPolicy({ ...defaultPolicy, odEnabled: e.target.checked })}
              />
              <span>Enable Over Day (OD) Tracking</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={defaultPolicy.odPartialProRataEnabled}
                onChange={(e) => setDefaultPolicy({ ...defaultPolicy, odPartialProRataEnabled: e.target.checked })}
              />
              <span>Allow Partial-Day Pro-Rata OD Credit</span>
            </label>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">OD Payment Mode</label>
            <select
              value={defaultPolicy.odPaymentMode}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, odPaymentMode: e.target.value as OdPaymentMode })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            >
              <option value="holiday_double_wage">Weekly Off (1x) + Holiday Compensation (2x)</option>
              <option value="one_additional_day">1x Additional Daily Wage</option>
              <option value="custom_multiplier">Custom Daily Multipliers</option>
              <option value="fixed_daily_rate">Fixed Configured OD Daily Rate (₹)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Weekly Off OD Multiplier</label>
            <input
              type="number"
              min={0}
              max={5}
              step="0.25"
              value={defaultPolicy.odWeeklyOffMultiplier}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, odWeeklyOffMultiplier: Math.max(0, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Declared Holiday OD Multiplier</label>
            <input
              type="number"
              min={0}
              max={5}
              step="0.25"
              value={defaultPolicy.odHolidayMultiplier}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, odHolidayMultiplier: Math.max(0, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          {defaultPolicy.odPaymentMode === 'fixed_daily_rate' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Custom Fixed OD Daily Rate (₹)</label>
              <input
                type="number"
                min={0}
                value={defaultPolicy.odCustomDailyRate || 0}
                onChange={(e) =>
                  setDefaultPolicy({ ...defaultPolicy, odCustomDailyRate: Math.max(0, Number(e.target.value)) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
              />
            </div>
          )}
        </div>
      </div>

      {/* Section 4: Indian Central & Bihar Labour Compliance Guardrails */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <ShieldCheck className="w-4 h-4 text-[#07834B]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">
            4. Indian Central &amp; Bihar Labour Compliance Guardrails (Active Warning Thresholds)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Establishment Type</label>
            <select
              value={defaultPolicy.establishmentType}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, establishmentType: e.target.value as EstablishmentType })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            >
              <option value="factory">Factory / Manufacturing Unit</option>
              <option value="shop_commercial">Shop &amp; Commercial Establishment</option>
              <option value="custom">Custom Establishment Policy</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Jurisdiction</label>
            <select
              value={defaultPolicy.stateJurisdiction}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, stateJurisdiction: e.target.value as any })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            >
              <option value="Bihar">Bihar State + Central</option>
              <option value="Central">Central Labour Code</option>
              <option value="Custom">Custom Rules</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Daily Max Legal Hours</label>
            <input
              type="number"
              min={4}
              max={16}
              step="0.5"
              value={defaultPolicy.dailyLegalMaxHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, dailyLegalMaxHours: Math.max(4, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Weekly Max Legal Hours</label>
            <input
              type="number"
              min={20}
              max={84}
              value={defaultPolicy.weeklyLegalMaxHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, weeklyLegalMaxHours: Math.max(20, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Monthly OT Cap (Hours)</label>
            <input
              type="number"
              min={1}
              max={200}
              value={defaultPolicy.otMonthlyMaxHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, otMonthlyMaxHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Quarterly OT Cap (Hours)</label>
            <input
              type="number"
              min={1}
              max={500}
              value={defaultPolicy.otQuarterlyMaxHours}
              onChange={(e) =>
                setDefaultPolicy({ ...defaultPolicy, otQuarterlyMaxHours: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
        </div>
      </div>

      {/* Section 5: Department / Location / Employee Shift Policy Overrides */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">
              5. Department, Work Location &amp; Employee-Specific Shift Overrides
            </h3>
            <p className="text-[11px] text-slate-500">
              Precedence: Employee Override &gt; Work Location Override &gt; Department Override &gt; Company Default.
            </p>
          </div>
          <button
            type="button"
            onClick={addOverridePolicy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B2D5C] text-white rounded font-semibold hover:bg-[#092347] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Shift Override</span>
          </button>
        </div>

        {overrides.length === 0 ? (
          <div className="py-6 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
            All departments, locations, and employees currently inherit the Company Default Shift Policy.
          </div>
        ) : (
          <div className="space-y-3">
            {overrides.map((ovr, idx) => (
              <div key={ovr.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={ovr.name}
                    onChange={(e) => updateOverride(idx, { name: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded bg-white font-semibold text-slate-800 w-72"
                  />
                  <button
                    type="button"
                    onClick={() => removeOverride(idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-red-700 hover:bg-red-50 rounded cursor-pointer font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Scope</label>
                    <select
                      value={ovr.scope}
                      onChange={(e) =>
                        updateOverride(idx, {
                          scope: e.target.value as ShiftPolicyConfig['scope'],
                          targetDepartment: e.target.value === 'department' ? STAFF_DEPARTMENTS[0] : undefined,
                          targetLocation: e.target.value === 'location' ? STAFF_WORK_LOCATIONS[0] : undefined,
                          targetStaffId: e.target.value === 'employee' ? staffList[0]?.id : undefined,
                        })
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="department">Department</option>
                      <option value="location">Work Location</option>
                      <option value="employee">Specific Employee</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Target</label>
                    {ovr.scope === 'department' && (
                      <select
                        value={ovr.targetDepartment || ''}
                        onChange={(e) => updateOverride(idx, { targetDepartment: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {STAFF_DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    )}
                    {ovr.scope === 'location' && (
                      <select
                        value={ovr.targetLocation || ''}
                        onChange={(e) => updateOverride(idx, { targetLocation: e.target.value as StaffWorkLocation })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {STAFF_WORK_LOCATIONS.map((loc) => (
                          <option key={loc} value={loc}>
                            {loc}
                          </option>
                        ))}
                      </select>
                    )}
                    {ovr.scope === 'employee' && (
                      <select
                        value={ovr.targetStaffId || ''}
                        onChange={(e) => updateOverride(idx, { targetStaffId: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {staffList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.employeeCode} — {s.fullName}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Start – End</label>
                    <div className="flex items-center gap-1">
                      <input
                        type="time"
                        value={ovr.shiftStartTime}
                        onChange={(e) => updateOverride(idx, { shiftStartTime: e.target.value })}
                        className="w-full px-1.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                      <input
                        type="time"
                        value={ovr.shiftEndTime}
                        onChange={(e) => updateOverride(idx, { shiftEndTime: e.target.value })}
                        className="w-full px-1.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Break (m) / Normal (h)</label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={ovr.breakDurationMinutes}
                        onChange={(e) => updateOverride(idx, { breakDurationMinutes: Number(e.target.value) })}
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                      <input
                        type="number"
                        min={1}
                        step="0.5"
                        value={ovr.normalWorkingHours}
                        onChange={(e) => updateOverride(idx, { normalWorkingHours: Number(e.target.value) })}
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">OT Mult / Conv (h)</label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        step="0.25"
                        value={ovr.otMultiplier}
                        onChange={(e) => updateOverride(idx, { otMultiplier: Number(e.target.value) })}
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                      <input
                        type="number"
                        min={1}
                        step="0.5"
                        value={ovr.otConversionHours}
                        onChange={(e) => updateOverride(idx, { otConversionHours: Number(e.target.value) })}
                        className="w-1/2 px-2 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Save Changes Bar */}
      <div className="flex items-center justify-end gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <button
          type="button"
          onClick={() => setDefaultPolicy({ ...DEFAULT_SHIFT_POLICY })}
          className="px-4 py-2 border border-slate-300 rounded-md font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Reset Default 09:00–18:00 Policy
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 text-white font-semibold rounded-md cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Shift Settings...' : 'Save Changes'}</span>
        </button>
      </div>
    </form>
  );
};
