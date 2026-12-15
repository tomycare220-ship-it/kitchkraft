import React, { createContext, useContext } from 'react';
import { OFFICIAL_LOGO_URL, resolveLogoUrl } from '../../utils/companyProfile';

interface BrandLogoContextValue {
  logoUrl: string;
  companyName: string;
}

const BrandLogoContext = createContext<BrandLogoContextValue>({
  logoUrl: OFFICIAL_LOGO_URL,
  companyName: 'KitchKraft Industries Pvt. Ltd.',
});

export const BrandLogoProvider: React.FC<{
  logoUrl?: string;
  companyName?: string;
  children: React.ReactNode;
}> = ({ logoUrl, companyName = 'KitchKraft Industries Pvt. Ltd.', children }) => {
  return (
    <BrandLogoContext.Provider
      value={{
        logoUrl: resolveLogoUrl(logoUrl),
        companyName,
      }}
    >
      {children}
    </BrandLogoContext.Provider>
  );
};

export function useBrandLogo(): BrandLogoContextValue {
  return useContext(BrandLogoContext);
}

interface LogoProps {
  size?: 'sm' | 'md' | 'header' | 'lg' | 'xl';
  variant?: 'full' | 'icon' | 'white';
  src?: string;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'h-12 sm:h-14',
  md: 'h-16 sm:h-[72px]',
  header: 'h-[52px] sm:h-[72px] lg:h-[82px]',
  lg: 'h-24 sm:h-28',
  xl: 'h-28 sm:h-32',
};

const ICON_SIZE_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'h-10',
  md: 'h-12',
  header: 'h-14',
  lg: 'h-16',
  xl: 'h-20',
};

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  variant = 'full',
  src,
  alt,
  className = '',
}) => {
  const ctx = useBrandLogo();
  const resolvedSrc = resolveLogoUrl(src || ctx.logoUrl);
  const resolvedAlt = alt || `${ctx.companyName} Official Logo`;

  const heightClass = variant === 'icon' ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size];

  // On dark surfaces (variant="white"), display inside a clean crisp white badge so original logo colours and contrast remain exact.
  if (variant === 'white') {
    return (
      <div
        className={`inline-flex items-center justify-center bg-white rounded-xl px-2 py-1 shadow-sm select-none ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={resolvedAlt}
          className={`${heightClass} w-auto max-w-full object-contain block`}
          loading="eager"
          decoding="async"
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      <img
        src={resolvedSrc}
        alt={resolvedAlt}
        className={`${heightClass} w-auto max-w-full object-contain block`}
        loading="eager"
        decoding="async"
      />
    </div>
  );
};
