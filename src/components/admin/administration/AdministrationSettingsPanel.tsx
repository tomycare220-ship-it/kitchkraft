import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { AdministrationSettings, StaffSelfPermission } from '../../../types';
import { api } from '../../../utils/api';
import { STAFF_SELF_PERMISSIONS } from '../../../utils/staffAdmin';

interface AdministrationSettingsPanelProps {
  settings: AdministrationSettings;
  onUpdated: (next: AdministrationSettings) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdministrationSettingsPanel: React.FC<AdministrationSettingsPanelProps> = ({
  settings,
  onUpdated,
  onNotify,
}) => {
  const [form, setForm] = useState<AdministrationSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const toggleDefaultPerm = (perm: StaffSelfPermission) => {
    setForm((prev) => {
      const set = new Set(prev.defaultStaffSelfPermissions || []);
      if (set.has(perm)) set.delete(perm);
      else set.add(perm);
      return { ...prev, defaultStaffSelfPermissions: Array.from(set) };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateAdministrationSettings(form);
      onUpdated(updated);
      onNotify('Administration payroll, attendance, and security settings saved.');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save administration settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-5 space-y-6 text-xs">
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
          Payroll Calculation Rules
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Monthly Working Days Basis</label>
            <select
              value={form.workingDaysBasis}
              onChange={(e) => setForm({ ...form, workingDaysBasis: e.target.value as any })}
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            >
              <option value="calendar_days">Actual Calendar Days (28/30/31)</option>
              <option value="fixed_30">Fixed 30 Days</option>
              <option value="fixed_26">Fixed 26 Working Days</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Half-Day Deduction Ratio</label>
            <input
              type="number"
              min={0}
              max={1}
              step="0.1"
              value={form.halfDayDeductionRatio}
              onChange={(e) => setForm({ ...form, halfDayDeductionRatio: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Overtime Hourly Multiplier</label>
            <input
              type="number"
              min={1}
              max={5}
              step="0.25"
              value={form.overtimeHourlyMultiplier}
              onChange={(e) => setForm({ ...form, overtimeHourlyMultiplier: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.weeklyOffPaid}
              onChange={(e) => setForm({ ...form, weeklyOffPaid: e.target.checked })}
            />
            <span>Weekly Off Days are Paid</span>
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.holidayPaid}
              onChange={(e) => setForm({ ...form, holidayPaid: e.target.checked })}
            />
            <span>Company Holidays are Paid</span>
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoRevokeWebsiteLoginOnTransfer}
              onChange={(e) => setForm({ ...form, autoRevokeWebsiteLoginOnTransfer: e.target.checked })}
            />
            <span>Auto-Revoke Website Login on Transfer</span>
          </label>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
          Attendance, Shift & Annual Leave Quotas
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Standard Daily Working Hours</label>
            <input
              type="number"
              min={4}
              max={16}
              value={form.standardDailyHours}
              onChange={(e) => setForm({ ...form, standardDailyHours: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Default Shift Start</label>
            <input
              type="time"
              value={form.defaultShiftStart}
              onChange={(e) => setForm({ ...form, defaultShiftStart: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Default Shift End</label>
            <input
              type="time"
              value={form.defaultShiftEnd}
              onChange={(e) => setForm({ ...form, defaultShiftEnd: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Annual Paid Leave Quota</label>
            <input
              type="number"
              min={0}
              value={form.annualPaidLeaveQuota}
              onChange={(e) => setForm({ ...form, annualPaidLeaveQuota: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Annual Casual Leave Quota</label>
            <input
              type="number"
              min={0}
              value={form.annualCasualLeaveQuota}
              onChange={(e) => setForm({ ...form, annualCasualLeaveQuota: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Annual Sick Leave Quota</label>
            <input
              type="number"
              min={0}
              value={form.annualSickLeaveQuota}
              onChange={(e) => setForm({ ...form, annualSickLeaveQuota: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
            />
          </div>
          <label className="flex items-center gap-2 font-semibold text-slate-700 md:col-span-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.allowStaffSelfAttendanceGlobally}
              onChange={(e) => setForm({ ...form, allowStaffSelfAttendanceGlobally: e.target.checked })}
            />
            <span>Allow all active Website Staff to mark Self Check-in / Check-out (can also be enabled per-staff)</span>
          </label>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
          Default Staff Self-Portal Permissions (For Newly Added Staff)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {STAFF_SELF_PERMISSIONS.map((perm) => (
            <label
              key={perm.key}
              className="flex items-start gap-2 p-2.5 border border-slate-200 rounded cursor-pointer"
            >
              <input
                type="checkbox"
                checked={(form.defaultStaffSelfPermissions || []).includes(perm.key)}
                onChange={() => toggleDefaultPerm(perm.key)}
                className="mt-0.5"
              />
              <div>
                <div className="font-semibold text-slate-800">{perm.label}</div>
                <div className="text-[10px] text-slate-500">{perm.description}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-3 border-t border-slate-200">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#07834B] hover:bg-[#066c3e] text-white font-semibold rounded-md cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Settings...' : 'Save Administration Settings'}</span>
        </button>
      </div>
    </form>
  );
};
