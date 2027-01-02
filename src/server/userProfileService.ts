import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AuthSessionRecord,
  CustomerAccount,
  EmployeeAccount,
  StaffMemberRecord,
  UnifiedUserAccountType,
  UnifiedUserProfile,
  UserActivityEventType,
  UserActivityLogEntry,
} from '../types';
import { getRoleDisplayTitle } from '../utils/erpRbac';
import {
  CORE_ADMIN_IDS,
  buildSafeProfilePhotoFilename,
  resolveLoginDisplayName,
  sanitizeSelfProfileUpdate,
  validateProfilePhotoUpload,
} from '../utils/profileManagement';
import type { DatabaseSchema } from './db';

export const PROFILE_PHOTOS_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'profile-photos');
fs.mkdirSync(PROFILE_PHOTOS_DIR, { recursive: true });

export interface UserProfileServiceDeps {
  getData: () => DatabaseSchema;
  persist: () => Promise<void>;
  ensureStaffHydrated: () => void;
  hashCustomerPassword: (password: string) => string;
  hashScryptPassword: (password: string) => string;
  addAuditLog: (
    actorName: string,
    actorRole: string,
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ) => Promise<void>;
}

type ResolvedTargetAccount =
  | { type: 'employee'; record: EmployeeAccount }
  | { type: 'staff'; record: StaffMemberRecord }
  | { type: 'customer'; record: CustomerAccount };

export class UserProfileService {
  constructor(private readonly deps: UserProfileServiceDeps) {}

  private ensureActivityStore(): UserActivityLogEntry[] {
    const data = this.deps.getData();
    if (!Array.isArray(data.userActivityLogs)) {
      data.userActivityLogs = [];
    }
    return data.userActivityLogs;
  }

