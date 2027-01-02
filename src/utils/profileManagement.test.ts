import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PROFILE_PHOTO_BYTES,
  buildSafeProfilePhotoFilename,
  canSessionAccessAdminProfiles,
  detectImageFormatFromBytes,
  filterUnifiedUserProfiles,
  getAvatarInitials,
  resolveLoginDisplayName,
  sanitizeSelfProfileUpdate,
  validateProfilePhotoUpload,
} from './profileManagement';
import { UnifiedUserProfile } from '../types';

const SAMPLE_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const SAMPLE_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
]);
const SAMPLE_WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

test('detectImageFormatFromBytes recognizes PNG, JPEG, and WEBP and rejects spoofed content', () => {
  assert.equal(detectImageFormatFromBytes(SAMPLE_PNG_BYTES), 'png');
  assert.equal(detectImageFormatFromBytes(SAMPLE_JPEG_BYTES), 'jpeg');
  assert.equal(detectImageFormatFromBytes(SAMPLE_WEBP_BYTES), 'webp');

  const spoofedSvg = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
  assert.equal(detectImageFormatFromBytes(spoofedSvg), null);

  const spoofedPdf = new TextEncoder().encode('%PDF-1.7 fake image bytes');
  assert.equal(detectImageFormatFromBytes(spoofedPdf), null);
});

test('validateProfilePhotoUpload enforces format, magic bytes, and 5 MB size cap', () => {
  const okPng = validateProfilePhotoUpload('portrait.png', SAMPLE_PNG_BYTES, 'image/png');
  assert.equal(okPng.valid, true);
  assert.equal(okPng.canonicalExt, '.png');
  assert.equal(okPng.mimeType, 'image/png');

  const okJpeg = validateProfilePhotoUpload('photo.JPEG', SAMPLE_JPEG_BYTES, 'image/jpeg');
  assert.equal(okJpeg.valid, true);
  assert.equal(okJpeg.canonicalExt, '.jpg');

  const okWebp = validateProfilePhotoUpload('avatar.webp', SAMPLE_WEBP_BYTES, 'image/webp');
  assert.equal(okWebp.valid, true);
  assert.equal(okWebp.canonicalExt, '.webp');

  // Spoofed SVG disguised as .jpg must be rejected
  const spoofed = validateProfilePhotoUpload(
    'evil.jpg',
    new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    'image/jpeg'
  );
  assert.equal(spoofed.valid, false);

  // Disallowed extension must be rejected
  const badExt = validateProfilePhotoUpload('avatar.svg', SAMPLE_PNG_BYTES);
  assert.equal(badExt.valid, false);

  // Oversized (>5 MB) must be rejected
  const huge = new Uint8Array(MAX_PROFILE_PHOTO_BYTES + 1);
  huge.set(SAMPLE_PNG_BYTES, 0);
  const tooBig = validateProfilePhotoUpload('huge.png', huge, 'image/png');
  assert.equal(tooBig.valid, false);
});

test('buildSafeProfilePhotoFilename strips path traversal and unsafe characters', () => {
  const safe = buildSafeProfilePhotoFilename('../../etc/passwd', '.png', 'ab12cd34', 1700000000000);
  assert.equal(safe.includes('..'), false);
  assert.equal(safe.includes('/'), false);
  assert.match(safe, /^avatar-[a-z0-9_-]+-1700000000000-ab12cd34\.png$/);
});

test('resolveLoginDisplayName always preserves official role labels for Admin roles', () => {
  assert.equal(
    resolveLoginDisplayName({ id: 'emp-super-01', role: 'super_admin', fullName: 'Rajesh Sharma' }),
    'Super Admin'
  );
  assert.equal(
    resolveLoginDisplayName({ id: 'emp-sales-01', role: 'sales_manager', fullName: 'Amit Kumar' }),
    'Sales Manager'
  );
  assert.equal(
    resolveLoginDisplayName({ id: 'emp-acct-01', role: 'accountant', fullName: 'Neha Verma' }),
    'Accounts'
  );
  assert.equal(
    resolveLoginDisplayName({ id: 'cust-vikram-01', role: 'customer', fullName: 'Vikram Singh Rajput' }),
    'Vikram Singh Rajput'
  );
  assert.equal(
    resolveLoginDisplayName({ id: 'stf-1', role: 'staff', fullName: 'Ramesh Yadav' }),
    'Ramesh Yadav'
  );
});

