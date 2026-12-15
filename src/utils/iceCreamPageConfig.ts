import type {
  IceCreamAnimationIntensity,
  IceCreamCategoryNavButton,
  IceCreamNavButtonId,
  IceCreamPageLayoutConfig,
  IceCreamPageManagerState,
  IceCreamSectionContentConfig,
  IceCreamSectionKey,
  IceCreamSectionVideoConfig,
  IceCreamVideoAspectRatio,
  IceCreamVideoPosition,
  IceCreamVideoSourceType,
} from '../types';

export const ICE_CREAM_SECTION_KEYS: IceCreamSectionKey[] = [
  'small_scale',
  'medium_scale',
  'vending_mobile',
];

export const ICE_CREAM_NAV_BUTTON_IDS: IceCreamNavButtonId[] = [
  'small_scale',
  'medium_scale',
  'vending_cart',
  'mobile_freezer',
  'complete_plant',
];

export const ICE_CREAM_VIDEO_SLOT_META: Record<
  IceCreamSectionKey,
  { label: string; sectionLabel: string; defaultPoster: string }
> = {
  small_scale: {
    label: 'Small Scale Ice Cream Plant Video',
    sectionLabel: 'Section 1 – Small Scale Ice Cream Plant Setup',
    defaultPoster: '/images/icecream/mix-pasteurizer.jpg',
  },
  medium_scale: {
    label: 'Medium Scale Ice Cream Plant Video',
    sectionLabel: 'Section 2 – Medium Scale Ice Cream Plant Setup',
    defaultPoster: '/images/icecream/continuous-freezer.jpg',
  },
  vending_mobile: {
    label: 'Vending Cart & Mobile Freezer Video',
    sectionLabel: 'Section 3 – Ice Cream Vending Carts & Mobile Freezers',
    defaultPoster: '/images/icecream/vending-ekart.jpg',
  },
};

