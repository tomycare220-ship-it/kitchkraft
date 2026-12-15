import {
  HeadingAnimationDirection,
  HeadingAnimationEffect,
  HeadingAnimationPageKey,
  HeadingAnimationPageOverride,
  HeadingAnimationSectionOverride,
  HeadingAnimationSettings,
  LogoAnimationSettings,
  LogoAnimationStyle,
} from '../types';

export type CanonicalHeadingEffect =
  | '3d_slide_left'
  | '3d_slide_right'
  | '3d_upward_reveal'
  | 'letter_writing'
  | 'word_reveal'
  | 'metallic_light_sweep'
  | 'depth_zoom_reveal'
  | 'perspective_flip_in'
  | 'soft_glow_reveal'
  | 'elegant_fade_slide';

export interface ResolvedHeadingAnimationConfig {
  enabled: boolean;
  subtitleEnabled: boolean;
  repeatingEnabled: boolean;
  pauseOffscreen: boolean;
  effect: CanonicalHeadingEffect;
  speedMs: number;
  secondarySpeedMs: number;
  repeatIntervalMs: number;
  subtitleDelayMs: number;
  staggerOffsetMs: number;
  direction: HeadingAnimationDirection;
  highlightColor: string;
  metallicSweep: boolean;
  depthIntensity: number;
  lightSweepIntensity: number;
  glowIntensity: number;
}

export interface HeadingWordToken {
  wordIndex: number;
  word: string;
  chars: Array<{
    char: string;
    globalIndex: number;
  }>;
  hasTrailingSpace: boolean;
}

export interface CinematicSectionDefinition {
  key: string;
  pageKey: HeadingAnimationPageKey;
  pageLabel: string;
  sectionLabel: string;
  sampleText: string;
  defaultEffect: CanonicalHeadingEffect;
  defaultDirection?: HeadingAnimationDirection;
  tier: 'primary' | 'secondary' | 'logo';
  defaultRepeatIntervalMs?: number;
}

export const CINEMATIC_EFFECT_CATALOG: Array<{
  value: CanonicalHeadingEffect;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: '3d_slide_left',
    label: 'Cinematic 3D Slide Left',
    shortLabel: '3D Slide Left',
    description: 'Smooth left-to-right 3D perspective glide with depth settle and metallic sheen.',
  },
  {
    value: '3d_slide_right',
    label: 'Cinematic 3D Slide Right',
    shortLabel: '3D Slide Right',
    description: 'Refined right-to-left 3D perspective entrance settling cleanly into alignment.',
  },
  {
    value: '3d_upward_reveal',
    label: '3D Upward Reveal',
    shortLabel: '3D Upward Reveal',
    description: 'Bottom-to-top perspective lift with subtle X-axis depth rotation.',
  },
  {
    value: 'letter_writing',
    label: 'Letter-by-Letter Writing',
    shortLabel: '3D Letter Reveal',
    description: 'Progressive character-by-character 3D writing reveal with soft light reflection.',
  },
  {
    value: 'word_reveal',
    label: 'Word-by-Word Reveal',
    shortLabel: 'Word Reveal',
    description: 'Each word enters smoothly in staggered 3D sequence without word splitting.',
  },
  {
    value: 'metallic_light_sweep',
    label: 'Metallic Light Sweep',
    shortLabel: 'Metallic Sweep',
    description: 'Refined brand navy, emerald, and silver metallic beam passing across the title.',
  },
  {
    value: 'depth_zoom_reveal',
    label: 'Depth Zoom Reveal',
    shortLabel: 'Depth Zoom',
    description: 'Subtle Z-depth forward focus transition with optical scale settle.',
  },
  {
    value: 'perspective_flip_in',
    label: 'Perspective Flip-In',
    shortLabel: 'Perspective Flip',
    description: 'Architectural 3D hinge flip settling smoothly into crisp front-facing planes.',
  },
  {
    value: 'soft_glow_reveal',
    label: 'Soft Glow Reveal',
    shortLabel: 'Soft Glow',
    description: 'Measured KitchKraft navy and emerald studio highlight glow with gentle settle.',
  },
  {
    value: 'elegant_fade_slide',
    label: 'Elegant Fade and Slide',
    shortLabel: 'Fade & Slide',
    description: 'Understated editorial fade paired with a short directional micro-glide.',
  },
];

export const LOGO_ANIMATION_STYLES: Array<{
  value: LogoAnimationStyle;
  label: string;
  description: string;
}> = [
  {
    value: '3d_rotation',
    label: '3D Rotation + Metallic Sheen',
    description: 'Smooth 360° Y-axis perspective rotation with soft navy/emerald glow and calm pause.',
  },
  {
    value: 'perspective_tilt',
    label: '3D Perspective Tilt',
    description: 'Executive studio tilt left-to-right with specular reflection and clean front settle.',
  },
  {
    value: 'metallic_glow',
    label: 'Metallic Reflection & Glow',
    description: 'Calm static silhouette enhanced by a periodic metallic sweep and emerald halo.',
  },
  {
    value: 'subtle_float',
    label: 'Subtle Depth Lift',
    description: 'Gentle optical zoom and vertical float returning smoothly to baseline.',
  },
];