test('sanitizeSelfProfileUpdate strips forbidden privilege-escalation fields', () => {
  const sanitized = sanitizeSelfProfileUpdate(
    {
      fullName: 'Vikram Singh Rajput',
      email: '  Vikram@RoyalSpice.IN ',
      phone: '+91 98790 54321',
      companyName: 'Royal Spice Hospitality',
      role: 'super_admin',
      isActive: false,
      permissions: ['employees.manage'],
      userId: 'emp-super-01',
      passwordHash: 'injected',
    },
    'customer'
  );

  assert.equal(sanitized.fullName, 'Vikram Singh Rajput');
  assert.equal(sanitized.email, 'vikram@royalspice.in');
  assert.equal(sanitized.companyName, 'Royal Spice Hospitality');
  assert.equal(sanitized.rejectedFields.includes('role'), true);
  assert.equal(sanitized.rejectedFields.includes('isActive'), true);
  assert.equal(sanitized.rejectedFields.includes('permissions'), true);
  assert.equal(sanitized.rejectedFields.includes('userId'), true);
  assert.equal(sanitized.rejectedFields.includes('passwordHash'), true);
});

test('canSessionAccessAdminProfiles enforces strict RBAC for Super Admin vs Sales Manager vs Accounts vs Customer', () => {
  assert.equal(canSessionAccessAdminProfiles({ role: 'super_admin' }, 'view'), true);
  assert.equal(canSessionAccessAdminProfiles({ role: 'super_admin' }, 'manage'), true);
  assert.equal(canSessionAccessAdminProfiles({ role: 'super_admin' }, 'status'), true);

  // Sales Manager & Accounts without explicit user_profiles permissions must be blocked
  assert.equal(canSessionAccessAdminProfiles({ role: 'sales_manager', permissions: ['crm.manage'] }, 'view'), false);
  assert.equal(canSessionAccessAdminProfiles({ role: 'accountant', permissions: ['invoices.manage'] }, 'view'), false);
  assert.equal(canSessionAccessAdminProfiles({ role: 'customer' }, 'view'), false);
  assert.equal(canSessionAccessAdminProfiles({ role: 'staff' }, 'view'), false);

  // Sales Manager granted explicit view permission can view but not deactivate
  assert.equal(
    canSessionAccessAdminProfiles({ role: 'sales_manager', permissions: ['user_profiles.view'] }, 'view'),
    true
  );
  assert.equal(
    canSessionAccessAdminProfiles({ role: 'sales_manager', permissions: ['user_profiles.view'] }, 'status'),
    false
  );
});

test('filterUnifiedUserProfiles filters by search, role, and status cleanly', () => {
  const sample: UnifiedUserProfile[] = [
    {
      id: 'emp-super-01',
      accountType: 'employee',
      fullName: 'Super Admin',
      loginDisplayName: 'Super Admin',
      role: 'super_admin',
      roleLabel: 'Super Admin',
      designation: 'Super Admin',
      department: 'Executive Management',
      email: 'admin@kitchkraft.in',
      mobile: '+91 9431892187',
      isActive: true,
      accountStatus: 'Active',
      createdAt: '2026-01-15T10:00:00.000Z',
      updatedAt: '2026-01-15T10:00:00.000Z',
      canResetPassword: true,
    },
    {
      id: 'cust-vikram-01',
      accountType: 'customer',
      fullName: 'Vikram Singh Rajput',
      loginDisplayName: 'Vikram Singh Rajput',
      role: 'customer',
      roleLabel: 'Customer',
      designation: 'Customer',
      department: 'Customer Portal',
      email: 'vikram.rajput@royalspice.in',
      mobile: '+91 98790 54321',
      companyName: 'Royal Spice Hospitality Pvt Ltd',
      isActive: false,
      accountStatus: 'Inactive',
      createdAt: '2026-01-15T10:00:00.000Z',
      updatedAt: '2026-01-15T10:00:00.000Z',
      canResetPassword: true,
    },
  ];

  assert.equal(filterUnifiedUserProfiles(sample, { search: 'royal spice' }).length, 1);
  assert.equal(filterUnifiedUserProfiles(sample, { role: 'super_admin' }).length, 1);
  assert.equal(filterUnifiedUserProfiles(sample, { status: 'active' }).length, 1);
  assert.equal(filterUnifiedUserProfiles(sample, { status: 'inactive' }).length, 1);
  assert.equal(getAvatarInitials('Vikram Singh Rajput'), 'VS');
  assert.equal(getAvatarInitials('Accounts'), 'AC');
});