  public recordActivity(params: {
    userId: string;
    accountType: UnifiedUserAccountType;
    eventType: UserActivityEventType;
    actorName: string;
    actorRole: string;
    summary: string;
    timestamp?: string;
  }): UserActivityLogEntry {
    const store = this.ensureActivityStore();
    const entry: UserActivityLogEntry = {
      id: `uact-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      userId: params.userId,
      accountType: params.accountType,
      eventType: params.eventType,
      timestamp: params.timestamp || new Date().toISOString(),
      actorName: params.actorName || 'System',
      actorRole: params.actorRole || 'system',
      summary: params.summary,
    };
    store.unshift(entry);
    if (store.length > 1500) {
      store.length = 1500;
    }
    return entry;
  }

  private findTargetById(userId: string): ResolvedTargetAccount | null {
    const data = this.deps.getData();
    this.deps.ensureStaffHydrated();

    const emp = (data.employees || []).find((e) => e.id === userId);
    if (emp) return { type: 'employee', record: emp };

    const staff = (data.staffMembers || []).find((s) => s.id === userId);
    if (staff) return { type: 'staff', record: staff };

    const cust = (data.customers || []).find((c) => c.id === userId);
    if (cust) return { type: 'customer', record: cust };

    return null;
  }

  private mapEmployeeToProfile(emp: EmployeeAccount): UnifiedUserProfile {
    const isCoreAdminRole = CORE_ADMIN_IDS.has(emp.id);
    const loginDisplayName = resolveLoginDisplayName({
      id: emp.id,
      role: emp.role,
      fullName: emp.fullName,
      name: emp.name,
    });
    return {
      id: emp.id,
      userId: emp.id,
      accountType: 'employee',
      fullName: (emp.fullName || emp.name || loginDisplayName).trim(),
      loginDisplayName,
      username: emp.username,
      employeeCode: emp.username.toUpperCase(),
      role: emp.role,
      roleLabel: getRoleDisplayTitle(emp.role),
      designation: emp.designation || getRoleDisplayTitle(emp.role),
      department: emp.department || 'Administration',
      email: emp.email,
      mobile: emp.mobile || '',
      phone: emp.mobile || '',
      profilePhotoUrl: emp.profilePhotoUrl || undefined,
      profilePhotoUpdatedAt: emp.profilePhotoUpdatedAt,
      isActive: emp.isActive !== false,
      accountStatus: emp.isActive !== false ? 'Active' : 'Inactive',
      createdAt: emp.createdAt,
      lastLoginAt: emp.lastLoginAt,
      lastLogoutAt: emp.lastLogoutAt,
      updatedAt: emp.updatedAt,
      profileUpdatedAt: emp.updatedAt || emp.profilePhotoUpdatedAt,
      canResetPassword: true,
      isCoreAdminRole,
    };
  }

  private mapStaffToProfile(staff: StaffMemberRecord): UnifiedUserProfile {
    const active = staff.status === 'Active';
    return {
      id: staff.id,
      userId: staff.id,
      accountType: 'staff',
      fullName: staff.fullName,
      loginDisplayName: staff.fullName,
      username: staff.loginUsername || staff.employeeCode,
      employeeCode: staff.employeeCode,
      role: 'staff',
      roleLabel: 'Staff',
      designation: staff.designation || 'Staff Member',
      department: staff.department || 'Operations',
      email: staff.email || '',
      mobile: staff.mobile || '',
      phone: staff.mobile || '',
      profilePhotoUrl: staff.photoUrl || undefined,
      isActive: active,
      accountStatus: active ? 'Active' : 'Inactive',
      createdAt: staff.createdAt,
      lastLoginAt: staff.lastLoginAt,
      updatedAt: staff.updatedAt,
      profileUpdatedAt: staff.updatedAt,
      canResetPassword: true,
      isCoreAdminRole: false,
    };
  }

  private mapCustomerToProfile(cust: CustomerAccount): UnifiedUserProfile {
    const active = cust.isActive !== false;
    return {
      id: cust.id,
      userId: cust.id,
      accountType: 'customer',
      fullName: cust.name,
      loginDisplayName: cust.name,
      username: cust.email,
      role: 'customer',
      roleLabel: 'Customer',
      designation: cust.designation || 'Customer Account',
      department: cust.department || 'Customer Portal',
      email: cust.email,
      mobile: cust.phone || '',
      phone: cust.phone || '',
      companyName: cust.companyName || '',
      gstin: cust.gstin || '',
      profilePhotoUrl: cust.profilePhotoUrl || undefined,
      profilePhotoUpdatedAt: cust.profilePhotoUpdatedAt,
      isActive: active,
      accountStatus: active ? 'Active' : 'Inactive',
      createdAt: cust.createdAt,
      lastLoginAt: cust.lastLoginAt,
      lastLogoutAt: cust.lastLogoutAt,
      updatedAt: cust.updatedAt,
      profileUpdatedAt: cust.updatedAt || cust.profilePhotoUpdatedAt,
      canResetPassword: true,
      isCoreAdminRole: false,
    };
  }

  public listAllProfiles(): UnifiedUserProfile[] {
    const data = this.deps.getData();
    this.deps.ensureStaffHydrated();

    const employees = (data.employees || []).map((e) => this.mapEmployeeToProfile(e));
    const staff = (data.staffMembers || []).map((s) => this.mapStaffToProfile(s));
    const customers = (data.customers || []).map((c) => this.mapCustomerToProfile(c));

    return [...employees, ...staff, ...customers];
  }

  public getProfileById(userId: string): UnifiedUserProfile | null {
    const found = this.findTargetById(userId);
    if (!found) return null;
    if (found.type === 'employee') return this.mapEmployeeToProfile(found.record);
    if (found.type === 'staff') return this.mapStaffToProfile(found.record);
    return this.mapCustomerToProfile(found.record);
  }

  public getActivityTimeline(userId: string): UserActivityLogEntry[] {
    const data = this.deps.getData();
    const found = this.findTargetById(userId);
    if (!found) return [];

    const explicit = this.ensureActivityStore().filter((entry) => entry.userId === userId);
    const merged: UserActivityLogEntry[] = [...explicit];
    const seenKeys = new Set(
      explicit.map((e) => `${e.eventType}:${e.timestamp.slice(0, 19)}`)
    );

    const pushIfNew = (item: UserActivityLogEntry) => {
      const key = `${item.eventType}:${item.timestamp.slice(0, 19)}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push(item);
      }
    };

