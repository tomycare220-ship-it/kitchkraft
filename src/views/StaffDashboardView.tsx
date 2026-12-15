import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  User,
  ClipboardCheck,
  CalendarRange,
  Wallet,
  Briefcase,
  CalendarDays,
  LogOut,
  RefreshCw,
  Download,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Send,
  Globe,
  ShieldCheck,
  Building2,
  Timer,
  CalendarCheck2,
} from 'lucide-react';
import {
  DailyAttendanceRecord,
  HolidayRecord,
  LeaveRequestRecord,
  LeaveType,
  MonthlyAttendanceSummaryRow,
  MonthlySalaryRecord,
  ProjectSiteAssignment,
  StaffMember,
  StaffOtOdSelfSummary,
  UnifiedUserProfile,
  UserSession,
} from '../types';
import { api } from '../utils/api';
import {
  LEAVE_TYPES,
  formatInrAmount,
  formatSalaryMonthLabel,
  generateSalarySlipPdf,
} from '../utils/staffAdmin';
import { Logo } from '../components/brand/Logo';
import { HeaderUserControls } from '../components/profile/HeaderUserControls';
import { MyProfilePanel } from '../components/profile/MyProfilePanel';

interface StaffDashboardViewProps {
  currentUser: UserSession;
  onLogout: () => void;
  onNavigateWebsite: () => void;
  onProfileSynced?: (profile: UnifiedUserProfile) => void;
}

type StaffTabKey =
  | 'profile'
  | 'attendance'
  | 'ot_od'
  | 'monthly_attendance'
  | 'salary'
  | 'work_sites'
  | 'leave';

