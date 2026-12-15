import React from 'react';
import { ChevronDown, LogOut } from 'lucide-react';
import { UserSession } from '../../types';
import { resolveLoginDisplayName } from '../../utils/profileManagement';
import { UserAvatar } from './UserAvatar';

interface HeaderUserControlsProps {
  user: UserSession;
  variant?: 'light' | 'dark';
  compact?: boolean;
  onProfileClick: () => void;
  onLogout: () => void;
  hasDropdown?: boolean;
  dropdownOpen?: boolean;
  children?: React.ReactNode;
}

function getSecondaryRoleLabel(user: UserSession): string {
  if (user.role === 'super_admin' || user.role === 'admin') return 'Super Admin';
  if (user.role === 'sales_manager') return 'Sales Manager';
  if (user.role === 'accountant') return 'Accounts';
  if (user.role === 'staff') return user.designation || 'Staff Member';
  return user.companyName || 'Customer';
}

export const HeaderUserControls: React.FC<HeaderUserControlsProps> = ({
  user,
  variant = 'light',
  compact = false,
  onProfileClick,
  onLogout,
  hasDropdown = false,
  dropdownOpen = false,
  children,
}) => {
  const displayName =
    user.loginDisplayName ||
    resolveLoginDisplayName({
      id: user.id,
      role: user.role,
      name: user.name,
      fullName: user.fullName,
    });
  const secondaryRole = getSecondaryRoleLabel(user);
  const showRoleLine =
    secondaryRole.toLowerCase() !== displayName.toLowerCase();

  const isDark = variant === 'dark';

  return (
    <div className="flex items-center gap-2 shrink-0" data-testid="global-header-user-controls">
      {/* Profile Photo + Name / Role trigger */}
      <div className="relative">
        <button
          type="button"
          onClick={onProfileClick}
          data-testid="header-profile-trigger"
          title={`${displayName} — Open Profile`}
          className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
            isDark
              ? 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
              : 'bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#0B2D5C]'
          }`}
        >
          <UserAvatar
            photoUrl={user.profilePhotoUrl}
            name={displayName}
            roleLabel={secondaryRole}
            size={compact ? 'sm' : 'md'}
            variant={isDark ? 'emerald' : 'navy'}
          />
          <div className={`${compact ? 'hidden md:flex' : 'hidden sm:flex'} flex-col items-start text-left leading-tight max-w-[140px]`}>
            <span
              className={`text-xs font-bold truncate max-w-full ${
                isDark ? 'text-white' : 'text-[#0B2D5C]'
              }`}
            >
              {displayName}
            </span>
            <span
              className={`text-[10px] font-medium truncate max-w-full ${
                isDark ? 'text-emerald-200/90' : 'text-slate-500'
              }`}
            >
              {showRoleLine ? secondaryRole : 'Authorized Role'}
            </span>
          </div>
          {hasDropdown && (
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                dropdownOpen ? 'rotate-180' : ''
              } ${isDark ? 'text-slate-200' : 'text-slate-500'}`}
            />
          )}
        </button>
        {children}
      </div>

      {/* Clearly visible Global Logout Button */}
      <button
        type="button"
        onClick={onLogout}
        data-testid="global-logout-button"
        aria-label="Logout"
        title="Logout safely"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] px-3 ${
          isDark
            ? 'bg-white text-[#0B2D5C] hover:bg-red-50 hover:text-red-700 border border-white/20'
            : 'bg-[#0B2D5C] text-white hover:bg-red-700 border border-[#0B2D5C] hover:border-red-700'
        }`}
      >
        <LogOut className="w-3.5 h-3.5 shrink-0" />
        <span>Logout</span>
      </button>
    </div>
  );
};