export const HEADING_ANIMATION_PAGES: Array<{
  key: HeadingAnimationPageKey;
  label: string;
  sampleHeading: string;
  sampleSubtitle: string;
}> = [
  {
    key: 'home',
    label: 'Home Page',
    sampleHeading: 'Engineered Commercial Kitchen Equipment — Krafting Your Needs.',
    sampleSubtitle: 'Heavy-duty cooking ranges, industrial refrigeration, bakery systems, and custom turnkey layouts.',
  },
  {
    key: 'about',
    label: 'About Us',
    sampleHeading: 'Our Work Process, Vision & Engineering Commitment',
    sampleSubtitle: 'Precision commercial fabrication, consultation, design planning, installation, and lifecycle support.',
  },
  {
    key: 'products',
    label: 'Products & Categories',
    sampleHeading: 'Commercial Kitchen Equipment Catalog',
    sampleSubtitle: 'Explore heavy-duty SS 304 cooking ranges, refrigeration, display counters, and bakery systems.',
  },
  {
    key: 'industrial-machinery',
    label: 'Industrial Machinery',
    sampleHeading: 'Industrial Food Processing & Custom Machinery',
    sampleSubtitle: 'Precision pulverizers, packaging lines, commercial food processors, and factory systems.',
  },
  {
    key: 'ice-cream-machine',
    label: 'Ice Cream Machine',
    sampleHeading: 'Ice Cream Plant Machinery & Complete Plant Setup',
    sampleSubtitle: 'Complete pasteurizers, homogenizers, continuous freezers, and turnkey plant configurations.',
  },
  {
    key: '3d-showroom',
    label: '3D Showroom & Planner',
    sampleHeading: 'Interactive 3D Equipment Showroom & Kitchen Setup Planner',
    sampleSubtitle: 'Inspect dimensions, stainless finish, and engineering details in real-time 3D.',
  },
  {
    key: 'custom-fabrication',
    label: 'Custom Fabrication',
    sampleHeading: 'Bespoke Stainless Steel Fabrication & Food Trucks',
    sampleSubtitle: 'Custom counters, exhaust canopies, food trucks, and site-fitted commercial layouts.',
  },
  {
    key: 'projects',
    label: 'Turnkey Projects',
    sampleHeading: 'Delivered Commercial Kitchen & Institutional Projects',
    sampleSubtitle: 'Hotels, cloud kitchens, industrial canteens, and food manufacturing plants nationwide.',
  },
  {
    key: 'contact',
    label: 'Contact Us',
    sampleHeading: 'KITCHKRAFT INDUSTRIES PVT. LTD.',
    sampleSubtitle: 'Connect with our Manufacturing Unit, Corporate Office, and Branch Office engineering teams.',
  },
  {
    key: 'footer',
    label: 'Global Footer',
    sampleHeading: 'KitchKraft Industries Pvt. Ltd.',
    sampleSubtitle: 'Direct factory supply across India with food-grade AISI 304 engineering.',
  },
];

