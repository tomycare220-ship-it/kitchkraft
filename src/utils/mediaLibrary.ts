import {
  MediaAssetRecord,
  MediaAssetType,
  MediaCategoryKey,
  MediaFitMode,
  MediaPageBucket,
  MediaSizeGuideItem,
  MediaValidationFeedback,
} from '../types';

export const DEFAULT_MEDIA_SIZE_GUIDE: MediaSizeGuideItem[] = [
  {
    key: 'main_hero_banner',
    label: 'Main Hero Banner (Desktop)',
    assetType: 'image',
    recommendedWidth: 1920,
    recommendedHeight: 700,
    aspectRatio: '2.74:1',
    maxFileSizeKB: 500,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Full-width homepage desktop hero slider / main visual banner.',
  },
  {
    key: 'hero_banner_mobile',
    label: 'Hero Banner Mobile',
    assetType: 'image',
    recommendedWidth: 750,
    recommendedHeight: 1000,
    aspectRatio: '3:4',
    maxFileSizeKB: 350,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Vertical mobile viewport hero banner.',
  },
  {
    key: 'homepage_promo_poster',
    label: 'Homepage Promotional Poster',
    assetType: 'image',
    recommendedWidth: 1200,
    recommendedHeight: 1200,
    aspectRatio: '1:1',
    maxFileSizeKB: 400,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Square promotional poster card on the homepage.',
  },
  {
    key: 'wide_promo_banner',
    label: 'Wide Promotional Banner',
    assetType: 'image',
    recommendedWidth: 1600,
    recommendedHeight: 600,
    aspectRatio: '8:3',
    maxFileSizeKB: 450,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Wide horizontal promotional strip or announcement banner.',
  },
  {
    key: 'product_main_image',
    label: 'Product Main Image',
    assetType: 'image',
    recommendedWidth: 1200,
    recommendedHeight: 1200,
    aspectRatio: '1:1',
    maxFileSizeKB: 350,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Primary product photo displayed in catalog, detail view, and 3D showroom preview cards.',
  },
  {
    key: 'product_thumbnail',
    label: 'Product Thumbnail',
    assetType: 'image',
    recommendedWidth: 600,
    recommendedHeight: 600,
    aspectRatio: '1:1',
    maxFileSizeKB: 150,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Compact square product card and cart thumbnail.',
  },
  {
    key: 'product_category_image',
    label: 'Product Category Image',
    assetType: 'image',
    recommendedWidth: 1000,
    recommendedHeight: 1000,
    aspectRatio: '1:1',
    maxFileSizeKB: 300,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Category showcase tile across homepage and catalog.',
  },
  {
    key: 'industrial_machinery_image',
    label: 'Industrial Machinery Image',
    assetType: 'image',
    recommendedWidth: 1200,
    recommendedHeight: 1200,
    aspectRatio: '1:1',
    maxFileSizeKB: 400,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Heavy commercial & industrial machinery showcase photography.',
  },
  {
    key: 'about_us_image',
    label: 'About Us Image',
    assetType: 'image',
    recommendedWidth: 1200,
    recommendedHeight: 800,
    aspectRatio: '3:2',
    maxFileSizeKB: 400,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Factory, leadership, vision/mission, and company profile photography.',
  },
  {
    key: 'client_profile_photo',
    label: 'Client Profile Photo',
    assetType: 'image',
    recommendedWidth: 500,
    recommendedHeight: 500,
    aspectRatio: '1:1',
    maxFileSizeKB: 150,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Square avatar portrait for verified client testimonials.',
  },
  {
    key: 'client_company_logo',
    label: 'Client Company Logo',
    assetType: 'image',
    recommendedWidth: 600,
    recommendedHeight: 400,
    aspectRatio: '3:2',
    maxFileSizeKB: 120,
    allowedFormats: ['PNG', 'WEBP', 'SVG'],
    notes: 'Client organization logo displayed alongside testimonials.',
  },
  {
    key: 'gallery_image',
    label: 'Gallery Image',
    assetType: 'image',
    recommendedWidth: 1200,
    recommendedHeight: 900,
    aspectRatio: '4:3',
    maxFileSizeKB: 400,
    allowedFormats: ['WEBP', 'JPG', 'PNG'],
    notes: 'Factory, project installation, and team gallery photography.',
  },
  {
    key: 'website_logo',
    label: 'Website Logo',
    assetType: 'image',
    recommendedWidth: 500,
    recommendedHeight: 200,
    aspectRatio: '5:2',
    maxFileSizeKB: 120,
    allowedFormats: ['PNG', 'WEBP', 'SVG'],
    notes: 'Header, footer, and invoice company brand logo (transparent PNG recommended).',
  },
  {
    key: 'website_favicon',
    label: 'Website Favicon',
    assetType: 'image',
    recommendedWidth: 64,
    recommendedHeight: 64,
    aspectRatio: '1:1',
    maxFileSizeKB: 50,
    allowedFormats: ['ICO', 'PNG', 'SVG'],
    notes: 'Browser tab icon.',
  },
  {
    key: 'video_hero_banner',
    label: 'Video Hero Banner',
    assetType: 'video',
    recommendedWidth: 1920,
    recommendedHeight: 1080,
    aspectRatio: '16:9',
    maxFileSizeKB: 25600,
    allowedFormats: ['MP4', 'WEBM'],
    notes: 'Desktop hero background / showcase video (muted autoplay with poster fallback).',
  },
  {
    key: 'promotional_video',
    label: 'Promotional Video',
    assetType: 'video',
    recommendedWidth: 1920,
    recommendedHeight: 1080,
    aspectRatio: '16:9',
    maxFileSizeKB: 25600,
    allowedFormats: ['MP4', 'WEBM'],
    notes: 'Landscape promotional or factory tour video.',
  },
  {
    key: 'mobile_promotional_video',
    label: 'Mobile Promotional Video',
    assetType: 'video',
    recommendedWidth: 1080,
    recommendedHeight: 1920,
    aspectRatio: '9:16',
    maxFileSizeKB: 20480,
    allowedFormats: ['MP4', 'WEBM'],
    notes: 'Vertical mobile-first promotional video.',
  },
  {
    key: 'product_demo_video',
    label: 'Product Demonstration Video',
    assetType: 'video',
    recommendedWidth: 1920,
    recommendedHeight: 1080,
    aspectRatio: '16:9',
    maxFileSizeKB: 25600,
    allowedFormats: ['MP4', 'WEBM'],
    notes: 'Machine operation & walkthrough video displayed on product details.',
  },
];

