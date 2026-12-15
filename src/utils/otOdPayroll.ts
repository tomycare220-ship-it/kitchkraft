import {
  AdministrationSettings,
  AttendanceStatus,
  DailyAttendanceRecord,
  HolidayRecord,
  MonthlyAttendanceSummaryRow,
  OdDayType,
  OtOdComplianceFlag,
  PayrollCalculationSnapshot,
  PayrollPaymentStatus,
  ShiftPolicyConfig,
  StaffMember,
  WeeklyOffDay,
} from '../types';
import {
  DEFAULT_ADMINISTRATION_SETTINGS,
  formatIsoDate,
  getDaysInMonth,
  isPresentLikeStatus,
  resolvePayrollPaymentStatus,
  SalaryCalculationAdjustments,
} from './staffAdmin';

export const DEFAULT_SHIFT_POLICY: ShiftPolicyConfig = {
  id: 'shift-default-kitchkraft',
  name: 'KitchKraft Standard Day Shift (09:00 – 18:00)',
  scope: 'company',
  shiftStartTime: '09:00',
  shiftEndTime: '18:00',
  breakDurationMinutes: 60,
  normalWorkingHours: 8,
  weeklyWorkingDays: 6,
  weeklyOffDays: ['Sunday'],
  dailyOtThresholdHours: 8,
  weeklyOtThresholdHours: 48,
  dailyLegalMaxHours: 9,
  weeklyLegalMaxHours: 48,
  otMonthlyMaxHours: 50,
  otQuarterlyMaxHours: 125,
  otMultiplier: 2,
  otConversionHours: 9,
  otDayEquivalentPolicy: 'informational',
  otApprovalRequired: true,
  otConsentRequired: true,
  odEnabled: true,
  odPartialProRataEnabled: false,
  odPaymentMode: 'holiday_double_wage',
  odWeeklyOffMultiplier: 1,
  odHolidayMultiplier: 2,
  odCustomDailyRate: 0,
  establishmentType: 'factory',
  stateJurisdiction: 'Bihar',
  employeeCategoryNote:
    'Configurable for Indian Central Labour Laws & Bihar Shops and Establishments / Factories Act',
  isActive: true,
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

export function round2(value: number): number {
  return Number((Number(value || 0) + Number.EPSILON).toFixed(2));
}

export function parseTimeToMinutes(hhmm?: string): number | null {
  const raw = String(hhmm || '').trim();
  if (!raw) return null;
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function calculateElapsedMinutes(inTime?: string, outTime?: string): number {
  const start = parseTimeToMinutes(inTime);
  const end = parseTimeToMinutes(outTime);
  if (start === null || end === null) return 0;
  if (end > start) return end - start;
  // Support legitimate overnight shifts (e.g. 22:00 -> 06:00)
  if (start >= 16 * 60 && end <= 12 * 60) {
    return 24 * 60 - start + end;
  }
  return 0;
}

export function computeScheduledShiftHours(
  shiftStartTime: string,
  shiftEndTime: string,
  breakDurationMinutes: number
): { elapsedHours: number; breakHours: number; scheduledWorkingHours: number } {
  const elapsedMins = calculateElapsedMinutes(shiftStartTime, shiftEndTime);
  const safeBreakMins = Math.max(0, Math.min(elapsedMins, Number(breakDurationMinutes || 0)));
  const workingMins = Math.max(0, elapsedMins - safeBreakMins);
  return {
    elapsedHours: round2(elapsedMins / 60),
    breakHours: round2(safeBreakMins / 60),
    scheduledWorkingHours: round2(workingMins / 60),
  };
}

export function getNormalizedDefaultShiftPolicy(settings?: AdministrationSettings): ShiftPolicyConfig {
  const base = settings?.defaultShiftPolicy;
  if (!base) {
    return {
      ...DEFAULT_SHIFT_POLICY,
      shiftStartTime: settings?.defaultShiftStart || DEFAULT_SHIFT_POLICY.shiftStartTime,
      shiftEndTime: settings?.defaultShiftEnd || DEFAULT_SHIFT_POLICY.shiftEndTime,
      normalWorkingHours: Math.max(
        1,
        Number(settings?.standardDailyHours || DEFAULT_SHIFT_POLICY.normalWorkingHours)
      ),
      dailyOtThresholdHours: Math.max(
        1,
        Number(settings?.standardDailyHours || DEFAULT_SHIFT_POLICY.dailyOtThresholdHours)
      ),
      otMultiplier: Math.max(
        1,
        Number(settings?.overtimeHourlyMultiplier || DEFAULT_SHIFT_POLICY.otMultiplier)
      ),
    };
  }
  return {
    ...DEFAULT_SHIFT_POLICY,
    ...base,
    weeklyOffDays:
      Array.isArray(base.weeklyOffDays) && base.weeklyOffDays.length > 0
        ? base.weeklyOffDays
        : DEFAULT_SHIFT_POLICY.weeklyOffDays,
    breakDurationMinutes: Math.max(0, Number(base.breakDurationMinutes ?? DEFAULT_SHIFT_POLICY.breakDurationMinutes)),
    normalWorkingHours: Math.max(1, Number(base.normalWorkingHours || DEFAULT_SHIFT_POLICY.normalWorkingHours)),
    dailyOtThresholdHours: Math.max(1, Number(base.dailyOtThresholdHours || base.normalWorkingHours || 8)),
    weeklyOtThresholdHours: Math.max(1, Number(base.weeklyOtThresholdHours || 48)),
    dailyLegalMaxHours: Math.max(1, Number(base.dailyLegalMaxHours || 9)),
    weeklyLegalMaxHours: Math.max(1, Number(base.weeklyLegalMaxHours || 48)),
    otMonthlyMaxHours: Math.max(1, Number(base.otMonthlyMaxHours || 50)),
    otQuarterlyMaxHours: Math.max(1, Number(base.otQuarterlyMaxHours || 125)),
    otMultiplier: Math.max(1, Number(base.otMultiplier || 2)),
    otConversionHours: Math.max(1, Number(base.otConversionHours || 9)),
    odWeeklyOffMultiplier: Math.max(0, Number(base.odWeeklyOffMultiplier ?? 1)),
    odHolidayMultiplier: Math.max(0, Number(base.odHolidayMultiplier ?? 2)),
  };
}

export function resolveShiftPolicyForStaff(
  staff: Pick<StaffMember, 'id' | 'department' | 'workLocation' | 'weeklyOff'>,
  settings: AdministrationSettings = DEFAULT_ADMINISTRATION_SETTINGS
): ShiftPolicyConfig {
  const defaultPolicy = getNormalizedDefaultShiftPolicy(settings);
  const policies = (settings.shiftPolicies || []).filter((p) => p && p.isActive !== false);

  // Precedence: Employee > Work Location > Department > Company Default
  const byEmployee = policies.find((p) => p.scope === 'employee' && p.targetStaffId === staff.id);
  const byLocation = policies.find((p) => p.scope === 'location' && p.targetLocation === staff.workLocation);
  const byDepartment = policies.find((p) => p.scope === 'department' && p.targetDepartment === staff.department);

  const chosen = byEmployee || byLocation || byDepartment || defaultPolicy;
  return {
    ...defaultPolicy,
    ...chosen,
    weeklyOffDays:
      Array.isArray(chosen.weeklyOffDays) && chosen.weeklyOffDays.length > 0
        ? chosen.weeklyOffDays
        : staff.weeklyOff && staff.weeklyOff !== 'None'
        ? [staff.weeklyOff]
        : defaultPolicy.weeklyOffDays,
  };
}

export function getIsoWeekKey(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate.slice(0, 7);
  const day = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function isWeeklyOffDate(
  isoDate: string,
  staffWeeklyOff: WeeklyOffDay | undefined,
  policy: ShiftPolicyConfig
): boolean {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return false;
  const weekday = dt.getUTCDay();
  if (staffWeeklyOff && staffWeeklyOff !== 'None') {
    if (WEEKDAY_INDEX[staffWeeklyOff] === weekday) return true;
  }
  return (policy.weeklyOffDays || []).some((d) => d !== 'None' && WEEKDAY_INDEX[d] === weekday);
}

export function convertOtHoursToDays(
  approvedOtHours: number,
  conversionHours = 9,
  carryForwardFromPrevious = 0
): {
  totalPoolHours: number;
  otDayEquivalent: number;
  remainingOtHours: number;
  conversionHours: number;
} {
  const safeConversion = Math.max(1, Number(conversionHours || 9));
  const totalPoolHours = round2(Math.max(0, Number(approvedOtHours || 0)) + Math.max(0, Number(carryForwardFromPrevious || 0)));
  const otDayEquivalent = Math.floor(totalPoolHours / safeConversion + 1e-9);
  const remainingOtHours = round2(Math.max(0, totalPoolHours - otDayEquivalent * safeConversion));
  return {
    totalPoolHours,
    otDayEquivalent,
    remainingOtHours,
    conversionHours: safeConversion,
  };
}

export function evaluateDailyAttendanceRecord(
  record: DailyAttendanceRecord,
  staff: Pick<StaffMember, 'id' | 'department' | 'workLocation' | 'weeklyOff'>,
  holidays: HolidayRecord[],
  settings: AdministrationSettings = DEFAULT_ADMINISTRATION_SETTINGS
): DailyAttendanceRecord {
  const policy = resolveShiftPolicyForStaff(staff, settings);
  const effectiveIn = record.editedInTime || record.checkInTime || record.registerInTime;
  const effectiveOut = record.editedOutTime || record.checkOutTime || record.registerOutTime;
  const registerIn = record.registerInTime || record.checkInTime;
  const registerOut = record.registerOutTime || record.checkOutTime;

  const scheduledShiftLabel = `${policy.shiftStartTime}–${policy.shiftEndTime}`;
  const normalWorkingHours = round2(Math.max(1, policy.normalWorkingHours));
  const dailyOtThreshold = round2(Math.max(1, policy.dailyOtThresholdHours || normalWorkingHours));
  const breakDurationMinutes = Math.max(0, Number(policy.breakDurationMinutes || 0));

  const holiday = holidays.find((h) => h.date === record.date);
  const isHoliday = Boolean(holiday);
  const isWeeklyOff = isWeeklyOffDate(record.date, staff.weeklyOff, policy);
  const isNonWorkingDay = isHoliday || isWeeklyOff;

  const isDutyPresent = isPresentLikeStatus(record.status);
  const elapsedMins = isDutyPresent || record.status === 'Half Day'
    ? calculateElapsedMinutes(effectiveIn, effectiveOut)
    : 0;

  // Deduct configured unpaid break only when elapsed time spans a full rest-interval shift (>= 5h)
  const appliedBreakMins =
    elapsedMins >= Math.max(300, breakDurationMinutes + 60) ? breakDurationMinutes : 0;
  const actualWorkingHours = round2(Math.max(0, (elapsedMins - appliedBreakMins) / 60));

  const complianceFlags: OtOdComplianceFlag[] = [];

  if (isDutyPresent && (!effectiveIn || !effectiveOut)) {
    complianceFlags.push({
      code: 'MISSING_PUNCH',
      severity: 'error',
      date: record.date,
      message: `Missing ${!effectiveIn ? 'Check-In' : 'Check-Out'} punch for ${record.date}. Verify before payroll.`,
    });
  }

  let extraWorkingHours = 0;
  let calculatedOtHours = 0;
  let approvedOtHours = 0;
  let otApprovalStatus = record.otApprovalStatus || 'None';

  let odEligible = false;
  let odDayType: OdDayType = 'None';
  let odCredit = 0;
  let odStatus = record.odStatus || 'None';

  if (isNonWorkingDay && isDutyPresent && actualWorkingHours > 0 && policy.odEnabled) {
    // Work performed on a Weekly Off or Declared Holiday => OVER DAY (OD), NOT regular attendance + NOT duplicate OT
    odEligible = true;
    odDayType = isHoliday ? 'Declared Holiday' : 'Weekly Off';
    const fullShiftMinHours = Math.max(normalWorkingHours * 0.75, normalWorkingHours - 1);
    if (actualWorkingHours >= fullShiftMinHours) {
      odCredit = 1;
    } else if (policy.odPartialProRataEnabled) {
      odCredit = round2(Math.min(1, actualWorkingHours / normalWorkingHours));
    } else {
      odCredit = 0;
    }

    if (odCredit > 0) {
      if (record.odStatus === 'Approved') {
        odStatus = 'Approved';
      } else if (record.odStatus === 'Rejected') {
        odStatus = 'Rejected';
        odCredit = 0;
      } else if (!policy.otApprovalRequired) {
        odStatus = 'Approved';
      } else {
        odStatus = 'Pending';
      }
    } else {
      odStatus = 'None';
    }

    // Strict separation: base shift on OD day earns OD only, zero duplicate OT on same shift
    extraWorkingHours = 0;
    calculatedOtHours = 0;
    approvedOtHours = 0;
    otApprovalStatus = 'None';
  } else if (!isNonWorkingDay && isDutyPresent && actualWorkingHours > 0) {
    // Normal working day => OVERTIME (OT) only after completing normal working hours and daily threshold
    odEligible = false;
    odDayType = 'None';
    odCredit = 0;
    odStatus = 'None';

    if (actualWorkingHours < normalWorkingHours) {
      // Early departure before scheduled duty completion generates 0 OT
      extraWorkingHours = 0;
      calculatedOtHours = 0;
      approvedOtHours = 0;
      otApprovalStatus = 'None';
    } else {
      extraWorkingHours = round2(Math.max(0, actualWorkingHours - normalWorkingHours));
      calculatedOtHours = round2(Math.max(0, actualWorkingHours - dailyOtThreshold));

      if (calculatedOtHours <= 0) {
        approvedOtHours = 0;
        otApprovalStatus = 'None';
      } else if (record.otApprovalStatus === 'Approved') {
        otApprovalStatus = 'Approved';
        approvedOtHours =
          record.approvedOtHours !== undefined && Number.isFinite(Number(record.approvedOtHours))
            ? round2(Math.min(calculatedOtHours, Math.max(0, Number(record.approvedOtHours))))
            : calculatedOtHours;
      } else if (record.otApprovalStatus === 'Rejected') {
        otApprovalStatus = 'Rejected';
        approvedOtHours = 0;
      } else if (!policy.otApprovalRequired) {
        otApprovalStatus = 'Approved';
        approvedOtHours = calculatedOtHours;
      } else {
        otApprovalStatus = 'Pending';
        approvedOtHours = 0;
      }
    }
  } else {
    // Absent, Leave, Half Day, Weekly Off (not worked), Holiday (not worked)
    extraWorkingHours = 0;
    calculatedOtHours = 0;
    approvedOtHours = 0;
    otApprovalStatus = 'None';
    odEligible = false;
    odDayType = 'None';
    odCredit = 0;
    odStatus = 'None';
  }

  // Compliance checks
  if (actualWorkingHours > policy.dailyLegalMaxHours) {
    complianceFlags.push({
      code: 'DAILY_LIMIT_EXCEEDED',
      severity: 'warning',
      date: record.date,
      message: `Actual working time (${actualWorkingHours}h) exceeds configured daily legal limit (${policy.dailyLegalMaxHours}h).`,
    });
  }
  if (calculatedOtHours > 0 && otApprovalStatus !== 'Approved') {
    complianceFlags.push({
      code: 'MISSING_APPROVAL',
      severity: 'warning',
      date: record.date,
      message: `${calculatedOtHours}h Overtime on ${record.date} is ${otApprovalStatus} and excluded from payroll until approved.`,
    });
  }
  if (policy.otConsentRequired && calculatedOtHours > 0 && !record.otConsentConfirmed) {
    complianceFlags.push({
      code: 'MISSING_CONSENT',
      severity: 'warning',
      date: record.date,
      message: `Employee OT consent confirmation not recorded for ${record.date}.`,
    });
  }
  if (odEligible && odCredit > 0 && odStatus !== 'Approved') {
    complianceFlags.push({
      code: 'MISSING_APPROVAL',
      severity: 'warning',
      date: record.date,
      message: `${odDayType} Over Day (${odCredit} OD) on ${record.date} is ${odStatus} and excluded from payroll until approved.`,
    });
  }

  return {
    ...record,
    checkInTime: effectiveIn || undefined,
    checkOutTime: effectiveOut || undefined,
    registerInTime: registerIn || undefined,
    registerOutTime: registerOut || undefined,
    totalWorkingHours: actualWorkingHours,
    shiftPolicyId: policy.id,
    scheduledShiftLabel,
    breakDurationMinutes: appliedBreakMins,
    normalWorkingHours,
    actualWorkingHours,
    extraWorkingHours,
    calculatedOtHours,
    approvedOtHours,
    otApprovalStatus,
    odEligible,
    odDayType,
    odCredit,
    odStatus,
    complianceFlags,
  };
}

export function computeMonthlyAttendanceWithOtOd(
  staff: StaffMember,
  dailyRecords: DailyAttendanceRecord[],
  holidays: HolidayRecord[],
  year: number,
  month: number,
  settings: AdministrationSettings = DEFAULT_ADMINISTRATION_SETTINGS,
  previousCarryForwardOtHours = 0
): MonthlyAttendanceSummaryRow {
  const policy = resolveShiftPolicyForStaff(staff, settings);
  const daysInMonth = getDaysInMonth(year, month);
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
  const monthRecordsRaw = dailyRecords.filter(
    (r) => r.staffId === staff.id && r.date.startsWith(monthPrefix)
  );

  // Detect duplicate entries for the same staffId + date and keep only latest authoritative record
  const duplicateFlags: OtOdComplianceFlag[] = [];
  const staffRecordsByDate = new Map<string, DailyAttendanceRecord>();
  const dateCounts = new Map<string, number>();

  for (const rawRec of monthRecordsRaw) {
    const count = (dateCounts.get(rawRec.date) || 0) + 1;
    dateCounts.set(rawRec.date, count);
    const evaluated = evaluateDailyAttendanceRecord(rawRec, staff, holidays, settings);
    if (count > 1) {
      const dupFlag: OtOdComplianceFlag = {
        code: 'DUPLICATE_ENTRY',
        severity: 'error',
        date: rawRec.date,
        message: `Duplicate attendance/OT/OD entry detected for ${staff.employeeCode} on ${rawRec.date}. Deduplicated to prevent double payment.`,
      };
      duplicateFlags.push(dupFlag);
      evaluated.complianceFlags = [...(evaluated.complianceFlags || []), dupFlag];
    }
    staffRecordsByDate.set(rawRec.date, evaluated);
  }

  const holidayByDate = new Map<string, HolidayRecord>();
  for (const h of holidays) {
    if (h.date.startsWith(monthPrefix)) holidayByDate.set(h.date, h);
  }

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

  let dailyCalculatedOtHours = 0;
  let dailyApprovedOtHours = 0;
  let dailyPendingOtHours = 0;

  let approvedOdDays = 0;
  let pendingOdDays = 0;
  let weeklyOffOdDays = 0;
  let holidayOdDays = 0;

  const complianceFlags: OtOdComplianceFlag[] = [...duplicateFlags];

  // Track ISO weekly hours for weekly OT threshold calculation (non-OD normal working days)
  const weeklyBuckets = new Map<
    string,
    { regularNonDailyOtHours: number; totalActualHours: number; approvedAll: boolean }
  >();

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = formatIsoDate(year, month, day);
    const rec = staffRecordsByDate.get(iso);
    const holiday = holidayByDate.get(iso);
    const isWO = isWeeklyOffDate(iso, staff.weeklyOff, policy);

    if (rec) {
      dayRecordMap[day] = rec;
      dayStatusMap[day] = rec.status;
      const hrs = Number(rec.actualWorkingHours ?? rec.totalWorkingHours ?? 0);
      totalHoursWorked += hrs;
      if (rec.complianceFlags && rec.complianceFlags.length > 0) {
        for (const f of rec.complianceFlags) {
          if (f.code !== 'DUPLICATE_ENTRY') complianceFlags.push(f);
        }
      }

      if (rec.odEligible && (rec.odCredit || 0) > 0) {
        // Worked on Weekly Off or Declared Holiday: keep weeklyOff/holiday count intact (no loss of base day,
        // and no duplicate regular present-day credit on top of OD)
        if (rec.odDayType === 'Declared Holiday' || holiday) {
          holidaysCount += 1;
        } else {
          weeklyOffs += 1;
        }
        if (rec.odStatus === 'Approved') {
          approvedOdDays += Number(rec.odCredit || 0);
          if (rec.odDayType === 'Declared Holiday') holidayOdDays += Number(rec.odCredit || 0);
          else weeklyOffOdDays += Number(rec.odCredit || 0);
        } else if (rec.odStatus === 'Pending') {
          pendingOdDays += Number(rec.odCredit || 0);
        }
        continue;
      }

      if (isPresentLikeStatus(rec.status)) {
        presentDays += 1;
        const calcOt = Number(rec.calculatedOtHours || 0);
        const appOt = Number(rec.approvedOtHours || 0);
        dailyCalculatedOtHours += calcOt;
        dailyApprovedOtHours += appOt;
        if (rec.otApprovalStatus === 'Pending') {
          dailyPendingOtHours += calcOt;
        }

        // Accumulate into ISO week bucket WITHOUT double counting daily OT minutes
        const wk = getIsoWeekKey(iso);
        const bucket = weeklyBuckets.get(wk) || {
          regularNonDailyOtHours: 0,
          totalActualHours: 0,
          approvedAll: true,
        };
        const nonDailyOtHours = Math.max(0, hrs - calcOt);
        bucket.regularNonDailyOtHours = round2(bucket.regularNonDailyOtHours + nonDailyOtHours);
        bucket.totalActualHours = round2(bucket.totalActualHours + hrs);
        if (rec.otApprovalStatus === 'Rejected') bucket.approvedAll = false;
        weeklyBuckets.set(wk, bucket);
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

    if (joiningDate && iso < joiningDate) {
      dayStatusMap[day] = '';
      continue;
    }
    if (holiday) {
      dayStatusMap[day] = 'Holiday';
      holidaysCount += 1;
      continue;
    }
    if (isWO) {
      dayStatusMap[day] = 'Weekly Off';
      weeklyOffs += 1;
      continue;
    }
    dayStatusMap[day] = '';
  }

  // Weekly OT threshold check without double-counting any daily OT hours
  let weeklyThresholdOtHours = 0;
  let approvedWeeklyThresholdOtHours = 0;
  for (const [weekKey, bucket] of weeklyBuckets.entries()) {
    if (bucket.totalActualHours > policy.weeklyLegalMaxHours) {
      complianceFlags.push({
        code: 'WEEKLY_LIMIT_EXCEEDED',
        severity: 'warning',
        message: `Week ${weekKey}: Total hours (${bucket.totalActualHours}h) exceed configured weekly legal limit (${policy.weeklyLegalMaxHours}h).`,
      });
    }
    if (bucket.regularNonDailyOtHours > policy.weeklyOtThresholdHours) {
      const wkExtra = round2(bucket.regularNonDailyOtHours - policy.weeklyOtThresholdHours);
      weeklyThresholdOtHours = round2(weeklyThresholdOtHours + wkExtra);
      if (bucket.approvedAll && (!policy.otApprovalRequired || dailyApprovedOtHours > 0 || wkExtra > 0)) {
        // When weekly hours cross statutory threshold, weekly OT is recognized without double counting daily OT
        approvedWeeklyThresholdOtHours = round2(approvedWeeklyThresholdOtHours + wkExtra);
      }
    }
  }

  const totalCalculatedOtHours = round2(dailyCalculatedOtHours + weeklyThresholdOtHours);
  const totalApprovedOtHours = round2(dailyApprovedOtHours + approvedWeeklyThresholdOtHours);
  const totalPendingOtHours = round2(dailyPendingOtHours);

  if (totalApprovedOtHours > policy.otMonthlyMaxHours) {
    complianceFlags.push({
      code: 'OT_CAP_EXCEEDED',
      severity: 'warning',
      message: `Monthly OT (${totalApprovedOtHours}h) exceeds configured monthly OT limit (${policy.otMonthlyMaxHours}h).`,
    });
  }

  const conv = convertOtHoursToDays(
    totalApprovedOtHours,
    policy.otConversionHours,
    settings.otCarryForwardEnabled ? previousCarryForwardOtHours : 0
  );

  const totalWorkingDays = Math.max(0, daysInMonth - weeklyOffs - holidaysCount);
  const halfDayCredit = 1 - Math.min(1, Math.max(0, Number(settings.halfDayDeductionRatio ?? 0.5)));
  const payableWeeklyOffs = settings.weeklyOffPaid ? weeklyOffs : 0;
  const payableHolidays = settings.holidayPaid ? holidaysCount : 0;
  const totalPayableDays = round2(
    presentDays + halfDays * halfDayCredit + paidLeaves + payableWeeklyOffs + payableHolidays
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
    totalHoursWorked: round2(totalHoursWorked),
    overtimeHours: totalApprovedOtHours,
    calculatedOtHours: totalCalculatedOtHours,
    approvedOtHours: totalApprovedOtHours,
    pendingOtHours: totalPendingOtHours,
    weeklyThresholdOtHours,
    otConversionHours: conv.conversionHours,
    otDayEquivalent: conv.otDayEquivalent,
    remainingOtHours: conv.remainingOtHours,
    approvedOdDays: round2(approvedOdDays),
    pendingOdDays: round2(pendingOdDays),
    weeklyOffOdDays: round2(weeklyOffOdDays),
    holidayOdDays: round2(holidayOdDays),
    complianceFlags,
  };
}

export interface ComputedPayrollWithOtOd {
  basicSalary: number;
  allowances: number;
  incentives: number;
  overtimeHours: number;
  overtimeAmount: number;
  otDayEquivalent: number;
  remainingOtHours: number;
  otCarryForwardFromPrevious: number;
  otDayEquivalentPolicy: ShiftPolicyConfig['otDayEquivalentPolicy'];
  otDayEquivalentBenefitAmount: number;
  approvedOdDays: number;
  odWeeklyOffDays: number;
  odHolidayDays: number;
  odDailyRate: number;
  odAmount: number;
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
  calculationSnapshot: PayrollCalculationSnapshot;
}

export function calculatePayrollWithOtOd(
  staff: StaffMember,
  attendance: MonthlyAttendanceSummaryRow,
  adjustments: SalaryCalculationAdjustments & {
    previousCarryForwardOtHours?: number;
    odWeeklyOffDaysOverride?: number;
    odHolidayDaysOverride?: number;
  } = {},
  settings: AdministrationSettings = DEFAULT_ADMINISTRATION_SETTINGS
): ComputedPayrollWithOtOd {
  const policy = resolveShiftPolicyForStaff(staff, settings);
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
  const normalWorkingHours = Math.max(1, Number(policy.normalWorkingHours || settings.standardDailyHours || 8));

  // Strictly only APPROVED OT hours enter payroll
  const approvedOtHours = round2(
    Math.max(
      0,
      Number(
        adjustments.overtimeHours !== undefined
          ? adjustments.overtimeHours
          : attendance.approvedOtHours ?? attendance.overtimeHours ?? 0
      )
    )
  );
  const pendingOtHoursExcluded = round2(Math.max(0, Number(attendance.pendingOtHours || 0)));

  let basicSalary = 0;
  let ordinaryDailyRate = 0;
  let ordinaryHourlyRate = 0;
  let absentDeduction = 0;
  let unpaidLeaveDeduction = 0;

  if (staff.salaryType === 'Monthly') {
    basicSalary = Math.max(0, Number(staff.monthlySalary || 0));
    ordinaryDailyRate = basicSalary / basisDays;
    ordinaryHourlyRate = ordinaryDailyRate / normalWorkingHours;
    absentDeduction = (attendance.absentDays + attendance.halfDays * halfDayDeductionRatio) * ordinaryDailyRate;
    unpaidLeaveDeduction = attendance.unpaidLeaves * ordinaryDailyRate;
  } else if (staff.salaryType === 'Daily') {
    ordinaryDailyRate = Math.max(0, Number(staff.dailyWage || 0));
    ordinaryHourlyRate = ordinaryDailyRate / normalWorkingHours;
    const workedPayableUnits =
      attendance.presentDays +
      attendance.halfDays * (1 - halfDayDeductionRatio) +
      attendance.paidLeaves +
      (settings.holidayPaid ? attendance.holidays : 0);
    basicSalary = workedPayableUnits * ordinaryDailyRate;
  } else {
    ordinaryHourlyRate = Math.max(
      0,
      Number(staff.hourlyRate || (staff.dailyWage ? staff.dailyWage / normalWorkingHours : 0))
    );
    ordinaryDailyRate = ordinaryHourlyRate * normalWorkingHours;
    const regularHours = Math.max(0, attendance.totalHoursWorked - approvedOtHours);
    basicSalary = regularHours * ordinaryHourlyRate;
  }

  const otMultiplier = Math.max(1, Number(policy.otMultiplier || settings.overtimeHourlyMultiplier || 2));
  const otCarryForwardFromPrevious = settings.otCarryForwardEnabled
    ? round2(Math.max(0, Number(adjustments.previousCarryForwardOtHours || 0)))
    : 0;
  const conv = convertOtHoursToDays(approvedOtHours, policy.otConversionHours, otCarryForwardFromPrevious);

  // Zero-double-payment OT wage calculation:
  // - 'informational': all approvedOtHours paid at ordinaryHourlyRate * otMultiplier; otDayEquivalentBenefitAmount = 0
  // - 'additional_paid_day': converted whole-day hours paid under otDayEquivalentBenefitAmount; only unconverted hours paid hourly
  const totalStatutoryOtEntitlement =
    adjustments.overtimeAmount !== undefined
      ? round2(Math.max(0, Number(adjustments.overtimeAmount || 0)))
      : round2(approvedOtHours * ordinaryHourlyRate * otMultiplier);

  let otWageAmount = totalStatutoryOtEntitlement;
  let otDayEquivalentBenefitAmount = 0;

  if (policy.otDayEquivalentPolicy === 'additional_paid_day' && adjustments.overtimeAmount === undefined) {
    const convertedHoursFromThisMonth = Math.min(approvedOtHours, conv.otDayEquivalent * conv.conversionHours);
    const remainingHoursFromThisMonth = round2(Math.max(0, approvedOtHours - convertedHoursFromThisMonth));
    otDayEquivalentBenefitAmount = round2(convertedHoursFromThisMonth * ordinaryHourlyRate * otMultiplier);
    otWageAmount = round2(remainingHoursFromThisMonth * ordinaryHourlyRate * otMultiplier);
  }

  // Verify double-payment guard invariant
  const combinedOtPaid = round2(otWageAmount + otDayEquivalentBenefitAmount);
  const doublePaymentGuardPassed = Math.abs(combinedOtPaid - totalStatutoryOtEntitlement) <= 0.05;

  // Strictly only APPROVED OD days enter payroll
  const odWeeklyOffDays = round2(
    Math.max(0, Number(adjustments.odWeeklyOffDaysOverride ?? attendance.weeklyOffOdDays ?? 0))
  );
  const odHolidayDays = round2(
    Math.max(0, Number(adjustments.odHolidayDaysOverride ?? attendance.holidayOdDays ?? 0))
  );
  const approvedOdDays = round2(odWeeklyOffDays + odHolidayDays);
  const pendingOdDaysExcluded = round2(Math.max(0, Number(attendance.pendingOdDays || 0)));

  let odWeeklyOffRate = ordinaryDailyRate;
  let odHolidayRate = ordinaryDailyRate;

  if (policy.odPaymentMode === 'fixed_daily_rate' && Number(policy.odCustomDailyRate || 0) > 0) {
    odWeeklyOffRate = Number(policy.odCustomDailyRate);
    odHolidayRate = Number(policy.odCustomDailyRate) * Math.max(1, Number(policy.odHolidayMultiplier || 1));
  } else if (policy.odPaymentMode === 'one_additional_day') {
    odWeeklyOffRate = ordinaryDailyRate * Math.max(1, Number(policy.odWeeklyOffMultiplier || 1));
    odHolidayRate = ordinaryDailyRate * Math.max(1, Number(policy.odHolidayMultiplier || 1));
  } else if (policy.odPaymentMode === 'holiday_double_wage') {
    odWeeklyOffRate = ordinaryDailyRate * Math.max(1, Number(policy.odWeeklyOffMultiplier || 1));
    odHolidayRate = ordinaryDailyRate * Math.max(2, Number(policy.odHolidayMultiplier || 2));
  } else {
    // custom_multiplier
    odWeeklyOffRate = ordinaryDailyRate * Math.max(0, Number(policy.odWeeklyOffMultiplier ?? 1));
    odHolidayRate = ordinaryDailyRate * Math.max(0, Number(policy.odHolidayMultiplier ?? 2));
  }

  const odWageAmount = round2(odWeeklyOffDays * odWeeklyOffRate + odHolidayDays * odHolidayRate);
  const effectiveOdDailyRate = approvedOdDays > 0 ? round2(odWageAmount / approvedOdDays) : round2(odWeeklyOffRate);

  const roundedBasic = round2(basicSalary);
  const roundedAbsentDed = round2(absentDeduction);
  const roundedUnpaidDed = round2(unpaidLeaveDeduction);

  const grossSalary = round2(
    roundedBasic +
      allowances +
      incentives +
      otWageAmount +
      otDayEquivalentBenefitAmount +
      odWageAmount +
      bonus +
      otherEarnings
  );

  const totalDeductions = round2(
    roundedAbsentDed + roundedUnpaidDed + advanceSalaryDeduction + otherDeductions
  );

  const netPayableSalary = round2(Math.max(0, grossSalary - totalDeductions));
  const balanceAmount = round2(Math.max(0, netPayableSalary - amountPaid));
  const paymentStatus = resolvePayrollPaymentStatus(netPayableSalary, amountPaid);

  const otFormulaSummary =
    approvedOtHours > 0
      ? `${approvedOtHours}h × (₹${round2(ordinaryDailyRate)} ÷ ${normalWorkingHours}h = ₹${round2(ordinaryHourlyRate)}/h) × ${otMultiplier}x = ₹${combinedOtPaid.toFixed(2)} | ${conv.otDayEquivalent} OT Day Eq. (${conv.conversionHours}h/day), ${conv.remainingOtHours}h rem.${
          policy.otDayEquivalentPolicy === 'informational' ? ' [Informational — Zero Double Payment]' : ' [Split Day/Hour — Zero Double Payment]'
        }`
      : 'No approved OT hours in this payroll period.';

  const odFormulaSummary =
    approvedOdDays > 0
      ? `${odWeeklyOffDays > 0 ? `Weekly Off OD: ${odWeeklyOffDays} × ₹${round2(odWeeklyOffRate)}` : ''}${
          odWeeklyOffDays > 0 && odHolidayDays > 0 ? ' + ' : ''
        }${odHolidayDays > 0 ? `Holiday OD: ${odHolidayDays} × ₹${round2(odHolidayRate)}` : ''} = ₹${odWageAmount.toFixed(2)}`
      : 'No approved OD days in this payroll period.';

  const calculationSnapshot: PayrollCalculationSnapshot = {
    computedAt: new Date().toISOString(),
    policyId: policy.id,
    policyName: policy.name,
    basisDays,
    normalWorkingHours,
    ordinaryDailyRate: round2(ordinaryDailyRate),
    ordinaryHourlyRate: round2(ordinaryHourlyRate),
    otMultiplier,
    approvedOtHours,
    pendingOtHoursExcluded,
    weeklyThresholdOtHours: round2(attendance.weeklyThresholdOtHours || 0),
    otConversionHours: conv.conversionHours,
    otCarryForwardFromPrevious,
    otDayEquivalent: conv.otDayEquivalent,
    remainingOtHours: conv.remainingOtHours,
    otDayEquivalentPolicy: policy.otDayEquivalentPolicy,
    otWageAmount,
    otDayEquivalentBenefitAmount,
    approvedOdDays,
    pendingOdDaysExcluded,
    odWeeklyOffDays,
    odHolidayDays,
    odWeeklyOffRate: round2(odWeeklyOffRate),
    odHolidayRate: round2(odHolidayRate),
    odWageAmount,
    doublePaymentGuardPassed,
    otFormulaSummary,
    odFormulaSummary,
    complianceWarnings: attendance.complianceFlags || [],
  };

  return {
    basicSalary: roundedBasic,
    allowances: round2(allowances),
    incentives: round2(incentives),
    overtimeHours: approvedOtHours,
    overtimeAmount: otWageAmount,
    otDayEquivalent: conv.otDayEquivalent,
    remainingOtHours: conv.remainingOtHours,
    otCarryForwardFromPrevious,
    otDayEquivalentPolicy: policy.otDayEquivalentPolicy,
    otDayEquivalentBenefitAmount,
    approvedOdDays,
    odWeeklyOffDays,
    odHolidayDays,
    odDailyRate: effectiveOdDailyRate,
    odAmount: odWageAmount,
    bonus: round2(bonus),
    otherEarnings: round2(otherEarnings),
    absentDeduction: roundedAbsentDed,
    unpaidLeaveDeduction: roundedUnpaidDed,
    advanceSalaryDeduction: round2(advanceSalaryDeduction),
    otherDeductions: round2(otherDeductions),
    grossSalary,
    totalDeductions,
    netPayableSalary,
    amountPaid: round2(amountPaid),
    balanceAmount,
    paymentStatus,
    calculationSnapshot,
  };
}