export const CINEMATIC_SECTION_REGISTRY: CinematicSectionDefinition[] = [
  // Home
  {
    key: 'home.hero',
    pageKey: 'home',
    pageLabel: 'Home',
    sectionLabel: 'Main Headline',
    sampleText: 'Engineered Commercial Kitchen Equipment Krafting Your Needs.',
    defaultEffect: 'letter_writing',
    defaultDirection: 'ltr',
    tier: 'primary',
  },
  {
    key: 'home.categories',
    pageKey: 'home',
    pageLabel: 'Home',
    sectionLabel: 'Commercial Kitchen Equipment Categories',
    sampleText: 'Commercial Kitchen Equipment Categories',
    defaultEffect: '3d_slide_left',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'home.featured',
    pageKey: 'home',
    pageLabel: 'Home',
    sectionLabel: 'Featured Commercial Equipment',
    sampleText: 'Featured Commercial Equipment',
    defaultEffect: 'depth_zoom_reveal',
    defaultDirection: 'center',
    tier: 'secondary',
  },
  {
    key: 'home.custom_fab',
    pageKey: 'home',
    pageLabel: 'Home',
    sectionLabel: 'Custom Kitchen Fabrication & Food Trucks',
    sampleText: 'Custom Stainless Steel Kitchen Fabrication & Food Trucks',
    defaultEffect: 'perspective_flip_in',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'home.sectors',
    pageKey: 'home',
    pageLabel: 'Home',
    sectionLabel: 'Industries & Culinary Sectors We Power',
    sampleText: 'Industries & Culinary Sectors We Power',
    defaultEffect: '3d_upward_reveal',
    defaultDirection: 'up',
    tier: 'secondary',
  },
  {
    key: 'home.consultation',
    pageKey: 'home',
    pageLabel: 'Home',
    sectionLabel: 'Direct Factory Consultation Banner',
    sampleText: 'Need a Site Visit or Direct Factory Consultation?',
    defaultEffect: 'soft_glow_reveal',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },

  // About Us
  {
    key: 'about.hero',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Company Introduction',
    sampleText: 'Engineering Heavy-Duty Commercial Kitchens & Food Equipment Across India',
    defaultEffect: 'letter_writing',
    defaultDirection: 'ltr',
    tier: 'primary',
  },
  {
    key: 'about.work_process',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Our Work Process Heading',
    sampleText: 'OUR WORK PROCESS',
    defaultEffect: '3d_slide_left',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'about.work_process_steps',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Work Process Steps (Sequential)',
    sampleText: 'Consultation → Design & Planning → Fabrication → Installation → Training & Support',
    defaultEffect: '3d_upward_reveal',
    defaultDirection: 'up',
    tier: 'secondary',
  },
  {
    key: 'about.certificates',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Certificates & Registrations',
    sampleText: 'Certificates & Registrations',
    defaultEffect: 'depth_zoom_reveal',
    defaultDirection: 'center',
    tier: 'secondary',
  },
  {
    key: 'about.vision',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Our Vision',
    sampleText: 'OUR VISION',
    defaultEffect: 'metallic_light_sweep',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'about.mission',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Our Mission',
    sampleText: 'OUR MISSION',
    defaultEffect: 'letter_writing',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'about.approach',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Our Approach & Why Choose KitchKraft',
    sampleText: 'Our Approach',
    defaultEffect: 'perspective_flip_in',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'about.reviews',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Client Testimonials & Strengths',
    sampleText: 'Trusted by Leading Kitchens Across India',
    defaultEffect: 'elegant_fade_slide',
    defaultDirection: 'up',
    tier: 'secondary',
  },
  {
    key: 'about.company_name',
    pageKey: 'about',
    pageLabel: 'About Us',
    sectionLabel: 'Company Information Heading',
    sampleText: 'KitchKraft Industries Pvt. Ltd.',
    defaultEffect: 'soft_glow_reveal',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },

  // Products
  {
    key: 'products.hero',
    pageKey: 'products',
    pageLabel: 'Products',
    sectionLabel: 'Our Products / Active Category Heading',
    sampleText: 'Commercial Kitchen Equipment Catalog',
    defaultEffect: '3d_slide_left',
    defaultDirection: 'ltr',
    tier: 'primary',
  },
  {
    key: 'products.categories',
    pageKey: 'products',
    pageLabel: 'Products',
    sectionLabel: 'Product Category Strip Heading',
    sampleText: 'Product Categories',
    defaultEffect: '3d_upward_reveal',
    defaultDirection: 'up',
    tier: 'secondary',
  },

  // Industrial Machinery
  {
    key: 'industrial.hero',
    pageKey: 'industrial-machinery',
    pageLabel: 'Industrial Machinery',
    sectionLabel: 'Main Heading',
    sampleText: 'Industrial Food Processing & Custom Machinery',
    defaultEffect: 'letter_writing',
    defaultDirection: 'ltr',
    tier: 'primary',
  },
  {
    key: 'industrial.all_machinery',
    pageKey: 'industrial-machinery',
    pageLabel: 'Industrial Machinery',
    sectionLabel: 'All Industrial Machinery / Selected Category',
    sampleText: 'ALL INDUSTRIAL MACHINERY',
    defaultEffect: '3d_slide_right',
    defaultDirection: 'rtl',
    tier: 'secondary',
  },
  {
    key: 'industrial.custom_cta',
    pageKey: 'industrial-machinery',
    pageLabel: 'Industrial Machinery',
    sectionLabel: 'Custom Turnkey Plant Heading',
    sampleText: 'Require Custom Capacity or Turnkey Food Processing Plant Setup?',
    defaultEffect: 'depth_zoom_reveal',
    defaultDirection: 'center',
    tier: 'secondary',
  },

  // Ice Cream Machine
  {
    key: 'ice_cream.hero',
    pageKey: 'ice-cream-machine',
    pageLabel: 'Ice Cream Machine',
    sectionLabel: 'Main Heading',
    sampleText: 'ICE CREAM PLANT MACHINERY & COMPLETE PLANT SETUP',
    defaultEffect: 'letter_writing',
    defaultDirection: 'ltr',
    tier: 'primary',
  },
  {
    key: 'ice_cream.small_plant',
    pageKey: 'ice-cream-machine',
    pageLabel: 'Ice Cream Machine',
    sectionLabel: 'Small-Scale Ice Cream Plant Setup',
    sampleText: 'Small-Scale Ice Cream Plant Setup',
    defaultEffect: '3d_slide_left',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'ice_cream.medium_plant',
    pageKey: 'ice-cream-machine',
    pageLabel: 'Ice Cream Machine',
    sectionLabel: 'Medium-Scale Ice Cream Plant Setup',
    sampleText: 'Medium-Scale Ice Cream Plant Setup',
    defaultEffect: '3d_slide_right',
    defaultDirection: 'rtl',
    tier: 'secondary',
  },
  {
    key: 'ice_cream.vending',
    pageKey: 'ice-cream-machine',
    pageLabel: 'Ice Cream Machine',
    sectionLabel: 'Vending Carts & Mobile Freezers',
    sampleText: 'Vending Carts & Mobile Freezers',
    defaultEffect: 'metallic_light_sweep',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
  {
    key: 'ice_cream.process_comparison',
    pageKey: 'ice-cream-machine',
    pageLabel: 'Ice Cream Machine',
    sectionLabel: 'Process Flow & Plant Comparison',
    sampleText: 'Ice Cream Production Solutions & Comparison',
    defaultEffect: '3d_upward_reveal',
    defaultDirection: 'up',
    tier: 'secondary',
  },

  // 3D Showroom
  {
    key: 'showroom.hero',
    pageKey: '3d-showroom',
    pageLabel: '3D Showroom',
    sectionLabel: '3D Showroom & Kitchen Setup Planner Heading',
    sampleText: '3D Showroom & Kitchen Setup Planner',
    defaultEffect: '3d_slide_left',
    defaultDirection: 'ltr',
    tier: 'primary',
  },

  // Contact Us
  {
    key: 'contact.company_name',
    pageKey: 'contact',
    pageLabel: 'Contact Us',
    sectionLabel: 'Company Name (KITCHKRAFT INDUSTRIES PVT. LTD.)',
    sampleText: 'KITCHKRAFT INDUSTRIES PVT. LTD.',
    defaultEffect: 'letter_writing',
    defaultDirection: 'ltr',
    tier: 'primary',
    defaultRepeatIntervalMs: 5000,
  },
  {
    key: 'contact.hero',
    pageKey: 'contact',
    pageLabel: 'Contact Us',
    sectionLabel: 'Contact Us Main Heading',
    sampleText: 'Contact Us — Get In Touch',
    defaultEffect: '3d_slide_left',
    defaultDirection: 'ltr',
    tier: 'primary',
  },
  {
    key: 'contact.logo',
    pageKey: 'contact',
    pageLabel: 'Contact Us',
    sectionLabel: 'Official Company Logo (3D Rotation)',
    sampleText: 'KitchKraft Official Logo',
    defaultEffect: 'metallic_light_sweep',
    tier: 'logo',
    defaultRepeatIntervalMs: 9000,
  },
  {
    key: 'contact.offices',
    pageKey: 'contact',
    pageLabel: 'Contact Us',
    sectionLabel: 'Office Location Headings (Manufacturing / Corporate / Branch)',
    sampleText: 'Manufacturing Unit · Corporate Office · Branch Office',
    defaultEffect: '3d_upward_reveal',
    defaultDirection: 'up',
    tier: 'secondary',
  },
  {
    key: 'contact.enquiries',
    pageKey: 'contact',
    pageLabel: 'Contact Us',
    sectionLabel: 'Official Contact Details & Business Enquiries',
    sampleText: 'Official Contact Details & Direct Equipment Inquiry',
    defaultEffect: 'metallic_light_sweep',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },

  // Footer
  {
    key: 'footer.company_name',
    pageKey: 'footer',
    pageLabel: 'Footer',
    sectionLabel: 'Company Name',
    sampleText: 'KITCHKRAFT INDUSTRIES PVT. LTD.',
    defaultEffect: 'elegant_fade_slide',
    defaultDirection: 'ltr',
    tier: 'secondary',
    defaultRepeatIntervalMs: 5500,
  },
  {
    key: 'footer.logo',
    pageKey: 'footer',
    pageLabel: 'Footer',
    sectionLabel: 'Footer Company Logo',
    sampleText: 'KitchKraft Official Logo',
    defaultEffect: 'metallic_light_sweep',
    tier: 'logo',
    defaultRepeatIntervalMs: 9500,
  },
  {
    key: 'footer.headings',
    pageKey: 'footer',
    pageLabel: 'Footer',
    sectionLabel: 'Footer Section Headings',
    sampleText: 'Kitchen Equipment · Company & Support · Authorized Banking',
    defaultEffect: 'soft_glow_reveal',
    defaultDirection: 'ltr',
    tier: 'secondary',
  },
];

export const DEFAULT_LOGO_ANIMATION_SETTINGS: LogoAnimationSettings = {
  enabled: true,
  style: '3d_rotation',
  durationMs: 1800,
  repeatIntervalMs: 9000,
  depthIntensity: 60,
  glowIntensity: 45,
};

export const DEFAULT_HEADING_ANIMATION_SETTINGS: HeadingAnimationSettings = {
  enabled: true,
  subtitleEnabled: true,
  repeatingEnabled: true,
  pauseOffscreen: true,
  effect: 'letter_writing',
  speedMs: 1450,
  secondarySpeedMs: 1100,
  repeatIntervalMs: 5000,
  subtitleDelayMs: 280,
  staggerOffsetMs: 420,
  direction: 'ltr',
  highlightColor: '#07834B',
  metallicSweep: true,
  depthIntensity: 55,
  lightSweepIntensity: 60,
  glowIntensity: 35,
  logoAnimation: { ...DEFAULT_LOGO_ANIMATION_SETTINGS },
  pageOverrides: {},
  sectionOverrides: {},
};

const CANONICAL_EFFECTS = new Set<CanonicalHeadingEffect>([
  '3d_slide_left',
  '3d_slide_right',
  '3d_upward_reveal',
  'letter_writing',
  'word_reveal',
  'metallic_light_sweep',
  'depth_zoom_reveal',
  'perspective_flip_in',
  'soft_glow_reveal',
  'elegant_fade_slide',
]);

const VALID_DIRECTIONS = new Set<HeadingAnimationDirection>(['ltr', 'rtl', 'up', 'center']);

const VALID_LOGO_STYLES = new Set<LogoAnimationStyle>([
  '3d_rotation',
  'perspective_tilt',
  'metallic_glow',
  'subtle_float',
]);

const SECTION_BY_KEY = new Map<string, CinematicSectionDefinition>(
  CINEMATIC_SECTION_REGISTRY.map((s) => [s.key, s])
);

/**
 * Maps legacy or current effect values into one of the 10 canonical 3D cinematic styles.
 */
export function canonicalizeHeadingEffect(
  raw: HeadingAnimationEffect | string | undefined,
  fallback: CanonicalHeadingEffect = 'letter_writing'
): CanonicalHeadingEffect {
  if (!raw) return fallback;
  if (CANONICAL_EFFECTS.has(raw as CanonicalHeadingEffect)) {
    return raw as CanonicalHeadingEffect;
  }
  switch (raw) {
    case 'cinematic_writing':
    case 'writing':
      return 'letter_writing';
    case 'sliding':
      return '3d_slide_left';
    case 'fade':
      return 'elegant_fade_slide';
    case 'light_sweep':
      return 'metallic_light_sweep';
    default:
      return fallback;
  }
}

export function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

export function normalizeLogoAnimationSettings(
  raw?: Partial<LogoAnimationSettings> | null
): LogoAnimationSettings {
  const base = DEFAULT_LOGO_ANIMATION_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    style: raw.style && VALID_LOGO_STYLES.has(raw.style) ? raw.style : base.style,
    durationMs: clampNumber(raw.durationMs, base.durationMs, 700, 3500),
    repeatIntervalMs: clampNumber(raw.repeatIntervalMs, base.repeatIntervalMs, 3500, 18000),
    depthIntensity: clampNumber(raw.depthIntensity, base.depthIntensity, 0, 100),
    glowIntensity: clampNumber(raw.glowIntensity, base.glowIntensity, 0, 100),
  };
}