export function createDefaultIceCreamPageConfig(): IceCreamPageLayoutConfig {
  return {
    introBadge: 'Commercial Dairy & Food Processing Line',
    introHeading: 'ICE CREAM PLANT MACHINERY & COMPLETE PLANT SETUP',
    introSubheadline:
      'Complete Ice Cream Manufacturing Solutions — From Mix Preparation and Processing to Freezing, Filling, Packaging, Hardening and Cold Storage.',
    introDescription:
      'KitchKraft Industries Pvt. Ltd. delivers end-to-end ice cream processing and manufacturing plant machinery engineered for artisanal ice cream producers, dairy cooperatives, and commercial frozen dessert factories. From sanitary SS 304 mix tanks and continuous pasteurizers to high-pressure homogenizers, continuous freezers with precision overrun control, rotary cup-and-cone filling machines, spiral hardening tunnels, and mobile glycol vending carts, our plant solutions meet the highest standards of food safety, energy efficiency, and industrial durability.',
    navButtons: [
      {
        id: 'small_scale',
        label: 'Small Scale Ice Cream Plant Setup',
        actionType: 'anchor',
        destination: '#small-plant',
        enabled: true,
      },
      {
        id: 'medium_scale',
        label: 'Medium Scale Ice Cream Plant Setup',
        actionType: 'anchor',
        destination: '#medium-plant',
        enabled: true,
      },
      {
        id: 'vending_cart',
        label: 'Vending Cart',
        actionType: 'anchor',
        destination: '#vending-carts',
        enabled: true,
      },
      {
        id: 'mobile_freezer',
        label: 'Mobile Freezer',
        actionType: 'anchor',
        destination: '#mobile-freezers',
        enabled: true,
      },
      {
        id: 'complete_plant',
        label: 'Request Complete Plant Setup',
        actionType: 'quotation',
        destination: 'quotation:custom',
        prominent: true,
        enabled: true,
      },
    ],
    sectionOrder: ['small_scale', 'medium_scale', 'vending_mobile'],
    sections: {
      small_scale: {
        key: 'small_scale',
        enabled: true,
        kicker: 'Section 1 · Turnkey Setup · 50–200 LPH',
        heading: 'SECTION 1 – SMALL SCALE ICE CREAM PLANT SETUP',
        description:
          'Engineered for artisanal ice cream makers, regional parlours, and small-batch commercial manufacturers. Designed for an output capacity of 50 to 200 Litres per hour (300 to 1,000 Litres per day) with compact footprint, hygienic AISI 304 stainless steel construction, and reliable batch-to-hardening workflow.',
        highlights: [
          'Output capacity: 50 to 200 LPH (300–1,000 LPD)',
          'Complete 5-stage machinery line from Mix Prep to Cold Storage',
          'Food-grade AISI 304/316 sanitary contact surfaces',
          'Turnkey factory layout & on-site commissioning support',
        ],
        ctaLabel: 'Request Small Plant Setup Quote',
        ctaDestination: 'quotation:small',
        featuredImageUrl: '/images/icecream/mix-pasteurizer.jpg',
        video: {
          slotKey: 'small_scale',
          enabled: true,
          sourceType: 'none',
          videoUrl: '',
          embedUrl: '',
          embedProvider: null,
          desktopPosterUrl: '/images/icecream/mix-pasteurizer.jpg',
          mobilePosterUrl: '',
          title: 'Small Scale Ice Cream Plant Operation',
          shortDescription:
            'Compact 50–200 LPH SS 304 pasteurization, aging, batch freezing, and hardening installation.',
          autoplay: false,
          muted: true,
          loop: true,
          controls: true,
          aspectRatio: '16:9',
          position: 'right',
          animationIntensity: 'subtle',
        },
      },
      medium_scale: {
        key: 'medium_scale',
        enabled: true,
        kicker: 'Section 2 · Industrial Automation · 300–1,000+ LPH',
        heading: 'SECTION 2 – MEDIUM SCALE ICE CREAM PLANT SETUP',
        description:
          'High-throughput, semi-to-fully automated production line for commercial ice cream factories and dairy cooperatives. Designed for continuous output ratings of 300 to 1,000+ Litres per hour (2,000 to 10,000+ Litres per day) with HTST pasteurization, multi-barrel continuous freezers, automatic rotary filling, and integrated CIP.',
        highlights: [
          'Continuous output: 300 to 1,000+ LPH (2,000–10,000+ LPD)',
          'HTST pasteurizers, high-pressure homogenizers & continuous freezers',
          'Automated cup, cone, stick & candy forming lines',
          'Blast hardening tunnels, deep cold storage & automated CIP',
        ],
        ctaLabel: 'Request Medium Plant Proposal',
        ctaDestination: 'quotation:medium',
        featuredImageUrl: '/images/icecream/continuous-freezer.jpg',
        video: {
          slotKey: 'medium_scale',
          enabled: true,
          sourceType: 'none',
          videoUrl: '',
          embedUrl: '',
          embedProvider: null,
          desktopPosterUrl: '/images/icecream/continuous-freezer.jpg',
          mobilePosterUrl: '',
          title: 'Medium Scale Continuous Ice Cream Production Line',
          shortDescription:
            'High-capacity HTST processing, continuous freezer overrun control, and automated rotary packaging workflow.',
          autoplay: false,
          muted: true,
          loop: true,
          controls: true,
          aspectRatio: '16:9',
          position: 'right',
          animationIntensity: 'subtle',
        },
      },
      vending_mobile: {
        key: 'vending_mobile',
        enabled: true,
        kicker: 'Section 3 · Retail, Event & Mobile Distribution',
        heading: 'ICE CREAM VENDING CARTS & MOBILE FREEZERS',
        description:
          'Designed specifically for street vending, resort boardwalks, wedding caterers, and mobile distribution networks. Features Glycol eutectic mobile freezers that maintain sub-zero temperature for 10–12 hours without active power, traditional churners, stick lolly tanks, manual push carts, and battery-powered E-Karts with integrated deep freezers.',
        highlights: [
          '10–12 hour power-free cooling with Glycol eutectic mobile freezers',
          'Battery-operated E-Karts & heavy-duty SS 304 push vending carts',
          'High-density PUF insulation built for Indian ambient temperatures',
          'Custom branding panels & nationwide factory dispatch',
        ],
        ctaLabel: 'Request Vending & Mobile Fleet Quote',
        ctaDestination: 'quotation:custom',
        featuredImageUrl: '/images/icecream/vending-ekart.jpg',
        video: {
          slotKey: 'vending_mobile',
          enabled: true,
          sourceType: 'none',
          videoUrl: '',
          embedUrl: '',
          embedProvider: null,
          desktopPosterUrl: '/images/icecream/vending-ekart.jpg',
          mobilePosterUrl: '',
          title: 'Vending Carts & Mobile Glycol Freezer Showcase',
          shortDescription:
            'Commercial SS 304 vending push carts, E-Karts, and eutectic mobile freezers engineered for field distribution.',
          autoplay: false,
          muted: true,
          loop: true,
          controls: true,
          aspectRatio: '16:9',
          position: 'right',
          animationIntensity: 'subtle',
        },
      },
    },
  };
}

