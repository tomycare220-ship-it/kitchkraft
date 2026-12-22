import {
  AdministrationSettings,
  AttendanceStatus,
  DailyAttendanceRecord,
  HolidayRecord,
  LeaveType,
  MonthlyAttendanceSummaryRow,
  MonthlySalaryRecord,
  PayrollPaymentStatus,
  StaffCategory,
  StaffCustomFieldType,
  StaffDocument,
  StaffEmployeeType,
  StaffGender,
  StaffMember,
  StaffSalaryType,
  StaffSelfPermission,
  StaffStatus,
  StaffWorkLocation,
  WeeklyOffDay,
} from '../types';

export const STAFF_CATEGORIES: StaffCategory[] = [
  'Website / IT Staff',
  'Manufacturing Unit Staff',
  'Office Staff',
  'Sales & Marketing Staff',
  'Accounts Staff',
  'Site Installation Staff',
  'Fabrication Staff',
  'Production Staff',
  'Store & Inventory Staff',
  'Other Staff',
];

export const STAFF_WORK_LOCATIONS: StaffWorkLocation[] = [
  'Website / Online Work',
  'Manufacturing Unit (Mfg Unit)',
  'Market',
  'Customer Site / Project Site',
  'Corporate Office',
  'Branch Office',
];

export const STAFF_DEPARTMENTS: string[] = [
  'Website & IT Operations',
  'Manufacturing & Fabrication',
  'Production & Assembly',
  'Quality Control',
  'Site Installation & Commissioning',
  'Sales & Marketing',
  'Accounts & Finance',
  'Administration & HR',
  'Store & Inventory',
  'Dispatch & Logistics',
  'Office Operations',
];

export const DEFAULT_STAFF_DEPARTMENTS: string[] = [...STAFF_DEPARTMENTS];

export const DEFAULT_STAFF_DESIGNATIONS: string[] = [
  'General Manager',
  'Operations Manager',
  'Sales Manager',
  'Production Manager',
  'Accounts Manager',
  'HR Executive',
  'Sales Executive',
  'Accountant',
  'Purchase Executive',
  'Store Keeper',
  'Quality Inspector',
  'CAD Designer',
  'Production Supervisor',
  'Fabricator / Welder',
  'Assembly Technician',
  'Site Installation Engineer',
  'Electrician',
  'Helper',
  'Office Assistant',
  'Security Guard',
];

export const STAFF_SALARY_TYPES: StaffSalaryType[] = ['Monthly', 'Daily', 'Hourly'];

export const STAFF_STATUSES: StaffStatus[] = ['Active', 'Inactive', 'On Leave', 'Resigned'];

export const STAFF_GENDERS: StaffGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];

export const STAFF_EMPLOYEE_TYPES: StaffEmployeeType[] = [
  'Permanent',
  'Contract',
  'Probation',
  'Intern',
  'Part-Time',
  'Consultant',
];

export const STAFF_DOCUMENT_TYPES: StaffDocument['docType'][] = [
  'Photograph',
  'Resume',
  'ID Proof',
  'Address Proof',
  'Appointment Letter',
  'Offer Letter',
  'Qualification',
  'Experience',
  'Other',
];

export const STAFF_CUSTOM_FIELD_TYPES: StaffCustomFieldType[] = [
  'text',
  'number',
  'date',
  'dropdown',
  'checkbox',
  'file',
  'longtext',
];

export const STAFF_CUSTOM_FIELD_TYPE_LABELS: Record<StaffCustomFieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  dropdown: 'Dropdown',
  checkbox: 'Checkbox',
  file: 'File Upload',
  longtext: 'Long Description',
};

export const WEEKLY_OFF_DAYS: WeeklyOffDay[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'None',
];

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Present',
  'Absent',
  'Half Day',
  'Paid Leave',
  'Unpaid Leave',
  'Weekly Off',
  'Holiday',
  'Work From Site',
  'Work From Office',
  'Work From Manufacturing Unit',
  'Work From Market',
];

export const LEAVE_TYPES: LeaveType[] = [
  'Paid Leave',
  'Unpaid Leave',
  'Casual Leave',
  'Sick Leave',
];

