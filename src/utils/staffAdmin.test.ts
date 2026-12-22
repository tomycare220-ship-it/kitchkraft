import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADMINISTRATION_SETTINGS,
  applyWorkLocationChangePolicy,
  buildCsvContent,
  calculateMonthlySalary,
  calculateWorkingHours,
  canStaffUseWebsiteLogin,
  computeMonthlyAttendanceForStaff,
  generateNextEmployeeId,
  listDatesInRange,
  resolvePayrollPaymentStatus,
  validateStaffPayload,
} from './staffAdmin';
import { DailyAttendanceRecord, HolidayRecord, StaffMember } from '../types';

function makeStaff(overrides: Partial<StaffMember> = {}): StaffMember {
  return {
    id: 'staff-1',
    employeeCode: 'KK-EMP-0001',
    fullName: 'Aarav Sharma',
    mobile: '9876543210',
    email: 'aarav@kitchkraft.in',
    address: 'Patna, Bihar',
    joiningDate: '2026-01-01',
    department: 'Website & IT Operations',
    designation: 'Web Operations Executive',
    staffCategory: 'Website / IT Staff',
    workLocation: 'Website / Online Work',
    monthlySalary: 30000,
    dailyWage: 1000,
    hourlyRate: 150,
    salaryType: 'Monthly',
    weeklyOff: 'Sunday',
    loginUsername: 'aarav.web',
    loginAccessEnabled: true,
    websiteLoginOverride: false,
    selfPermissions: ['my_profile', 'my_attendance', 'my_monthly_attendance', 'my_salary', 'my_salary_slips'],
    status: 'Active',
    documents: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Staff Register, Attendance, Payroll & Site Login pure logic', () => {
  it('generates sequential unique Employee IDs without collisions', () => {
    assert.equal(generateNextEmployeeId([]), 'KK-EMP-0001');
    assert.equal(generateNextEmployeeId(['KK-EMP-0001', 'KK-EMP-0007', 'KK-EMP-0003']), 'KK-EMP-0008');
    assert.equal(generateNextEmployeeId(['KK-EMP-0002'], 10), 'KK-EMP-0011');
  });

  it('calculates working hours accurately and rejects invalid ranges', () => {
    assert.equal(calculateWorkingHours('09:30', '18:00'), 8.5);
    assert.equal(calculateWorkingHours('09:00', '17:00'), 8);
    assert.equal(calculateWorkingHours('18:00', '09:00'), 0);
    assert.equal(calculateWorkingHours('', '18:00'), 0);
    assert.equal(calculateWorkingHours('25:00', '26:00'), 0);
  });

  it('enforces Website Staff Login eligibility and auto-revokes on transfer to Mfg Unit or Market', () => {
    const webStaff = makeStaff();
    assert.equal(canStaffUseWebsiteLogin(webStaff).allowed, true);

    const inactiveStaff = makeStaff({ status: 'Inactive' });
    assert.equal(canStaffUseWebsiteLogin(inactiveStaff).allowed, false);

    const disabledStaff = makeStaff({ loginAccessEnabled: false });
    assert.equal(canStaffUseWebsiteLogin(disabledStaff).allowed, false);

    const mfgStaff = makeStaff({ workLocation: 'Manufacturing Unit (Mfg Unit)', loginAccessEnabled: true });
    assert.equal(canStaffUseWebsiteLogin(mfgStaff).allowed, false);

    const mfgOverrideStaff = makeStaff({
      workLocation: 'Manufacturing Unit (Mfg Unit)',
      loginAccessEnabled: true,
      websiteLoginOverride: true,
    });
    assert.equal(canStaffUseWebsiteLogin(mfgOverrideStaff).allowed, true);

    // Transfer from Website to Mfg Unit automatically revokes website login
    const transferredToMfg = applyWorkLocationChangePolicy(
      { workLocation: 'Website / Online Work', loginAccessEnabled: true, websiteLoginOverride: false },
      'Manufacturing Unit (Mfg Unit)'
    );
    assert.equal(transferredToMfg.loginAccessEnabled, false);
    assert.equal(transferredToMfg.accessAutoRevoked, true);

    // Transfer from Website to Market automatically revokes website login
    const transferredToMarket = applyWorkLocationChangePolicy(
      { workLocation: 'Website / Online Work', loginAccessEnabled: true, websiteLoginOverride: false },
      'Market'
    );
    assert.equal(transferredToMarket.loginAccessEnabled, false);
    assert.equal(transferredToMarket.accessAutoRevoked, true);

    // Explicit Super Admin override keeps website access when authorized
    const transferredWithOverride = applyWorkLocationChangePolicy(
      { workLocation: 'Website / Online Work', loginAccessEnabled: true, websiteLoginOverride: false },
      'Market',
      { requestedLoginAccess: true, requestedWebsiteOverride: true }
    );
    assert.equal(transferredWithOverride.loginAccessEnabled, true);
    assert.equal(transferredWithOverride.websiteLoginOverride, true);
  });

  it('aggregates monthly attendance calendar with weekly offs, holidays, half days, and leaves', () => {
    const staff = makeStaff({ weeklyOff: 'Sunday' });
    // April 2026 has 30 days (Sundays: 5, 12, 19, 26 => 4 weekly offs)
    const holidays: HolidayRecord[] = [
      {
        id: 'hol-1',
        date: '2026-04-14',
        name: 'Ambedkar Jayanti',
        type: 'National',
        isPaid: true,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const records: DailyAttendanceRecord[] = [
      {
        id: 'att-1',
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        date: '2026-04-01',
        checkInTime: '09:00',
        checkOutTime: '19:00',
        totalWorkingHours: 10,
        status: 'Present',
        workLocation: 'Website / Online Work',
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-01T10:00:00Z',
      },
      {
        id: 'att-2',
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        date: '2026-04-02',
        checkInTime: '09:30',
        checkOutTime: '13:30',
        totalWorkingHours: 4,
        status: 'Half Day',
        workLocation: 'Website / Online Work',
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-02T10:00:00Z',
      },
      {
        id: 'att-3',
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        date: '2026-04-03',
        totalWorkingHours: 0,
        status: 'Absent',
        workLocation: 'Website / Online Work',
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-03T10:00:00Z',
      },
      {
        id: 'att-4',
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        date: '2026-04-04',
        totalWorkingHours: 0,
        status: 'Paid Leave',
        workLocation: 'Website / Online Work',
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-04T10:00:00Z',
      },
      {
        id: 'att-5',
        staffId: staff.id,
        employeeCode: staff.employeeCode,
        employeeName: staff.fullName,
        department: staff.department,
        designation: staff.designation,
        date: '2026-04-06',
        totalWorkingHours: 0,
        status: 'Unpaid Leave',
        workLocation: 'Website / Online Work',
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-06T10:00:00Z',
      },
    ];

    const summary = computeMonthlyAttendanceForStaff(
      staff,
      records,
      holidays,
      2026,
      4,
      DEFAULT_ADMINISTRATION_SETTINGS
    );

    assert.equal(summary.daysInMonth, 30);
    assert.equal(summary.presentDays, 1);
    assert.equal(summary.halfDays, 1);
    assert.equal(summary.absentDays, 1);
    assert.equal(summary.paidLeaves, 1);
    assert.equal(summary.unpaidLeaves, 1);
    assert.equal(summary.weeklyOffs, 4);
    assert.equal(summary.holidays, 1);
    assert.equal(summary.overtimeHours, 2); // 10 - 8
    // Payable: 1 present + 0.5 half + 1 paid leave + 4 weekly offs + 1 holiday = 7.5
    assert.equal(summary.totalPayableDays, 7.5);
  });

  it('computes Monthly, Daily, and Hourly payroll with exact formulas and payment statuses', () => {
    const monthlyStaff = makeStaff({ salaryType: 'Monthly', monthlySalary: 30000 });
    const summary = computeMonthlyAttendanceForStaff(monthlyStaff, [
      {
        id: 'a1',
        staffId: monthlyStaff.id,
        employeeCode: monthlyStaff.employeeCode,
        employeeName: monthlyStaff.fullName,
        department: monthlyStaff.department,
        designation: monthlyStaff.designation,
        date: '2026-04-03',
        totalWorkingHours: 0,
        status: 'Absent',
        workLocation: monthlyStaff.workLocation,
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-03T10:00:00Z',
      },
      {
        id: 'a2',
        staffId: monthlyStaff.id,
        employeeCode: monthlyStaff.employeeCode,
        employeeName: monthlyStaff.fullName,
        department: monthlyStaff.department,
        designation: monthlyStaff.designation,
        date: '2026-04-04',
        totalWorkingHours: 0,
        status: 'Unpaid Leave',
        workLocation: monthlyStaff.workLocation,
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-04T10:00:00Z',
      },
      {
        id: 'a3',
        staffId: monthlyStaff.id,
        employeeCode: monthlyStaff.employeeCode,
        employeeName: monthlyStaff.fullName,
        department: monthlyStaff.department,
        designation: monthlyStaff.designation,
        date: '2026-04-06',
        totalWorkingHours: 4,
        status: 'Half Day',
        workLocation: monthlyStaff.workLocation,
        enteredBy: 'Super Admin',
        entryTimestamp: '2026-04-06T10:00:00Z',
      },
    ], [], 2026, 4, DEFAULT_ADMINISTRATION_SETTINGS);

    // 30-day April => 1000/day. 1 Absent + 0.5 Half Day = 1500 absent deduction; 1 Unpaid Leave = 1000
    const payroll = calculateMonthlySalary(
      monthlyStaff,
      summary,
      {
        allowances: 2000,
        incentives: 500,
        bonus: 1000,
        advanceSalaryDeduction: 3000,
        otherDeductions: 500,
        amountPaid: 10000,
      },
      DEFAULT_ADMINISTRATION_SETTINGS
    );

    assert.equal(payroll.basicSalary, 30000);
    assert.equal(payroll.grossSalary, 33500);
    assert.equal(payroll.absentDeduction, 1500);
    assert.equal(payroll.unpaidLeaveDeduction, 1000);
    assert.equal(payroll.totalDeductions, 6000); // 1500 + 1000 + 3000 + 500
    assert.equal(payroll.netPayableSalary, 27500);
    assert.equal(payroll.balanceAmount, 17500);
    assert.equal(payroll.paymentStatus, 'Partially Paid');

    // Daily wage staff
    const dailyStaff = makeStaff({ salaryType: 'Daily', dailyWage: 800, weeklyOff: 'None' });
    const dailySummary = computeMonthlyAttendanceForStaff(
      dailyStaff,
      [
        {
          id: 'd1',
          staffId: dailyStaff.id,
          employeeCode: dailyStaff.employeeCode,
          employeeName: dailyStaff.fullName,
          department: dailyStaff.department,
          designation: dailyStaff.designation,
          date: '2026-04-01',
          totalWorkingHours: 8,
          status: 'Present',
          workLocation: dailyStaff.workLocation,
          enteredBy: 'Super Admin',
          entryTimestamp: '2026-04-01T10:00:00Z',
        },
        {
          id: 'd2',
          staffId: dailyStaff.id,
          employeeCode: dailyStaff.employeeCode,
          employeeName: dailyStaff.fullName,
          department: dailyStaff.department,
          designation: dailyStaff.designation,
          date: '2026-04-02',
          totalWorkingHours: 4,
          status: 'Half Day',
          workLocation: dailyStaff.workLocation,
          enteredBy: 'Super Admin',
          entryTimestamp: '2026-04-02T10:00:00Z',
        },
      ],
      [],
      2026,
      4,
      DEFAULT_ADMINISTRATION_SETTINGS
    );
    const dailyPayroll = calculateMonthlySalary(dailyStaff, dailySummary, {}, DEFAULT_ADMINISTRATION_SETTINGS);
    assert.equal(dailyPayroll.basicSalary, 1200); // 1.5 days * 800
    assert.equal(dailyPayroll.paymentStatus, 'Pending');

    assert.equal(resolvePayrollPaymentStatus(15000, 0), 'Pending');
    assert.equal(resolvePayrollPaymentStatus(15000, 5000), 'Partially Paid');
    assert.equal(resolvePayrollPaymentStatus(15000, 15000), 'Fully Paid');
  });

  it('validates staff fields, lists date ranges, and neutralizes CSV formula injection', () => {
    const bad = validateStaffPayload({ fullName: '', mobile: '123' });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.length >= 3);

    const good = validateStaffPayload(makeStaff());
    assert.equal(good.valid, true);

    assert.deepEqual(listDatesInRange('2026-04-10', '2026-04-12'), [
      '2026-04-10',
      '2026-04-11',
      '2026-04-12',
    ]);

    const csv = buildCsvContent(['Name', 'Formula'], [['Ravi', '=CMD|\"/C calc\"!A0']]);
    assert.ok(csv.includes('"\'=CMD|""/C calc""!A0"'));
  });

  it('accepts extended Staff Master fields and rejects invalid DOB / negative allowances', () => {
    const good = validateStaffPayload(
      makeStaff({
        dateOfBirth: '1995-06-15',
        gender: 'Male',
        permanentAddress: 'Patna, Bihar',
        emergencyContactName: 'Ramesh Sharma',
        emergencyContactMobile: '9123456780',
        idDocumentType: 'Aadhaar Card',
        idDocumentNumber: '1234 5678 9012',
        employeeType: 'Permanent',
        shift: 'Day Shift',
        workingHours: '9:00 AM - 6:00 PM',
        allowances: 2500,
        deductions: 500,
        overtimeRules: '9 OT hours = 1 OT Day',
        customFieldValues: [{ fieldId: 'scf-1', value: 'O+' }],
      })
    );
    assert.equal(good.valid, true);
    assert.equal(validateStaffPayload(makeStaff({ dateOfBirth: '15-06-1995' })).valid, false);
    assert.equal(validateStaffPayload(makeStaff({ allowances: -1 })).valid, false);
    assert.equal(validateStaffPayload(makeStaff({ deductions: -50 })).valid, false);
  });
});
