import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  ClipboardCheck,
  CalendarRange,
  Wallet,
  MapPin,
  CalendarDays,
  FileBarChart2,
  Settings,
  Clock,
  Timer,
  CalendarCheck2,
  UserCheck,
} from 'lucide-react';
import {
  AdministrationSettings,
  StaffMember,
  UnifiedUserProfile,
  UserSession,
  WebsiteSettings,
} from '../../../types';
import { api } from '../../../utils/api';
import { hasEmployeePermission } from '../../../utils/erpRbac';
import { canSessionAccessAdminProfiles } from '../../../utils/profileManagement';
import { DEFAULT_ADMINISTRATION_SETTINGS } from '../../../utils/staffAdmin';
import { StaffRegisterPanel } from './StaffRegisterPanel';
import { AttendanceRegisterPanel } from './AttendanceRegisterPanel';
import { SalaryPayrollPanel } from './SalaryPayrollPanel';
import { SiteLoginWorkLocationPanel } from './SiteLoginWorkLocationPanel';
import { LeaveHolidayPanel } from './LeaveHolidayPanel';
import { StaffReportsPanel } from './StaffReportsPanel';
import { AdministrationSettingsPanel } from './AdministrationSettingsPanel';
import { ShiftWorkingHoursPanel } from './ShiftWorkingHoursPanel';
import { OtOdDashboardPanel } from './OtOdDashboardPanel';
import { UserProfilesAdminPanel } from './UserProfilesAdminPanel';

export type AdministrationSectionKey =
  | 'adm-staff-register'
  | 'adm-daily-attendance'
  | 'adm-monthly-attendance'
  | 'adm-shift-settings'
  | 'adm-ot-dashboard'
  | 'adm-od-dashboard'
  | 'adm-salary-register'
  | 'adm-site-login'
  | 'adm-leave-holiday'
  | 'adm-staff-reports'
  | 'adm-settings'
  | 'adm-user-profiles';

interface AdministrationSuiteProps {
  section: AdministrationSectionKey;
  onSelectSection: (section: AdministrationSectionKey) => void;
  currentUser: UserSession;
  companySettings: WebsiteSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onOwnProfileUpdated?: (profile: UnifiedUserProfile) => void;
}

const SECTION_META: Array<{
  key: AdministrationSectionKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'adm-staff-register',
    label: 'Staff Register',
    subtitle: 'Employee Master Database, Profiles, Documents & Status Control',
    icon: Users,
  },
  {
    key: 'adm-daily-attendance',
    label: 'Daily Attendance Register',
    subtitle: 'Date-wise Marking, Immutable Register Time, OT/OD Verification & Audit Trail',
    icon: ClipboardCheck,
  },
  {
    key: 'adm-monthly-attendance',
    label: 'Monthly Attendance Register',
    subtitle: '1st–31st Calendar Grid, OT/OD Totals, Payable Days & Audited Corrections',
    icon: CalendarRange,
  },
  {
    key: 'adm-shift-settings',
    label: 'Shift & Working Hours Settings',
    subtitle: 'Shift Timings, Break Deduction, OT Thresholds, 9h Conversion & OD Compensation Rules',
    icon: Clock,
  },
  {
    key: 'adm-ot-dashboard',
    label: 'Overtime (OT) Dashboard',
    subtitle: 'OT Approvals, Day Equivalent Conversion, Compliance Alerts & Payable Reports',
    icon: Timer,
  },
  {
    key: 'adm-od-dashboard',
    label: 'Over Day (OD) Dashboard',
    subtitle: 'Weekly Off & Holiday Duty Approvals, Duplicate Guards & OD Wage Reports',
    icon: CalendarCheck2,
  },
  {
    key: 'adm-salary-register',
    label: 'Monthly Salary Register',
    subtitle: 'Automated Payroll with Separate OT/OD Earnings, Snapshots, Payments & PDF Slips',
    icon: Wallet,
  },
  {
    key: 'adm-site-login',
    label: 'Staff Site Login & Work Location',
    subtitle: 'Work Location Control, Website Login Authorization, Project Sites & Login Logs',
    icon: MapPin,
  },
  {
    key: 'adm-leave-holiday',
    label: 'Leave & Holiday Management',
    subtitle: 'Leave Requests, Automatic Attendance Sync, Balances & Holiday Calendar',
    icon: CalendarDays,
  },
  {
    key: 'adm-staff-reports',
    label: 'Staff Reports',
    subtitle: 'Exportable Administration Reports — Print, PDF & Excel (CSV)',
    icon: FileBarChart2,
  },
  {
    key: 'adm-settings',
    label: 'Administration Settings',
    subtitle: 'Payroll Formulas, Shift Rules, Leave Quotas & Default Staff Access Policies',
    icon: Settings,
  },
  {
    key: 'adm-user-profiles',
    label: 'User Management — User Profiles',
    subtitle: 'All Registered User Profiles, Photos, Account Status, Password Reset & Activity Logs',
    icon: UserCheck,
  },
];