export const STAFF_SELF_PERMISSIONS: Array<{ key: StaffSelfPermission; label: string; description: string }> = [
  { key: 'my_profile', label: 'My Profile', description: 'View personal, department, designation & joining details' },
  { key: 'my_attendance', label: 'My Attendance', description: 'View daily check-in, check-out & attendance logs' },
  { key: 'my_monthly_attendance', label: 'My Monthly Attendance', description: 'View monthly calendar summary & payable days' },
  { key: 'my_salary', label: 'My Salary Details', description: 'View monthly earnings, deductions & payment status' },
  { key: 'my_salary_slips', label: 'My Salary Slips', description: 'Download and print approved monthly salary slips' },
  { key: 'my_assigned_work', label: 'My Assigned Work', description: 'View work location & assigned work instructions' },
  { key: 'my_project_site', label: 'My Project / Site Details', description: 'View assigned customer project/site details' },
  { key: 'self_attendance_checkin', label: 'Attendance Check-in / Check-out', description: 'Allow staff to mark own daily check-in and check-out' },
  { key: 'leave_request', label: 'Leave Request', description: 'Allow staff to submit leave requests for Super Admin approval' },
];

export const DEFAULT_ADMINISTRATION_SETTINGS: AdministrationSettings = {
  workingDaysBasis: 'calendar_days',
  halfDayDeductionRatio: 0.5,
  weeklyOffPaid: true,
  holidayPaid: true,
  standardDailyHours: 8,
  overtimeHourlyMultiplier: 2,
  defaultShiftStart: '09:00',
  defaultShiftEnd: '18:00',
  allowStaffSelfAttendanceGlobally: false,
  annualPaidLeaveQuota: 12,
  annualCasualLeaveQuota: 6,
  annualSickLeaveQuota: 6,
  autoRevokeWebsiteLoginOnTransfer: true,
  payrollPeriodStartDay: 1,
  payrollPeriodEndDay: 31,
  otCarryForwardEnabled: true,
  defaultStaffSelfPermissions: [
    'my_profile',
    'my_attendance',
    'my_monthly_attendance',
    'my_salary',
    'my_salary_slips',
    'my_assigned_work',
    'my_project_site',
  ],
  updatedAt: new Date().toISOString(),
  updatedBy: 'System',
};

const WEEKDAY_INDEX: Record<WeeklyOffDay, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  None: -1,
};