    // Baseline Account Created event
    const createdAt = found.record.createdAt || new Date().toISOString();
    pushIfNew({
      id: `synth-created-${userId}`,
      userId,
      accountType: found.type,
      eventType: 'account_created',
      timestamp: createdAt,
      actorName: 'System',
      actorRole: 'system',
      summary: 'User account created and registered in KitchKraft database.',
    });

    // Historical login & password reset entries for employees
    if (found.type === 'employee') {
      const emp = found.record;
      for (const lh of data.loginHistory || []) {
        if (lh.employeeId !== emp.id) continue;
        if (lh.status === 'Success') {
          pushIfNew({
            id: `lh-${lh.id}`,
            userId,
            accountType: 'employee',
            eventType: 'login_success',
            timestamp: lh.timestamp,
            actorName: emp.name,
            actorRole: emp.role,
            summary: `Successful login into ${getRoleDisplayTitle(emp.role)} workspace.`,
          });
        } else if (lh.status === 'Logout') {
          pushIfNew({
            id: `lh-${lh.id}`,
            userId,
            accountType: 'employee',
            eventType: 'logout',
            timestamp: lh.timestamp,
            actorName: emp.name,
            actorRole: emp.role,
            summary: 'Signed out and terminated active session.',
          });
        } else if (lh.status === 'Password Reset') {
          pushIfNew({
            id: `lh-${lh.id}`,
            userId,
            accountType: 'employee',
            eventType: 'password_reset',
            timestamp: lh.timestamp,
            actorName: 'Authorized Admin',
            actorRole: 'super_admin',
            summary: 'Account password was securely reset.',
          });
        }
      }
    }

    // Historical login/logout entries for staff members
    if (found.type === 'staff') {
      for (const slh of data.staffLoginHistory || []) {
        if (slh.staffId !== userId) continue;
        if (slh.activityStatus === 'Active' || slh.activityStatus === 'Logged Out') {
          pushIfNew({
            id: `slh-in-${slh.id}`,
            userId,
            accountType: 'staff',
            eventType: 'login_success',
            timestamp: slh.loginAt,
            actorName: found.record.fullName,
            actorRole: 'staff',
            summary: `Signed into Staff Portal (${slh.selectedWorkLocation}).`,
          });
        }
        if (slh.logoutAt) {
          pushIfNew({
            id: `slh-out-${slh.id}`,
            userId,
            accountType: 'staff',
            eventType: 'logout',
            timestamp: slh.logoutAt,
            actorName: found.record.fullName,
            actorRole: 'staff',
            summary: 'Signed out from Staff Portal.',
          });
        }
      }
    }

    // Last login fallback if present
    const lastLoginAt = found.record.lastLoginAt;
    if (lastLoginAt) {
      pushIfNew({
        id: `synth-last-login-${userId}`,
        userId,
        accountType: found.type,
        eventType: 'login_success',
        timestamp: lastLoginAt,
        actorName:
          found.type === 'staff'
            ? found.record.fullName
            : found.record.name,
        actorRole: found.type === 'employee' ? found.record.role : found.type,
        summary: 'Last recorded successful sign-in.',
      });
    }

