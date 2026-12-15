import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdministrationSettings,
  DailyAttendanceRecord,
  HolidayRecord,
  StaffMember,
} from '../types';
import { DEFAULT_ADMINISTRATION_SETTINGS } from './staffAdmin';
import {
  DEFAULT_SHIFT_POLICY,
  calculatePayrollWithOtOd,
  computeMonthlyAttendanceWithOtOd,
  convertOtHoursToDays,
  evaluateDailyAttendanceRecord,
} from './otOdPayroll';

const SAMPLE_STAFF: StaffMember = {
  id: 'staff-test-1',
  employeeCode: 'KK-EMP-0001',
  fullName: 'Test Technician',
  mobile: '9876543210',
  address: 'Patna, Bihar',
  joiningDate: '2025-01-01',
  department: 'Manufacturing & Fabrication',
  designation: 'Senior Technician',
  staffCategory: 'Manufacturing Unit Staff',
  workLocation: 'Manufacturing Unit (Mfg Unit)',
  monthlySalary: 30000,
  dailyWage: 1000,
  salaryType: 'Monthly',
  weeklyOff: 'Sunday',
  loginAccessEnabled: false,
  selfPermissions: [],
  status: 'Active',
  documents: [],
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
};

const TEST_SETTINGS: AdministrationSettings = {
  ...DEFAULT_ADMINISTRATION_SETTINGS,
  workingDaysBasis: 'fixed_30',
  standardDailyHours: 8,
  overtimeHourlyMultiplier: 2,
  defaultShiftStart: '09:00',
  defaultShiftEnd: '18:00',
  defaultShiftPolicy: {
    ...DEFAULT_SHIFT_POLICY,
    shiftStartTime: '09:00',
    shiftEndTime: '18:00',
    breakDurationMinutes: 60, // 9h elapsed - 1h unpaid break = 8h normal working hours
    normalWorkingHours: 8,
    dailyOtThresholdHours: 8,
    weeklyOtThresholdHours: 48,
    otMultiplier: 2,
    otConversionHours: 9,
    otDayEquivalentPolicy: 'informational',
    otApprovalRequired: true,
    odEnabled: true,
    odPaymentMode: 'holiday_double_wage',
    odWeeklyOffMultiplier: 1,
    odHolidayMultiplier: 2,
  },
};

function makeAtt(overrides: Partial<DailyAttendanceRecord>): DailyAttendanceRecord {
  return {
    id: `att-${Math.random().toString(36).slice(2, 8)}`,
    staffId: SAMPLE_STAFF.id,
    employeeCode: SAMPLE_STAFF.employeeCode,
    employeeName: SAMPLE_STAFF.fullName,
    department: SAMPLE_STAFF.department,
    designation: SAMPLE_STAFF.designation,
    date: '2026-04-06', // Monday
    checkInTime: '09:00',
    checkOutTime: '18:00',
    registerInTime: '09:00',
    registerOutTime: '18:00',
    totalWorkingHours: 8,
    status: 'Present',
    workLocation: SAMPLE_STAFF.workLocation,
    enteredBy: 'Super Admin',
    entryTimestamp: '2026-04-06T18:05:00.000Z',
    ...overrides,
  };
}

test('Test 1: Normal Duty (09:00–18:00 with 60m unpaid break, exit 18:00 -> 8h actual, 0 OT)', () => {
  const rec = evaluateDailyAttendanceRecord(
    makeAtt({ date: '2026-04-06', checkInTime: '09:00', checkOutTime: '18:00' }),
    SAMPLE_STAFF,
    [],
    TEST_SETTINGS
  );
  assert.equal(rec.actualWorkingHours, 8);
  assert.equal(rec.breakDurationMinutes, 60);
  assert.equal(rec.extraWorkingHours, 0);
  assert.equal(rec.calculatedOtHours, 0);
  assert.equal(rec.approvedOtHours, 0);
  assert.equal(rec.odEligible, false);
});

test('Test 2: Two Hours Extra (09:00–20:00 -> 2h OT calculated, 0h payable until approved, 2h payable after approval)', () => {
  const unapproved = evaluateDailyAttendanceRecord(
    makeAtt({ date: '2026-04-06', checkInTime: '09:00', checkOutTime: '20:00' }),
    SAMPLE_STAFF,
    [],
    TEST_SETTINGS
  );
  assert.equal(unapproved.actualWorkingHours, 10);
  assert.equal(unapproved.calculatedOtHours, 2);
  assert.equal(unapproved.otApprovalStatus, 'Pending');
  assert.equal(unapproved.approvedOtHours, 0);

  const approved = evaluateDailyAttendanceRecord(
    makeAtt({
      date: '2026-04-06',
      checkInTime: '09:00',
      checkOutTime: '20:00',
      otApprovalStatus: 'Approved',
      otConsentConfirmed: true,
    }),
    SAMPLE_STAFF,
    [],
    TEST_SETTINGS
  );
  assert.equal(approved.calculatedOtHours, 2);
  assert.equal(approved.approvedOtHours, 2);
  assert.equal(approved.odEligible, false);
});

