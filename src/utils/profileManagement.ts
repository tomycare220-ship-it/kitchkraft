import {
  EmployeePermission,
  EmployeeRole,
  UnifiedUserAccountType,
  UnifiedUserProfile,
  UserActivityEventType,
  UserSession,
} from '../types';
import { getRoleDisplayTitle, hasEmployeePermission } from './erpRbac';

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_PROFILE_PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const PROFILE_PHOTO_MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export const PROFILE_PHOTO_CANONICAL_EXT_BY_FORMAT: Record<'jpeg' | 'png' | 'webp', string> = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
};

export interface ValidatedImageResult {
  valid: boolean;
  error?: string;
  detectedFormat?: 'jpeg' | 'png' | 'webp';
  canonicalExt?: string;
  mimeType?: string;
  sizeBytes?: number;
}

/**
 * Inspects actual binary magic bytes to prevent spoofed file extensions (e.g. SVG/HTML/PDF renamed to .jpg).
 */
export function detectImageFormatFromBytes(bytes: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }

  // WEBP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Validates file name extension, byte length (<= 5 MB), and actual magic-byte image header.
 */
export function validateProfilePhotoUpload(
  fileName: string,
  bytes: Uint8Array,
  declaredMime?: string
): ValidatedImageResult {
  const cleanName = String(fileName || '').trim();
  const dotIdx = cleanName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? cleanName.slice(dotIdx).toLowerCase() : '';

  if (
    !ext ||
    !(ALLOWED_PROFILE_PHOTO_EXTENSIONS as readonly string[]).includes(ext)
  ) {
    return {
      valid: false,
      error: 'Unsupported format. Please upload a JPG, JPEG, PNG, or WEBP image.',
    };
  }

  if (!bytes || bytes.length === 0) {
    return {
      valid: false,
      error: 'Uploaded image file is empty.',
    };
  }

  if (bytes.length > MAX_PROFILE_PHOTO_BYTES) {
    return {
      valid: false,
      error: 'Profile photo must be 5 MB or smaller.',
    };
  }

  const detected = detectImageFormatFromBytes(bytes);
  if (!detected) {
    return {
      valid: false,
      error: 'Invalid image content. The uploaded file does not match a valid JPG, PNG, or WEBP image.',
    };
  }

  // Reject mismatch if client explicitly declared a non-image MIME
  if (declaredMime) {
    const lowerMime = declaredMime.trim().toLowerCase();
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(lowerMime)) {
      return {
        valid: false,
        error: 'Unsupported image MIME type. Only JPG, PNG, and WEBP are permitted.',
      };
    }
  }

  const canonicalExt = PROFILE_PHOTO_CANONICAL_EXT_BY_FORMAT[detected];
  const mimeType = PROFILE_PHOTO_MIME_BY_EXT[canonicalExt];

  return {
    valid: true,
    detectedFormat: detected,
    canonicalExt,
    mimeType,
    sizeBytes: bytes.length,
  };
}

/**
 * Builds a collision-resistant, path-traversal-proof filename for uploaded profile photos.
 */
export function buildSafeProfilePhotoFilename(
  userId: string,
  canonicalExt: string,
  uniqueHex: string,
  timestampMs: number = Date.now()
): string {
  const safeSlug = String(userId || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 28) || 'user';
  const safeExt =
    canonicalExt === '.png' || canonicalExt === '.webp' ? canonicalExt : '.jpg';
  const safeHex = String(uniqueHex || '000000')
    .toLowerCase()
    .replace(/[^a-f0-9]/g, '')
    .slice(0, 16) || '000000';
  return `avatar-${safeSlug}-${timestampMs}-${safeHex}${safeExt}`;
}

export const CORE_ADMIN_IDS = new Set(['emp-super-01', 'emp-sales-01', 'emp-acct-01']);

/**
 * Core Admin roles must always keep their official role display names ("Super Admin", "Sales Manager", "Accounts")
 * in headers and login display names, never replaced by personal full names.
 */
export function resolveLoginDisplayName(params: {
  id: string;
  role: UserSession['role'] | EmployeeRole | string;
  fullName?: string;
  name?: string;
}): string {
  const role = String(params.role || '');
  if (
    role === 'super_admin' ||
    role === 'admin' ||
    role === 'sales_manager' ||
    role === 'accountant'
  ) {
    return getRoleDisplayTitle(role);
  }
  return String(params.fullName || params.name || 'User').trim() || 'User';
}

export function isAdminRole(role?: string): boolean {
  return (
    role === 'super_admin' ||
    role === 'admin' ||
    role === 'sales_manager' ||
    role === 'accountant'
  );
}

/**
 * Sanitizes self-service profile update payloads to strictly prevent privilege escalation:
 * users can never modify their own role, permissions, active status, credentials, or userId.
 */
export interface SanitizedSelfProfileUpdate {
  fullName?: string;
  email?: string;
  phone?: string;
  department?: string;
  designation?: string;
  companyName?: string;
  gstin?: string;
  rejectedFields: string[];
}

