import { WebsiteSettings } from '../types';

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/IMG-20220827-WA0004-removebg-preview_9e30a3a8.png';

/** Official KitchKraft Industries Pvt. Ltd. social media accounts */
export const OFFICIAL_SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/kitchkraftindustries/',
  facebook: 'https://www.facebook.com/share/1FsRRqdUxd/',
  youtube: 'https://youtube.com/@kitchkraftindustries',
} as const;

export const OFFICIAL_COMPANY_PROFILE = {
  companyName: 'KitchKraft Industries Pvt. Ltd.',
  tagline: 'Krafting Your Needs',
  logoUrl: OFFICIAL_LOGO_URL,
  manufacturingUnitAddress:
    'KitchKraft Industries Pvt. Ltd.\nHarprasad, Jandaha, Vaishali, Bihar – 844505, India.',
  corporateOfficeAddress: 'Sadhna Sadan, Anishabad, Patna, Bihar, India.',
  branchOfficeAddress:
    'IKE, 215, Smarak Park / Ground Floor, Khasra No. 215-216/12, Lal Dora, Main Rohtak Road (Near Metro Pillar No. 534), Mundka, New Delhi – 110041, India.',
  phone: '+91 9431892187',
  altPhone: '+91 9431892177',
  email: 'officekitchkraft@gmail.com',
  city: 'Vaishali',
  state: 'Bihar',
  pincode: '844505',
  branch: 'Patna Main Branch, Bihar',
} as const;

export interface CompanyOfficeEntry {
  key: 'manufacturing' | 'corporate' | 'branch';
  heading: 'Manufacturing Unit' | 'Corporate Office' | 'Branch Office';
  address: string;
}

export function toTelHref(phone: string | undefined): string {
  if (!phone) return 'tel:+919431892187';
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : 'tel:+919431892187';
}

export function toMailtoHref(email: string | undefined): string {
  const cleaned = (email || '').trim();
  return `mailto:${cleaned || OFFICIAL_COMPANY_PROFILE.email}`;
}

export function resolveLogoUrl(logoUrl?: string): string {
  const trimmed = (logoUrl || '').trim();
  return trimmed.length > 0 ? trimmed : OFFICIAL_LOGO_URL;
}

/**
 * Returns the effective social media URLs — configured CMS/admin values take precedence,
 * falling back to the official KitchKraft accounts so the footer always shows the real links.
 */
export function resolveSocialLinks(configured?: Partial<{
  facebook?: string;
  instagram?: string;
  youtube?: string;
  linkedin?: string;
  whatsapp?: string;
}> | null) {
  const pick = (val: string | undefined, fallback: string) => {
    const trimmed = (val || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : fallback;
  };
  return {
    instagram: pick(configured?.instagram, OFFICIAL_SOCIAL_LINKS.instagram),
    facebook: pick(configured?.facebook, OFFICIAL_SOCIAL_LINKS.facebook),
    youtube: pick(configured?.youtube, OFFICIAL_SOCIAL_LINKS.youtube),
    linkedin: (configured?.linkedin || '').trim(),
    whatsapp: (configured?.whatsapp || '').trim(),
  };
}

export function getCompanyOffices(settings: Partial<WebsiteSettings>): CompanyOfficeEntry[] {
  return [
    {
      key: 'manufacturing',
      heading: 'Manufacturing Unit',
      address:
        settings.manufacturingUnitAddress?.trim() ||
        OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress,
    },
    {
      key: 'corporate',
      heading: 'Corporate Office',
      address:
        settings.corporateOfficeAddress?.trim() ||
        OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress,
    },
    {
      key: 'branch',
      heading: 'Branch Office',
      address:
        settings.branchOfficeAddress?.trim() ||
        OFFICIAL_COMPANY_PROFILE.branchOfficeAddress,
    },
  ];
}

function isLegacyAhmedabadValue(value?: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    lower.includes('ahmedabad') ||
    lower.includes('vatva') ||
    lower.includes('382445') ||
    lower.includes('ring road toll plaza')
  );
}

function isLegacyContactEmail(value?: string): boolean {
  if (!value) return false;
  return value.trim().toLowerCase() === 'kitchkraftindustries@gmail.com';
}

function isLegacyPhone(value?: string): boolean {
  if (!value) return false;
  const digits = value.replace(/\D/g, '');
  return digits.includes('9825012345') || digits.includes('7940008899');
}

/**
 * Upgrades persisted legacy settings (Ahmedabad / old contact numbers / old email / missing 3-office fields)
 * to the official KitchKraft Industries Pvt. Ltd. company profile while preserving future admin edits.
 */