test('Test 3: 9 Approved OT Hours -> 1 OT Day Equivalent, 0 remaining', () => {
  const conv = convertOtHoursToDays(9, 9, 0);
  assert.equal(conv.otDayEquivalent, 1);
  assert.equal(conv.remainingOtHours, 0);

  // Verify fractional OT preservation (e.g., 9.5h -> 1 day + 0.5h remaining)
  const convFrac = convertOtHoursToDays(9.5, 9, 0);
  assert.equal(convFrac.otDayEquivalent, 1);
  assert.equal(convFrac.remainingOtHours, 0.5);
});

test('Test 4: 18 Approved OT Hours -> 2 OT Day Equivalent, 0 remaining', () => {
  const conv = convertOtHoursToDays(18, 9, 0);
  assert.equal(conv.otDayEquivalent, 2);
  assert.equal(conv.remainingOtHours, 0);
});

test('Test 5: Weekly Off Duty (Sunday 2026-04-05 full shift -> 1 OD + configured 1x additional day payment, 0 OT)', () => {
  const rec = makeAtt({
    date: '2026-04-05', // Sunday
    checkInTime: '09:00',
    checkOutTime: '18:00',
    odStatus: 'Approved',
  });
  const summary = computeMonthlyAttendanceWithOtOd(SAMPLE_STAFF, [rec], [], 2026, 4, TEST_SETTINGS);
  assert.equal(summary.approvedOdDays, 1);
  assert.equal(summary.weeklyOffOdDays, 1);
  assert.equal(summary.holidayOdDays, 0);
  assert.equal(summary.approvedOtHours, 0);
  assert.equal(summary.presentDays, 0); // Does not double-credit regular attendance on top of OD

  const payroll = calculatePayrollWithOtOd(SAMPLE_STAFF, summary, {}, TEST_SETTINGS);
  assert.equal(payroll.approvedOdDays, 1);
  assert.equal(payroll.odAmount, 1000); // 30000 / 30 * 1x
  assert.equal(payroll.overtimeAmount, 0);
  assert.equal(payroll.calculationSnapshot.doublePaymentGuardPassed, true);
});

