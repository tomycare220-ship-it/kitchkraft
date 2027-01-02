import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Trash2,
  Save,
  RotateCcw,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  User,
  Phone,
  Mail,
  Building2,
  BadgeCheck,
  History,
  Loader2,
  LogOut,
  Lock,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { UnifiedUserProfile, UserActivityLogEntry } from '../../types';
import { api } from '../../utils/api';
import { getUserActivityEventLabel } from '../../utils/profileManagement';
import { UserAvatar } from './UserAvatar';
import { ProfilePhotoCropModal, ProfilePhotoUploadPayload } from './ProfilePhotoCropModal';

interface MyProfilePanelProps {
  onProfileSynced?: (profile: UnifiedUserProfile) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
  onLogout?: () => void;
  onBackToDashboard?: () => void;
  onSessionExpired?: () => void;
  compactHeader?: boolean;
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

export const MyProfilePanel: React.FC<MyProfilePanelProps> = ({
  onProfileSynced,
  onNotify,
  onLogout,
  onBackToDashboard,
  onSessionExpired,
  compactHeader = false,
}) => {
  const [profile, setProfile] = useState<UnifiedUserProfile | null>(null);
  const [activity, setActivity] = useState<UserActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const onProfileSyncedRef = useRef(onProfileSynced);
  useEffect(() => {
    onProfileSyncedRef.current = onProfileSynced;
  }, [onProfileSynced]);

  const [formState, setFormState] = useState({
    fullName: '',
    email: '',
    phone: '',
    department: '',
    designation: '',
    companyName: '',
    gstin: '',
  });

  const hydrateForm = useCallback((p: UnifiedUserProfile) => {
    console.log('[MyProfilePanel] hydrateForm invoked', {
      userId: p.userId || p.id,
      role: p.role,
      accountType: p.accountType,
      email: p.email,
      hasPhoto: Boolean(p.profilePhotoUrl),
    });
    setFormState({
      fullName: p.fullName || '',
      email: p.email || '',
      phone: p.phone ?? p.mobile ?? '',
      department: p.department || '',
      designation: p.designation || '',
      companyName: p.companyName || '',
      gstin: p.gstin || '',
    });
  }, []);

  const loadProfile = useCallback(async () => {
    const hasAuthToken =
      typeof window !== 'undefined' && Boolean(window.localStorage.getItem('kk_auth_token'));
    console.log('[MyProfilePanel] loadProfile start — triggering GET /api/profile/me', {
      hasAuthToken,
      timestamp: new Date().toISOString(),
    });
    setLoading(true);
    setSessionExpired(false);
    setFeedback(null);
    try {
      const data = await api.getMyProfile();
      console.log('[MyProfilePanel] api.getMyProfile() resolved', {
        authenticatedUserId: data?.profile?.userId || data?.profile?.id || null,
        role: data?.profile?.role || null,
        accountType: data?.profile?.accountType || null,
        email: data?.profile?.email || null,
        activityCount: Array.isArray(data?.activity) ? data.activity.length : 0,
      });
      if (!data || !data.profile) {
        console.error('[MyProfilePanel] Profile payload missing from API response', data);
        throw new Error('Profile response did not include authenticated user data.');
      }
      setProfile(data.profile);
      setActivity(data.activity || []);
      hydrateForm(data.profile);
      console.log('[MyProfilePanel] Calling onProfileSynced callback', {
        authenticatedUserId: data.profile.userId || data.profile.id,
        hasCallback: Boolean(onProfileSyncedRef.current),
      });
      try {
        onProfileSyncedRef.current?.(data.profile);
      } catch (syncErr: any) {
        console.error('[MyProfilePanel] Runtime error inside onProfileSynced callback', syncErr);
      }
    } catch (err: any) {
      console.error('[MyProfilePanel] loadProfile promise rejected / runtime error', {
        status: err?.status ?? null,
        message: err?.message ?? String(err),
        stack: err?.stack ?? null,
      });
      if (err?.status === 401 || err?.status === 403) {
        setSessionExpired(true);
        setFeedback({
          type: 'error',
          text: err?.message || 'Your session has expired or is unauthorized. Please sign in again.',
        });
      } else {
        setFeedback({ type: 'error', text: err?.message || 'Unable to load your profile details.' });
      }
    } finally {
      console.log('[MyProfilePanel] loadProfile finally — setting loading=false');
      setLoading(false);
    }
  }, [hydrateForm]);

  useEffect(() => {
    console.log('[MyProfilePanel] Component mounted — initiating loadProfile promise chain');
    loadProfile();
    return () => {
      console.log('[MyProfilePanel] Component unmounted');
    };
  }, [loadProfile]);

  const resolvedPhone = profile ? (profile.phone ?? profile.mobile ?? '') : '';
  const resolvedUserId = profile ? (profile.userId || profile.id) : '';
  const resolvedProfileUpdatedAt = profile ? (profile.profileUpdatedAt || profile.updatedAt) : undefined;

  const isDirty = Boolean(
    profile &&
      (formState.fullName.trim() !== (profile.fullName || '').trim() ||
        formState.email.trim().toLowerCase() !== (profile.email || '').trim().toLowerCase() ||
        formState.phone.trim() !== resolvedPhone.trim() ||
        formState.department.trim() !== (profile.department || '').trim() ||
        formState.designation.trim() !== (profile.designation || '').trim() ||
        formState.companyName.trim() !== (profile.companyName || '').trim() ||
        formState.gstin.trim() !== (profile.gstin || '').trim())
  );

  const isCoreAdminRole = Boolean(
    profile &&
      (profile.role === 'super_admin' ||
        profile.role === 'admin' ||
        profile.role === 'sales_manager' ||
        profile.role === 'accountant')
  );

  const handleUploadPhoto = async (payload: ProfilePhotoUploadPayload) => {
    const res = await api.uploadMyProfilePhoto(payload);
    setProfile(res.profile);
    setActivity(res.activity || []);
    hydrateForm(res.profile);
    onProfileSyncedRef.current?.(res.profile);
    setEditing(false);
    const msg = 'Profile photo saved and synced across your account.';
    setFeedback({ type: 'success', text: msg });
    onNotify?.(msg, 'success');
  };

  const handleRemovePhoto = async () => {
    setRemovingPhoto(true);
    setFeedback(null);
    try {
      const res = await api.removeMyProfilePhoto();
      setProfile(res.profile);
      setActivity(res.activity || []);
      onProfileSyncedRef.current?.(res.profile);
      setConfirmRemove(false);
      const msg = 'Profile photo removed. Default avatar restored.';
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not remove profile photo.';
      setFeedback({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setRemovingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const nextEmail = formState.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      const msg = 'Please enter a valid email address.';
      setFeedback({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const payload: {
        fullName?: string;
        email?: string;
        phone?: string;
        department?: string;
        designation?: string;
        companyName?: string;
        gstin?: string;
      } = {
        fullName: formState.fullName.trim(),
        email: formState.email.trim(),
      };
      if (!isCoreAdminRole) {
        payload.phone = formState.phone.trim();
      }
      if (profile.accountType === 'employee') {
        payload.department = formState.department.trim();
        if (!isCoreAdminRole) {
          payload.designation = formState.designation.trim();
        }
      }
      if (profile.accountType === 'customer') {
        payload.companyName = formState.companyName.trim();
        payload.gstin = formState.gstin.trim();
      }

      const res = await api.updateMyProfile(payload);
      setProfile(res.profile);
      setActivity(res.activity || []);
      hydrateForm(res.profile);
      onProfileSyncedRef.current?.(res.profile);
      const msg = 'Profile changes saved successfully.';
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
    } catch (err: any) {
      if (err?.status === 401) {
        setSessionExpired(true);
      }
      const msg = err?.message || 'Failed to save profile changes.';
      setFeedback({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelChanges = () => {
    if (!profile) return;
    hydrateForm(profile);
    setEditing(false);
    setFeedback(null);
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center" data-testid="my-profile-loading">
        <Loader2 className="w-6 h-6 text-[#07834B] animate-spin mx-auto mb-2" />
        <p className="text-xs font-medium text-slate-500">Loading your profile...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center" data-testid="my-profile-error">
        <AlertCircle className="w-7 h-7 text-red-600 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-800">
          {sessionExpired ? 'Session Expired — Sign In Required' : 'Could not load profile'}
        </p>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          {feedback?.text || 'Please sign in again to access your profile.'}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2.5">
          {sessionExpired && (onSessionExpired || onLogout) ? (
            <button
              type="button"
              onClick={onSessionExpired || onLogout}
              data-testid="my-profile-relogin-btn"
              className="px-4 py-2 rounded-lg bg-[#07834B] text-white text-xs font-semibold hover:bg-[#05693c] cursor-pointer"
            >
              Sign In Again
            </button>
          ) : null}
          <button
            type="button"
            onClick={loadProfile}
            data-testid="my-profile-retry-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-[#092347] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="my-profile-panel" data-profile-userid={resolvedUserId}>
      {/* Compact Green 3D Function Heading Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="kk-green-page-heading" data-testid="page-heading-my-profile">
          <User className="w-4 h-4 shrink-0 text-white" />
          <span>My Profile</span>
        </div>
        {onBackToDashboard && (
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
        )}
      </div>

      {/* Header Banner */}
      {!compactHeader && (
        <div className="bg-[#0B2D5C] text-white rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <UserAvatar
              photoUrl={profile.profilePhotoUrl}
              name={profile.loginDisplayName}
              roleLabel={profile.roleLabel}
              size="lg"
              variant="emerald"
              className="ring-2 ring-white/30"
            />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                KITCHKRAFT ACCOUNT PROFILE
              </div>
              <h1 className="text-xl font-bold tracking-tight mt-0.5">{profile.loginDisplayName}</h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200 mt-1">
                <span>{profile.roleLabel}</span>
                <span className="font-mono text-slate-300">{profile.employeeCode || resolvedUserId}</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      profile.isActive ? 'bg-emerald-400' : 'bg-red-400'
                    }`}
                  />
                  <span>{profile.isActive ? 'Active Account' : 'Inactive Account'}</span>
                </span>
              </div>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#0B2D5C] hover:bg-red-50 hover:text-red-700 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-center"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#07834B]" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Grid: Photo Card + Account Details Form */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6 items-start">
        {/* Profile Photo Management Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#0B2D5C]">Profile Photo</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synced across your header, profile page, and admin records.
            </p>
          </div>

          <div className="flex flex-col items-center py-3">
            <UserAvatar
              photoUrl={profile.profilePhotoUrl}
              name={profile.loginDisplayName}
              roleLabel={profile.roleLabel}
              size="xl"
              variant="navy"
              className="ring-4 ring-slate-100"
            />
            <div className="mt-3 text-center">
              <div className="text-sm font-bold text-slate-900">{profile.loginDisplayName}</div>
              <div className="text-xs text-slate-500">{profile.roleLabel}</div>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setCropOpen(true)}
              data-testid="my-profile-upload-photo-btn"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B2D5C] text-white text-xs font-semibold hover:bg-[#092347] transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {profile.profilePhotoUrl ? 'Change / Replace Photo' : 'Upload Profile Photo'}
            </button>

            {profile.profilePhotoUrl && !confirmRemove && (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                data-testid="my-profile-remove-photo-btn"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-red-200 text-red-700 bg-red-50/50 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Profile Photo
              </button>
            )}

            {confirmRemove && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-2">
                <p className="text-[11px] font-medium text-red-800">
                  Remove your current profile photo and revert to initials?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    disabled={removingPhoto}
                    className="flex-1 py-1.5 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-50"
                  >
                    {removingPhoto ? 'Removing...' : 'Confirm Remove'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(false)}
                    disabled={removingPhoto}
                    className="flex-1 py-1.5 rounded bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-[11px] text-slate-600">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Account Created</span>
              <span className="font-mono tabular-nums font-medium">{formatDateTime(profile.createdAt)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Last Login</span>
              <span className="font-mono tabular-nums font-medium">{formatDateTime(profile.lastLoginAt)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Last Profile Update</span>
              <span className="font-mono tabular-nums font-medium">{formatDateTime(resolvedProfileUpdatedAt)}</span>
            </div>
          </div>
        </div>

        {/* Profile Information Form */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0B2D5C]">Account & Personal Information</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update permitted profile details. Role, permissions, and account status are managed by Super Admin.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07834B]">
                <span className={`w-2 h-2 rounded-full ${profile.isActive ? 'bg-[#07834B]' : 'bg-red-500'}`} />
                {profile.isActive ? 'Active' : 'Inactive'}
              </span>
              {!editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  data-testid="my-profile-edit-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#07834B] text-[#07834B] bg-white text-xs font-semibold hover:bg-emerald-50 transition-colors cursor-pointer"
                >
                  Edit Profile
                </button>
              )}
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  Full Name
                </span>
              </label>
              <input
                type="text"
                value={formState.fullName}
                onChange={(e) => setFormState((s) => ({ ...s, fullName: e.target.value }))}
                required
                readOnly={!editing}
                placeholder="Enter full name"
                className={`w-full px-3 py-2 rounded-lg border text-sm ${
                  editing
                    ? 'border-slate-300 text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-1 focus:ring-[#0B2D5C]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 cursor-not-allowed'
                }`}
              />
            </div>

            {/* Login Display Name (Read-only for admin roles) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-3.5 h-3.5 text-[#07834B]" />
                  Login Display Name
                </span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={profile.loginDisplayName}
                  readOnly
                  className="w-full px-3 py-2 pr-8 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 cursor-not-allowed"
                />
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
              {isCoreAdminRole && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Official admin role title is preserved across headers and login screens.
                </p>
              )}
            </div>

            {/* Role / Designation */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                  Role / Designation
                </span>
              </label>
              <input
                type="text"
                value={isCoreAdminRole ? profile.roleLabel : formState.designation}
                onChange={(e) => setFormState((s) => ({ ...s, designation: e.target.value }))}
                readOnly={!editing || isCoreAdminRole}
                className={`w-full px-3 py-2 rounded-lg border text-sm ${
                  editing && !isCoreAdminRole
                    ? 'border-slate-300 text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-1 focus:ring-[#0B2D5C]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 cursor-not-allowed'
                }`}
              />
            </div>

            {/* Employee ID / User ID */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Employee ID / User ID
              </label>
              <input
                type="text"
                value={profile.employeeCode ? `${profile.employeeCode} (${resolvedUserId})` : resolvedUserId}
                readOnly
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-mono text-slate-700 cursor-not-allowed"
              />
            </div>

            {/* Mobile Number */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  Mobile Number
                </span>
              </label>
              <input
                type="text"
                value={formState.phone}
                onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                readOnly={!editing || isCoreAdminRole}
                className={`w-full px-3 py-2 rounded-lg border text-sm font-mono tabular-nums ${
                  !editing || isCoreAdminRole
                    ? 'border-slate-200 bg-slate-50 text-slate-700 cursor-not-allowed'
                    : 'border-slate-300 text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-1 focus:ring-[#0B2D5C]'
                }`}
              />
              {isCoreAdminRole && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Official company contact number for this admin role.
                </p>
              )}
            </div>

            {/* Email Address */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  Email Address
                </span>
              </label>
              <input
                type="email"
                value={formState.email}
                onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                required
                placeholder="Enter email address"
                autoComplete="email"
                readOnly={!editing || profile.accountType !== 'employee'}
                className={`w-full px-3 py-2 rounded-lg border text-sm ${
                  editing && profile.accountType === 'employee'
                    ? 'border-slate-300 text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-2 focus:ring-[#0B2D5C]/30'
                    : 'border-slate-200 bg-slate-50 text-slate-700 cursor-not-allowed'
                }`}
              />
            </div>

            {/* Department */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  Department
                </span>
              </label>
              <input
                type="text"
                value={formState.department}
                onChange={(e) => setFormState((s) => ({ ...s, department: e.target.value }))}
                readOnly={!editing || profile.accountType !== 'employee'}
                className={`w-full px-3 py-2 rounded-lg border text-sm ${
                  editing && profile.accountType === 'employee'
                    ? 'border-slate-300 text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-1 focus:ring-[#0B2D5C]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 cursor-not-allowed'
                }`}
              />
            </div>

            {/* Account Status */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Status
              </label>
              <input
                type="text"
                value={profile.isActive ? 'Active' : 'Inactive'}
                readOnly
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 cursor-not-allowed"
              />
            </div>

            {/* Customer Business Fields */}
            {profile.accountType === 'customer' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Company / Business Name
                  </label>
                  <input
                    type="text"
                    value={formState.companyName}
                    onChange={(e) => setFormState((s) => ({ ...s, companyName: e.target.value }))}
                    placeholder="Hotel / Restaurant / Company Name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-1 focus:ring-[#0B2D5C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={formState.gstin}
                    onChange={(e) => setFormState((s) => ({ ...s, gstin: e.target.value.toUpperCase() }))}
                    placeholder="e.g. 09AABCU9603R1ZM"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:border-[#0B2D5C] focus:ring-1 focus:ring-[#0B2D5C]"
                  />
                </div>
              </>
            )}
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCancelChanges}
              disabled={!editing || !isDirty || saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Cancel Changes
            </button>
            <button
              type="submit"
              disabled={!editing || !isDirty || saving}
              data-testid="my-profile-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#07834B] text-white text-xs font-semibold hover:bg-[#066d3e] transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Profile Changes
            </button>
          </div>
        </form>
      </div>

      {/* Account Activity History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#0B2D5C]" />
            <h2 className="text-sm font-bold text-[#0B2D5C]">Recent Account Activity</h2>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {activity.length} {activity.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        {activity.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No activity recorded yet for this account.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {activity.slice(0, 15).map((entry) => (
              <div
                key={entry.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">
                    {getUserActivityEventLabel(entry.eventType)}
                  </div>
                  <div className="text-slate-500 mt-0.5">{entry.summary}</div>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>{formatDateTime(entry.timestamp)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ProfilePhotoCropModal
        open={cropOpen}
        subjectName={profile.loginDisplayName}
        currentPhotoUrl={profile.profilePhotoUrl}
        onClose={() => setCropOpen(false)}
        onUpload={handleUploadPhoto}
      />
    </div>
  );
};