    return merged
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 60);
  }

  private syncActiveSessionsForUser(userId: string): void {
    const data = this.deps.getData();
    const profile = this.getProfileById(userId);
    if (!profile || !data.sessions) return;

    for (const [token, sess] of Object.entries(data.sessions)) {
      if (!sess || sess.userId !== userId) continue;
      if (!profile.isActive) {
        delete data.sessions[token];
        continue;
      }
      sess.profilePhotoUrl = profile.profilePhotoUrl;
      sess.fullName = profile.fullName;
      sess.loginDisplayName = profile.loginDisplayName;
      sess.name = profile.loginDisplayName;
      sess.phone = profile.mobile;
      sess.email = profile.email;
      sess.department = profile.department;
      sess.designation = profile.designation;
      if (profile.accountType === 'customer') {
        sess.companyName = profile.companyName;
        sess.gstin = profile.gstin;
      }
    }
  }

  private revokeAllSessionsForUser(userId: string): void {
    const data = this.deps.getData();
    if (!data.sessions) return;
    for (const [token, sess] of Object.entries(data.sessions)) {
      if (sess && sess.userId === userId) {
        delete data.sessions[token];
      }
    }
  }

  private safeDeleteStoredPhotoFile(photoUrl?: string): void {
    if (!photoUrl || !photoUrl.startsWith('/api/uploads/profile-photos/')) return;
    const filename = path.basename(photoUrl);
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
    const resolved = path.resolve(PROFILE_PHOTOS_DIR, filename);
    if (!resolved.startsWith(PROFILE_PHOTOS_DIR + path.sep)) return;
    try {
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    } catch {
      // ignore non-critical disk cleanup failure
    }
  }

  public async uploadProfilePhoto(
    targetUserId: string,
    payload: { fileName: string; dataBase64: string; mimeType?: string },
    actor: { name: string; role: string }
  ): Promise<{ profile: UnifiedUserProfile; photoUrl: string; sizeBytes: number; mimeType: string }> {
    const found = this.findTargetById(targetUserId);
    if (!found) {
      throw new Error('User account not found.');
    }

    const rawBase64 = String(payload.dataBase64 || '').trim();
    const base64Body = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
    if (!base64Body) {
      throw new Error('Image data is required.');
    }

    const buffer = Buffer.from(base64Body, 'base64');
    const validation = validateProfilePhotoUpload(
      String(payload.fileName || 'avatar.jpg'),
      buffer,
      payload.mimeType
    );

    if (!validation.valid || !validation.canonicalExt || !validation.mimeType) {
      throw new Error(validation.error || 'Invalid profile photo upload.');
    }

    const safeFileName = buildSafeProfilePhotoFilename(
      targetUserId,
      validation.canonicalExt,
      crypto.randomBytes(6).toString('hex')
    );
    const resolvedPath = path.resolve(PROFILE_PHOTOS_DIR, safeFileName);
    if (!resolvedPath.startsWith(PROFILE_PHOTOS_DIR + path.sep)) {
      throw new Error('Invalid storage path.');
    }

    fs.mkdirSync(PROFILE_PHOTOS_DIR, { recursive: true });
    fs.writeFileSync(resolvedPath, buffer);
    const newUrl = `/api/uploads/profile-photos/${safeFileName}`;
    const now = new Date().toISOString();

    let previousUrl: string | undefined;
    if (found.type === 'employee') {
      previousUrl = found.record.profilePhotoUrl;
      found.record.profilePhotoUrl = newUrl;
      found.record.profilePhotoUpdatedAt = now;
      found.record.updatedAt = now;
    } else if (found.type === 'staff') {
      previousUrl = found.record.photoUrl;
      found.record.photoUrl = newUrl;
      found.record.updatedAt = now;
    } else {
      previousUrl = found.record.profilePhotoUrl;
      found.record.profilePhotoUrl = newUrl;
      found.record.profilePhotoUpdatedAt = now;
      found.record.updatedAt = now;
    }

    if (previousUrl && previousUrl !== newUrl) {
      this.safeDeleteStoredPhotoFile(previousUrl);
    }

    this.syncActiveSessionsForUser(targetUserId);
    this.recordActivity({
      userId: targetUserId,
      accountType: found.type,
      eventType: 'photo_uploaded',
      actorName: actor.name,
      actorRole: actor.role,
      summary: previousUrl
        ? `Profile photo replaced by ${actor.name}.`
        : `Profile photo uploaded by ${actor.name}.`,
      timestamp: now,
    });
    await this.deps.addAuditLog(
      actor.name,
      actor.role,
      'USER_PROFILE_PHOTO_UPDATED',
      'UserProfile',
      targetUserId,
      `Updated profile photo for ${targetUserId}`
    );
    await this.deps.persist();

    const profile = this.getProfileById(targetUserId)!;
    return {
      profile,
      photoUrl: newUrl,
      sizeBytes: buffer.length,
      mimeType: validation.mimeType,
    };
  }

  public async removeProfilePhoto(
    targetUserId: string,
    actor: { name: string; role: string }
  ): Promise<UnifiedUserProfile> {
    const found = this.findTargetById(targetUserId);
    if (!found) {
      throw new Error('User account not found.');
    }

    const now = new Date().toISOString();
    let previousUrl: string | undefined;

    if (found.type === 'employee') {
      previousUrl = found.record.profilePhotoUrl;
      found.record.profilePhotoUrl = undefined;
      found.record.profilePhotoUpdatedAt = now;
      found.record.updatedAt = now;
    } else if (found.type === 'staff') {
      previousUrl = found.record.photoUrl;
      found.record.photoUrl = undefined;
      found.record.updatedAt = now;
    } else {
      previousUrl = found.record.profilePhotoUrl;
      found.record.profilePhotoUrl = undefined;
      found.record.profilePhotoUpdatedAt = now;
      found.record.updatedAt = now;
    }

    if (previousUrl) {
      this.safeDeleteStoredPhotoFile(previousUrl);
    }

    this.syncActiveSessionsForUser(targetUserId);
    this.recordActivity({
      userId: targetUserId,
      accountType: found.type,
      eventType: 'photo_removed',
      actorName: actor.name,
      actorRole: actor.role,
      summary: `Profile photo removed by ${actor.name}.`,
      timestamp: now,
    });
    await this.deps.addAuditLog(
      actor.name,
      actor.role,
      'USER_PROFILE_PHOTO_REMOVED',
      'UserProfile',
      targetUserId,
      `Removed profile photo for ${targetUserId}`
    );
    await this.deps.persist();
    return this.getProfileById(targetUserId)!;
  }

  public async updateOwnProfile(
    session: AuthSessionRecord,
    rawBody: Record<string, unknown>
  ): Promise<UnifiedUserProfile> {
    const found = this.findTargetById(session.userId);
    if (!found) {
      throw new Error('User profile not found.');
    }

    const clean = sanitizeSelfProfileUpdate(rawBody || {}, found.type);
    const now = new Date().toISOString();
    const changedFields: string[] = [];

    if (found.type === 'employee') {
      const emp = found.record;
      const isCore = CORE_ADMIN_IDS.has(emp.id);
      if (clean.fullName && clean.fullName !== (emp.fullName || emp.name)) {
        emp.fullName = clean.fullName;
        // Core Admin roles MUST keep role-only login display name ("Super Admin", "Sales Manager", "Accounts")
        if (!isCore) {
          emp.name = clean.fullName;
        }
        changedFields.push('Full Name');
      }
      // Preserve official role contact numbers for core admin accounts
      if (!isCore && clean.phone !== undefined && clean.phone !== emp.mobile) {
        const nextPhone = clean.phone.replace(/[^0-9+() -]/g, '').trim();
        if (nextPhone && !/^[+]?[\d][\d ()-]{7,19}$/.test(nextPhone)) {
          throw new Error('Please enter a valid mobile number.');
        }
        const data = this.deps.getData();
        const duplicatePhone = [
          ...(data.employees || []).filter((item) => item.id !== emp.id).map((item) => item.mobile),
          ...(data.staffMembers || []).map((item) => item.mobile),
          ...(data.customers || []).map((item) => item.phone),
        ].some((phone) => String(phone || '').replace(/\D/g, '') === nextPhone.replace(/\D/g, '') && nextPhone.replace(/\D/g, '').length > 0);
        if (duplicatePhone) {
          throw new Error('Another account already uses this mobile number.');
        }
        emp.mobile = nextPhone;
        changedFields.push('Mobile Number');
      }
      if (clean.department !== undefined && clean.department !== emp.department) {
        emp.department = clean.department;
        changedFields.push('Department');
      }
      if (!isCore && clean.designation !== undefined && clean.designation !== emp.designation) {
        emp.designation = clean.designation;
        changedFields.push('Designation');
      }
      if (clean.email !== undefined) {
        const nextEmail = clean.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
          throw new Error('Please enter a valid email address.');
        }
        const data = this.deps.getData();
        const duplicate = [
          ...(data.employees || []).filter((item) => item.id !== emp.id).map((item) => item.email),
          ...(data.staffMembers || []).map((item) => item.email || ''),
          ...(data.customers || []).map((item) => item.email),
        ].some((email) => String(email || '').trim().toLowerCase() === nextEmail);
        if (duplicate) {
          throw new Error('Another account already uses this email address.');
        }
        if (nextEmail !== String(emp.email || '').trim().toLowerCase()) {
          emp.email = nextEmail;
          changedFields.push('Email');
        }
      }
      emp.updatedAt = now;
    } else if (found.type === 'staff') {
      const staff = found.record;
      if (clean.fullName && clean.fullName !== staff.fullName) {
        staff.fullName = clean.fullName;
        changedFields.push('Full Name');
      }
      if (clean.phone !== undefined && clean.phone !== staff.mobile) {
        staff.mobile = clean.phone;
        changedFields.push('Mobile Number');
      }
      staff.updatedAt = now;
    } else {
      const cust = found.record;
      if (clean.fullName && clean.fullName !== cust.name) {
        cust.name = clean.fullName;
        changedFields.push('Full Name');
      }
      if (clean.phone !== undefined && clean.phone !== cust.phone) {
        cust.phone = clean.phone;
        changedFields.push('Mobile Number');
      }
      if (clean.companyName !== undefined && clean.companyName !== (cust.companyName || '')) {
        cust.companyName = clean.companyName;
        changedFields.push('Company Name');
      }
      if (clean.gstin !== undefined && clean.gstin !== (cust.gstin || '')) {
        cust.gstin = clean.gstin;
        changedFields.push('GSTIN');
      }
      cust.updatedAt = now;
    }

    this.syncActiveSessionsForUser(session.userId);

    if (changedFields.length > 0) {
      this.recordActivity({
        userId: session.userId,
        accountType: found.type,
        eventType: 'profile_updated',
        actorName: session.name,
        actorRole: session.role,
        summary: `Updated profile fields: ${changedFields.join(', ')}.`,
        timestamp: now,
      });
      await this.deps.addAuditLog(
        session.name,
        session.role,
        'USER_PROFILE_SELF_UPDATED',
        'UserProfile',
        session.userId,
        `Updated own profile fields: ${changedFields.join(', ')}`
      );
    }

    await this.deps.persist();
    return this.getProfileById(session.userId)!;
  }

  public async adminUpdateProfile(
    targetUserId: string,
    updates: {
      fullName?: string;
      mobile?: string;
      phone?: string;
      email?: string;
      department?: string;
      designation?: string;
      companyName?: string;
      gstin?: string;
    },
    actor: { name: string; role: string }
  ): Promise<UnifiedUserProfile> {
    const found = this.findTargetById(targetUserId);
    if (!found) {
      throw new Error('User profile not found.');
    }

    const normalizedMobile = typeof updates.mobile === 'string' ? updates.mobile : updates.phone;
    const now = new Date().toISOString();
    const changedFields: string[] = [];

    if (found.type === 'employee') {
      const emp = found.record;
      const isCore = CORE_ADMIN_IDS.has(emp.id);
      if (typeof updates.fullName === 'string' && updates.fullName.trim()) {
        const val = updates.fullName.trim().slice(0, 120);
        if (val !== (emp.fullName || emp.name)) {
          emp.fullName = val;
          if (!isCore) emp.name = val;
          changedFields.push('Full Name');
        }
      }
      if (!isCore && typeof normalizedMobile === 'string' && normalizedMobile.trim() !== emp.mobile) {
        emp.mobile = normalizedMobile.trim().slice(0, 30);
        changedFields.push('Mobile Number');
      }
      if (typeof updates.department === 'string' && updates.department.trim() !== emp.department) {
        emp.department = updates.department.trim().slice(0, 80);
        changedFields.push('Department');
      }
      if (!isCore && typeof updates.designation === 'string' && updates.designation.trim() !== emp.designation) {
        emp.designation = updates.designation.trim().slice(0, 80);
        changedFields.push('Designation');
      }
      emp.updatedAt = now;
    } else if (found.type === 'staff') {
      const staff = found.record;
      if (typeof updates.fullName === 'string' && updates.fullName.trim() && updates.fullName.trim() !== staff.fullName) {
        staff.fullName = updates.fullName.trim().slice(0, 120);
        changedFields.push('Full Name');
      }
      if (typeof normalizedMobile === 'string' && normalizedMobile.trim() !== staff.mobile) {
        staff.mobile = normalizedMobile.trim().slice(0, 30);
        changedFields.push('Mobile Number');
      }
      if (typeof updates.email === 'string' && updates.email.trim() !== (staff.email || '')) {
        staff.email = updates.email.trim().toLowerCase().slice(0, 120);
        changedFields.push('Email');
      }
      if (typeof updates.department === 'string' && updates.department.trim() !== staff.department) {
        staff.department = updates.department.trim().slice(0, 80);
        changedFields.push('Department');
      }
      if (typeof updates.designation === 'string' && updates.designation.trim() !== staff.designation) {
        staff.designation = updates.designation.trim().slice(0, 80);
        changedFields.push('Designation');
      }
      staff.updatedAt = now;
    } else {
      const cust = found.record;
      if (typeof updates.fullName === 'string' && updates.fullName.trim() && updates.fullName.trim() !== cust.name) {
        cust.name = updates.fullName.trim().slice(0, 120);
        changedFields.push('Full Name');
      }
      if (typeof normalizedMobile === 'string' && normalizedMobile.trim() !== cust.phone) {
        cust.phone = normalizedMobile.trim().slice(0, 30);
        changedFields.push('Mobile Number');
      }
      if (typeof updates.department === 'string' && updates.department.trim() !== (cust.department || '')) {
        cust.department = updates.department.trim().slice(0, 80);
        changedFields.push('Department');
      }
      if (typeof updates.designation === 'string' && updates.designation.trim() !== (cust.designation || '')) {
        cust.designation = updates.designation.trim().slice(0, 80);
        changedFields.push('Designation');
      }
      if (typeof updates.companyName === 'string' && updates.companyName.trim() !== (cust.companyName || '')) {
        cust.companyName = updates.companyName.trim().slice(0, 120);
        changedFields.push('Company Name');
      }
      if (typeof updates.gstin === 'string' && updates.gstin.trim().toUpperCase() !== (cust.gstin || '')) {
        cust.gstin = updates.gstin.trim().toUpperCase().slice(0, 20);
        changedFields.push('GSTIN');
      }
      cust.updatedAt = now;
    }

    this.syncActiveSessionsForUser(targetUserId);

    if (changedFields.length > 0) {
      this.recordActivity({
        userId: targetUserId,
        accountType: found.type,
        eventType: 'profile_updated',
        actorName: actor.name,
        actorRole: actor.role,
        summary: `Profile updated by ${actor.name}: ${changedFields.join(', ')}.`,
        timestamp: now,
      });
      await this.deps.addAuditLog(
        actor.name,
        actor.role,
        'ADMIN_USER_PROFILE_UPDATED',
        'UserProfile',
        targetUserId,
        `Admin updated ${targetUserId}: ${changedFields.join(', ')}`
      );
    }

    await this.deps.persist();
    return this.getProfileById(targetUserId)!;
  }

  public async adminSetAccountStatus(
    targetUserId: string,
    isActive: boolean,
    actor: { id: string; name: string; role: string }
  ): Promise<UnifiedUserProfile> {
    const data = this.deps.getData();
    const found = this.findTargetById(targetUserId);
    if (!found) {
      throw new Error('User account not found.');
    }

    if (!isActive && targetUserId === actor.id) {
      throw new Error('You cannot deactivate your own active administrator account.');
    }

    if (found.type === 'employee' && found.record.role === 'super_admin' && !isActive) {
      const otherActiveSupers = (data.employees || []).filter(
        (e) => e.id !== targetUserId && e.role === 'super_admin' && e.isActive
      );
      if (otherActiveSupers.length === 0) {
        throw new Error('Cannot deactivate the only active Super Admin account.');
      }
    }

    const now = new Date().toISOString();
    if (found.type === 'employee') {
      found.record.isActive = isActive;
      found.record.updatedAt = now;
    } else if (found.type === 'staff') {
      found.record.status = isActive ? 'Active' : 'Inactive';
      found.record.updatedAt = now;
    } else {
      found.record.isActive = isActive;
      found.record.updatedAt = now;
    }

    if (!isActive) {
      this.revokeAllSessionsForUser(targetUserId);
    }

    this.recordActivity({
      userId: targetUserId,
      accountType: found.type,
      eventType: isActive ? 'account_activated' : 'account_deactivated',
      actorName: actor.name,
      actorRole: actor.role,
      summary: isActive
        ? `Account activated by ${actor.name}.`
        : `Account deactivated by ${actor.name}. Active sessions revoked.`,
      timestamp: now,
    });
    await this.deps.addAuditLog(
      actor.name,
      actor.role,
      isActive ? 'USER_ACCOUNT_ACTIVATED' : 'USER_ACCOUNT_DEACTIVATED',
      'UserProfile',
      targetUserId,
      `${isActive ? 'Activated' : 'Deactivated'} user account ${targetUserId}`
    );
    await this.deps.persist();
    return this.getProfileById(targetUserId)!;
  }

  public async adminResetUserPassword(
    targetUserId: string,
    newPassword: string,
    actor: { name: string; role: string }
  ): Promise<void> {
    const cleanPwd = String(newPassword || '');
    if (cleanPwd.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }

    const found = this.findTargetById(targetUserId);
    if (!found) {
      throw new Error('User account not found.');
    }

    const now = new Date().toISOString();
    if (found.type === 'employee') {
      found.record.passwordHash = this.deps.hashScryptPassword(cleanPwd);
      found.record.updatedAt = now;
    } else if (found.type === 'staff') {
      found.record.passwordHash = this.deps.hashScryptPassword(cleanPwd);
      found.record.updatedAt = now;
    } else {
      found.record.passwordHash = this.deps.hashCustomerPassword(cleanPwd);
      found.record.updatedAt = now;
    }

    // Revoke all active sessions so user must re-authenticate with new credentials
    this.revokeAllSessionsForUser(targetUserId);

    this.recordActivity({
      userId: targetUserId,
      accountType: found.type,
      eventType: 'password_reset',
      actorName: actor.name,
      actorRole: actor.role,
      summary: `Password securely reset by ${actor.name}. Existing sessions revoked.`,
      timestamp: now,
    });
    await this.deps.addAuditLog(
      actor.name,
      actor.role,
      'USER_PASSWORD_RESET',
      'UserProfile',
      targetUserId,
      `Password reset initiated for ${targetUserId} by ${actor.name}`
    );
    await this.deps.persist();
  }
}