export const MEDIA_PAGE_BUCKETS: Array<{
  key: MediaPageBucket;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'home',
    label: 'Home Page Media',
    shortLabel: 'Home Page',
    description: 'Hero banners, promotional posters, sliders, and homepage visual blocks.',
  },
  {
    key: 'about',
    label: 'About Us Media',
    shortLabel: 'About Us',
    description: 'Company hero photo, certificates, vision/mission visuals, and factory gallery.',
  },
  {
    key: 'products',
    label: 'Products Media',
    shortLabel: 'Products',
    description: 'Product catalog main images, thumbnails, category banners, and demo videos.',
  },
  {
    key: 'ice-cream-machine',
    label: 'Ice Cream Machine Media',
    shortLabel: 'Ice Cream',
    description: 'Ice cream plant equipment photography and process flow stage visuals.',
  },
  {
    key: 'industrial-machinery',
    label: 'Industrial Machinery Media',
    shortLabel: 'Industrial',
    description: 'Heavy commercial and industrial machinery showcase photos and videos.',
  },
  {
    key: '3d-showroom',
    label: '3D Showroom Media',
    shortLabel: '3D Showroom',
    description: '3D showroom previews, planner layout snapshots, and showroom banners.',
  },
  {
    key: 'contact',
    label: 'Contact Us Media',
    shortLabel: 'Contact Us',
    description: 'Contact page hero imagery, office visuals, and location banners.',
  },
  {
    key: 'testimonials',
    label: 'Testimonials Media',
    shortLabel: 'Testimonials',
    description: 'Verified client profile photos and client company logos.',
  },
  {
    key: 'header-footer',
    label: 'Header & Footer Media',
    shortLabel: 'Header & Footer',
    description: 'Official header/footer brand logo, favicon, and global brand media.',
  },
];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

const KNOWN_RATIOS: Array<{ value: number; label: string }> = [
  { value: 1, label: '1:1' },
  { value: 4 / 3, label: '4:3' },
  { value: 3 / 4, label: '3:4' },
  { value: 3 / 2, label: '3:2' },
  { value: 2 / 3, label: '2:3' },
  { value: 16 / 9, label: '16:9' },
  { value: 9 / 16, label: '9:16' },
  { value: 16 / 10, label: '16:10' },
  { value: 5 / 2, label: '5:2' },
  { value: 8 / 3, label: '8:3' },
  { value: 21 / 9, label: '21:9' },
  { value: 1920 / 700, label: '2.74:1' },
];