export function normalizeHeadingAnimationSettings(
  raw?: Partial<HeadingAnimationSettings> | null
): HeadingAnimationSettings {
  const base = DEFAULT_HEADING_ANIMATION_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return {
      ...base,
      logoAnimation: { ...DEFAULT_LOGO_ANIMATION_SETTINGS },
      pageOverrides: {},
      sectionOverrides: {},
    };
  }

  const pageOverrides: Partial<Record<HeadingAnimationPageKey, HeadingAnimationPageOverride>> = {};
  if (raw.pageOverrides && typeof raw.pageOverrides === 'object') {
    for (const page of HEADING_ANIMATION_PAGES) {
      const ov = raw.pageOverrides[page.key];
      if (ov && typeof ov === 'object') {
        pageOverrides[page.key] = {
          useGlobal: ov.useGlobal !== false,
          enabled: typeof ov.enabled === 'boolean' ? ov.enabled : undefined,
          subtitleEnabled: typeof ov.subtitleEnabled === 'boolean' ? ov.subtitleEnabled : undefined,
          repeatingEnabled:
            typeof ov.repeatingEnabled === 'boolean' ? ov.repeatingEnabled : undefined,
          effect: ov.effect ? canonicalizeHeadingEffect(ov.effect, 'letter_writing') : undefined,
          speedMs:
            typeof ov.speedMs === 'number'
              ? clampNumber(ov.speedMs, base.speedMs, 500, 2800)
              : undefined,
          secondarySpeedMs:
            typeof ov.secondarySpeedMs === 'number'
              ? clampNumber(ov.secondarySpeedMs, base.secondarySpeedMs || 1100, 450, 2400)
              : undefined,
          repeatIntervalMs:
            typeof ov.repeatIntervalMs === 'number'
              ? clampNumber(ov.repeatIntervalMs, base.repeatIntervalMs || 5000, 2000, 15000)
              : undefined,
          subtitleDelayMs:
            typeof ov.subtitleDelayMs === 'number'
              ? clampNumber(ov.subtitleDelayMs, base.subtitleDelayMs, 0, 1200)
              : undefined,
          direction: ov.direction && VALID_DIRECTIONS.has(ov.direction) ? ov.direction : undefined,
          highlightColor: ov.highlightColor
            ? sanitizeHexColor(ov.highlightColor, base.highlightColor)
            : undefined,
          metallicSweep: typeof ov.metallicSweep === 'boolean' ? ov.metallicSweep : undefined,
          depthIntensity:
            typeof ov.depthIntensity === 'number'
              ? clampNumber(ov.depthIntensity, base.depthIntensity || 55, 0, 100)
              : undefined,
          lightSweepIntensity:
            typeof ov.lightSweepIntensity === 'number'
              ? clampNumber(ov.lightSweepIntensity, base.lightSweepIntensity || 60, 0, 100)
              : undefined,
          glowIntensity:
            typeof ov.glowIntensity === 'number'
              ? clampNumber(ov.glowIntensity, base.glowIntensity || 35, 0, 100)
              : undefined,
        };
      }
    }
  }

  const sectionOverrides: Record<string, HeadingAnimationSectionOverride> = {};
  if (raw.sectionOverrides && typeof raw.sectionOverrides === 'object') {
    for (const [key, ov] of Object.entries(raw.sectionOverrides)) {
      if (!ov || typeof ov !== 'object') continue;
      sectionOverrides[key] = {
        enabled: typeof ov.enabled === 'boolean' ? ov.enabled : undefined,
        effect: ov.effect ? canonicalizeHeadingEffect(ov.effect) : undefined,
        durationMs:
          typeof ov.durationMs === 'number'
            ? clampNumber(ov.durationMs, base.secondarySpeedMs || 1100, 450, 3000)
            : undefined,
        repeatIntervalMs:
          typeof ov.repeatIntervalMs === 'number'
            ? clampNumber(ov.repeatIntervalMs, base.repeatIntervalMs || 5000, 2000, 15000)
            : undefined,
        direction: ov.direction && VALID_DIRECTIONS.has(ov.direction) ? ov.direction : undefined,
      };
    }
  }

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    subtitleEnabled: typeof raw.subtitleEnabled === 'boolean' ? raw.subtitleEnabled : base.subtitleEnabled,
    repeatingEnabled:
      typeof raw.repeatingEnabled === 'boolean' ? raw.repeatingEnabled : base.repeatingEnabled,
    pauseOffscreen:
      typeof raw.pauseOffscreen === 'boolean' ? raw.pauseOffscreen : base.pauseOffscreen,
    effect: canonicalizeHeadingEffect(raw.effect, 'letter_writing'),
    speedMs: clampNumber(raw.speedMs, base.speedMs, 500, 2800),
    secondarySpeedMs: clampNumber(raw.secondarySpeedMs, base.secondarySpeedMs || 1100, 450, 2400),
    repeatIntervalMs: clampNumber(raw.repeatIntervalMs, base.repeatIntervalMs || 5000, 2000, 15000),
    subtitleDelayMs: clampNumber(raw.subtitleDelayMs, base.subtitleDelayMs, 0, 1200),
    staggerOffsetMs: clampNumber(raw.staggerOffsetMs, base.staggerOffsetMs || 420, 100, 1600),
    direction: raw.direction && VALID_DIRECTIONS.has(raw.direction) ? raw.direction : base.direction,
    highlightColor: sanitizeHexColor(raw.highlightColor, base.highlightColor),
    metallicSweep: typeof raw.metallicSweep === 'boolean' ? raw.metallicSweep : base.metallicSweep,
    depthIntensity: clampNumber(raw.depthIntensity, base.depthIntensity || 55, 0, 100),
    lightSweepIntensity: clampNumber(
      raw.lightSweepIntensity,
      base.lightSweepIntensity || 60,
      0,
      100
    ),
    glowIntensity: clampNumber(raw.glowIntensity, base.glowIntensity || 35, 0, 100),
    logoAnimation: normalizeLogoAnimationSettings(raw.logoAnimation),
    pageOverrides,
    sectionOverrides,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export function resolveHeadingAnimationForPage(
  settings: Partial<HeadingAnimationSettings> | null | undefined,
  pageKey?: HeadingAnimationPageKey
): ResolvedHeadingAnimationConfig {
  const normalized = normalizeHeadingAnimationSettings(settings);
  const override = pageKey ? normalized.pageOverrides?.[pageKey] : undefined;

  const baseResolved: ResolvedHeadingAnimationConfig = {
    enabled: normalized.enabled,
    subtitleEnabled: normalized.subtitleEnabled,
    repeatingEnabled: normalized.repeatingEnabled !== false,
    pauseOffscreen: normalized.pauseOffscreen !== false,
    effect: canonicalizeHeadingEffect(normalized.effect, 'letter_writing'),
    speedMs: normalized.speedMs,
    secondarySpeedMs: normalized.secondarySpeedMs || 1100,
    repeatIntervalMs: normalized.repeatIntervalMs || 5000,
    subtitleDelayMs: normalized.subtitleDelayMs,
    staggerOffsetMs: normalized.staggerOffsetMs || 420,
    direction: normalized.direction,
    highlightColor: normalized.highlightColor,
    metallicSweep: normalized.metallicSweep,
    depthIntensity: normalized.depthIntensity ?? 55,
    lightSweepIntensity: normalized.lightSweepIntensity ?? 60,
    glowIntensity: normalized.glowIntensity ?? 35,
  };

  if (!override || override.useGlobal !== false) {
    return baseResolved;
  }

  return {
    ...baseResolved,
    enabled: typeof override.enabled === 'boolean' ? override.enabled : baseResolved.enabled,
    subtitleEnabled:
      typeof override.subtitleEnabled === 'boolean'
        ? override.subtitleEnabled
        : baseResolved.subtitleEnabled,
    repeatingEnabled:
      typeof override.repeatingEnabled === 'boolean'
        ? override.repeatingEnabled
        : baseResolved.repeatingEnabled,
    effect: override.effect
      ? canonicalizeHeadingEffect(override.effect, baseResolved.effect)
      : baseResolved.effect,
    speedMs: clampNumber(override.speedMs, baseResolved.speedMs, 500, 2800),
    secondarySpeedMs: clampNumber(
      override.secondarySpeedMs,
      baseResolved.secondarySpeedMs,
      450,
      2400
    ),
    repeatIntervalMs: clampNumber(
      override.repeatIntervalMs,
      baseResolved.repeatIntervalMs,
      2000,
      15000
    ),
    subtitleDelayMs: clampNumber(override.subtitleDelayMs, baseResolved.subtitleDelayMs, 0, 1200),
    direction:
      override.direction && VALID_DIRECTIONS.has(override.direction)
        ? override.direction
        : baseResolved.direction,
    highlightColor: sanitizeHexColor(override.highlightColor, baseResolved.highlightColor),
    metallicSweep:
      typeof override.metallicSweep === 'boolean'
        ? override.metallicSweep
        : baseResolved.metallicSweep,
    depthIntensity: clampNumber(override.depthIntensity, baseResolved.depthIntensity, 0, 100),
    lightSweepIntensity: clampNumber(
      override.lightSweepIntensity,
      baseResolved.lightSweepIntensity,
      0,
      100
    ),
    glowIntensity: clampNumber(override.glowIntensity, baseResolved.glowIntensity, 0, 100),
  };
}

