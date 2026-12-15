import React, { useEffect, useState } from 'react';
import {
  X,
  Lock,
  UserCheck,
  MapPin,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  LogIn,
} from 'lucide-react';
import { StaffWorkLocation, UserSession } from '../types';
import { api } from '../utils/api';
import { STAFF_WORK_LOCATIONS } from '../utils/staffAdmin';
import { Logo } from '../components/brand/Logo';

interface StaffLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStaffAuthenticated: (user: UserSession) => void;
}

export const StaffLoginModal: React.FC<StaffLoginModalProps> = ({
  isOpen,
  onClose,
  onStaffAuthenticated,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [workLocation, setWorkLocation] = useState<StaffWorkLocation>('Website / Online Work');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setPassword('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError('Please enter your Staff ID / Username / Mobile and Password.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await api.staffSiteLogin(identifier.trim(), password, workLocation);
      onStaffAuthenticated(user);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Staff login failed. Please verify your credentials and work location.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-site-login-title"
    >
      <div className="bg-white rounded-xl max-w-md w-full overflow-hidden border border-slate-200 shadow-2xl">
        {/* Corporate Dark Navy Header */}
        <div className="bg-[#0B2D5C] text-white px-6 py-5 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Staff Site Login"
            className="absolute right-4 top-4 text-slate-300 hover:text-white p-1 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="bg-white p-1.5 rounded-lg shrink-0">
              <Logo size="sm" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                KITCHKRAFT INDUSTRIES PVT. LTD.
              </div>
              <h2 id="staff-site-login-title" className="text-lg font-bold tracking-tight">
                Staff Site Login
              </h2>
              <p className="text-xs text-slate-300">
                Authorized Employee Self-Service &amp; Online Work Portal
              </p>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-start gap-2.5 text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#07834B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Website Login is exclusively enabled for active staff assigned to{' '}
              <strong className="text-slate-900">Website / Online Work</strong> (or authorized by Super Admin).
              Separate from Customer Login and Admin Panel.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="staff-login-identifier"
              className="block font-semibold text-slate-700 mb-1.5"
            >
              Staff ID / Username / Mobile Number *
            </label>
            <div className="relative">
              <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="staff-login-identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. KK-EMP-0001, username, or 10-digit mobile"
                className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-login-password"
              className="block font-semibold text-slate-700 mb-1.5"
            >
              Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="staff-login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your staff login password"
                className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-login-work-location"
              className="block font-semibold text-slate-700 mb-1.5"
            >
              Work Location *
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="staff-login-work-location"
                value={workLocation}
                onChange={(e) => setWorkLocation(e.target.value as StaffWorkLocation)}
                className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg bg-white text-slate-900 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]"
              >
                {STAFF_WORK_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Your selected location must match your Super Admin–assigned work location.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-[#07834B] hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Verifying...' : 'Sign In to Staff Portal'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