export function computeAspectRatioLabel(
  width: number | null | undefined,
  height: number | null | undefined
): string {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'Unknown';
  }
  const ratio = width / height;
  for (const known of KNOWN_RATIOS) {
    if (Math.abs(ratio - known.value) / known.value <= 0.015) {
      return known.label;
    }
  }
  const divisor = gcd(width, height);
  const rw = Math.round(width / divisor);
  const rh = Math.round(height / divisor);
  if (rw <= 24 && rh <= 24) {
    return `${rw}:${rh}`;
  }
  return `${Number(ratio.toFixed(2))}:1`;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Not Measured';
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatRecommendedFileSize(maxFileSizeKB: number): string {
  if (maxFileSizeKB >= 1024) {
    const mb = maxFileSizeKB / 1024;
    return `≤ ${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
  }
  return `≤ ${maxFileSizeKB} KB`;
}

export function getMediaSizeGuideByKey(
  key: MediaCategoryKey,
  guideList: MediaSizeGuideItem[] = DEFAULT_MEDIA_SIZE_GUIDE
): MediaSizeGuideItem {
  return (
    guideList.find((g) => g.key === key) ||
    DEFAULT_MEDIA_SIZE_GUIDE.find((g) => g.key === key) ||
    DEFAULT_MEDIA_SIZE_GUIDE[4]
  );
}

export function validateMediaAgainstGuide(
  input: {
    actualWidth: number | null | undefined;
    actualHeight: number | null | undefined;
    fileSizeBytes: number | null | undefined;
    categoryKey: MediaCategoryKey;
    isOptimized?: boolean;
  },
  guideList: MediaSizeGuideItem[] = DEFAULT_MEDIA_SIZE_GUIDE
): MediaValidationFeedback {
  const guide = getMediaSizeGuideByKey(input.categoryKey, guideList);
  const recommendedSizeLabel = `${guide.recommendedWidth} × ${guide.recommendedHeight} px (${guide.aspectRatio})`;
  const recommendedFileSizeLabel = formatRecommendedFileSize(guide.maxFileSizeKB);
  const actualFileSizeLabel = formatFileSize(input.fileSizeBytes);

  const hasDims =
    typeof input.actualWidth === 'number' &&
    typeof input.actualHeight === 'number' &&
    input.actualWidth > 0 &&
    input.actualHeight > 0;

  const actualRatio = hasDims ? computeAspectRatioLabel(input.actualWidth, input.actualHeight) : 'Unknown';
  const actualSizeLabel = hasDims
    ? `${input.actualWidth} × ${input.actualHeight} px (${actualRatio})`
    : 'Not Measured Yet';

  let hasDimensionMismatch = false;
  const messages: string[] = [];

  if (hasDims) {
    const recRatio = guide.recommendedWidth / guide.recommendedHeight;
    const actRatio = (input.actualWidth as number) / (input.actualHeight as number);
    const ratioDrift = Math.abs(actRatio - recRatio) / recRatio;
    const tooSmallWidth = (input.actualWidth as number) < guide.recommendedWidth * 0.65;
    const tooSmallHeight = (input.actualHeight as number) < guide.recommendedHeight * 0.65;
    if (ratioDrift > 0.14) {
      hasDimensionMismatch = true;
      messages.push(
        `Dimension Mismatch: Actual aspect ratio (${actualRatio}) differs from recommended ${guide.aspectRatio} (${guide.recommendedWidth} × ${guide.recommendedHeight} px). Crop or adjust fit mode before publishing.`
      );
    } else if (tooSmallWidth || tooSmallHeight) {
      hasDimensionMismatch = true;
      messages.push(
        `Dimension Mismatch: Actual size (${input.actualWidth} × ${input.actualHeight} px) is smaller than recommended ${guide.recommendedWidth} × ${guide.recommendedHeight} px and may appear soft on desktop screens.`
      );
    }
  } else {
    messages.push('Actual dimensions not yet measured from source file.');
  }

  const maxBytes = guide.maxFileSizeKB * 1024;
  const isFileSizeTooLarge =
    typeof input.fileSizeBytes === 'number' && input.fileSizeBytes > maxBytes;
  if (isFileSizeTooLarge) {
    messages.push(
      `File Size Too Large: ${actualFileSizeLabel} exceeds recommended ${recommendedFileSizeLabel}. Optimize to WebP/JPEG to improve page speed.`
    );
  }

  const statusTags: MediaValidationFeedback['statusTags'] = [];
  if (hasDimensionMismatch) statusTags.push('Dimension Mismatch');
  if (isFileSizeTooLarge) statusTags.push('File Size Too Large');
  if (input.isOptimized) {
    statusTags.push('Image Successfully Optimized');
    messages.push('Image Successfully Optimized for web performance while preserving original backup.');
  }
  if (hasDims && !hasDimensionMismatch && !isFileSizeTooLarge) {
    statusTags.push('Optimal Fit');
  }

  return {
    recommendedSizeLabel,
    actualSizeLabel,
    recommendedFileSizeLabel,
    actualFileSizeLabel,
    isDimensionMeasured: hasDims,
    hasDimensionMismatch,
    isFileSizeTooLarge,
    isOptimized: Boolean(input.isOptimized),
    statusTags,
    messages,
  };
}

export function inferFileTypeFromUrl(url: string, mimeType?: string): string {
  if (mimeType) {
    const sub = mimeType.split('/')[1]?.split('+')[0]?.toUpperCase();
    if (sub === 'JPEG') return 'JPG';
    if (sub === 'X-ICON' || sub === 'VND.MICROSOFT.ICON') return 'ICO';
    if (sub) return sub;
  }
  const clean = String(url || '').split('?')[0].split('#')[0];
  const dot = clean.lastIndexOf('.');
  if (dot !== -1 && dot < clean.length - 1) {
    const ext = clean.slice(dot + 1).toUpperCase();
    if (ext === 'JPEG') return 'JPG';
    if (ext.length <= 5) return ext;
  }
  if (clean.startsWith('data:image/')) {
    const m = clean.match(/^data:image\/([a-zA-Z0-9+.-]+);/);
    if (m) return m[1].toUpperCase().replace('JPEG', 'JPG');
  }
  if (clean.startsWith('data:video/')) {
    const m = clean.match(/^data:video\/([a-zA-Z0-9+.-]+);/);
    if (m) return m[1].toUpperCase();
  }
  return 'IMG';
}

export function inferAssetTypeFromUrl(url: string, mimeType?: string): MediaAssetType {
  if (mimeType && mimeType.toLowerCase().startsWith('video/')) return 'video';
  const ext = inferFileTypeFromUrl(url, mimeType).toLowerCase();
  if (ext === 'mp4' || ext === 'webm' || ext === 'mov' || ext === 'ogg') return 'video';
  return 'image';
}

export function inferMediaCategoryFromContext(
  pageBucket: MediaPageBucket,
  fieldPath: string,
  assetType: MediaAssetType = 'image'
): MediaCategoryKey {
  const f = fieldPath.toLowerCase();
  if (assetType === 'video') {
    if (f.includes('mobile')) return 'mobile_promotional_video';
    if (f.includes('hero')) return 'video_hero_banner';
    if (pageBucket === 'products' || f.includes('demo') || f.includes('product')) {
      return 'product_demo_video';
    }
    return 'promotional_video';
  }
  if (f.includes('favicon')) return 'website_favicon';
  if (f.includes('companylogo')) return 'client_company_logo';
  if (f.includes('clientphoto') || f.includes('avatar')) return 'client_profile_photo';
  if (f.includes('logo')) return 'website_logo';
  if (f.includes('thumbnail')) return 'product_thumbnail';
  if (f.includes('category') || f.includes('bannerimage')) return 'product_category_image';
  if (pageBucket === 'home') {
    if (f.includes('mobile')) return 'hero_banner_mobile';
    if (f.includes('hero')) return 'main_hero_banner';
    if (f.includes('banner')) return 'wide_promo_banner';
    return 'homepage_promo_poster';
  }
  if (pageBucket === 'about') {
    if (f.includes('gallery')) return 'gallery_image';
    return 'about_us_image';
  }
  if (pageBucket === 'industrial-machinery') return 'industrial_machinery_image';
  if (pageBucket === 'testimonials') return 'client_profile_photo';
  if (pageBucket === 'header-footer') return 'website_logo';
  if (pageBucket === 'gallery') return 'gallery_image';
  return 'product_main_image';
}

export function resolveMediaFitObjectClass(fitMode?: MediaFitMode): string {
  switch (fitMode) {
    case 'contain':
      return 'object-contain';
    case 'fill':
      return 'object-fill';
    case 'original':
      return 'object-none';
    case 'custom':
    case 'cover':
    default:
      return 'object-cover';
  }
}

export interface BinaryImageMetadata {
  width: number;
  height: number;
  format: string;
}

/**
 * Pure binary header parser for real pixel dimensions (PNG, JPEG, GIF, WebP, ICO, SVG).
 * Returns null if the buffer cannot be parsed reliably — NEVER fabricates or guesses dimensions.
 */
export function parseImageBinaryDimensions(
  bytes: Uint8Array,
  hintExt = ''
): BinaryImageMetadata | null {
  if (!bytes || bytes.length < 10) return null;

  // 1. PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width at offset 16 (u32 BE), height at 20 (u32 BE)
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const width = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    const height = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
    if (width > 0 && height > 0) return { width, height, format: 'PNG' };
  }

  // 2. GIF: "GIF87a" or "GIF89a", width at 6 (u16 LE), height at 8 (u16 LE)
  if (
    bytes.length >= 10 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46
  ) {
    const width = bytes[6] | (bytes[7] << 8);
    const height = bytes[8] | (bytes[9] << 8);
    if (width > 0 && height > 0) return { width, height, format: 'GIF' };
  }

  // 3. WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      if (width > 0 && height > 0) return { width, height, format: 'WEBP' };
    }
    if (chunk === 'VP8 ' && bytes.length >= 30) {
      const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
      const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
      if (width > 0 && height > 0) return { width, height, format: 'WEBP' };
    }
    if (chunk === 'VP8L' && bytes.length >= 25) {
      const b0 = bytes[21];
      const b1 = bytes[22];
      const b2 = bytes[23];
      const b3 = bytes[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      if (width > 0 && height > 0) return { width, height, format: 'WEBP' };
    }
  }

  // 4. JPEG: FF D8 ... scan SOF markers
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
      if (offset >= bytes.length) break;
      const marker = bytes[offset];
      offset += 1;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 1 >= bytes.length) break;
      const segLength = (bytes[offset] << 8) | bytes[offset + 1];
      if (segLength < 2) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < bytes.length) {
        const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
        const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
        if (width > 0 && height > 0) return { width, height, format: 'JPG' };
      }
      offset += segLength;
    }
  }

  // 5. ICO: 00 00 01 00
  if (
    bytes.length >= 22 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x01 &&
    bytes[3] === 0x00
  ) {
    const count = bytes[4] | (bytes[5] << 8);
    if (count > 0) {
      let bestW = 0;
      let bestH = 0;
      for (let i = 0; i < Math.min(count, 16); i += 1) {
        const base = 6 + i * 16;
        if (base + 2 >= bytes.length) break;
        const w = bytes[base] === 0 ? 256 : bytes[base];
        const h = bytes[base + 1] === 0 ? 256 : bytes[base + 1];
        if (w * h > bestW * bestH) {
          bestW = w;
          bestH = h;
        }
      }
      if (bestW > 0 && bestH > 0) return { width: bestW, height: bestH, format: 'ICO' };
    }
  }

  // 6. SVG text header
  if (hintExt.toLowerCase().includes('svg') || bytes[0] === 0x3c) {
    const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 2048));
    if (head.includes('<svg')) {
      const vb = head.match(/viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
      if (vb) {
        const w = Math.round(Number(vb[1]));
        const h = Math.round(Number(vb[2]));
        if (w > 0 && h > 0) return { width: w, height: h, format: 'SVG' };
      }
      const wm = head.match(/\bwidth=["']\s*([\d.]+)(?:px)?\s*["']/i);
      const hm = head.match(/\bheight=["']\s*([\d.]+)(?:px)?\s*["']/i);
      if (wm && hm) {
        const w = Math.round(Number(wm[1]));
        const h = Math.round(Number(hm[1]));
        if (w > 0 && h > 0) return { width: w, height: h, format: 'SVG' };
      }
    }
  }

  return null;
}

export interface MediaDeletionSafetyResult {
  canHardDelete: boolean;
  dependencyCount: number;
  dependencies: Array<{ label: string; pageLabel: string; entityType: string }>;
  warningMessage: string | null;
}

export function checkMediaDeletionSafety(
  asset: Pick<MediaAssetRecord, 'name' | 'usages'>,
  extraRefs: Array<{ label: string; pageLabel: string; entityType: string }> = []
): MediaDeletionSafetyResult {
  const deps = [
    ...(asset.usages || []).map((u) => ({
      label: `${u.entityName} (${u.fieldPath})`,
      pageLabel: u.pageLabel,
      entityType: u.entityType,
    })),
    ...extraRefs,
  ];
  if (deps.length === 0) {
    return {
      canHardDelete: true,
      dependencyCount: 0,
      dependencies: [],
      warningMessage: null,
    };
  }
  return {
    canHardDelete: false,
    dependencyCount: deps.length,
    dependencies: deps,
    warningMessage: `Cannot permanently delete "${asset.name}" because it is actively referenced in ${deps.length} location(s). Replace the image/video or archive it safely instead.`,
  };
}