/**
 * Resolves effective animation configuration for a specific page section:
 * Priority: Global kill-switch -> Page override -> Section override -> Section preset default -> Global defaults.
 */
export function resolveHeadingAnimationForSection(
  settings: Partial<HeadingAnimationSettings> | null | undefined,
  pageKey: HeadingAnimationPageKey,
  sectionKey?: string,
  fallbackEffect?: CanonicalHeadingEffect
): ResolvedHeadingAnimationConfig {
  const normalized = normalizeHeadingAnimationSettings(settings);
  const pageConfig = resolveHeadingAnimationForPage(normalized, pageKey);
  const registryDef = sectionKey ? SECTION_BY_KEY.get(sectionKey) : undefined;
  const secOverride = sectionKey ? normalized.sectionOverrides?.[sectionKey] : undefined;

  // If global animation or page animation is disabled, keep section disabled too
  if (!normalized.enabled || !pageConfig.enabled) {
    return { ...pageConfig, enabled: false };
  }

  const pageUsesCustom = normalized.pageOverrides?.[pageKey]?.useGlobal === false;
  const isSecondary = registryDef?.tier === 'secondary';
  const defaultDuration = isSecondary ? pageConfig.secondarySpeedMs : pageConfig.speedMs;

  // Choose effect: explicit section override > explicit page custom override > section curated preset > global effect
  let resolvedEffect: CanonicalHeadingEffect = pageConfig.effect;
  if (secOverride?.effect) {
    resolvedEffect = canonicalizeHeadingEffect(secOverride.effect, pageConfig.effect);
  } else if (pageUsesCustom && normalized.pageOverrides?.[pageKey]?.effect) {
    resolvedEffect = pageConfig.effect;
  } else if (registryDef?.defaultEffect) {
    resolvedEffect = registryDef.defaultEffect;
  } else if (fallbackEffect) {
    resolvedEffect = fallbackEffect;
  }

  const resolvedDirection: HeadingAnimationDirection =
    secOverride?.direction ||
    (pageUsesCustom && normalized.pageOverrides?.[pageKey]?.direction
      ? pageConfig.direction
      : registryDef?.defaultDirection || pageConfig.direction);

  return {
    ...pageConfig,
    enabled: typeof secOverride?.enabled === 'boolean' ? secOverride.enabled : pageConfig.enabled,
    effect: resolvedEffect,
    speedMs: secOverride?.durationMs
      ? clampNumber(secOverride.durationMs, defaultDuration, 450, 3000)
      : defaultDuration,
    repeatIntervalMs: secOverride?.repeatIntervalMs
      ? clampNumber(secOverride.repeatIntervalMs, pageConfig.repeatIntervalMs, 2000, 15000)
      : registryDef?.defaultRepeatIntervalMs || pageConfig.repeatIntervalMs,
    direction: resolvedDirection,
  };
}

