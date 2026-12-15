import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Eye,
  Edit3,
  Camera,
  Trash2,
  Power,
  KeyRound,
  History,
  UserCheck,
  X,
  Save,
  RotateCcw,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { UnifiedUserProfile, UserActivityLogEntry, UserSession } from '../../../types';
import { api } from '../../../utils/api';
import {
  filterUnifiedUserProfiles,
  getUserActivityEventLabel,
} from '../../../utils/profileManagement';
import { UserAvatar } from '../../profile/UserAvatar';
import {
  ProfilePhotoCropModal,
  ProfilePhotoUploadPayload,
} from '../../profile/ProfilePhotoCropModal';

interface UserProfilesAdminPanelProps {
  currentUser: UserSession;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onOwnProfileUpdated?: (profile: UnifiedUserProfile) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const UserProfilesAdminPanel: React.FC<UserProfilesAdminPanelProps> = ({
  currentUser,
  onNotify,
  onOwnProfileUpdated,
}) => {
  const [profiles, setProfiles] = useState<UnifiedUserProfile[]>([]);
  const [permissions, setPermissions] = useState<{ canManage: boolean; canStatus: boolean }>({
    canManage: false,
    canStatus: false,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<
    'all' | 'super_admin' | 'sales_manager' | 'accountant' | 'staff' | 'customer'
  >('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Detail / Edit / Activity Modal state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detailProfile, setDetailProfile] = useState<UnifiedUserProfile | null>(null);
  const [detailActivity, setDetailActivity] = useState<UserActivityLogEntry[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modalTab, setModalTab] = useState<'profile' | 'activity' | 'security'>('profile');
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [photoCropOpen, setPhotoCropOpen] = useState(false);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const [confirmStatusToggle, setConfirmStatusToggle] = useState(false);

  // Edit form
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    department: '',
    designation: '',
    companyName: '',
    gstin: '',
  });

  // Reset password form
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [modalNotice, setModalNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await api.getAdminUserProfiles();
      setProfiles(data.profiles || []);
      setPermissions(data.permissions || { canManage: false, canStatus: false });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load user profiles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const syncProfileInList = useCallback(
    (updated: UnifiedUserProfile) => {
      const updatedId = updated.userId || updated.id;
      setProfiles((prev) =>
        prev.map((item) => ((item.userId || item.id) === updatedId ? updated : item))
      );
      if (updatedId === currentUser.id) {
        onOwnProfileUpdated?.(updated);
      }
    },
    [currentUser.id, onOwnProfileUpdated]
  );

  const hydrateEditForm = useCallback((p: UnifiedUserProfile) => {
    setEditForm({
      fullName: p.fullName || '',
      phone: p.phone || '',
      email: p.email || '',
      department: p.department || '',
      designation: p.designation || '',
      companyName: p.companyName || '',
      gstin: p.gstin || '',
    });
  }, []);

  const openUserModal = async (
    userId: string,
    initialTab: 'profile' | 'activity' | 'security' = 'profile',
    startInEditMode = false
  ) => {
    setSelectedUserId(userId);
    setModalTab(initialTab);
    setEditMode(startInEditMode && permissions.canManage);
    setModalNotice(null);
    setConfirmRemovePhoto(false);
    setConfirmStatusToggle(false);
    setNewPassword('');
    setConfirmPassword('');
    setDetailLoading(true);
    try {
      const data = await api.getAdminUserProfileDetail(userId);
      setDetailProfile(data.profile);
      setDetailActivity(data.activity || []);
      hydrateEditForm(data.profile);
    } catch (err: any) {
      setModalNotice({ type: 'error', text: err?.message || 'Could not load profile details.' });
    } finally {
      setDetailLoading(false);
    }
  };

  const closeModal = () => {
    setSelectedUserId(null);
    setDetailProfile(null);
    setDetailActivity([]);
    setEditMode(false);
    setModalNotice(null);
    setConfirmRemovePhoto(false);
    setConfirmStatusToggle(false);
    setPhotoCropOpen(false);
  };

  const filteredProfiles = useMemo(
    () =>
      filterUnifiedUserProfiles(profiles, {
        search,
        role: roleFilter,
        status: statusFilter,
      }),
    [profiles, search, roleFilter, statusFilter]
  );

  const summaryCounts = useMemo(() => {
    let active = 0;
    let withPhoto = 0;
    let admins = 0;
    let staff = 0;
    let customers = 0;
    for (const p of profiles) {
      if (p.isActive) active += 1;
      if (p.profilePhotoUrl) withPhoto += 1;
      if (p.accountType === 'employee') admins += 1;
      else if (p.accountType === 'staff') staff += 1;
      else customers += 1;
    }
    return { total: profiles.length, active, withPhoto, admins, staff, customers };
  }, [profiles]);

  const isCoreAdminTarget = Boolean(
    detailProfile &&
      (detailProfile.userId === 'emp-super-01' ||
        detailProfile.userId === 'emp-sales-01' ||
        detailProfile.userId === 'emp-acct-01')
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProfile) return;
    setSaving(true);
    setModalNotice(null);
    try {
      const payload: Record<string, string> = {
        fullName: editForm.fullName.trim(),
      };
      if (!isCoreAdminTarget) {
        payload.phone = editForm.phone.trim();
        payload.email = editForm.email.trim();
      }
      if (detailProfile.accountType !== 'customer') {
        payload.department = editForm.department.trim();
        payload.designation = editForm.designation.trim();
      } else {
        payload.companyName = editForm.companyName.trim();
        payload.gstin = editForm.gstin.trim();
      }

      const targetId = detailProfile.userId || detailProfile.id;
      const res = await api.updateAdminUserProfile(targetId, payload);
      setDetailProfile(res.profile);
      setDetailActivity(res.activity || []);
      hydrateEditForm(res.profile);
      syncProfileInList(res.profile);
      setEditMode(false);
      const msg = `Saved profile changes for ${res.profile.loginDisplayName}.`;
      setModalNotice({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to update user profile.';
      setModalNotice({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadUserPhoto = async (payload: ProfilePhotoUploadPayload) => {
    if (!detailProfile) return;
    const res = await api.uploadAdminUserProfilePhoto(detailProfile.userId || detailProfile.id, payload);
    setDetailProfile(res.profile);
    setDetailActivity(res.activity || []);
    syncProfileInList(res.profile);
    const msg = `Profile photo updated for ${res.profile.loginDisplayName}.`;
    setModalNotice({ type: 'success', text: msg });
    onNotify(msg, 'success');
  };

  const handleRemoveUserPhoto = async () => {
    if (!detailProfile) return;
    setSaving(true);
    setModalNotice(null);
    try {
      const res = await api.removeAdminUserProfilePhoto(detailProfile.userId || detailProfile.id);
      setDetailProfile(res.profile);
      setDetailActivity(res.activity || []);
      syncProfileInList(res.profile);
      setConfirmRemovePhoto(false);
      const msg = `Profile photo removed for ${res.profile.loginDisplayName}.`;
      setModalNotice({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not remove profile photo.';
      setModalNotice({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAccountStatus = async () => {
    if (!detailProfile) return;
    const nextActive = !detailProfile.isActive;
    setStatusBusy(true);
    setModalNotice(null);
    try {
      const res = await api.setAdminUserAccountStatus(detailProfile.userId || detailProfile.id, nextActive);
      setDetailProfile(res.profile);
      setDetailActivity(res.activity || []);
      syncProfileInList(res.profile);
      setConfirmStatusToggle(false);
      const msg = nextActive
        ? `Account activated for ${res.profile.loginDisplayName}.`
        : `Account deactivated and active sessions revoked for ${res.profile.loginDisplayName}.`;
      setModalNotice({ type: 'success', text: msg });
      onNotify(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to update account status.';
      setModalNotice({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProfile) return;
    if (newPassword.trim().length < 8) {
      setModalNotice({ type: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setModalNotice({ type: 'error', text: 'Password and confirm password do not match.' });
      return;
    }
    setPasswordBusy(true);
    setModalNotice(null);
    try {
      const res = await api.resetAdminUserPassword(detailProfile.userId || detailProfile.id, newPassword);
      setDetailActivity(res.activity || []);
      setNewPassword('');
      setConfirmPassword('');
      setModalNotice({ type: 'success', text: res.message });
      onNotify(res.message, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not reset password.';
      setModalNotice({ type: 'error', text: msg });
      onNotify(msg, 'error');
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="admin-user-profiles-panel">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Accounts', value: summaryCounts.total, accent: 'text-[#0B2D5C]' },
          { label: 'Active Users', value: summaryCounts.active, accent: 'text-[#07834B]' },
          { label: 'Admin Roles', value: summaryCounts.admins, accent: 'text-slate-800' },
          { label: 'Staff Members', value: summaryCounts.staff, accent: 'text-slate-800' },
          { label: 'Customers', value: summaryCounts.customers, accent: 'text-slate-800' },
        ].map((metric) => (
          <div key={metric.label} className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {metric.label}
            </div>
            <div className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${metric.accent}`}>
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by full name, login name, user ID, mobile, email, department..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0B2D5C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            aria-label="Filter by role"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B2D5C]"
          >
            <option value="all">All Roles</option>
            <option value="super_admin">Super Admin</option>
            <option value="sales_manager">Sales Manager</option>
            <option value="accountant">Accounts</option>
            <option value="staff">Staff</option>
            <option value="customer">Customer</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter by status"
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B2D5C]"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <button
            type="button"
            onClick={loadProfiles}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* User Profiles Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0B2D5C]">
            <UserCheck className="w-4 h-4 text-[#07834B]" />
            <span>Administration → User Management → User Profiles</span>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {filteredProfiles.length} of {profiles.length} accounts ({summaryCounts.withPhoto} with photo)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">User / Full Name</th>
                <th className="py-3 px-3">Login Display Name</th>
                <th className="py-3 px-3">User ID</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Contact</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Created / Last Login</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin text-[#0B2D5C] mx-auto mb-2" />
                    Loading registered user profiles...
                  </td>
                </tr>
              ) : filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    No user profiles match the current search or filter.
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((user) => (
                  <tr key={user.userId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5 min-w-[170px]">
                        <UserAvatar
                          photoUrl={user.profilePhotoUrl}
                          name={user.loginDisplayName}
                          roleLabel={user.roleLabel}
                          size="md"
                          variant={user.accountType === 'employee' ? 'navy' : 'emerald'}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate max-w-[160px]">
                            {user.fullName}
                          </div>
                          {user.companyName && (
                            <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                              {user.companyName}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-semibold text-[#0B2D5C] whitespace-nowrap">
                      {user.loginDisplayName}
                    </td>

                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      <div>{user.employeeCode || user.userId}</div>
                      {user.employeeCode && (
                        <div className="text-[10px] text-slate-400">{user.userId}</div>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{user.roleLabel}</div>
                      {user.designation && user.designation !== user.roleLabel && (
                        <div className="text-[11px] text-slate-500">{user.designation}</div>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {user.phone || '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                        {user.email || '—'}
                      </div>
                    </td>

                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {user.department || '—'}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          user.isActive ? 'text-[#07834B]' : 'text-red-600'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            user.isActive ? 'bg-[#07834B]' : 'bg-red-500'
                          }`}
                        />
                        {user.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="py-3 px-3 font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                      <div>Created: {formatDateShort(user.createdAt)}</div>
                      <div className="text-slate-500">Login: {formatDateTime(user.lastLoginAt)}</div>
                      <div className="text-slate-400">Updated: {formatDateShort(user.profileUpdatedAt)}</div>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openUserModal(user.userId || user.id, 'profile', false)}
                          title="View Profile"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:border-[#0B2D5C] hover:text-[#0B2D5C] text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        {permissions.canManage && (
                          <button
                            type="button"
                            onClick={() => openUserModal(user.userId || user.id, 'profile', true)}
                            title="Edit Profile"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white text-[#0B2D5C] hover:bg-[#0B2D5C] hover:text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openUserModal(user.userId || user.id, 'activity', false)}
                          title="View Activity Log"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:border-[#07834B] hover:text-[#07834B] text-[11px] font-semibold cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Profile Detail / Edit / Activity / Security Modal */}
      {selectedUserId && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-user-profile-modal-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-[#0B2D5C] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  photoUrl={detailProfile?.profilePhotoUrl}
                  name={detailProfile?.loginDisplayName || 'User'}
                  roleLabel={detailProfile?.roleLabel}
                  size="lg"
                  variant="emerald"
                  className="ring-2 ring-white/25"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                    USER PROFILE MANAGEMENT
                  </div>
                  <h3 id="admin-user-profile-modal-title" className="text-base font-bold truncate">
                    {detailProfile?.loginDisplayName || 'Loading profile...'}
                  </h3>
                  {detailProfile && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300">
                      <span>{detailProfile.roleLabel}</span>
                      <span className="font-mono">{detailProfile.employeeCode || detailProfile.userId}</span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            detailProfile.isActive ? 'bg-emerald-400' : 'bg-red-400'
                          }`}
                        />
                        {detailProfile.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close user profile modal"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="px-5 pt-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0 overflow-x-auto">
              {[
                { id: 'profile' as const, label: 'Profile & Photo', icon: UserCheck },
                { id: 'activity' as const, label: `Activity History (${detailActivity.length})`, icon: History },
                ...(permissions.canStatus
                  ? [{ id: 'security' as const, label: 'Account Status & Password', icon: KeyRound }]
                  : []),
              ].map((tab) => {
                const Icon = tab.icon;
                const active = modalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setModalTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[#0B2D5C] text-[#0B2D5C]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {modalNotice && (
                <div
                  className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs font-medium ${
                    modalNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {modalNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#07834B]" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  )}
                  <span>{modalNotice.text}</span>
                </div>
              )}

              {detailLoading || !detailProfile ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0B2D5C] mx-auto mb-2" />
                  Loading profile details...
                </div>
              ) : (
                <>
                  {/* TAB 1: PROFILE & PHOTO */}
                  {modalTab === 'profile' && (
                    <div className="space-y-5">
                      {/* Photo controls row */}
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <UserAvatar
                            photoUrl={detailProfile.profilePhotoUrl}
                            name={detailProfile.loginDisplayName}
                            roleLabel={detailProfile.roleLabel}
                            size="xl"
                            variant="navy"
                          />
                          <div>
                            <div className="text-sm font-bold text-slate-900">{detailProfile.fullName}</div>
                            <div className="text-xs text-slate-500">
                              Login Display Name:{' '}
                              <span className="font-semibold text-[#0B2D5C]">
                                {detailProfile.loginDisplayName}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                              Photo updated: {formatDateTime(detailProfile.profilePhotoUpdatedAt)}
                            </div>
                          </div>
                        </div>

                        {permissions.canManage && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPhotoCropOpen(true)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-[#092347] cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              {detailProfile.profilePhotoUrl ? 'Change Photo' : 'Upload Photo'}
                            </button>

                            {detailProfile.profilePhotoUrl && !confirmRemovePhoto && (
                              <button
                                type="button"
                                onClick={() => setConfirmRemovePhoto(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-700 bg-white hover:bg-red-50 text-xs font-semibold cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove Photo
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {confirmRemovePhoto && (
                        <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-red-800">
                            Confirm removing {detailProfile.loginDisplayName}&apos;s profile photo?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleRemoveUserPhoto}
                              disabled={saving}
                              className="px-3 py-1.5 rounded bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-50"
                            >
                              Confirm Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemovePhoto(false)}
                              className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Profile Form */}
                      <form onSubmit={handleSaveProfile} className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Account Information
                          </h4>
                          {permissions.canManage && !editMode && (
                            <button
                              type="button"
                              onClick={() => setEditMode(true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0B2D5C] text-[#0B2D5C] text-xs font-semibold hover:bg-[#0B2D5C] hover:text-white transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit Profile
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Full Name
                            </label>
                            <input
                              type="text"
                              value={editForm.fullName}
                              onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                              readOnly={!editMode}
                              required
                              className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                editMode
                                  ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                  : 'border-slate-200 bg-slate-50 text-slate-800'
                              }`}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Login Display Name (Preserved Role Label)
                            </label>
                            <div className="relative">
                              <input
                                type="text"
                                value={detailProfile.loginDisplayName}
                                readOnly
                                className="w-full px-3 py-2 pr-8 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B2D5C]"
                              />
                              <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Mobile Number
                            </label>
                            <input
                              type="text"
                              value={editForm.phone}
                              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                              readOnly={!editMode || isCoreAdminTarget}
                              className={`w-full px-3 py-2 rounded-lg border text-xs font-mono tabular-nums ${
                                editMode && !isCoreAdminTarget
                                  ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                  : 'border-slate-200 bg-slate-50 text-slate-800'
                              }`}
                            />
                            {isCoreAdminTarget && (
                              <p className="text-[10px] text-slate-500 mt-1">
                                Official company role contact number is protected.
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Email Address
                            </label>
                            <input
                              type="email"
                              value={editForm.email}
                              onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                              readOnly={!editMode || isCoreAdminTarget}
                              className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                editMode && !isCoreAdminTarget
                                  ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                  : 'border-slate-200 bg-slate-50 text-slate-800'
                              }`}
                            />
                          </div>

                          {detailProfile.accountType !== 'customer' ? (
                            <>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  Department
                                </label>
                                <input
                                  type="text"
                                  value={editForm.department}
                                  onChange={(e) =>
                                    setEditForm((f) => ({ ...f, department: e.target.value }))
                                  }
                                  readOnly={!editMode}
                                  className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                    editMode
                                      ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                      : 'border-slate-200 bg-slate-50 text-slate-800'
                                  }`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  Designation
                                </label>
                                <input
                                  type="text"
                                  value={editForm.designation}
                                  onChange={(e) =>
                                    setEditForm((f) => ({ ...f, designation: e.target.value }))
                                  }
                                  readOnly={!editMode}
                                  className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                    editMode
                                      ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                      : 'border-slate-200 bg-slate-50 text-slate-800'
                                  }`}
                                />
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  Company Name
                                </label>
                                <input
                                  type="text"
                                  value={editForm.companyName}
                                  onChange={(e) =>
                                    setEditForm((f) => ({ ...f, companyName: e.target.value }))
                                  }
                                  readOnly={!editMode}
                                  className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                    editMode
                                      ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                      : 'border-slate-200 bg-slate-50 text-slate-800'
                                  }`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  GSTIN
                                </label>
                                <input
                                  type="text"
                                  value={editForm.gstin}
                                  onChange={(e) =>
                                    setEditForm((f) => ({
                                      ...f,
                                      gstin: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  readOnly={!editMode}
                                  className={`w-full px-3 py-2 rounded-lg border text-xs font-mono ${
                                    editMode
                                      ? 'border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-[#0B2D5C]'
                                      : 'border-slate-200 bg-slate-50 text-slate-800'
                                  }`}
                                />
                              </div>
                            </>
                          )}
                        </div>

                        {/* Metadata strip */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 text-[11px]">
                          <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                            <div className="text-slate-500">Account Created</div>
                            <div className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                              {formatDateTime(detailProfile.createdAt)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                            <div className="text-slate-500">Last Login</div>
                            <div className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                              {formatDateTime(detailProfile.lastLoginAt)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                            <div className="text-slate-500">Last Profile Update</div>
                            <div className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                              {formatDateTime(detailProfile.profileUpdatedAt)}
                            </div>
                          </div>
                        </div>

                        {editMode && permissions.canManage && (
                          <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                hydrateEditForm(detailProfile);
                                setEditMode(false);
                              }}
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#07834B] text-white text-xs font-semibold hover:bg-[#066d3e] cursor-pointer disabled:opacity-50"
                            >
                              {saving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Save className="w-3.5 h-3.5" />
                              )}
                              Save Changes
                            </button>
                          </div>
                        )}
                      </form>
                    </div>
                  )}

                  {/* TAB 2: ACTIVITY TIMELINE */}
                  {modalTab === 'activity' && (
                    <div className="space-y-3">
                      <div className="text-xs text-slate-500">
                        Chronological record of logins, profile photo updates, profile edits, status changes, password resets, and logouts.
                      </div>
                      {detailActivity.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                          No activity entries recorded for this user yet.
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                          {detailActivity.map((entry) => (
                            <div
                              key={entry.id}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900">
                                  {getUserActivityEventLabel(entry.eventType)}
                                </div>
                                <div className="text-slate-600 mt-0.5">{entry.summary}</div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  Action by: {entry.actorName} ({entry.actorRole})
                                </div>
                              </div>
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                                <Clock className="w-3 h-3 text-slate-400" />
                                {formatDateTime(entry.timestamp)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: ACCOUNT STATUS & SECURE PASSWORD RESET */}
                  {modalTab === 'security' && permissions.canStatus && (
                    <div className="space-y-5">
                      {/* Activate / Deactivate Account */}
                      <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-bold text-[#0B2D5C] flex items-center gap-1.5">
                              <Power className="w-4 h-4" />
                              Account Status Control
                            </div>
                            <p className="text-[11px] text-slate-600 mt-1">
                              Deactivating an account immediately revokes all active sessions and prevents login until reactivated.
                            </p>
                          </div>

                          {!confirmStatusToggle && (
                            <button
                              type="button"
                              onClick={() => setConfirmStatusToggle(true)}
                              disabled={detailProfile.userId === currentUser.id}
                              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                                detailProfile.isActive
                                  ? 'bg-red-600 text-white hover:bg-red-700'
                                  : 'bg-[#07834B] text-white hover:bg-[#066d3e]'
                              }`}
                            >
                              {detailProfile.isActive ? 'Deactivate Account' : 'Activate Account'}
                            </button>
                          )}
                        </div>

                        {detailProfile.userId === currentUser.id && (
                          <p className="text-[11px] text-amber-700 flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            You cannot deactivate the currently signed-in account.
                          </p>
                        )}

                        {confirmStatusToggle && (
                          <div className="p-3 rounded-lg bg-white border border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800">
                              {detailProfile.isActive
                                ? `Deactivate ${detailProfile.loginDisplayName} and sign them out now?`
                                : `Reactivate ${detailProfile.loginDisplayName}'s account?`}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handleToggleAccountStatus}
                                disabled={statusBusy}
                                className={`px-3 py-1.5 rounded text-white font-semibold cursor-pointer disabled:opacity-50 ${
                                  detailProfile.isActive
                                    ? 'bg-red-600 hover:bg-red-700'
                                    : 'bg-[#07834B] hover:bg-[#066d3e]'
                                }`}
                              >
                                {statusBusy ? 'Updating...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmStatusToggle(false)}
                                className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Secure Password Reset */}
                      <form
                        onSubmit={handleResetPassword}
                        className="p-4 rounded-lg border border-slate-200 bg-white space-y-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#0B2D5C] flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 text-[#07834B]" />
                            Reset Account Password
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            Sets a new hashed password and revokes existing sessions. Stored passwords are never displayed or logged.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              New Password (min 8 characters)
                            </label>
                            <input
                              type="password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              minLength={8}
                              required
                              autoComplete="new-password"
                              placeholder="Enter strong new password"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0B2D5C]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Confirm New Password
                            </label>
                            <input
                              type="password"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              minLength={8}
                              required
                              autoComplete="new-password"
                              placeholder="Re-enter new password"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0B2D5C]"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={passwordBusy}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-[#092347] cursor-pointer disabled:opacity-50"
                          >
                            {passwordBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <KeyRound className="w-3.5 h-3.5" />
                            )}
                            Update Password
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {detailProfile && (
        <ProfilePhotoCropModal
          open={photoCropOpen}
          subjectName={detailProfile.loginDisplayName}
          currentPhotoUrl={detailProfile.profilePhotoUrl}
          onClose={() => setPhotoCropOpen(false)}
          onUpload={handleUploadUserPhoto}
        />
      )}
    </div>
  );
};
