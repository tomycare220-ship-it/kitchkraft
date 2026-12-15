import React, { useState } from 'react';
import {
  X,
  ShieldAlert,
  ShieldCheck,
  Briefcase,
  Calculator,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { EmployeeRole, UserSession } from '../types';
import { api } from '../utils/api';
import { Logo } from '../components/brand/Logo';

import { OFFICIAL_ADMIN_ROLES_CONFIG } from '../utils/testimonials';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdminAuthenticated: (user: UserSession) => void;
  initialRole?: EmployeeRole;
}

const ROLE_CARDS: Array<{
  id: EmployeeRole;
  title: string;
  subtitle: string;
  mobile: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultIdentifier: string;
}> = [
  {
    id: 'super_admin',
    title: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.roleTitle,
    subtitle: 'Full CMS, Staff, ERP & Settings',
    mobile: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.mobile,
    icon: ShieldCheck,
    defaultIdentifier: OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.email,
  },
  {
    id: 'sales_manager',
    title: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.roleTitle,
    subtitle: 'Leads, CRM, Quotes & Orders',
    mobile: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.mobile,
    icon: Briefcase,
    defaultIdentifier: OFFICIAL_ADMIN_ROLES_CONFIG.sales_manager.email,
  },
  {
    id: 'accountant',
    title: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.roleTitle,
    subtitle: 'GST Billing, Ledger & E-Way Bill',
    mobile: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.mobile,
    icon: Calculator,
    defaultIdentifier: OFFICIAL_ADMIN_ROLES_CONFIG.accountant.email,
  },
];

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onAdminAuthenticated,
  initialRole = 'super_admin',
}) => {
  const [selectedRole, setSelectedRole] = useState<EmployeeRole>(initialRole);
  const [identifier, setIdentifier] = useState<string>(OFFICIAL_ADMIN_ROLES_CONFIG.super_admin.mobile);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Forgot Password flow
  const [mode, setMode] = useState<'login' | 'forgot_request' | 'forgot_reset'>('login');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetFeedback, setResetFeedback] = useState('');

  if (!isOpen) return null;

  const handleSelectRoleCard = (role: EmployeeRole) => {
    setSelectedRole(role);
    setErrorMsg('');
    const card = ROLE_CARDS.find((c) => c.id === role);
    if (card) {
      setIdentifier(card.mobile);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      const res = await api.adminLogin(identifier.trim(), password, selectedRole);
      // Trust ONLY the server-verified user & permissions payload
      onAdminAuthenticated(res.user);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Access denied. Invalid credentials or role mismatch.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResetFeedback('');
    setIsSubmitting(true);
    try {
      const res = await api.adminForgotPassword(resetIdentifier.trim());
      setResetFeedback(res.message);
      setMode('forgot_reset');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to initiate password reset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResetFeedback('');
    setIsSubmitting(true);
    try {
      const res = await api.adminResetPassword(resetIdentifier.trim(), resetCode.trim(), newPassword);
      setResetFeedback(res.message);
      setIdentifier(resetIdentifier.trim());
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setMode('login');
    } catch (err: any) {
      setErrorMsg(err.message || 'Password reset failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeRoleMeta = ROLE_CARDS.find((r) => r.id === selectedRole) || ROLE_CARDS[0];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden relative">
        {/* Top Header */}
        <div className="bg-[#0B2D5C] px-6 py-5 text-white relative border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Login"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <Logo size="sm" variant="white" className="shrink-0" />
            <div>
              <h2 className="text-base font-bold tracking-tight">KitchKraft Role-Based Admin Login</h2>
              <p className="text-[11px] text-white/75">
                Server-Verified Role Access &bull; Audit &amp; Session Control Active
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {resetFeedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              <span className="leading-relaxed">{resetFeedback}</span>
            </div>
          )}

          {mode === 'login' && (
            <>
              {/* Step 1: Role Selection (Role Names Only) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-[#0B2D5C] uppercase tracking-wider">
                    1. Select Admin Role
                  </label>
                  <span className="text-[11px] text-slate-500">Verified on server</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {ROLE_CARDS.map((card) => {
                    const Icon = card.icon;
                    const active = selectedRole === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handleSelectRoleCard(card.id)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#0B2D5C] text-white border-[#0B2D5C] shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B2D5C]/40 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mb-2 ${active ? 'text-[#34d399]' : 'text-[#0B2D5C]'}`} />
                        <div className="text-xs font-bold leading-tight">{card.title}</div>
                        <div className={`text-[10px] mt-1 leading-snug ${active ? 'text-white/80' : 'text-slate-500'}`}>
                          {card.subtitle}
                        </div>
                        <div
                          className={`text-[10px] font-mono font-semibold mt-1.5 pt-1.5 border-t ${
                            active ? 'text-[#34d399] border-white/15' : 'text-[#07834B] border-slate-100'
                          }`}
                        >
                          {card.mobile}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Role Credentials */}
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Registered Mobile Number, Email, or Username *
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={`e.g. ${activeRoleMeta.mobile} or ${activeRoleMeta.defaultIdentifier}`}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#0B2D5C] focus:border-[#0B2D5C] focus:outline-hidden text-slate-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-semibold text-slate-700">Security Password *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetIdentifier(identifier);
                        setErrorMsg('');
                        setResetFeedback('');
                        setMode('forgot_request');
                      }}
                      className="text-[11px] font-semibold text-blue-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your employee password"
                      className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-900 focus:border-slate-900 focus:outline-hidden text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 bg-slate-950 hover:bg-slate-900 disabled:opacity-60 text-white font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 text-xs"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isSubmitting
                      ? 'Verifying Role & Credentials...'
                      : `Sign In as ${activeRoleMeta.title}`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </>
          )}

          {mode === 'forgot_request' && (
            <form onSubmit={handleRequestReset} className="space-y-4 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Reset Employee Password</h3>
                <p className="text-slate-500">
                  Enter your registered employee email, username, or mobile number. A time-limited reset code will be issued and logged for Super Admin verification.
                </p>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Registered Email, Username, or Mobile *
                </label>
                <input
                  type="text"
                  required
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-hidden"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                  }}
                  className="px-4 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Login
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-900 text-white font-bold rounded-xl"
                >
                  {isSubmitting ? 'Requesting...' : 'Request Reset Code'}
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot_reset' && (
            <form onSubmit={handleCompleteReset} className="space-y-4 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Enter Verification Code</h3>
                <p className="text-slate-500">
                  Enter the 6-digit verification code and set your new password (minimum 8 characters).
                </p>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">6-Digit Code *</label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">New Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Strong new password"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-4 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-900 text-white font-bold rounded-xl"
                >
                  {isSubmitting ? 'Updating...' : 'Confirm Password Reset'}
                </button>
              </div>
            </form>
          )}

          <p className="text-[10px] text-center text-slate-400 pt-1 border-t border-slate-100">
            Role access is enforced on every server API endpoint. All login attempts and financial actions are logged.
          </p>
        </div>
      </div>
    </div>
  );
};