export function generateNextEmployeeId(existingCodes: string[], floorSequence = 0): string {
  let maxNum = Math.max(0, Math.floor(Number(floorSequence) || 0));
  for (const code of existingCodes) {
    const match = String(code || '').trim().match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `KK-EMP-${String(maxNum + 1).padStart(4, '0')}`;
}

export function calculateWorkingHours(checkInTime?: string, checkOutTime?: string): number {
  const start = String(checkInTime || '').trim();
  const end = String(checkOutTime || '').trim();
  if (!start || !end) return 0;
  const sMatch = start.match(/^(\d{1,2}):(\d{2})$/);
  const eMatch = end.match(/^(\d{1,2}):(\d{2})$/);
  if (!sMatch || !eMatch) return 0;
  const sH = Number(sMatch[1]);
  const sM = Number(sMatch[2]);
  const eH = Number(eMatch[1]);
  const eM = Number(eMatch[2]);
  if (sH > 23 || sM > 59 || eH > 23 || eM > 59) return 0;
  const startMins = sH * 60 + sM;
  const endMins = eH * 60 + eM;
  if (endMins <= startMins) return 0;
  return Number(((endMins - startMins) / 60).toFixed(2));
}

export function isPresentLikeStatus(status: AttendanceStatus): boolean {
  return (
    status === 'Present' ||
    status === 'Work From Site' ||
    status === 'Work From Office' ||
    status === 'Work From Manufacturing Unit' ||
    status === 'Work From Market'
  );
}

export function getAttendanceShortCode(status: AttendanceStatus | ''): string {
  switch (status) {
    case 'Present':
      return 'P';
    case 'Absent':
      return 'A';
    case 'Half Day':
      return 'HD';
    case 'Paid Leave':
      return 'PL';
    case 'Unpaid Leave':
      return 'UL';
    case 'Weekly Off':
      return 'WO';
    case 'Holiday':
      return 'H';
    case 'Work From Site':
      return 'WFS';
    case 'Work From Office':
      return 'WFO';
    case 'Work From Manufacturing Unit':
      return 'MFG';
    case 'Work From Market':
      return 'MKT';
    default:
      return '-';
  }
}

export function canStaffUseWebsiteLogin(
  staff: Pick<StaffMember, 'status' | 'loginAccessEnabled' | 'workLocation' | 'websiteLoginOverride'>
): { allowed: boolean; reason?: string } {
  if (staff.status !== 'Active') {
    return {
      allowed: false,
      reason: `Staff account status is "${staff.status}". Only Active staff can sign in.`,
    };
  }
  if (!staff.loginAccessEnabled) {
    return {
      allowed: false,
      reason: 'Website login access is disabled for this employee by Super Admin.',
    };
  }
  if (staff.workLocation !== 'Website / Online Work' && !staff.websiteLoginOverride) {
    return {
      allowed: false,
      reason: `Work location is "${staff.workLocation}". Website Staff Login is restricted to Website / Online Work staff unless separately authorized by Super Admin.`,
    };
  }
  return { allowed: true };
}

export function applyWorkLocationChangePolicy(
  current: Pick<StaffMember, 'workLocation' | 'loginAccessEnabled' | 'websiteLoginOverride'>,
  nextLocation: StaffWorkLocation,
  options?: {
    requestedLoginAccess?: boolean;
    requestedWebsiteOverride?: boolean;
    autoRevokeOnTransfer?: boolean;
  }
): {
  workLocation: StaffWorkLocation;
  loginAccessEnabled: boolean;
  websiteLoginOverride: boolean;
  accessAutoRevoked: boolean;
} {
  const autoRevoke = options?.autoRevokeOnTransfer !== false;
  const transferredAwayFromWebsite =
    current.workLocation === 'Website / Online Work' &&
    (nextLocation === 'Manufacturing Unit (Mfg Unit)' ||
      nextLocation === 'Market' ||
      nextLocation !== 'Website / Online Work');

  if (transferredAwayFromWebsite && autoRevoke && !options?.requestedWebsiteOverride) {
    return {
      workLocation: nextLocation,
      loginAccessEnabled: false,
      websiteLoginOverride: false,
      accessAutoRevoked: Boolean(current.loginAccessEnabled),
    };
  }

  const nextOverride =
    nextLocation === 'Website / Online Work'
      ? false
      : Boolean(options?.requestedWebsiteOverride ?? current.websiteLoginOverride);

  const nextLoginAccess =
    nextLocation === 'Website / Online Work'
      ? Boolean(options?.requestedLoginAccess ?? current.loginAccessEnabled)
      : nextOverride
      ? Boolean(options?.requestedLoginAccess ?? current.loginAccessEnabled)
      : false;

  return {
    workLocation: nextLocation,
    loginAccessEnabled: nextLoginAccess,
    websiteLoginOverride: nextOverride,
    accessAutoRevoked: Boolean(current.loginAccessEnabled && !nextLoginAccess),
  };
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function listDatesInRange(fromDate: string, toDate: string): string[] {
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

export function computeMonthlyAttendanceForStaff(
  staff: StaffMember,
  dailyRecords: DailyAttendanceRecord[],
  holidays: HolidayRecord[],
  year: number,
  month: number,
  settings: AdministrationSettings = DEFAULT_ADMINISTRATION_SETTINGS
): MonthlyAttendanceSummaryRow {
  const daysInMonth = getDaysInMonth(year, month);
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
  const staffRecordsByDate = new Map<string, DailyAttendanceRecord>();

  for (const rec of dailyRecords) {
    if (rec.staffId === staff.id && rec.date.startsWith(monthPrefix)) {
      staffRecordsByDate.set(rec.date, rec);
    }
  }

  const holidayByDate = new Map<string, HolidayRecord>();
  for (const h of holidays) {
    if (h.date.startsWith(monthPrefix)) {
      holidayByDate.set(h.date, h);
    }
  }

  const weeklyOffWeekday = WEEKDAY_INDEX[staff.weeklyOff] ?? -1;
  const joiningDate = String(staff.joiningDate || '').trim();

  const dayStatusMap: Record<number, AttendanceStatus | ''> = {};
  const dayRecordMap: Record<number, DailyAttendanceRecord | undefined> = {};

  let presentDays = 0;
  let absentDays = 0;
  let halfDays = 0;
  let paidLeaves = 0;
  let unpaidLeaves = 0;
  let weeklyOffs = 0;
  let holidaysCount = 0;
  let totalHoursWorked = 0;
  let overtimeHours = 0;

  const standardHours = Math.max(1, Number(settings.standardDailyHours || 8));

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = formatIsoDate(year, month, day);
    const rec = staffRecordsByDate.get(iso);
    if (rec) {
      dayRecordMap[day] = rec;
      dayStatusMap[day] = rec.status;
      const hrs = Number(rec.totalWorkingHours || 0);
      totalHoursWorked += hrs;
      if (isPresentLikeStatus(rec.status)) {
        presentDays += 1;
        if (hrs > standardHours) {
          overtimeHours += hrs - standardHours;
        }
      } else if (rec.status === 'Absent') {
        absentDays += 1;
      } else if (rec.status === 'Half Day') {
        halfDays += 1;
      } else if (rec.status === 'Paid Leave') {
        paidLeaves += 1;
      } else if (rec.status === 'Unpaid Leave') {
        unpaidLeaves += 1;
      } else if (rec.status === 'Weekly Off') {
        weeklyOffs += 1;
      } else if (rec.status === 'Holiday') {
        holidaysCount += 1;
      }
      continue;
    }

    // If employee had not joined yet on this date, leave blank
    if (joiningDate && iso < joiningDate) {
      dayStatusMap[day] = '';
      continue;
    }

    const holiday = holidayByDate.get(iso);
    if (holiday) {
      dayStatusMap[day] = 'Holiday';
      holidaysCount += 1;
      continue;
    }

    const utcDay = new Date(`${iso}T00:00:00Z`).getUTCDay();
    if (weeklyOffWeekday >= 0 && utcDay === weeklyOffWeekday) {
      dayStatusMap[day] = 'Weekly Off';
      weeklyOffs += 1;
      continue;
    }

    dayStatusMap[day] = '';
  }

  const totalWorkingDays = Math.max(0, daysInMonth - weeklyOffs - holidaysCount);
  const halfDayCredit = 1 - Math.min(1, Math.max(0, Number(settings.halfDayDeductionRatio ?? 0.5)));
  const payableWeeklyOffs = settings.weeklyOffPaid ? weeklyOffs : 0;
  const payableHolidays = settings.holidayPaid ? holidaysCount : 0;
  const totalPayableDays = Number(
    (presentDays + halfDays * halfDayCredit + paidLeaves + payableWeeklyOffs + payableHolidays).toFixed(2)
  );

  return {
    staffId: staff.id,
    employeeCode: staff.employeeCode,
    employeeName: staff.fullName,
    department: staff.department,
    designation: staff.designation,
    workLocation: staff.workLocation,
    weeklyOff: staff.weeklyOff,
    status: staff.status,
    year,
    month,
    daysInMonth,
    dayStatusMap,
    dayRecordMap,
    presentDays,
    absentDays,
    halfDays,
    paidLeaves,
    unpaidLeaves,
    weeklyOffs,
    holidays: holidaysCount,
    totalWorkingDays,
    totalPayableDays,
    totalHoursWorked: Number(totalHoursWorked.toFixed(2)),
    overtimeHours: Number(overtimeHours.toFixed(2)),
  };
}

export interface SalaryCalculationAdjustments {
  allowances?: number;
  incentives?: number;
  overtimeHours?: number;
  overtimeAmount?: number;
  bonus?: number;
  otherEarnings?: number;
  otherDeductions?: number;
  advanceSalaryDeduction?: number;
  amountPaid?: number;
}

export interface ComputedSalaryBreakdown {
  basicSalary: number;
  allowances: number;
  incentives: number;
  overtimeHours: number;
  overtimeAmount: number;
  bonus: number;
  otherEarnings: number;
  absentDeduction: number;
  unpaidLeaveDeduction: number;
  advanceSalaryDeduction: number;
  otherDeductions: number;
  grossSalary: number;
  totalDeductions: number;
  netPayableSalary: number;
  amountPaid: number;
  balanceAmount: number;
  paymentStatus: PayrollPaymentStatus;
}

export function resolvePayrollPaymentStatus(netPayable: number, amountPaid: number): PayrollPaymentStatus {
  const paid = Math.max(0, Number(amountPaid || 0));
  const net = Math.max(0, Number(netPayable || 0));
  if (paid <= 0) return 'Pending';
  if (net === 0 || paid >= net - 0.01) return 'Fully Paid';
  return 'Partially Paid';
}

export function calculateMonthlySalary(
  staff: StaffMember,
  attendance: MonthlyAttendanceSummaryRow,
  adjustments: SalaryCalculationAdjustments = {},
  settings: AdministrationSettings = DEFAULT_ADMINISTRATION_SETTINGS
): ComputedSalaryBreakdown {
  const allowances = Math.max(0, Number(adjustments.allowances || 0));
  const incentives = Math.max(0, Number(adjustments.incentives || 0));
  const bonus = Math.max(0, Number(adjustments.bonus || 0));
  const otherEarnings = Math.max(0, Number(adjustments.otherEarnings || 0));
  const advanceSalaryDeduction = Math.max(0, Number(adjustments.advanceSalaryDeduction || 0));
  const otherDeductions = Math.max(0, Number(adjustments.otherDeductions || 0));
  const amountPaid = Math.max(0, Number(adjustments.amountPaid || 0));

  const basisDays =
    settings.workingDaysBasis === 'fixed_26'
      ? 26
      : settings.workingDaysBasis === 'fixed_30'
      ? 30
      : Math.max(1, attendance.daysInMonth);

  const halfDayDeductionRatio = Math.min(1, Math.max(0, Number(settings.halfDayDeductionRatio ?? 0.5)));
  const standardHours = Math.max(1, Number(settings.standardDailyHours || 8));
  const overtimeHours = Math.max(
    0,
    Number(adjustments.overtimeHours !== undefined ? adjustments.overtimeHours : attendance.overtimeHours || 0)
  );

  let basicSalary = 0;
  let perDayRate = 0;
  let hourlyRate = 0;
  let absentDeduction = 0;
  let unpaidLeaveDeduction = 0;

  if (staff.salaryType === 'Monthly') {
    basicSalary = Math.max(0, Number(staff.monthlySalary || 0));
    perDayRate = basicSalary / basisDays;
    hourlyRate = perDayRate / standardHours;
    absentDeduction = (attendance.absentDays + attendance.halfDays * halfDayDeductionRatio) * perDayRate;
    unpaidLeaveDeduction = attendance.unpaidLeaves * perDayRate;
  } else if (staff.salaryType === 'Daily') {
    perDayRate = Math.max(0, Number(staff.dailyWage || 0));
    hourlyRate = perDayRate / standardHours;
    const workedPayableUnits =
      attendance.presentDays +
      attendance.halfDays * (1 - halfDayDeductionRatio) +
      attendance.paidLeaves +
      (settings.holidayPaid ? attendance.holidays : 0);
    basicSalary = workedPayableUnits * perDayRate;
    absentDeduction = 0;
    unpaidLeaveDeduction = 0;
  } else {
    // Hourly
    hourlyRate = Math.max(
      0,
      Number(staff.hourlyRate || (staff.dailyWage ? staff.dailyWage / standardHours : 0))
    );
    const regularHours = Math.max(0, attendance.totalHoursWorked - overtimeHours);
    basicSalary = regularHours * hourlyRate;
    absentDeduction = 0;
    unpaidLeaveDeduction = 0;
  }

  const computedOvertimeAmount =
    adjustments.overtimeAmount !== undefined
      ? Math.max(0, Number(adjustments.overtimeAmount || 0))
      : overtimeHours * hourlyRate * Math.max(1, Number(settings.overtimeHourlyMultiplier || 1.5));

  const roundedBasic = Number(basicSalary.toFixed(2));
  const roundedOvertime = Number(computedOvertimeAmount.toFixed(2));
  const roundedAbsentDed = Number(absentDeduction.toFixed(2));
  const roundedUnpaidDed = Number(unpaidLeaveDeduction.toFixed(2));

  const grossSalary = Number(
    (roundedBasic + allowances + incentives + roundedOvertime + bonus + otherEarnings).toFixed(2)
  );

  const totalDeductions = Number(
    (roundedAbsentDed + roundedUnpaidDed + advanceSalaryDeduction + otherDeductions).toFixed(2)
  );

  const netPayableSalary = Number(Math.max(0, grossSalary - totalDeductions).toFixed(2));
  const balanceAmount = Number(Math.max(0, netPayableSalary - amountPaid).toFixed(2));
  const paymentStatus = resolvePayrollPaymentStatus(netPayableSalary, amountPaid);

  return {
    basicSalary: roundedBasic,
    allowances: Number(allowances.toFixed(2)),
    incentives: Number(incentives.toFixed(2)),
    overtimeHours: Number(overtimeHours.toFixed(2)),
    overtimeAmount: roundedOvertime,
    bonus: Number(bonus.toFixed(2)),
    otherEarnings: Number(otherEarnings.toFixed(2)),
    absentDeduction: roundedAbsentDed,
    unpaidLeaveDeduction: roundedUnpaidDed,
    advanceSalaryDeduction: Number(advanceSalaryDeduction.toFixed(2)),
    otherDeductions: Number(otherDeductions.toFixed(2)),
    grossSalary,
    totalDeductions,
    netPayableSalary,
    amountPaid: Number(amountPaid.toFixed(2)),
    balanceAmount,
    paymentStatus,
  };
}

export function validateStaffPayload(input: Partial<StaffMember>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!String(input.fullName || '').trim()) errors.push('Employee Full Name is required.');
  const digits = String(input.mobile || '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    errors.push('Valid 10-digit Mobile Number is required.');
  }
  if (!String(input.joiningDate || '').trim()) errors.push('Joining Date is required.');
  if (!String(input.department || '').trim()) errors.push('Department is required.');
  if (!String(input.designation || '').trim()) errors.push('Designation is required.');
  if (!input.staffCategory || !STAFF_CATEGORIES.includes(input.staffCategory)) {
    errors.push('Valid Staff Category is required.');
  }
  if (!input.workLocation || !STAFF_WORK_LOCATIONS.includes(input.workLocation)) {
    errors.push('Valid Work Location is required.');
  }
  if (!input.salaryType || !STAFF_SALARY_TYPES.includes(input.salaryType)) {
    errors.push('Valid Salary Type is required.');
  }
  if (input.salaryType === 'Monthly' && Number(input.monthlySalary || 0) < 0) {
    errors.push('Monthly Salary cannot be negative.');
  }
  if (input.salaryType === 'Daily' && Number(input.dailyWage || 0) < 0) {
    errors.push('Daily Wage cannot be negative.');
  }
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input.email).trim())) {
    errors.push('Email Address format is invalid.');
  }
  if (input.dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(String(input.dateOfBirth))) {
    errors.push('Date of Birth format is invalid.');
  }
  if (Number(input.allowances || 0) < 0) {
    errors.push('Allowances cannot be negative.');
  }
  if (Number(input.deductions || 0) < 0) {
    errors.push('Deductions cannot be negative.');
  }
  if (Number(input.monthlySalary || 0) < 0) {
    errors.push('Monthly Salary cannot be negative.');
  }
  return { valid: errors.length === 0, errors };
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const escaped = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${escaped.replace(/"/g, '""')}"`;
}

export function buildCsvContent(headers: string[], rows: Array<Array<string | number>>): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

export function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatInrAmount(value: number): string {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatSalaryMonthLabel(salaryMonth: string): string {
  const match = String(salaryMonth || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return salaryMonth;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return dt.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export async function generateSalarySlipPdf(
  salary: MonthlySalaryRecord,
  staff: Partial<StaffMember> | undefined,
  company: {
    companyName: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
  }
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableMod = await import('jspdf-autotable');
  const autoTable = autoTableMod.default;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const navy: [number, number, number] = [11, 45, 92];
  const emerald: [number, number, number] = [7, 131, 75];

  // Header Banner
  doc.setFillColor(...navy);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(company.companyName || 'KITCHKRAFT INDUSTRIES PVT. LTD.', 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    (company.address || 'Commercial Kitchen Equipment & Industrial Machinery Manufacturer').slice(0, 105),
    14,
    20
  );
  doc.text(
    `Phone: ${company.phone || '+91 9431892177'}  |  Email: ${company.email || 'info@kitchkraft.com'}${
      company.gstin ? `  |  GSTIN: ${company.gstin}` : ''
    }`,
    14,
    26
  );

  // Title Bar
  doc.setFillColor(...emerald);
  doc.rect(14, 37, 182, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `SALARY SLIP — ${formatSalaryMonthLabel(salary.salaryMonth).toUpperCase()}`,
    105,
    43,
    { align: 'center' }
  );

  // Employee Details
  autoTable(doc, {
    startY: 50,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [20, 30, 45] },
    headStyles: { fillColor: [241, 245, 249], textColor: navy, fontStyle: 'bold' },
    body: [
      ['Employee ID', salary.employeeCode, 'Employee Name', salary.employeeName],
      ['Department', salary.department, 'Designation', salary.designation],
      ['Work Location', salary.workLocation, 'Joining Date', staff?.joiningDate || '-'],
      ['Salary Type', salary.salaryType, 'Payment Status', salary.paymentStatus],
      [
        'Attendance Summary',
        `P: ${salary.presentDays} | HD: ${salary.halfDays} | PL: ${salary.paidLeaves} | UL: ${salary.unpaidLeaves} | A: ${salary.absentDays}`,
        'Payable Days',
        `${salary.totalPayableDays} / ${salary.daysInMonth}`,
      ],
    ],
  });

  const earningsStartY = (doc as any).lastAutoTable.finalY + 6;
  const otHoursLabel = `Overtime (OT) Wages (${Number(salary.overtimeHours || 0).toFixed(2)} hrs)`;
  const odDaysLabel = `Over Day (OD) Wages (${Number(salary.approvedOdDays || 0).toFixed(2)} day${
    Number(salary.approvedOdDays || 0) === 1 ? '' : 's'
  })`;
  const otDayEqLabel =
    salary.otDayEquivalentPolicy === 'additional_paid_day'
      ? `OT Day Equivalent Benefit (${salary.otDayEquivalent || 0} day eq.)`
      : `OT Day Equivalent (${salary.otDayEquivalent || 0} day eq., ${Number(salary.remainingOtHours || 0).toFixed(2)}h rem. — Info Only)`;

  autoTable(doc, {
    startY: earningsStartY,
    theme: 'grid',
    head: [['Earnings', 'Amount (INR)', 'Deductions', 'Amount (INR)']],
    headStyles: { fillColor: navy, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
    styles: { fontSize: 8.2, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right' }, 3: { halign: 'right' } },
    body: [
      ['Basic Salary', formatInrAmount(salary.basicSalary), 'Absent Deduction', formatInrAmount(salary.absentDeduction)],
      ['Allowances', formatInrAmount(salary.allowances), 'Unpaid Leave Deduction', formatInrAmount(salary.unpaidLeaveDeduction)],
      [otHoursLabel, formatInrAmount(salary.overtimeAmount), 'Advance Salary Deduction', formatInrAmount(salary.advanceSalaryDeduction)],
      [odDaysLabel, formatInrAmount(salary.odAmount || 0), 'Other Deductions', formatInrAmount(salary.otherDeductions)],
      [otDayEqLabel, salary.otDayEquivalentPolicy === 'additional_paid_day' ? formatInrAmount(salary.otDayEquivalentBenefitAmount || 0) : '0.00 (Info)', '', ''],
      ['Incentives & Bonus', formatInrAmount((salary.incentives || 0) + (salary.bonus || 0)), '', ''],
      ['Other Earnings', formatInrAmount(salary.otherEarnings), '', ''],
      [
        { content: 'Gross Salary', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: formatInrAmount(salary.grossSalary), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: 'Total Deductions', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: formatInrAmount(salary.totalDeductions), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
      ],
    ],
  });

  if (salary.calculationSnapshot) {
    const snapY = (doc as any).lastAutoTable.finalY + 4;
    autoTable(doc, {
      startY: snapY,
      theme: 'plain',
      styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [51, 65, 85] },
      body: [
        ['OT Formula', salary.calculationSnapshot.otFormulaSummary],
        ['OD Formula', salary.calculationSnapshot.odFormulaSummary],
      ],
    });
  }

  const netY = (doc as any).lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: netY,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' }, 3: { halign: 'right', fontStyle: 'bold' } },
    body: [
      [
        { content: 'Net Payable Salary (INR)', styles: { fontStyle: 'bold', fillColor: [236, 253, 245], textColor: emerald } },
        { content: `Rs. ${formatInrAmount(salary.netPayableSalary)}`, styles: { fillColor: [236, 253, 245], textColor: emerald } },
        { content: 'Amount Paid (INR)', styles: { fontStyle: 'bold' } },
        `Rs. ${formatInrAmount(salary.amountPaid)}`,
      ],
      [
        { content: 'Balance Payable (INR)', styles: { fontStyle: 'bold' } },
        `Rs. ${formatInrAmount(salary.balanceAmount)}`,
        { content: 'Last Payment Mode / Ref', styles: { fontStyle: 'bold' } },
        salary.paymentMode ? `${salary.paymentMode} (${salary.transactionReference || '-'})` : 'Pending',
      ],
    ],
  });

  if (salary.payments && salary.payments.length > 0) {
    const payY = (doc as any).lastAutoTable.finalY + 6;
    autoTable(doc, {
      startY: payY,
      theme: 'striped',
      head: [['Payment Date', 'Mode', 'Transaction / UTR Reference', 'Remarks', 'Amount (INR)']],
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 2.2 },
      columnStyles: { 4: { halign: 'right' } },
      body: salary.payments.map((p) => [
        p.paymentDate,
        p.paymentMode,
        p.transactionReference || '-',
        p.remarks || '-',
        formatInrAmount(p.amount),
      ]),
    });
  }

  const footY = Math.min(265, ((doc as any).lastAutoTable?.finalY || 200) + 22);
  doc.setDrawColor(180, 190, 205);
  doc.line(14, footY, 75, footY);
  doc.line(135, footY, 196, footY);
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Employee Signature', 14, footY + 5);
  doc.text('Authorized Signatory (Administration)', 135, footY + 5);
  doc.setFontSize(7.5);
  doc.text(
    `Generated on ${new Date().toLocaleString('en-IN')} | Payroll Status: ${salary.payrollStatus}`,
    14,
    287
  );

  doc.save(`Salary_Slip_${salary.employeeCode}_${salary.salaryMonth}.pdf`);
}

export async function generateAdminReportPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  companyName = 'KITCHKRAFT INDUSTRIES PVT. LTD.',
  orientation: 'portrait' | 'landscape' = 'landscape'
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableMod = await import('jspdf-autotable');
  const autoTable = autoTableMod.default;

  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = orientation === 'landscape' ? 297 : 210;
  const navy: [number, number, number] = [11, 45, 92];

  doc.setFillColor(...navy);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(companyName, 12, 10);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${title}  —  ${subtitle}`, 12, 18);

  autoTable(doc, {
    startY: 29,
    theme: 'grid',
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? ''))),
    headStyles: { fillColor: navy, textColor: [255, 255, 255], fontSize: 7.5, fontStyle: 'bold' },
    styles: { fontSize: 7.2, cellPadding: 2, overflow: 'linebreak' },
    margin: { left: 10, right: 10 },
  });

  const safeFile = title.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`KitchKraft_${safeFile}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