const FORBIDDEN_SELF_EDIT_FIELDS = [
  'id',
  'userId',
  'role',
  'permissions',
  'customPermissions',
  'revokedPermissions',
  'restrictedModules',
  'isActive',
  'status',
  'accountStatus',
  'passwordHash',
  'password',
  'newPassword',
  'loginDisplayName',
  'employeeCode',
  'username',
] as const;

export function sanitizeSelfProfileUpdate(
  rawBody: Record<string, unknown>,
  accountType: UnifiedUserAccountType
): SanitizedSelfProfileUpdate {
  const rejectedFields: string[] = [];
  for (const field of FORBIDDEN_SELF_EDIT_FIELDS) {
    if (rawBody && Object.prototype.hasOwnProperty.call(rawBody, field) && rawBody[field] !== undefined) {
      rejectedFields.push(field);
    }
  }

  const result: SanitizedSelfProfileUpdate = { rejectedFields };

  if (typeof rawBody.fullName === 'string') {
    const trimmed = rawBody.fullName.trim().slice(0, 120);
    if (trimmed) result.fullName = trimmed;
  } else if (typeof rawBody.name === 'string') {
    const trimmed = rawBody.name.trim().slice(0, 120);
    if (trimmed) result.fullName = trimmed;
  }

  if (typeof rawBody.email === 'string') {
    result.email = rawBody.email.trim().toLowerCase().slice(0, 120);
  }

  if (typeof rawBody.phone === 'string') {
    result.phone = rawBody.phone.trim().slice(0, 30);
  } else if (typeof rawBody.mobile === 'string') {
    result.phone = rawBody.mobile.trim().slice(0, 30);
  }

  if (accountType === 'employee' || accountType === 'staff') {
    if (typeof rawBody.department === 'string') {
      result.department = rawBody.department.trim().slice(0, 80);
    }
    if (typeof rawBody.designation === 'string') {
      result.designation = rawBody.designation.trim().slice(0, 80);
    }
  }

  if (accountType === 'customer') {
    if (typeof rawBody.companyName === 'string') {
      result.companyName = rawBody.companyName.trim().slice(0, 120);
    }
    if (typeof rawBody.gstin === 'string') {
      result.gstin = rawBody.gstin.trim().toUpperCase().slice(0, 20);
    }
  }

  return result;
}

/**
 * Checks whether an authenticated session can perform admin profile actions on a target user.
 */
export function canSessionAccessAdminProfiles(
  session: { role?: string; permissions?: EmployeePermission[]; restrictedModules?: string[] } | null | undefined,
  action: 'view' | 'manage' | 'status'
): boolean {
  if (!session || !isAdminRole(session.role)) return false;
  if (session.role === 'super_admin' || session.role === 'admin') return true;
  if (action === 'view') {
    return (
      hasEmployeePermission(session, 'user_profiles.view') ||
      hasEmployeePermission(session, 'user_profiles.manage') ||
      hasEmployeePermission(session, 'employees.manage')
    );
  }
  if (action === 'manage') {
    return (
      hasEmployeePermission(session, 'user_profiles.manage') ||
      hasEmployeePermission(session, 'employees.manage')
    );
  }
  return (
    hasEmployeePermission(session, 'user_profiles.status') ||
    hasEmployeePermission(session, 'employees.manage')
  );
}

/**
 * Formats a concise human-readable label for profile activity event types.
 */
export function getUserActivityEventLabel(eventType: UserActivityEventType): string {
  switch (eventType) {
    case 'account_created':
      return 'Account Created';
    case 'login_success':
      return 'Successful Login';
    case 'logout':
      return 'Signed Out';
    case 'photo_uploaded':
      return 'Profile Photo Uploaded / Changed';
    case 'photo_removed':
      return 'Profile Photo Removed';
    case 'profile_updated':
      return 'Profile Information Updated';
    case 'password_reset':
      return 'Password Reset';
    case 'account_activated':
      return 'Account Activated';
    case 'account_deactivated':
      return 'Account Deactivated';
    default:
      return 'Account Activity';
  }
}

/**
 * Filters a unified user profile list by search term, role filter, and status filter.
 */
export function filterUnifiedUserProfiles(
  profiles: UnifiedUserProfile[],
  filters: {
    search?: string;
    role?: string;
    status?: 'all' | 'active' | 'inactive';
  }
): UnifiedUserProfile[] {
  const q = String(filters.search || '').trim().toLowerCase();
  const roleFilter = String(filters.role || 'all').toLowerCase();
  const statusFilter = filters.status || 'all';

  return profiles.filter((u) => {
    if (statusFilter === 'active' && !u.isActive) return false;
    if (statusFilter === 'inactive' && u.isActive) return false;
    if (roleFilter !== 'all' && u.role.toLowerCase() !== roleFilter) return false;
    if (!q) return true;
    const haystack = [
      u.fullName,
      u.loginDisplayName,
      u.id,
      u.employeeCode || '',
      u.roleLabel,
      u.email,
      u.mobile,
      u.department,
      u.designation,
      u.companyName || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Generates clean 1-2 character initials for default circular profile avatars.
 */
export function getAvatarInitials(name?: string, fallbackRole?: string): string {
  const source = String(name || fallbackRole || 'U').trim();
  if (!source) return 'U';
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