test('Test 6: Holiday Duty (Declared holiday full shift -> 1 OD + configured 2x holiday compensation)', () => {
  const holidays: HolidayRecord[] = [
    {
      id: 'hol-1',
      date: '2026-04-14',
      name: 'Ambedkar Jayanti',
      type: 'National',
      isPaid: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const rec = makeAtt({
    date: '2026-04-14',
    checkInTime: '09:00',
    checkOutTime: '18:00',
    odStatus: 'Approved',
  });
  const summary = computeMonthlyAttendanceWithOtOd(SAMPLE_STAFF, [rec], holidays, 2026, 4, TEST_SETTINGS);
  assert.equal(summary.approvedOdDays, 1);
  assert.equal(summary.holidayOdDays, 1);
  assert.equal(summary.weeklyOffOdDays, 0);

  const payroll = calculatePayrollWithOtOd(SAMPLE_STAFF, summary, {}, TEST_SETTINGS);
  assert.equal(payroll.odAmount, 2000); // 30000 / 30 * 2x holiday rate
  assert.equal(payroll.overtimeAmount, 0);
});

test('Test 7: Attendance Time Edited (original 18:00 preserved, edited 20:00 recalculated after approval)', () => {
  const editedRecord = evaluateDailyAttendanceRecord(
    makeAtt({
      date: '2026-04-07',
      registerInTime: '09:00',
      registerOutTime: '18:00',
      editedInTime: '09:00',
      editedOutTime: '20:00',
      editReason: 'Biometric sync missed dispatch loading completion',
      editedBy: 'Super Admin',
      otApprovalStatus: 'Approved',
      otConsentConfirmed: true,
    }),
    SAMPLE_STAFF,
    [],
    TEST_SETTINGS
  );
  assert.equal(editedRecord.registerOutTime, '18:00');
  assert.equal(editedRecord.editedOutTime, '20:00');
  assert.equal(editedRecord.checkOutTime, '20:00');
  assert.equal(editedRecord.actualWorkingHours, 10);
  assert.equal(editedRecord.calculatedOtHours, 2);
  assert.equal(editedRecord.approvedOtHours, 2);
});

test('Test 8: Duplicate Prevention (duplicate records on same date flagged & deduplicated to prevent double payment)', () => {
  const dup1 = makeAtt({
    id: 'att-dup-1',
    date: '2026-04-08',
    checkInTime: '09:00',
    checkOutTime: '20:00',
    otApprovalStatus: 'Approved',
    otConsentConfirmed: true,
  });
  const dup2 = makeAtt({
    id: 'att-dup-2',
    date: '2026-04-08',
    checkInTime: '09:00',
    checkOutTime: '20:00',
    otApprovalStatus: 'Approved',
    otConsentConfirmed: true,
  });
  const summary = computeMonthlyAttendanceWithOtOd(SAMPLE_STAFF, [dup1, dup2], [], 2026, 4, TEST_SETTINGS);
  assert.equal(summary.presentDays, 1);
  assert.equal(summary.approvedOtHours, 2); // NOT 4h!
  assert.ok(
    (summary.complianceFlags || []).some((f) => f.code === 'DUPLICATE_ENTRY'),
    'Expected DUPLICATE_ENTRY compliance flag'
  );
});

test('Test 9: Weekly OT Threshold without crossing daily threshold (6 days × 8.5h = 51h -> 3h weekly OT, zero double counting)', () => {
  const weeklyPolicySettings: AdministrationSettings = {
    ...TEST_SETTINGS,
    defaultShiftPolicy: {
      ...TEST_SETTINGS.defaultShiftPolicy!,
      breakDurationMinutes: 60,
      normalWorkingHours: 8,
      dailyOtThresholdHours: 9, // 8.5h/day does NOT trigger daily OT
      weeklyOtThresholdHours: 48, // 51h/week crosses 48h by 3h
      otApprovalRequired: false,
    },
  };
  // Mon Apr 6 through Sat Apr 11, 2026: 09:00–18:30 (9.5h elapsed - 1h break = 8.5h actual each day)
  const sixDays = ['2026-04-06', '2026-04-07', '2026-04-08', '2026-04-09', '2026-04-10', '2026-04-11'].map((d) =>
    makeAtt({
      date: d,
      checkInTime: '09:00',
      checkOutTime: '18:30',
      otConsentConfirmed: true,
    })
  );
  const summary = computeMonthlyAttendanceWithOtOd(SAMPLE_STAFF, sixDays, [], 2026, 4, weeklyPolicySettings);
  assert.equal(summary.totalHoursWorked, 51);
  assert.equal(summary.weeklyThresholdOtHours, 3);
  assert.equal(summary.approvedOtHours, 3); // Strictly 3h weekly OT, zero double counting
});

test('Test 10: Payroll Finalization (approved OT & OD separated, pending excluded, immutable snapshot, zero double payment)', () => {
  const holidays: HolidayRecord[] = [
    {
      id: 'hol-2',
      date: '2026-04-14',
      name: 'Company Holiday',
      type: 'National',
      isPaid: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const records: DailyAttendanceRecord[] = [
    // 9 approved OT hours across 3 days (3h each) -> 1 OT Day Equivalent, 0 remaining
    makeAtt({ date: '2026-04-06', checkInTime: '09:00', checkOutTime: '21:00', otApprovalStatus: 'Approved', otConsentConfirmed: true }),
    makeAtt({ date: '2026-04-07', checkInTime: '09:00', checkOutTime: '21:00', otApprovalStatus: 'Approved', otConsentConfirmed: true }),
    makeAtt({ date: '2026-04-08', checkInTime: '09:00', checkOutTime: '21:00', otApprovalStatus: 'Approved', otConsentConfirmed: true }),
    // 2 UNAPPROVED OT hours -> MUST be excluded from payroll
    makeAtt({ date: '2026-04-09', checkInTime: '09:00', checkOutTime: '20:00', otApprovalStatus: 'Pending' }),
    // 1 Approved Sunday OD -> 1x additional day = 1000
    makeAtt({ date: '2026-04-05', checkInTime: '09:00', checkOutTime: '18:00', odStatus: 'Approved' }),
    // 1 Approved Holiday OD -> 2x holiday day = 2000
    makeAtt({ date: '2026-04-14', checkInTime: '09:00', checkOutTime: '18:00', odStatus: 'Approved' }),
    // Early departure -> 0 OT
    makeAtt({ date: '2026-04-10', checkInTime: '09:00', checkOutTime: '16:00' }),
  ];

  const summary = computeMonthlyAttendanceWithOtOd(SAMPLE_STAFF, records, holidays, 2026, 4, TEST_SETTINGS);
  assert.equal(summary.approvedOtHours, 9);
  assert.equal(summary.pendingOtHours, 2);
  assert.equal(summary.otDayEquivalent, 1);
  assert.equal(summary.remainingOtHours, 0);
  assert.equal(summary.approvedOdDays, 2);

  const payroll = calculatePayrollWithOtOd(SAMPLE_STAFF, summary, { allowances: 2000 }, TEST_SETTINGS);
  // Ordinary daily = 30000 / 30 = 1000; ordinary hourly = 1000 / 8 = 125; OT = 9 * 125 * 2 = 2250
  assert.equal(payroll.overtimeHours, 9);
  assert.equal(payroll.overtimeAmount, 2250);
  // Informational OT Day Equivalent MUST NOT double-pay!
  assert.equal(payroll.otDayEquivalent, 1);
  assert.equal(payroll.otDayEquivalentBenefitAmount, 0);
  // OD = 1 * 1000 (Weekly Off) + 1 * 2000 (Holiday) = 3000
  assert.equal(payroll.approvedOdDays, 2);
  assert.equal(payroll.odAmount, 3000);
  // Gross = 30000 + 2000 + 2250 + 3000 = 37250
  assert.equal(payroll.grossSalary, 37250);
  assert.equal(payroll.netPayableSalary, 37250);
  assert.equal(payroll.calculationSnapshot.doublePaymentGuardPassed, true);
  assert.equal(payroll.calculationSnapshot.pendingOtHoursExcluded, 2);
});
