import React, { useEffect, useState } from 'react';
import { getAvatarInitials } from '../../utils/profileManagement';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface UserAvatarProps {
  photoUrl?: string | null;
  name?: string | null;
  roleLabel?: string | null;
  size?: UserAvatarSize;
  variant?: 'navy' | 'emerald' | 'light';
  className?: string;
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
  xl: 'w-24 h-24 text-2xl',
};

const VARIANT_CLASSES: Record<'navy' | 'emerald' | 'light', string> = {
  navy: 'bg-[#0B2D5C] text-white ring-1 ring-slate-200',
  emerald: 'bg-[#07834B] text-white ring-1 ring-white/25',
  light: 'bg-slate-100 text-[#0B2D5C] ring-1 ring-slate-300',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  photoUrl,
  name,
  roleLabel,
  size = 'md',
  variant = 'navy',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const trimmedUrl = (photoUrl || '').trim();
  const initials = getAvatarInitials(name || roleLabel || 'KK');
  const altText = name ? `${name} profile photo` : 'User profile photo';

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 flex items-center justify-center font-bold select-none ${SIZE_CLASSES[size]} ${
        trimmedUrl && !imgError ? 'bg-slate-100 ring-1 ring-slate-300/70' : VARIANT_CLASSES[variant]
      } ${className}`}
      aria-label={altText}
    >
      {trimmedUrl && !imgError ? (
        <img
          src={trimmedUrl}
          alt={altText}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="leading-none tracking-tight">{initials}</span>
      )}
    </div>
  );
};