export function sanitizeIceCreamMediaUrl(rawUrl: unknown): string {
  const value = String(rawUrl ?? '').trim();
  if (!value) return '';
  if (
    value.startsWith('/api/uploads/') ||
    value.startsWith('/images/') ||
    value.startsWith('/assets/')
  ) {
    if (value.includes('..') || /[\r\n<>"'`]/.test(value)) return '';
    return value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function parseAndValidateVideoEmbedUrl(rawUrl: unknown): {
  valid: boolean;
  provider: 'youtube' | 'vimeo' | null;
  embedUrl: string;
  error?: string;
} {
  const value = String(rawUrl ?? '').trim();
  if (!value) {
    return { valid: true, provider: null, embedUrl: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return {
      valid: false,
      provider: null,
      embedUrl: '',
      error: 'Please enter a valid https:// YouTube or Vimeo video URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      provider: null,
      embedUrl: '',
      error: 'Embedded video URLs must use HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube allowlist
  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return {
        valid: false,
        provider: null,
        embedUrl: '',
        error: 'Could not extract a valid 11-character YouTube video ID from the URL.',
      };
    }

    return {
      valid: true,
      provider: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
    };
  }

  // Vimeo allowlist
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const segments = parsed.pathname.replace(/^\/+/, '').split('/').filter(Boolean);
    const idCandidate =
      host === 'player.vimeo.com' && segments[0] === 'video'
        ? segments[1]
        : segments[segments.length - 1];
    if (!idCandidate || !/^[0-9]{6,12}$/.test(idCandidate)) {
      return {
        valid: false,
        provider: null,
        embedUrl: '',
        error: 'Could not extract a valid numeric Vimeo video ID from the URL.',
      };
    }

    return {
      valid: true,
      provider: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${idCandidate}?dnt=1`,
    };
  }

  return {
    valid: false,
    provider: null,
    embedUrl: '',
    error: 'Only official YouTube or Vimeo URLs are allowed for external embeds.',
  };
}

export function sanitizeButtonDestination(
  raw: unknown,
  actionType: IceCreamCategoryNavButton['actionType'],
  fallback: string
): string {
  const value = String(raw ?? '').trim();
  if (!value) return fallback;
  if (actionType === 'anchor') {
    const cleaned = value.startsWith('#') ? value : `#${value}`;
    return /^#[a-zA-Z0-9_-]{2,64}$/.test(cleaned) ? cleaned : fallback;
  }
  if (actionType === 'quotation') {
    if (value === 'quotation:small' || value === 'quotation:medium' || value === 'quotation:custom') {
      return value;
    }
    return fallback;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return fallback;
}

const VALID_ASPECT_RATIOS = new Set<IceCreamVideoAspectRatio>(['16:9', '4:3', '21:9']);
const VALID_POSITIONS = new Set<IceCreamVideoPosition>(['right', 'left']);
const VALID_INTENSITIES = new Set<IceCreamAnimationIntensity>(['none', 'subtle', 'cinematic']);
const VALID_SOURCE_TYPES = new Set<IceCreamVideoSourceType>(['uploaded', 'embed', 'none']);

function sanitizeVideoConfig(
  slotKey: IceCreamSectionKey,
  raw: Partial<IceCreamSectionVideoConfig> | undefined,
  fallback: IceCreamSectionVideoConfig
): IceCreamSectionVideoConfig {
  const sourceTypeCandidate = VALID_SOURCE_TYPES.has(raw?.sourceType as IceCreamVideoSourceType)
    ? (raw!.sourceType as IceCreamVideoSourceType)
    : fallback.sourceType;

  const videoUrl =
    raw?.videoUrl !== undefined ? sanitizeIceCreamMediaUrl(raw.videoUrl) : fallback.videoUrl;

  let embedUrl = fallback.embedUrl || '';
  let embedProvider = fallback.embedProvider ?? null;
  if (raw?.embedUrl !== undefined) {
    const parsedEmbed = parseAndValidateVideoEmbedUrl(raw.embedUrl);
    if (parsedEmbed.valid) {
      embedUrl = parsedEmbed.embedUrl;
      embedProvider = parsedEmbed.provider;
    }
  }

  // Ensure sourceType matches actual configured media cleanly
  let resolvedSourceType: IceCreamVideoSourceType = sourceTypeCandidate;
  if (resolvedSourceType === 'uploaded' && !videoUrl) {
    resolvedSourceType = embedUrl ? 'embed' : 'none';
  } else if (resolvedSourceType === 'embed' && !embedUrl) {
    resolvedSourceType = videoUrl ? 'uploaded' : 'none';
  }

  const desktopPosterUrl =
    raw?.desktopPosterUrl !== undefined
      ? sanitizeIceCreamMediaUrl(raw.desktopPosterUrl) || ICE_CREAM_VIDEO_SLOT_META[slotKey].defaultPoster
      : fallback.desktopPosterUrl || ICE_CREAM_VIDEO_SLOT_META[slotKey].defaultPoster;

  const mobilePosterUrl =
    raw?.mobilePosterUrl !== undefined
      ? sanitizeIceCreamMediaUrl(raw.mobilePosterUrl)
      : fallback.mobilePosterUrl || '';

  const autoplay = typeof raw?.autoplay === 'boolean' ? raw.autoplay : fallback.autoplay;
  // Critical safety & UX requirement: NEVER autoplay with sound
  const muted = autoplay ? true : typeof raw?.muted === 'boolean' ? raw.muted : fallback.muted;

  const formatRaw = String(raw?.format ?? fallback.format ?? '').toUpperCase();
  const format = formatRaw === 'WEBM' ? 'WEBM' : formatRaw === 'MP4' ? 'MP4' : undefined;

  return {
    slotKey,
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    sourceType: resolvedSourceType,
    videoUrl,
    fileName:
      raw?.fileName !== undefined
        ? String(raw.fileName || '').slice(0, 140) || undefined
        : fallback.fileName,
    format: resolvedSourceType === 'uploaded' ? format : undefined,
    fileSizeBytes:
      resolvedSourceType === 'uploaded' && raw?.fileSizeBytes !== undefined
        ? Number.isFinite(Number(raw.fileSizeBytes)) && Number(raw.fileSizeBytes) > 0
          ? Math.round(Number(raw.fileSizeBytes))
          : null
        : resolvedSourceType === 'uploaded'
        ? fallback.fileSizeBytes ?? null
        : null,
    durationSec:
      resolvedSourceType === 'uploaded' && raw?.durationSec !== undefined
        ? Number.isFinite(Number(raw.durationSec)) && Number(raw.durationSec) > 0
          ? Number(Number(raw.durationSec).toFixed(2))
          : null
        : resolvedSourceType === 'uploaded'
        ? fallback.durationSec ?? null
        : null,
    width:
      resolvedSourceType === 'uploaded' && raw?.width !== undefined
        ? Number.isFinite(Number(raw.width)) && Number(raw.width) > 0
          ? Math.round(Number(raw.width))
          : null
        : resolvedSourceType === 'uploaded'
        ? fallback.width ?? null
        : null,
    height:
      resolvedSourceType === 'uploaded' && raw?.height !== undefined
        ? Number.isFinite(Number(raw.height)) && Number(raw.height) > 0
          ? Math.round(Number(raw.height))
          : null
        : resolvedSourceType === 'uploaded'
        ? fallback.height ?? null
        : null,
    embedUrl,
    embedProvider: embedUrl ? embedProvider : null,
    desktopPosterUrl,
    mobilePosterUrl,
    title: String(raw?.title ?? fallback.title).trim().slice(0, 120),
    shortDescription: String(raw?.shortDescription ?? fallback.shortDescription)
      .trim()
      .slice(0, 320),
    autoplay,
    muted,
    loop: typeof raw?.loop === 'boolean' ? raw.loop : fallback.loop,
    controls: typeof raw?.controls === 'boolean' ? raw.controls : fallback.controls,
    aspectRatio: VALID_ASPECT_RATIOS.has(raw?.aspectRatio as IceCreamVideoAspectRatio)
      ? (raw!.aspectRatio as IceCreamVideoAspectRatio)
      : fallback.aspectRatio,
    position: VALID_POSITIONS.has(raw?.position as IceCreamVideoPosition)
      ? (raw!.position as IceCreamVideoPosition)
      : fallback.position,
    animationIntensity: VALID_INTENSITIES.has(raw?.animationIntensity as IceCreamAnimationIntensity)
      ? (raw!.animationIntensity as IceCreamAnimationIntensity)
      : fallback.animationIntensity,
  };
}

export function sanitizeIceCreamPageLayoutConfig(
  raw: Partial<IceCreamPageLayoutConfig> | null | undefined,
  fallback: IceCreamPageLayoutConfig = createDefaultIceCreamPageConfig()
): IceCreamPageLayoutConfig {
  const defaults = createDefaultIceCreamPageConfig();
  const base = fallback || defaults;

  // Preserve exact canonical order & IDs for navigation buttons while letting Admin customize labels/destinations/enabled
  const incomingBtnMap = new Map<IceCreamNavButtonId, Partial<IceCreamCategoryNavButton>>();
  if (Array.isArray(raw?.navButtons)) {
    for (const btn of raw.navButtons) {
      if (btn && ICE_CREAM_NAV_BUTTON_IDS.includes(btn.id as IceCreamNavButtonId)) {
        incomingBtnMap.set(btn.id as IceCreamNavButtonId, btn);
      }
    }
  }

  const navButtons: IceCreamCategoryNavButton[] = ICE_CREAM_NAV_BUTTON_IDS.map((id) => {
    const defBtn = base.navButtons.find((b) => b.id === id) || defaults.navButtons.find((b) => b.id === id)!;
    const inc = incomingBtnMap.get(id);
    const actionType: IceCreamCategoryNavButton['actionType'] =
      inc?.actionType === 'anchor' || inc?.actionType === 'quotation' || inc?.actionType === 'url'
        ? inc.actionType
        : defBtn.actionType;
    return {
      id,
      label: String(inc?.label ?? defBtn.label).trim().slice(0, 64) || defBtn.label,
      actionType,
      destination: sanitizeButtonDestination(inc?.destination, actionType, defBtn.destination),
      prominent: id === 'complete_plant' ? true : Boolean(inc?.prominent ?? defBtn.prominent),
      enabled: typeof inc?.enabled === 'boolean' ? inc.enabled : defBtn.enabled,
    };
  });

  // Deduplicated sectionOrder containing all 3 section keys
  const rawOrder = Array.isArray(raw?.sectionOrder) ? raw.sectionOrder : base.sectionOrder;
  const sectionOrder: IceCreamSectionKey[] = [];
  for (const key of rawOrder) {
    if (ICE_CREAM_SECTION_KEYS.includes(key as IceCreamSectionKey) && !sectionOrder.includes(key as IceCreamSectionKey)) {
      sectionOrder.push(key as IceCreamSectionKey);
    }
  }
  for (const key of ICE_CREAM_SECTION_KEYS) {
    if (!sectionOrder.includes(key)) sectionOrder.push(key);
  }

  const sections = {} as Record<IceCreamSectionKey, IceCreamSectionContentConfig>;
  for (const key of ICE_CREAM_SECTION_KEYS) {
    const defSec = base.sections[key] || defaults.sections[key];
    const incSec = raw?.sections?.[key];
    const highlights = Array.isArray(incSec?.highlights)
      ? incSec.highlights
          .map((h) => String(h || '').trim().slice(0, 140))
          .filter(Boolean)
          .slice(0, 6)
      : defSec.highlights;

    const ctaDestinationRaw = String(incSec?.ctaDestination ?? defSec.ctaDestination).trim();
    const ctaActionType: IceCreamCategoryNavButton['actionType'] = ctaDestinationRaw.startsWith('#')
      ? 'anchor'
      : ctaDestinationRaw.startsWith('quotation:')
      ? 'quotation'
      : 'url';

    sections[key] = {
      key,
      enabled: typeof incSec?.enabled === 'boolean' ? incSec.enabled : defSec.enabled,
      kicker: String(incSec?.kicker ?? defSec.kicker).trim().slice(0, 90) || defSec.kicker,
      heading: String(incSec?.heading ?? defSec.heading).trim().slice(0, 140) || defSec.heading,
      description:
        String(incSec?.description ?? defSec.description).trim().slice(0, 800) || defSec.description,
      highlights: highlights.length > 0 ? highlights : defSec.highlights,
      ctaLabel: String(incSec?.ctaLabel ?? defSec.ctaLabel).trim().slice(0, 72) || defSec.ctaLabel,
      ctaDestination: sanitizeButtonDestination(
        ctaDestinationRaw,
        ctaActionType,
        defSec.ctaDestination
      ),
      featuredImageUrl:
        incSec?.featuredImageUrl !== undefined
          ? sanitizeIceCreamMediaUrl(incSec.featuredImageUrl) || defSec.featuredImageUrl
          : defSec.featuredImageUrl,
      video: sanitizeVideoConfig(key, incSec?.video, defSec.video),
    };
  }

  return {
    introBadge: String(raw?.introBadge ?? base.introBadge).trim().slice(0, 100) || base.introBadge,
    introHeading:
      String(raw?.introHeading ?? base.introHeading).trim().slice(0, 160) || base.introHeading,
    introSubheadline:
      String(raw?.introSubheadline ?? base.introSubheadline).trim().slice(0, 320) ||
      base.introSubheadline,
    introDescription:
      String(raw?.introDescription ?? base.introDescription).trim().slice(0, 1200) ||
      base.introDescription,
    navButtons,
    sectionOrder,
    sections,
  };
}

export function createDefaultIceCreamPageManagerState(): IceCreamPageManagerState {
  const now = new Date().toISOString();
  const base = createDefaultIceCreamPageConfig();
  return {
    draft: JSON.parse(JSON.stringify(base)),
    published: JSON.parse(JSON.stringify(base)),
    hasUnpublishedChanges: false,
    updatedAt: now,
    updatedBy: 'Super Admin',
    publishedAt: now,
    publishedBy: 'Super Admin',
  };
}

export function getOrderedVisibleSections(
  config: IceCreamPageLayoutConfig
): IceCreamSectionContentConfig[] {
  return config.sectionOrder
    .map((key) => config.sections[key])
    .filter((sec): sec is IceCreamSectionContentConfig => Boolean(sec && sec.enabled));
}

export function isVendingCartProduct(product: {
  name?: string;
  subcategory?: string;
  plantType?: string;
  plantSection?: string;
}): boolean {
  if (product.plantType !== 'vending' && product.plantSection !== 'vending') return false;
  const hay = `${product.name || ''} ${product.subcategory || ''}`.toLowerCase();
  return (
    hay.includes('cart') ||
    hay.includes('kart') ||
    hay.includes('trolley') ||
    hay.includes('push') ||
    hay.includes('tricycle')
  );
}

export function isMobileFreezerProduct(product: {
  name?: string;
  subcategory?: string;
  plantType?: string;
  plantSection?: string;
}): boolean {
  if (product.plantType !== 'vending' && product.plantSection !== 'vending') return false;
  return !isVendingCartProduct(product);
}

export function formatVideoFileSize(bytes?: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatVideoDuration(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '—';
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return mins > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : `${rem}s`;
}