export function resolveLogoAnimationForSection(
  settings: Partial<HeadingAnimationSettings> | null | undefined,
  pageKey: HeadingAnimationPageKey,
  sectionKey?: string
): LogoAnimationSettings & { pauseOffscreen: boolean; highlightColor: string } {
  const normalized = normalizeHeadingAnimationSettings(settings);
  const pageConfig = resolveHeadingAnimationForPage(normalized, pageKey);
  const logoCfg = normalizeLogoAnimationSettings(normalized.logoAnimation);
  const secOverride = sectionKey ? normalized.sectionOverrides?.[sectionKey] : undefined;
  const registryDef = sectionKey ? SECTION_BY_KEY.get(sectionKey) : undefined;

  const enabled =
    normalized.enabled &&
    pageConfig.enabled &&
    logoCfg.enabled &&
    (typeof secOverride?.enabled === 'boolean' ? secOverride.enabled : true);

  return {
    ...logoCfg,
    enabled,
    durationMs: secOverride?.durationMs
      ? clampNumber(secOverride.durationMs, logoCfg.durationMs, 700, 3500)
      : logoCfg.durationMs,
    repeatIntervalMs: secOverride?.repeatIntervalMs
      ? clampNumber(secOverride.repeatIntervalMs, logoCfg.repeatIntervalMs, 3500, 18000)
      : registryDef?.defaultRepeatIntervalMs || logoCfg.repeatIntervalMs,
    pauseOffscreen: normalized.pauseOffscreen !== false,
    highlightColor: pageConfig.highlightColor,
  };
}