const STATUS_SHORT: Record<string, { code: string; cls: string }> = {
  Present: { code: 'P', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  Absent: { code: 'A', cls: 'bg-red-100 text-red-800 border-red-200' },
  'Half Day': { code: 'HD', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  'Paid Leave': { code: 'PL', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  'Unpaid Leave': { code: 'UL', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  'Weekly Off': { code: 'WO', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  Holiday: { code: 'H', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  'Work From Site': { code: 'WS', cls: 'bg-teal-100 text-teal-800 border-teal-200' },
  'Work From Office': { code: 'WO', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'Work From Manufacturing Unit': { code: 'MFG', cls: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  'Work From Market': { code: 'MKT', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
};

export const StaffDashboardView: React.FC<StaffDashboardViewProps> = ({
  currentUser,
  onLogout,
  onNavigateWebsite,
  onProfileSynced,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [profile, setProfile] = useState<Partial<StaffMember>>({});
  const [selfPermissions, setSelfPermissions] = useState<string[]>([]);
  const [canSelfCheckIn, setCanSelfCheckIn] = useState(false);
  const [dailyAttendance, setDailyAttendance] = useState<DailyAttendanceRecord[]>([]);
  const [monthlyAttendance, setMonthlyAttendance] = useState<MonthlyAttendanceSummaryRow | null>(null);
  const [salaries, setSalaries] = useState<MonthlySalaryRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRecord[]>([]);
  const [assignedSites, setAssignedSites] = useState<ProjectSiteAssignment[]>([]);
  const [holidays, setHolidays] = useState<HolidayRecord[]>([]);
  const [assignedWorkNotes, setAssignedWorkNotes] = useState('');
  const [companyInfo, setCompanyInfo] = useState<{
    companyName: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
  }>({ companyName: 'KITCHKRAFT INDUSTRIES PVT. LTD.' });

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [markingAttendance, setMarkingAttendance] = useState(false);
  const [checkInRemarks, setCheckInRemarks] = useState('');

  // Leave request form state
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual Leave');
  const [leaveFrom, setLeaveFrom] = useState(now.toISOString().slice(0, 10));
  const [leaveTo, setLeaveTo] = useState(now.toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // My OT & OD self-service state
  const [otOdMonth, setOtOdMonth] = useState(now.toISOString().slice(0, 7));
  const [otOdSummary, setOtOdSummary] = useState<StaffOtOdSelfSummary | null>(null);
  const [loadingOtOd, setLoadingOtOd] = useState(false);
  const [otOdReqDate, setOtOdReqDate] = useState(now.toISOString().slice(0, 10));
  const [otOdReqType, setOtOdReqType] = useState<'ot' | 'od'>('ot');
  const [otOdReqIn, setOtOdReqIn] = useState('09:00');
  const [otOdReqOut, setOtOdReqOut] = useState('20:00');
  const [otOdReqReason, setOtOdReqReason] = useState('');
  const [otOdConsent, setOtOdConsent] = useState(true);
  const [submittingOtOd, setSubmittingOtOd] = useState(false);

  const [activeTab, setActiveTab] = useState<StaffTabKey>('profile');

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setBanner({ text, type });
    setTimeout(() => setBanner(null), 5000);
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStaffSelfDashboard();
      setProfile(data.profile || {});
      setSelfPermissions(data.selfPermissions || []);
      setCanSelfCheckIn(Boolean(data.canSelfCheckIn));
      setDailyAttendance(data.dailyAttendance || []);
      setMonthlyAttendance(data.monthlyAttendance || null);
      setSalaries(data.salaries || []);
      setLeaveRequests(data.leaveRequests || []);
      setAssignedSites(data.assignedSites || []);
      setHolidays(data.holidays || []);
      setAssignedWorkNotes(data.assignedWorkNotes || '');
      if (data.companySettings) setCompanyInfo(data.companySettings);
      if ((data as any).otOdSummary) setOtOdSummary((data as any).otOdSummary);
    } catch (err: any) {
      setError(
        err?.message ||
          'Unable to access Staff Dashboard. Your session may have expired or your Website Login access was updated by Super Admin.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOtOdMonth = useCallback(async (monthStr: string) => {
    setOtOdMonth(monthStr);
    setLoadingOtOd(true);
    try {
      const summary = await api.getStaffSelfOtOdSummary(monthStr);
      setOtOdSummary(summary);
    } catch (err: any) {
      showNotice(err?.message || 'Could not load OT/OD summary.', 'error');
    } finally {
      setLoadingOtOd(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const hasPerm = useCallback(
    (perm: string) => selfPermissions.includes(perm),
    [selfPermissions]
  );

  const availableTabs = useMemo(() => {
    const tabs: Array<{ key: StaffTabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
    if (hasPerm('my_profile')) {
      tabs.push({ key: 'profile', label: 'My Profile', icon: User });
    }
    if (hasPerm('my_attendance') || canSelfCheckIn) {
      tabs.push({ key: 'attendance', label: 'My Attendance', icon: ClipboardCheck });
    }
    if (hasPerm('my_attendance') || hasPerm('my_monthly_attendance') || hasPerm('my_salary') || canSelfCheckIn) {
      tabs.push({ key: 'ot_od', label: 'My Overtime (OT) & OD', icon: Timer });
    }
    if (hasPerm('my_monthly_attendance')) {
      tabs.push({ key: 'monthly_attendance', label: 'My Monthly Attendance', icon: CalendarRange });
    }
    if (hasPerm('my_salary') || hasPerm('my_salary_slips')) {
      tabs.push({ key: 'salary', label: 'My Salary & Slips', icon: Wallet });
    }
    if (hasPerm('my_assigned_work') || hasPerm('my_project_site')) {
      tabs.push({ key: 'work_sites', label: 'Assigned Work & Sites', icon: Briefcase });
    }
    if (hasPerm('leave_request')) {
      tabs.push({ key: 'leave', label: 'Leave Requests', icon: CalendarDays });
    }
    return tabs;
  }, [hasPerm, canSelfCheckIn]);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.key === activeTab)) {
      setActiveTab(availableTabs[0].key);
    }
  }, [availableTabs, activeTab]);

  const handleLoadMonthly = async (year: number, month: number) => {
    setSelectedYear(year);
    setSelectedMonth(month);
    setLoadingMonth(true);
    try {
      const summary = await api.getStaffSelfMonthlyAttendance(year, month);
      setMonthlyAttendance(summary);
    } catch (err: any) {
      showNotice(err?.message || 'Failed to load monthly attendance.', 'error');
    } finally {
      setLoadingMonth(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayRecord = useMemo(
    () => dailyAttendance.find((r) => r.date === todayIso),
    [dailyAttendance, todayIso]
  );

  const handleSelfAttendance = async (action: 'check_in' | 'check_out') => {
    setMarkingAttendance(true);
    try {
      await api.markStaffSelfAttendance({
        action,
        workLocation: currentUser.selectedWorkLocation || profile.workLocation,
        remarks: checkInRemarks.trim() || undefined,
      });
      setCheckInRemarks('');
      showNotice(
        action === 'check_in'
          ? 'Daily Check-In recorded successfully.'
          : 'Daily Check-Out recorded and working hours calculated.'
      );
      await loadDashboard();
    } catch (err: any) {
      showNotice(err?.message || 'Could not record attendance.', 'error');
    } finally {
      setMarkingAttendance(false);
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveFrom || !leaveTo || !leaveReason.trim()) {
      showNotice('Please enter leave dates and a clear reason.', 'error');
      return;
    }
    setSubmittingLeave(true);
    try {
      await api.submitStaffLeaveRequest({
        leaveType,
        fromDate: leaveFrom,
        toDate: leaveTo,
        reason: leaveReason.trim(),
      });
      setLeaveReason('');
      showNotice('Leave request submitted for Super Admin review.');
      await loadDashboard();
    } catch (err: any) {
      showNotice(err?.message || 'Failed to submit leave request.', 'error');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleSubmitOtOdRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otOdReqDate || !otOdReqReason.trim()) {
      showNotice('Please select a date and provide a clear reason for your OT/OD request.', 'error');
      return;
    }
    setSubmittingOtOd(true);
    try {
      await api.submitStaffOtOdRequest({
        date: otOdReqDate,
        requestType: otOdReqType,
        checkInTime: otOdReqIn,
        checkOutTime: otOdReqOut,
        reason: otOdReqReason.trim(),
        otConsentConfirmed: otOdReqType === 'ot' ? otOdConsent : undefined,
      });
      setOtOdReqReason('');
      showNotice(`${otOdReqType.toUpperCase()} request submitted for Admin verification & approval.`);
      await loadOtOdMonth(otOdReqDate.slice(0, 7));
      await loadDashboard();
    } catch (err: any) {
      showNotice(err?.message || 'Could not submit OT/OD request.', 'error');
    } finally {
      setSubmittingOtOd(false);
    }
  };

  const handleDownloadSlip = async (salary: MonthlySalaryRecord) => {
    try {
      await generateSalarySlipPdf(salary, profile, companyInfo);
      showNotice(`Salary slip downloaded for ${formatSalaryMonthLabel(salary.salaryMonth)}.`);
    } catch (err: any) {
      showNotice(err?.message || 'Could not generate salary slip PDF.', 'error');
    }
  };

  const daysArray = useMemo(() => {
    const count = monthlyAttendance?.daysInMonth || new Date(selectedYear, selectedMonth, 0).getDate();
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [monthlyAttendance, selectedYear, selectedMonth]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Corporate Staff Top Bar */}
      <header className="bg-[#0B2D5C] text-white border-b border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white p-1 rounded-lg shrink-0">
              <Logo size="sm" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                KITCHKRAFT INDUSTRIES PVT. LTD. • STAFF PORTAL
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">
                  {profile.fullName || currentUser.name}
                </h1>
                <span className="font-mono text-[11px] bg-white/10 px-2 py-0.5 rounded text-emerald-200">
                  {profile.employeeCode || currentUser.employeeCode}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 text-slate-200">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>{profile.workLocation || currentUser.workLocation || 'Website / Online Work'}</span>
            </div>
            <button
              type="button"
              onClick={loadDashboard}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onNavigateWebsite}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Website</span>
            </button>
            <div className="pl-2 border-l border-white/15">
              <HeaderUserControls
                user={currentUser}
                variant="dark"
                compact
                onProfileClick={() => setActiveTab('profile')}
                onLogout={onLogout}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-5">
        {banner && (
          <div
            role="status"
            className={`p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#07834B] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg py-20 text-center text-xs text-slate-500">
            Loading your personal staff workspace...
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-lg p-8 text-center space-y-4 max-w-xl mx-auto">
            <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Access Restricted or Session Ended</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
            </div>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 bg-[#0B2D5C] text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Return to Home &amp; Sign Out
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Self-Only Security Banner + Navigation Tabs */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-[#07834B]" />
                  <span>
                    Personal Staff Workspace — displaying strictly your own authorized records ({profile.department || currentUser.department} • {profile.designation || currentUser.designation}).
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  Status: <strong className="text-[#07834B]">{profile.status || 'Active'}</strong>
                </span>
              </div>

              <div className="px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto">
                {availableTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#0B2D5C] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-[#0B2D5C]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {availableTabs.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
                No self-service dashboard sections are currently enabled for your account. Please contact Super Admin.
              </div>
            )}

            {/* TAB 1: MY PROFILE */}
            {activeTab === 'profile' && hasPerm('my_profile') && (
              <div className="space-y-5">
                <MyProfilePanel
                  compactHeader
                  onProfileSynced={(updated) => {
                    setProfile((prev) => ({
                      ...prev,
                      fullName: updated.fullName,
                      mobile: updated.phone,
                      photoUrl: updated.profilePhotoUrl,
                    }));
                    onProfileSynced?.(updated);
                  }}
                  onNotify={(msg, type) => showNotice(msg, type === 'error' ? 'error' : 'success')}
                />

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-[#0B2D5C]">Employment &amp; Site Metadata</h3>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-500">
                      <span>ID: {profile.employeeCode}</span>
                      <span>Category: {profile.staffCategory}</span>
                      <span>Location: {profile.workLocation}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500 uppercase font-semibold">Joining Date</div>
                      <div className="font-mono font-bold text-slate-900 mt-1">{profile.joiningDate || '—'}</div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500 uppercase font-semibold">Reporting Manager</div>
                      <div className="font-semibold text-slate-900 mt-1">{profile.reportingManager || 'Super Admin'}</div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500 uppercase font-semibold">Weekly Off</div>
                      <div className="font-semibold text-slate-900 mt-1">{profile.weeklyOff || 'Sunday'}</div>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500 uppercase font-semibold">Salary Structure</div>
                      <div className="font-semibold text-slate-900 mt-1">{profile.salaryType || 'Monthly'}</div>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[11px] text-slate-500 uppercase font-semibold">Address</div>
                      <div className="text-slate-800 mt-1">{profile.address || '—'}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: MY ATTENDANCE + OPTIONAL CHECK-IN / CHECK-OUT */}
            {activeTab === 'attendance' && (hasPerm('my_attendance') || canSelfCheckIn) && (
              <div className="space-y-5">
                {canSelfCheckIn && (
                  <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#07834B]" />
                          Today&apos;s Self Attendance ({todayIso})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Check-In: <strong className="font-mono text-slate-800">{todayRecord?.checkInTime || 'Not Marked'}</strong>{' '}
                          | Check-Out: <strong className="font-mono text-slate-800">{todayRecord?.checkOutTime || 'Not Marked'}</strong>{' '}
                          | Hours: <strong className="font-mono text-slate-800">{todayRecord?.totalWorkingHours ?? 0} hrs</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={checkInRemarks}
                          onChange={(e) => setCheckInRemarks(e.target.value)}
                          placeholder="Optional work note..."
                          className="px-3 py-2 border border-slate-300 rounded-lg text-xs w-52"
                        />
                        <button
                          type="button"
                          disabled={markingAttendance || Boolean(todayRecord?.checkInTime)}
                          onClick={() => handleSelfAttendance('check_in')}
                          className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Check In Now
                        </button>
                        <button
                          type="button"
                          disabled={markingAttendance || !todayRecord?.checkInTime || Boolean(todayRecord?.checkOutTime)}
                          onClick={() => handleSelfAttendance('check_out')}
                          className="px-4 py-2 bg-[#0B2D5C] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Check Out Now
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {hasPerm('my_attendance') && (
                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">My Daily Attendance Log</h3>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {dailyAttendance.length} Records
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="px-4 py-2.5">Date</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5">Check-In</th>
                            <th className="px-4 py-2.5">Check-Out</th>
                            <th className="px-4 py-2.5 text-right">Working Hours</th>
                            <th className="px-4 py-2.5">Work Location</th>
                            <th className="px-4 py-2.5">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dailyAttendance.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                                No daily attendance records found yet.
                              </td>
                            </tr>
                          ) : (
                            dailyAttendance.map((rec) => (
                              <tr key={rec.id} className="hover:bg-slate-50">
                                <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{rec.date}</td>
                                <td className="px-4 py-2.5">
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                      STATUS_SHORT[rec.status]?.cls || 'bg-slate-100 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    {rec.status}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 font-mono">{rec.checkInTime || '—'}</td>
                                <td className="px-4 py-2.5 font-mono">{rec.checkOutTime || '—'}</td>
                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                  {Number(rec.totalWorkingHours || 0).toFixed(2)}
                                </td>
                                <td className="px-4 py-2.5 text-slate-700">{rec.workLocation}</td>
                                <td className="px-4 py-2.5 text-slate-500">{rec.remarks || '—'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2B: MY OVERTIME (OT) & MY OVER DAY (OD) */}
            {activeTab === 'ot_od' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Timer className="w-4 h-4 text-[#07834B]" />
                      <span>My Attendance | My Overtime (OT) | My Over Day (OD)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {otOdSummary?.policySummary
                        ? `Shift: ${otOdSummary.policySummary.shiftLabel} • Break: ${otOdSummary.policySummary.breakDurationMinutes}m • Normal: ${otOdSummary.policySummary.normalWorkingHours}h/day • OT Rate: ${otOdSummary.policySummary.otMultiplier}x • ${otOdSummary.policySummary.otConversionHours}h = 1 OT Day Equivalent`
                        : 'Personal OT & OD hours, approvals, conversion and extra earnings.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <label className="font-semibold text-slate-600">Month:</label>
                    <input
                      type="month"
                      value={otOdMonth}
                      onChange={(e) => loadOtOdMonth(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg font-mono font-semibold text-[#0B2D5C]"
                    />
                  </div>
                </div>

                {loadingOtOd ? (
                  <div className="bg-white border border-slate-200 rounded-lg py-12 text-center text-xs text-slate-500">
                    Loading your OT &amp; OD summary...
                  </div>
                ) : otOdSummary ? (
                  <>
                    {/* 12 Personal OT/OD KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Current Month Attendance</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#0B2D5C] mt-0.5">
                          {otOdSummary.presentDays} Present ({otOdSummary.totalPayableDays} Payable)
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Total Working Hours</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                          {Number(otOdSummary.totalWorkingHours || 0).toFixed(2)}h
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Total Approved OT Hours</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#07834B] mt-0.5">
                          {Number(otOdSummary.totalApprovedOtHours || 0).toFixed(2)}h
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">OT Day Equivalent</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#0B2D5C] mt-0.5">
                          {otOdSummary.otDayEquivalent} Day(s)
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Remaining OT Hours</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-slate-800 mt-0.5">
                          {Number(otOdSummary.remainingOtHours || 0).toFixed(2)}h
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Total OD Days</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-indigo-700 mt-0.5">
                          {Number(otOdSummary.totalApprovedOdDays || 0).toFixed(2)}d
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Pending OT Requests</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                          {otOdSummary.pendingOtRequestsCount} ({Number(otOdSummary.pendingOtHours || 0).toFixed(1)}h)
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Pending OD Approvals</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                          {otOdSummary.pendingOdRequestsCount} ({Number(otOdSummary.pendingOdDays || 0).toFixed(1)}d)
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">OT Earnings</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#07834B] mt-0.5">
                          ₹{formatInrAmount(otOdSummary.otEarnings)}
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">OD Earnings</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-indigo-700 mt-0.5">
                          ₹{formatInrAmount(otOdSummary.odEarnings)}
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Total Extra Earnings</div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#0B2D5C] mt-0.5">
                          ₹{formatInrAmount(otOdSummary.totalExtraEarnings)}
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">Payment Status</div>
                        <div className="text-lg font-bold text-slate-800 mt-0.5">{otOdSummary.paymentStatus}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                      {/* Self-Service OT / OD Request Form */}
                      <form
                        onSubmit={handleSubmitOtOdRequest}
                        className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs"
                      >
                        <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <CalendarCheck2 className="w-4 h-4 text-[#07834B]" />
                          <span>Submit OT / OD Request</span>
                        </h4>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setOtOdReqType('ot')}
                            className={`py-2 rounded font-semibold border cursor-pointer ${
                              otOdReqType === 'ot'
                                ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            Overtime (OT)
                          </button>
                          <button
                            type="button"
                            onClick={() => setOtOdReqType('od')}
                            className={`py-2 rounded font-semibold border cursor-pointer ${
                              otOdReqType === 'od'
                                ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            Over Day (OD)
                          </button>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Work Date *</label>
                          <input
                            type="date"
                            required
                            value={otOdReqDate}
                            onChange={(e) => setOtOdReqDate(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">In Time</label>
                            <input
                              type="time"
                              value={otOdReqIn}
                              onChange={(e) => setOtOdReqIn(e.target.value)}
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Out Time</label>
                            <input
                              type="time"
                              value={otOdReqOut}
                              onChange={(e) => setOtOdReqOut(e.target.value)}
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Work Reason / Justification *</label>
                          <textarea
                            required
                            rows={3}
                            value={otOdReqReason}
                            onChange={(e) => setOtOdReqReason(e.target.value)}
                            placeholder="Describe urgent production, dispatch or client site work..."
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                          />
                        </div>
                        {otOdReqType === 'ot' && (
                          <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={otOdConsent}
                              onChange={(e) => setOtOdConsent(e.target.checked)}
                              className="mt-0.5"
                            />
                            <span>I confirm voluntary consent for overtime duty as per labour guidelines.</span>
                          </label>
                        )}
                        <button
                          type="submit"
                          disabled={submittingOtOd}
                          className="w-full py-2.5 bg-[#07834B] hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg cursor-pointer"
                        >
                          {submittingOtOd ? 'Submitting...' : `Submit ${otOdReqType.toUpperCase()} Request`}
                        </button>
                      </form>

                      {/* Personal Monthly OT / OD Ledger */}
                      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                          <h4 className="text-sm font-bold text-slate-900">
                            My Attendance, OT &amp; OD Ledger ({formatSalaryMonthLabel(otOdSummary.month)})
                          </h4>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {otOdSummary.records.length} Day(s)
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <tr>
                                <th className="px-3 py-2.5">Date</th>
                                <th className="px-3 py-2.5">Status</th>
                                <th className="px-3 py-2.5">Register In/Out</th>
                                <th className="px-3 py-2.5">Edited In/Out</th>
                                <th className="px-3 py-2.5 text-right">Net Hrs</th>
                                <th className="px-3 py-2.5 text-right">OT (h)</th>
                                <th className="px-3 py-2.5">OT Status</th>
                                <th className="px-3 py-2.5 text-right">OD (d)</th>
                                <th className="px-3 py-2.5">OD Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {otOdSummary.records.length === 0 ? (
                                <tr>
                                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                                    No attendance, OT or OD records logged for {formatSalaryMonthLabel(otOdSummary.month)}.
                                  </td>
                                </tr>
                              ) : (
                                otOdSummary.records.map((rec) => (
                                  <tr key={rec.id} className="hover:bg-slate-50">
                                    <td className="px-3 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                      {rec.date}
                                    </td>
                                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{rec.status}</td>
                                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                                      {rec.registerInTime || rec.checkInTime || '—'} → {rec.registerOutTime || rec.checkOutTime || '—'}
                                    </td>
                                    <td className="px-3 py-2 font-mono whitespace-nowrap text-amber-800">
                                      {rec.editedInTime || rec.editedOutTime
                                        ? `${rec.editedInTime || rec.registerInTime || '—'} → ${rec.editedOutTime || rec.registerOutTime || '—'}`
                                        : '—'}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                                      {Number(rec.actualWorkingHours ?? rec.totalWorkingHours ?? 0).toFixed(2)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#07834B]">
                                      {Number(rec.approvedOtHours || rec.calculatedOtHours || 0).toFixed(2)}
                                    </td>
                                    <td className="px-3 py-2 text-[11px] font-semibold">
                                      {rec.otApprovalStatus && rec.otApprovalStatus !== 'None' ? rec.otApprovalStatus : '—'}
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-indigo-700">
                                      {Number(rec.odCredit || 0).toFixed(2)}
                                    </td>
                                    <td className="px-3 py-2 text-[11px] font-semibold">
                                      {rec.odStatus && rec.odStatus !== 'None' ? rec.odStatus : '—'}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-lg py-10 text-center text-xs text-slate-500">
                    Unable to load OT/OD summary for this period.
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: MY MONTHLY ATTENDANCE */}
            {activeTab === 'monthly_attendance' && hasPerm('my_monthly_attendance') && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">My Monthly Attendance Summary</h3>
                    <p className="text-xs text-slate-500">Select a month to review day-by-day attendance and payable days.</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={selectedMonth}
                      onChange={(e) => handleLoadMonthly(selectedYear, Number(e.target.value))}
                      className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                    >
                      {Array.from({ length: 12 }, (_, idx) => (
                        <option key={idx + 1} value={idx + 1}>
                          {new Date(2026, idx, 1).toLocaleString('en-IN', { month: 'long' })}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedYear}
                      onChange={(e) => handleLoadMonthly(Number(e.target.value), selectedMonth)}
                      className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono font-semibold"
                    >
                      {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {loadingMonth ? (
                  <div className="bg-white border border-slate-200 rounded-lg py-12 text-center text-xs text-slate-500">
                    Loading monthly attendance...
                  </div>
                ) : monthlyAttendance ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      {[
                        { label: 'Present Days', val: monthlyAttendance.presentDays, cls: 'text-[#07834B]' },
                        { label: 'Half Days', val: monthlyAttendance.halfDays, cls: 'text-amber-700' },
                        { label: 'Paid Leaves', val: monthlyAttendance.paidLeaves, cls: 'text-blue-700' },
                        { label: 'Absent Days', val: monthlyAttendance.absentDays, cls: 'text-red-700' },
                        { label: 'Payable Days', val: monthlyAttendance.totalPayableDays, cls: 'text-[#0B2D5C]' },
                        { label: 'Total Hours', val: monthlyAttendance.totalHoursWorked.toFixed(1), cls: 'text-slate-900' },
                      ].map((kpi) => (
                        <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-3.5">
                          <div className="text-[11px] text-slate-500 font-semibold">{kpi.label}</div>
                          <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${kpi.cls}`}>{kpi.val}</div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Day-Wise Attendance Grid ({selectedYear}-{String(selectedMonth).padStart(2, '0')})
                      </h4>
                      <div className="grid grid-cols-7 sm:grid-cols-11 gap-2">
                        {daysArray.map((day) => {
                          const status = monthlyAttendance.dayStatusMap?.[day] || '';
                          const meta = status ? STATUS_SHORT[status] : null;
                          return (
                            <div
                              key={day}
                              title={status ? `Day ${day}: ${status}` : `Day ${day}: Not Marked`}
                              className={`p-2 rounded border text-center ${
                                meta ? meta.cls : 'bg-slate-50 border-slate-200 text-slate-400'
                              }`}
                            >
                              <div className="text-[10px] font-mono">{day}</div>
                              <div className="text-xs font-bold mt-0.5">{meta ? meta.code : '—'}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-lg py-10 text-center text-xs text-slate-400">
                    No monthly attendance summary available for the selected period.
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: MY SALARY DETAILS & SALARY SLIPS */}
            {activeTab === 'salary' && (hasPerm('my_salary') || hasPerm('my_salary_slips')) && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">My Monthly Salary Details &amp; Salary Slips</h3>
                    <p className="text-xs text-slate-500">Official payroll records issued by KitchKraft Administration.</p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">{salaries.length} Months</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Month</th>
                        <th className="px-4 py-2.5 text-right">Payable Days</th>
                        <th className="px-4 py-2.5 text-right">OT Wages</th>
                        <th className="px-4 py-2.5 text-right">OD Wages</th>
                        <th className="px-4 py-2.5 text-right">Gross (INR)</th>
                        <th className="px-4 py-2.5 text-right">Deductions</th>
                        <th className="px-4 py-2.5 text-right">Net Payable</th>
                        <th className="px-4 py-2.5 text-right">Paid</th>
                        <th className="px-4 py-2.5 text-right">Balance</th>
                        <th className="px-4 py-2.5">Payment Status</th>
                        {hasPerm('my_salary_slips') && <th className="px-4 py-2.5 text-right">Salary Slip</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {salaries.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="px-4 py-10 text-center text-slate-400">
                            No monthly salary records have been generated yet.
                          </td>
                        </tr>
                      ) : (
                        salaries.map((sal) => (
                          <tr key={sal.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-bold text-slate-900">
                              {formatSalaryMonthLabel(sal.salaryMonth)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {sal.totalPayableDays} / {sal.daysInMonth}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-[#07834B]">
                              ₹{formatInrAmount(sal.overtimeAmount || 0)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-indigo-700">
                              ₹{formatInrAmount(sal.odAmount || 0)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              ₹{formatInrAmount(sal.grossSalary)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700">
                              ₹{formatInrAmount(sal.totalDeductions)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#0B2D5C]">
                              ₹{formatInrAmount(sal.netPayableSalary)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-[#07834B] font-semibold">
                              ₹{formatInrAmount(sal.amountPaid)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              ₹{formatInrAmount(sal.balanceAmount)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                  sal.paymentStatus === 'Fully Paid'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : sal.paymentStatus === 'Partially Paid'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-slate-100 border-slate-200 text-slate-700'
                                }`}
                              >
                                {sal.paymentStatus}
                              </span>
                            </td>
                            {hasPerm('my_salary_slips') && (
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadSlip(sal)}
                                  className="px-2.5 py-1.5 bg-[#0B2D5C] hover:bg-slate-800 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>PDF Slip</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 5: MY ASSIGNED WORK & PROJECT / SITE DETAILS */}
            {activeTab === 'work_sites' && (hasPerm('my_assigned_work') || hasPerm('my_project_site')) && (
              <div className="space-y-5">
                {hasPerm('my_assigned_work') && (
                  <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-[#0B2D5C]" />
                      My Assigned Work &amp; Duty Instructions
                    </h3>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line">
                      {assignedWorkNotes?.trim() ||
                        `Assigned to ${profile.workLocation || 'Website / Online Work'} (${profile.department || 'Operations'}). No additional duty notes posted by Super Admin.`}
                    </div>
                  </div>
                )}

                {hasPerm('my_project_site') && (
                  <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#07834B]" />
                      My Project / Site Assignments ({assignedSites.length})
                    </h3>
                    {assignedSites.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4">
                        You are not currently assigned to any external customer project sites.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {assignedSites.map((site) => (
                          <div key={site.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-slate-900">{site.projectName}</div>
                                <div className="text-slate-600">{site.customerName}</div>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                                {site.status}
                              </span>
                            </div>
                            <div className="text-slate-600">
                              <strong className="text-slate-800">Site Address:</strong> {site.siteAddress}
                            </div>
                            <div className="text-slate-500 font-mono text-[11px]">
                              Start: {site.startDate} {site.expectedEndDate ? `→ Expected End: ${site.expectedEndDate}` : ''}
                            </div>
                            {site.workDetails && (
                              <p className="text-slate-700 border-t border-slate-200 pt-2">{site.workDetails}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 6: LEAVE REQUESTS & HOLIDAYS */}
            {activeTab === 'leave' && hasPerm('leave_request') && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form
                  onSubmit={handleSubmitLeave}
                  className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-xs"
                >
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Send className="w-4 h-4 text-[#07834B]" />
                    Submit Leave Request
                  </h3>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Leave Type *</label>
                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {LEAVE_TYPES.map((lt) => (
                        <option key={lt} value={lt}>
                          {lt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">From Date *</label>
                      <input
                        type="date"
                        required
                        value={leaveFrom}
                        onChange={(e) => setLeaveFrom(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">To Date *</label>
                      <input
                        type="date"
                        required
                        value={leaveTo}
                        onChange={(e) => setLeaveTo(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
                    <textarea
                      required
                      rows={3}
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      placeholder="State the reason for leave..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingLeave}
                    className="w-full py-2.5 bg-[#07834B] hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg cursor-pointer"
                  >
                    {submittingLeave ? 'Submitting...' : 'Submit Leave Request'}
                  </button>
                </form>

                <div className="lg:col-span-2 space-y-5">
                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200">
                      <h3 className="text-sm font-bold text-slate-900">My Leave Request History</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="px-4 py-2.5">Type</th>
                            <th className="px-4 py-2.5">Period</th>
                            <th className="px-4 py-2.5 text-right">Days</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5">Reason / Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {leaveRequests.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                                No leave requests submitted yet.
                              </td>
                            </tr>
                          ) : (
                            leaveRequests.map((lv) => (
                              <tr key={lv.id}>
                                <td className="px-4 py-2.5 font-semibold text-slate-900">{lv.leaveType}</td>
                                <td className="px-4 py-2.5 font-mono text-[11px]">
                                  {lv.fromDate} → {lv.toDate}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{lv.totalDays}</td>
                                <td className="px-4 py-2.5">
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                      lv.status === 'Approved'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : lv.status === 'Rejected'
                                        ? 'bg-red-50 border-red-200 text-red-700'
                                        : 'bg-amber-50 border-amber-200 text-amber-800'
                                    }`}
                                  >
                                    {lv.status}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-slate-600">
                                  <div>{lv.reason}</div>
                                  {lv.decisionRemarks && (
                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                      Admin: {lv.decisionRemarks}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {holidays.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Declared Company Holidays
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {holidays.map((h) => (
                          <div
                            key={h.id}
                            className="p-2.5 rounded border border-slate-200 bg-slate-50 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-semibold text-slate-900">{h.name}</div>
                              <div className="text-[11px] text-slate-500">{h.type}</div>
                            </div>
                            <span className="font-mono font-semibold text-[#0B2D5C]">{h.date}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