export const AdministrationSuite: React.FC<AdministrationSuiteProps> = ({
  section,
  onSelectSection,
  currentUser,
  companySettings,
  onNotify,
  onOwnProfileUpdated,
}) => {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [adminSettings, setAdminSettings] = useState<AdministrationSettings>(DEFAULT_ADMINISTRATION_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshStaff = useCallback(async () => {
    try {
      const [staff, cfg] = await Promise.all([
        api.getAdminStaffList(),
        api.getAdministrationSettings().catch(() => DEFAULT_ADMINISTRATION_SETTINGS),
      ]);
      setStaffList(staff);
      setAdminSettings(cfg);
    } catch (err: any) {
      onNotify(err?.message || 'Could not load administration data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    refreshStaff();
  }, [refreshStaff]);

  // Real-time: when another admin session changes staff / master data, refresh automatically.
  useEffect(() => {
    const onAdminRefresh = () => {
      refreshStaff();
    };
    window.addEventListener('kk-admin-administration-refresh', onAdminRefresh);
    return () => window.removeEventListener('kk-admin-administration-refresh', onAdminRefresh);
  }, [refreshStaff]);

  const activeMeta = SECTION_META.find((m) => m.key === section) || SECTION_META[0];
  const ActiveIcon = activeMeta.icon;

  const canManageStaff = hasEmployeePermission(currentUser, 'admin_staff.manage');
  const canApprovePayroll = hasEmployeePermission(currentUser, 'admin_payroll.approve');
  const canPayPayroll = hasEmployeePermission(currentUser, 'admin_payroll.pay');
  const canApproveOtOd = hasEmployeePermission(currentUser, 'admin_ot_od.approve');
  const canViewUserProfiles = canSessionAccessAdminProfiles(currentUser, 'view');
  const visibleSections = SECTION_META.filter(
    (item) => item.key !== 'adm-user-profiles' || canViewUserProfiles
  );

  return (
    <div className="space-y-5">
      {/* Corporate Administration Header */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-[#0B2D5C] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#07834B] flex items-center justify-center shrink-0">
              <ActiveIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                ADMINISTRATION • KITCHKRAFT INDUSTRIES PVT. LTD.
              </div>
              <h2 className="text-lg font-bold tracking-tight">{activeMeta.label}</h2>
              <p className="text-xs text-slate-300">{activeMeta.subtitle}</p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-300 font-mono tabular-nums">
            {staffList.length} Registered Staff
          </div>
        </div>

        {/* Quick Section Switcher Bar */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center gap-1.5 overflow-x-auto">
          {visibleSections.map((item) => {
            const Icon = item.icon;
            const isActive = item.key === section;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectSection(item.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#0B2D5C] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-[#0B2D5C]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Submodule Content */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg py-16 text-center text-xs text-slate-500">
          Loading Administration module...
        </div>
      ) : (
        <>
          {section === 'adm-staff-register' && (
            <StaffRegisterPanel
              staffList={staffList}
              canManage={canManageStaff}
              onRefresh={refreshStaff}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-daily-attendance' && (
            <AttendanceRegisterPanel
              mode="daily"
              staffList={staffList}
              settings={adminSettings}
              canApproveOtOd={canApproveOtOd}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-monthly-attendance' && (
            <AttendanceRegisterPanel
              mode="monthly"
              staffList={staffList}
              settings={adminSettings}
              canApproveOtOd={canApproveOtOd}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-shift-settings' && (
            <ShiftWorkingHoursPanel
              settings={adminSettings}
              staffList={staffList}
              onUpdated={(next) => setAdminSettings(next)}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-ot-dashboard' && (
            <OtOdDashboardPanel
              mode="ot"
              staffList={staffList}
              companySettings={companySettings}
              canApprove={canApproveOtOd}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-od-dashboard' && (
            <OtOdDashboardPanel
              mode="od"
              staffList={staffList}
              companySettings={companySettings}
              canApprove={canApproveOtOd}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-salary-register' && (
            <SalaryPayrollPanel
              staffList={staffList}
              companySettings={companySettings}
              canApprove={canApprovePayroll}
              canPay={canPayPayroll}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-site-login' && (
            <SiteLoginWorkLocationPanel
              staffList={staffList}
              onRefreshStaff={refreshStaff}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-leave-holiday' && (
            <LeaveHolidayPanel staffList={staffList} settings={adminSettings} onNotify={onNotify} />
          )}
          {section === 'adm-staff-reports' && (
            <StaffReportsPanel
              staffList={staffList}
              companySettings={companySettings}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-settings' && (
            <AdministrationSettingsPanel
              settings={adminSettings}
              onUpdated={(next) => setAdminSettings(next)}
              onNotify={onNotify}
            />
          )}
          {section === 'adm-user-profiles' && canViewUserProfiles && (
            <UserProfilesAdminPanel
              currentUser={currentUser}
              onNotify={onNotify}
              onOwnProfileUpdated={onOwnProfileUpdated}
            />
          )}
        </>
      )}
    </div>
  );
};