/**
 * Splits heading text into word-grouped character tokens so characters animate smoothly
 * without ever allowing line breaks inside words.
 */
export function tokenizeHeadingWords(text: string): { words: HeadingWordToken[]; totalChars: number } {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { words: [], totalChars: 0 };

  const rawWords = clean.split(' ');
  const words: HeadingWordToken[] = [];
  let charCursor = 0;

  rawWords.forEach((word, wordIndex) => {
    const chars = Array.from(word).map((char) => {
      const token = { char, globalIndex: charCursor };
      charCursor += 1;
      return token;
    });
    words.push({
      wordIndex,
      word,
      chars,
      hasTrailingSpace: wordIndex < rawWords.length - 1,
    });
  });

  return { words, totalChars: charCursor };
}

/**
 * Splits subtitle into clean word tokens for coordinated word-by-word reveal.
 */
export function tokenizeSubtitleWords(text: string): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  return clean.split(' ');
}

/**
 * Computes per-character stagger delay (ms) capped so total heading reveal stays within
 * the configured speedMs regardless of heading length.
 */
export function computeCharDelayMs(
  charIndex: number,
  totalChars: number,
  speedMs: number,
  direction: HeadingAnimationDirection
): number {
  if (totalChars <= 1) return 0;
  const effectiveSpread = Math.max(240, Math.min(speedMs * 0.58, 1050));
  let orderIndex = charIndex;
  if (direction === 'rtl') {
    orderIndex = totalChars - 1 - charIndex;
  } else if (direction === 'center') {
    const mid = (totalChars - 1) / 2;
    orderIndex = Math.abs(charIndex - mid) * 2;
  }
  const ratio = Math.min(1, orderIndex / Math.max(1, totalChars - 1));
  return Math.round(ratio * effectiveSpread);
}