export function migrateLegacyCompanySettings(
  existing: Partial<WebsiteSettings> | undefined,
  defaults: WebsiteSettings
): WebsiteSettings {
  const merged: WebsiteSettings = {
    ...defaults,
    ...(existing || {}),
  };

  if (!existing) {
    return merged;
  }

  // Upgrade legacy email
  if (!existing.email || isLegacyContactEmail(existing.email)) {
    merged.email = defaults.email;
  }

  // Upgrade legacy phone numbers
  if (!existing.phone || isLegacyPhone(existing.phone)) {
    merged.phone = defaults.phone;
  }
  if (!existing.altPhone || isLegacyPhone(existing.altPhone)) {
    merged.altPhone = defaults.altPhone;
  }

  // Upgrade legacy addresses or populate missing separate office addresses
  if (!existing.manufacturingUnitAddress || isLegacyAhmedabadValue(existing.manufacturingUnitAddress)) {
    merged.manufacturingUnitAddress = defaults.manufacturingUnitAddress;
  }
  if (!existing.corporateOfficeAddress || isLegacyAhmedabadValue(existing.corporateOfficeAddress)) {
    merged.corporateOfficeAddress = defaults.corporateOfficeAddress;
  }
  if (!existing.branchOfficeAddress || isLegacyAhmedabadValue(existing.branchOfficeAddress)) {
    merged.branchOfficeAddress = defaults.branchOfficeAddress;
  }

  // Keep legacy mirror fields synchronized
  if (!existing.factoryAddress || isLegacyAhmedabadValue(existing.factoryAddress)) {
    merged.factoryAddress = merged.manufacturingUnitAddress.replace(/\n+/g, ', ');
  }
  if (!existing.address || isLegacyAhmedabadValue(existing.address)) {
    merged.address = merged.manufacturingUnitAddress.replace(/\n+/g, ', ');
  }
  if (!existing.city || isLegacyAhmedabadValue(existing.city)) {
    merged.city = defaults.city;
  }
  if (!existing.state || existing.state.trim().toLowerCase() === 'gujarat') {
    merged.state = defaults.state;
  }
  if (!existing.pincode || existing.pincode.trim() === '382445') {
    merged.pincode = defaults.pincode;
  }
  if (!existing.branch || isLegacyAhmedabadValue(existing.branch)) {
    merged.branch = defaults.branch;
  }
  if (
    !existing.gstin ||
    existing.gstin.trim().toUpperCase() === '24AABCK4829E1Z7' ||
    existing.gstin.trim().toUpperCase() === '10AABCK4829E1Z7'
  ) {
    merged.gstin = defaults.gstin;
  }
  if (!existing.panNumber || existing.panNumber.trim().toUpperCase() === 'AABCK4829E') {
    merged.panNumber = defaults.panNumber;
  }
  if (!existing.logoUrl || !existing.logoUrl.trim()) {
    merged.logoUrl = OFFICIAL_LOGO_URL;
  }
  if (
    !Array.isArray(existing.defaultTerms) ||
    existing.defaultTerms.some((t) => isLegacyAhmedabadValue(t))
  ) {
    merged.defaultTerms = [...defaults.defaultTerms];
  }

  // Ensure WhatsApp Live Chat settings always exist with official +91 9431892187 default
  // while preserving any Super Admin customizations.
  if (!existing.whatsappChat || typeof existing.whatsappChat !== 'object') {
    merged.whatsappChat = defaults.whatsappChat
      ? { ...defaults.whatsappChat }
      : {
          enabled: true,
          phoneNumber: '+91 9431892187',
          defaultMessage:
            'Hello KitchKraft Industries, I visited your website and would like to know more about your products and services. Please assist me.',
          chatTalkAnimationEnabled: true,
          pulseEffectEnabled: true,
          animationSpeedSeconds: 2,
          position: 'bottom-right',
          includePageContext: true,
        };
  } else {
    const baseWa = defaults.whatsappChat || {
      enabled: true,
      phoneNumber: '+91 9431892187',
      defaultMessage:
        'Hello KitchKraft Industries, I visited your website and would like to know more about your products and services. Please assist me.',
      chatTalkAnimationEnabled: true,
      pulseEffectEnabled: true,
      animationSpeedSeconds: 2,
      position: 'bottom-right' as const,
      includePageContext: true,
    };
    merged.whatsappChat = {
      ...baseWa,
      ...existing.whatsappChat,
    };
  }

  return merged;
}
