import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  MediaAssetDraftPayload,
  MediaAssetRecord,
  MediaAssetStatus,
  MediaAssetType,
  MediaAuditSummary,
  MediaCategoryKey,
  MediaDeviceTarget,
  MediaFitMode,
  MediaPageBucket,
  MediaSizeGuideItem,
  MediaUsageRef,
  MediaVersionEntry,
  MediaVideoConfig,
} from '../types/index.ts';
import {
  DEFAULT_MEDIA_SIZE_GUIDE,
  MEDIA_PAGE_BUCKETS,
  checkMediaDeletionSafety,
  computeAspectRatioLabel,
  inferAssetTypeFromUrl,
  inferFileTypeFromUrl,
  inferMediaCategoryFromContext,
  parseImageBinaryDimensions,
  validateMediaAgainstGuide,
} from '../utils/mediaLibrary.ts';

const ROOT_DIR = process.cwd();
export const MEDIA_LIBRARY_UPLOADS_DIR = path.resolve(ROOT_DIR, 'data', 'uploads', 'media');

const PAGE_BUCKET_LABEL_MAP: Record<MediaPageBucket, string> = {
  home: 'Home Page',
  about: 'About Us',
  products: 'Products',
  'ice-cream-machine': 'Ice Cream Machine',
  'industrial-machinery': 'Industrial Machinery',
  '3d-showroom': '3D Showroom',
  contact: 'Contact Us',
  testimonials: 'Testimonials',
  'header-footer': 'Header & Footer',
  gallery: 'Gallery',
  other: 'Website Media',
};

export function sanitizeMediaUrl(url: string | undefined): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^(javascript|vbscript|file):/i.test(raw)) return '';
  if (raw.startsWith('/') || /^https?:\/\//i.test(raw)) return raw;
  if (/^data:(image\/(png|jpeg|jpg|webp|gif|svg\+xml|x-icon)|video\/(mp4|webm));base64,/i.test(raw)) {
    return raw;
  }
  return '';
}

function resolveDiskPathForUrl(url: string): string | null {
  const clean = String(url || '').split('?')[0].split('#')[0].trim();
  if (!clean || /^https?:\/\//i.test(clean) || clean.startsWith('data:')) return null;

  const mappings: Array<{ prefix: string; baseDir: string }> = [
    { prefix: '/api/uploads/media/', baseDir: path.resolve(ROOT_DIR, 'data', 'uploads', 'media') },
    { prefix: '/api/uploads/cinematic-videos/', baseDir: path.resolve(ROOT_DIR, 'data', 'uploads', 'cinematic-videos') },
    { prefix: '/api/uploads/website/', baseDir: path.resolve(ROOT_DIR, 'data', 'uploads', 'website') },
    { prefix: '/api/uploads/products/', baseDir: path.resolve(ROOT_DIR, 'data', 'uploads', 'products') },
    { prefix: '/api/uploads/staff/', baseDir: path.resolve(ROOT_DIR, 'data', 'uploads', 'staff') },
    { prefix: '/src/assets/images/', baseDir: path.resolve(ROOT_DIR, 'src', 'assets', 'images') },
    { prefix: '/assets/', baseDir: path.resolve(ROOT_DIR, 'public', 'assets') },
    { prefix: '/images/', baseDir: path.resolve(ROOT_DIR, 'public', 'images') },
  ];

  if (clean === '/favicon.ico') {
    const favPath = path.resolve(ROOT_DIR, 'public', 'favicon.ico');
    return fs.existsSync(favPath) ? favPath : null;
  }

  for (const map of mappings) {
    if (clean.startsWith(map.prefix)) {
      const rel = clean.slice(map.prefix.length);
      if (!rel || rel.includes('..') || rel.includes('\0')) return null;
      const resolved = path.resolve(map.baseDir, rel);
      if (resolved.startsWith(map.baseDir + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
      return null;
    }
  }
  return null;
}

export interface LocalMediaProbeResult {
  actualWidth: number | null;
  actualHeight: number | null;
  fileSizeBytes: number | null;
  fileType: string;
  dimensionSource: 'binary_header' | 'pending_measurement';
}

export function probeMediaMetadata(url: string, mimeType?: string): LocalMediaProbeResult {
  const fallbackType = inferFileTypeFromUrl(url, mimeType);
  if (!url) {
    return {
      actualWidth: null,
      actualHeight: null,
      fileSizeBytes: null,
      fileType: fallbackType,
      dimensionSource: 'pending_measurement',
    };
  }

  // Handle data URI locally with exact buffer byte size & binary header parsing
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    if (commaIdx > 0) {
      try {
        const buf = Buffer.from(url.slice(commaIdx + 1), 'base64');
        const parsed = parseImageBinaryDimensions(buf, fallbackType);
        return {
          actualWidth: parsed ? parsed.width : null,
          actualHeight: parsed ? parsed.height : null,
          fileSizeBytes: buf.length,
          fileType: parsed ? parsed.format : fallbackType,
          dimensionSource: parsed ? 'binary_header' : 'pending_measurement',
        };
      } catch {
        // fall through
      }
    }
  }

  const diskPath = resolveDiskPathForUrl(url);
  if (diskPath) {
    try {
      const stat = fs.statSync(diskPath);
      const ext = path.extname(diskPath).toLowerCase();
      // Read up to 512KB for accurate JPEG/PNG/WEBP/GIF/ICO/SVG header parsing
      const readLen = Math.min(stat.size, 512 * 1024);
      const fd = fs.openSync(diskPath, 'r');
      const buf = Buffer.alloc(readLen);
      try {
        fs.readSync(fd, buf, 0, readLen, 0);
      } finally {
        fs.closeSync(fd);
      }
      const parsed = parseImageBinaryDimensions(buf, ext);
      return {
        actualWidth: parsed ? parsed.width : null,
        actualHeight: parsed ? parsed.height : null,
        fileSizeBytes: stat.size,
        fileType: parsed ? parsed.format : fallbackType,
        dimensionSource: parsed ? 'binary_header' : 'pending_measurement',
      };
    } catch {
      // fall through
    }
  }

  return {
    actualWidth: null,
    actualHeight: null,
    fileSizeBytes: null,
    fileType: fallbackType,
    dimensionSource: 'pending_measurement',
  };
}

function stableMediaIdForUrl(url: string): string {
  const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
  return `med-${hash}`;
}

function friendlyNameFromUrl(url: string, fallbackLabel: string): string {
  if (fallbackLabel && fallbackLabel.trim()) return fallbackLabel.trim();
  const clean = url.split('?')[0].split('#')[0];
  const base = path.basename(clean);
  if (base && base.length > 2 && base.length < 80) {
    return base.replace(/[-_]+/g, ' ').replace(/\.[a-zA-Z0-9]+$/, '').trim();
  }
  return 'Website Media Asset';
}

function mapWebsitePageKeyToBucket(pageKey: string): MediaPageBucket {
  if (
    pageKey === 'home' ||
    pageKey === 'about' ||
    pageKey === 'products' ||
    pageKey === 'ice-cream-machine' ||
    pageKey === 'industrial-machinery' ||
    pageKey === '3d-showroom' ||
    pageKey === 'contact'
  ) {
    return pageKey;
  }
  return 'other';
}

interface ScannedOccurrence {
  url: string;
  suggestedName: string;
  suggestedCategory: MediaCategoryKey;
  assetType: MediaAssetType;
  usage: MediaUsageRef;
  measuredMeta?: {
    width?: number | null;
    height?: number | null;
    durationSec?: number | null;
    fileSizeBytes?: number | null;
    fileType?: string;
    posterUrl?: string;
  };
}

function listFilesSafe(dirPath: string, urlPrefix: string): Array<{ url: string; fileName: string }> {
  if (!fs.existsSync(dirPath)) return [];
  const results: Array<{ url: string; fileName: string }> = [];
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.mp4', '.webm'].includes(ext)) {
        results.push({ url: `${urlPrefix}${entry.name}`, fileName: entry.name });
      }
    }
  } catch {
    // ignore read errors
  }
  return results;
}

/**
 * Performs a comprehensive, non-destructive audit of ALL images and videos used across
 * KitchKraft Industries' database, pages, components, products, testimonials, and local assets.
 */
export function runWebsiteMediaAudit(
  dbData: any,
  existingAssets: MediaAssetRecord[] = []
): { assets: MediaAssetRecord[]; lastAuditAt: string } {
  const now = new Date().toISOString();
  const occurrences: ScannedOccurrence[] = [];

  const pushRef = (
    rawUrl: string | undefined,
    opts: {
      suggestedName: string;
      entityType: MediaUsageRef['entityType'];
      entityId: string;
      entityName: string;
      pageBucket: MediaPageBucket;
      fieldPath: string;
      deviceTarget?: MediaDeviceTarget;
      categoryOverride?: MediaCategoryKey;
      assetTypeOverride?: MediaAssetType;
      measuredMeta?: ScannedOccurrence['measuredMeta'];
    }
  ) => {
    const url = sanitizeMediaUrl(rawUrl);
    if (!url) return;
    const assetType = opts.assetTypeOverride || inferAssetTypeFromUrl(url);
    const category =
      opts.categoryOverride || inferMediaCategoryFromContext(opts.pageBucket, opts.fieldPath, assetType);
    const usageId = `${opts.entityType}:${opts.entityId}:${opts.fieldPath}`;
    occurrences.push({
      url,
      suggestedName: opts.suggestedName,
      suggestedCategory: category,
      assetType,
      measuredMeta: opts.measuredMeta,
      usage: {
        id: usageId,
        entityType: opts.entityType,
        entityId: opts.entityId,
        entityName: opts.entityName,
        pageBucket: opts.pageBucket,
        pageLabel: PAGE_BUCKET_LABEL_MAP[opts.pageBucket] || 'Website Media',
        fieldPath: opts.fieldPath,
        deviceTarget: opts.deviceTarget || 'all',
      },
    });
  };

  // 1. Header & Footer Global Brand Media + Favicon
  if (dbData.settings?.logoUrl) {
    pushRef(dbData.settings.logoUrl, {
      suggestedName: 'KitchKraft Official Header & Footer Logo',
      entityType: 'settings',
      entityId: 'company-settings',
      entityName: 'Header, Footer & Official Brand Identity',
      pageBucket: 'header-footer',
      fieldPath: 'settings.logoUrl',
      categoryOverride: 'website_logo',
    });
  }
  if (dbData.websiteGlobalSettings?.logoUrl) {
    pushRef(dbData.websiteGlobalSettings.logoUrl, {
      suggestedName: 'KitchKraft Global Header Logo',
      entityType: 'settings',
      entityId: 'website-global-settings',
      entityName: 'Website Global Header & Footer',
      pageBucket: 'header-footer',
      fieldPath: 'websiteGlobalSettings.logoUrl',
      categoryOverride: 'website_logo',
    });
  }
  if (dbData.settings?.qrCodeUrl) {
    pushRef(dbData.settings.qrCodeUrl, {
      suggestedName: 'Company Payment UPI QR Code',
      entityType: 'settings',
      entityId: 'company-settings',
      entityName: 'Company Payment Settings',
      pageBucket: 'header-footer',
      fieldPath: 'settings.qrCodeUrl',
      categoryOverride: 'product_thumbnail',
    });
  }
  if (fs.existsSync(path.resolve(ROOT_DIR, 'public', 'favicon.ico'))) {
    pushRef('/favicon.ico', {
      suggestedName: 'Website Browser Favicon',
      entityType: 'static_asset',
      entityId: 'favicon',
      entityName: 'Browser Tab & Head Metadata',
      pageBucket: 'header-footer',
      fieldPath: 'public/favicon.ico',
      categoryOverride: 'website_favicon',
    });
  }

  // 2. Website CMS (Home Hero, Custom Fab, Banners, Custom Sections)
  const cmsPub = dbData.websiteCms?.published;
  if (cmsPub) {
    pushRef(cmsPub.heroImageUrl, {
      suggestedName: 'Home Page Main Hero Banner',
      entityType: 'website_cms',
      entityId: 'home-cms',
      entityName: 'Home Page Hero Banner',
      pageBucket: 'home',
      fieldPath: 'websiteCms.heroImageUrl',
      deviceTarget: 'desktop',
      categoryOverride: 'main_hero_banner',
    });
    pushRef(cmsPub.customFabImageUrl, {
      suggestedName: 'Home Page Custom Fabrication Showcase',
      entityType: 'website_cms',
      entityId: 'home-cms',
      entityName: 'Home Page Fabrication Section',
      pageBucket: 'home',
      fieldPath: 'websiteCms.customFabImageUrl',
      categoryOverride: 'homepage_promo_poster',
    });
    for (const b of cmsPub.banners || []) {
      pushRef(b.imageUrl, {
        suggestedName: b.title || 'Homepage Promotional Banner',
        entityType: 'website_cms',
        entityId: b.id || 'banner',
        entityName: `Home Banner: ${b.title || 'Promo'}`,
        pageBucket: 'home',
        fieldPath: `websiteCms.banners.${b.id}.imageUrl`,
        categoryOverride: 'wide_promo_banner',
      });
    }
    for (const s of cmsPub.customSections || []) {
      pushRef(s.imageUrl, {
        suggestedName: s.title || 'Homepage Custom Section Image',
        entityType: 'website_cms',
        entityId: s.id || 'section',
        entityName: `Home Section: ${s.title || 'Custom'}`,
        pageBucket: 'home',
        fieldPath: `websiteCms.customSections.${s.id}.imageUrl`,
        categoryOverride: 'homepage_promo_poster',
      });
    }
  }

  // 3. All 7 Website Pages (Hero Image, Hero Video, Gallery Images, Sections & Section Items)
  const pagesObj = dbData.websitePages || {};
  for (const pageKey of Object.keys(pagesObj)) {
    const rec = pagesObj[pageKey];
    const pub = rec?.published;
    if (!pub) continue;
    const bucket = mapWebsitePageKeyToBucket(pageKey);
    const pageTitle = pub.pageTitle || PAGE_BUCKET_LABEL_MAP[bucket] || pageKey;

    pushRef(pub.heroImageUrl, {
      suggestedName: `${pageTitle} Hero Image`,
      entityType: 'website_page',
      entityId: pageKey,
      entityName: pageTitle,
      pageBucket: bucket,
      fieldPath: `websitePages.${pageKey}.heroImageUrl`,
      deviceTarget: 'desktop',
      categoryOverride: bucket === 'home' ? 'main_hero_banner' : bucket === 'about' ? 'about_us_image' : 'wide_promo_banner',
    });
    pushRef(pub.heroVideoUrl, {
      suggestedName: `${pageTitle} Hero Video`,
      entityType: 'website_page',
      entityId: pageKey,
      entityName: pageTitle,
      pageBucket: bucket,
      fieldPath: `websitePages.${pageKey}.heroVideoUrl`,
      deviceTarget: 'desktop',
      categoryOverride: 'video_hero_banner',
      assetTypeOverride: 'video',
    });

    for (const gal of pub.galleryImages || []) {
      pushRef(gal.imageUrl, {
        suggestedName: gal.caption || `${pageTitle} Gallery Photo`,
        entityType: 'website_page',
        entityId: `${pageKey}:${gal.id}`,
        entityName: `${pageTitle} Gallery`,
        pageBucket: bucket,
        fieldPath: `websitePages.${pageKey}.galleryImages.${gal.id}.imageUrl`,
        categoryOverride: 'gallery_image',
      });
    }

    for (const sec of pub.sections || []) {
      pushRef(sec.imageUrl, {
        suggestedName: sec.title || `${pageTitle} Section Image`,
        entityType: 'website_page',
        entityId: `${pageKey}:${sec.id}`,
        entityName: `${pageTitle} — ${sec.title || 'Section'}`,
        pageBucket: bucket,
        fieldPath: `websitePages.${pageKey}.sections.${sec.id}.imageUrl`,
      });
      pushRef(sec.videoUrl, {
        suggestedName: sec.title ? `${sec.title} Video` : `${pageTitle} Section Video`,
        entityType: 'website_page',
        entityId: `${pageKey}:${sec.id}`,
        entityName: `${pageTitle} — ${sec.title || 'Section'}`,
        pageBucket: bucket,
        fieldPath: `websitePages.${pageKey}.sections.${sec.id}.videoUrl`,
        categoryOverride: 'promotional_video',
        assetTypeOverride: 'video',
      });
      for (const item of sec.items || []) {
        pushRef(item.imageUrl, {
          suggestedName: item.title || `${sec.title} Card Image`,
          entityType: 'website_page',
          entityId: `${pageKey}:${sec.id}:${item.id}`,
          entityName: `${pageTitle} — ${item.title || sec.title}`,
          pageBucket: bucket,
          fieldPath: `websitePages.${pageKey}.sections.${sec.id}.items.${item.id}.imageUrl`,
        });
      }
    }
  }

  // 4. About Us structured module
  const about = dbData.aboutUs;
  if (about) {
    pushRef(about.hero?.imageUrl, {
      suggestedName: 'About Us Main Factory Hero',
      entityType: 'about_us',
      entityId: 'about-hero',
      entityName: 'About Us — Hero Banner',
      pageBucket: 'about',
      fieldPath: 'aboutUs.hero.imageUrl',
      categoryOverride: 'about_us_image',
    });
    pushRef(about.vision?.imageUrl, {
      suggestedName: 'About Us — Our Vision Image',
      entityType: 'about_us',
      entityId: 'about-vision',
      entityName: 'About Us — Vision Section',
      pageBucket: 'about',
      fieldPath: 'aboutUs.vision.imageUrl',
      categoryOverride: 'about_us_image',
    });
    pushRef(about.mission?.imageUrl, {
      suggestedName: 'About Us — Our Mission Image',
      entityType: 'about_us',
      entityId: 'about-mission',
      entityName: 'About Us — Mission Section',
      pageBucket: 'about',
      fieldPath: 'aboutUs.mission.imageUrl',
      categoryOverride: 'about_us_image',
    });
    for (const cert of about.certificates?.items || []) {
      pushRef(cert.imageUrl, {
        suggestedName: `Certificate: ${cert.title}`,
        entityType: 'about_us',
        entityId: cert.id,
        entityName: `About Us Certificate — ${cert.title}`,
        pageBucket: 'about',
        fieldPath: `aboutUs.certificates.${cert.id}.imageUrl`,
        categoryOverride: 'gallery_image',
      });
    }
    for (const rev of about.reviews?.items || []) {
      pushRef(rev.avatarUrl, {
        suggestedName: `Client Review Photo: ${rev.customerName}`,
        entityType: 'about_us',
        entityId: rev.id,
        entityName: `About Us Review — ${rev.customerName}`,
        pageBucket: 'testimonials',
        fieldPath: `aboutUs.reviews.${rev.id}.avatarUrl`,
        categoryOverride: 'client_profile_photo',
      });
    }
  }

  // 5. Product Categories
  for (const cat of dbData.categories || []) {
    const bucket: MediaPageBucket =
      cat.id === 'ice-cream-machine'
        ? 'ice-cream-machine'
        : cat.id === 'industrial-machinery'
        ? 'industrial-machinery'
        : 'products';
    pushRef(cat.bannerImage, {
      suggestedName: `Category: ${cat.name}`,
      entityType: 'category',
      entityId: cat.id,
      entityName: `Category — ${cat.name}`,
      pageBucket: bucket,
      fieldPath: `categories.${cat.id}.bannerImage`,
      categoryOverride: 'product_category_image',
    });
  }

  // 6. Products (Main image, additional images, thumbnail, gallery, demo video, demo poster)
  for (const prod of dbData.products || []) {
    if (prod.archived) continue;
    const bucket: MediaPageBucket =
      prod.categoryId === 'ice-cream-machine'
        ? 'ice-cream-machine'
        : prod.categoryId === 'industrial-machinery'
        ? 'industrial-machinery'
        : 'products';
    const baseCategory: MediaCategoryKey =
      bucket === 'industrial-machinery' ? 'industrial_machinery_image' : 'product_main_image';

    const imgs: string[] = Array.isArray(prod.images) ? prod.images : [];
    imgs.forEach((imgUrl, idx) => {
      pushRef(imgUrl, {
        suggestedName: idx === 0 ? `${prod.name} (Main Image)` : `${prod.name} (Photo ${idx + 1})`,
        entityType: 'product',
        entityId: prod.id,
        entityName: `${prod.name} (${prod.sku})`,
        pageBucket: bucket,
        fieldPath: `products.${prod.id}.images[${idx}]`,
        categoryOverride: baseCategory,
      });
    });

    if (prod.thumbnailUrl) {
      pushRef(prod.thumbnailUrl, {
        suggestedName: `${prod.name} (Thumbnail)`,
        entityType: 'product',
        entityId: prod.id,
        entityName: `${prod.name} (${prod.sku})`,
        pageBucket: bucket,
        fieldPath: `products.${prod.id}.thumbnailUrl`,
        categoryOverride: 'product_thumbnail',
      });
    }
    if (Array.isArray(prod.galleryImages)) {
      prod.galleryImages.forEach((gUrl: string, idx: number) => {
        pushRef(gUrl, {
          suggestedName: `${prod.name} (Gallery ${idx + 1})`,
          entityType: 'product',
          entityId: prod.id,
          entityName: `${prod.name} (${prod.sku})`,
          pageBucket: bucket,
          fieldPath: `products.${prod.id}.galleryImages[${idx}]`,
          categoryOverride: 'gallery_image',
        });
      });
    }
    if (prod.demoVideoUrl) {
      pushRef(prod.demoVideoUrl, {
        suggestedName: `${prod.name} (Demo Video)`,
        entityType: 'product',
        entityId: prod.id,
        entityName: `${prod.name} (${prod.sku})`,
        pageBucket: bucket,
        fieldPath: `products.${prod.id}.demoVideoUrl`,
        categoryOverride: 'product_demo_video',
        assetTypeOverride: 'video',
      });
    }
    if (prod.demoVideoPosterUrl) {
      pushRef(prod.demoVideoPosterUrl, {
        suggestedName: `${prod.name} (Video Poster)`,
        entityType: 'product',
        entityId: prod.id,
        entityName: `${prod.name} (${prod.sku})`,
        pageBucket: bucket,
        fieldPath: `products.${prod.id}.demoVideoPosterUrl`,
        categoryOverride: 'product_thumbnail',
      });
    }
  }

  // 7. Ice Cream Process Flow stages
  for (const stage of dbData.iceCreamProcessFlow || []) {
    pushRef(stage.imageUrl, {
      suggestedName: `Ice Cream Stage ${stage.stageNumber}: ${stage.name}`,
      entityType: 'ice_cream_process',
      entityId: stage.id,
      entityName: `Ice Cream Process — ${stage.name}`,
      pageBucket: 'ice-cream-machine',
      fieldPath: `iceCreamProcessFlow.${stage.id}.imageUrl`,
      categoryOverride: 'product_category_image',
    });
  }

  // 8. Verified Client Testimonials (Client Profile Photo & Company Logo)
  for (const t of dbData.testimonials || []) {
    if (t.status === 'Archived') continue;
    pushRef(t.clientPhotoUrl, {
      suggestedName: `Client Photo: ${t.clientName}`,
      entityType: 'testimonial',
      entityId: t.id,
      entityName: `Testimonial — ${t.clientName} (${t.companyName})`,
      pageBucket: 'testimonials',
      fieldPath: `testimonials.${t.id}.clientPhotoUrl`,
      categoryOverride: 'client_profile_photo',
    });
    pushRef(t.companyLogoUrl, {
      suggestedName: `Client Logo: ${t.companyName}`,
      entityType: 'testimonial',
      entityId: t.id,
      entityName: `Testimonial — ${t.companyName}`,
      pageBucket: 'testimonials',
      fieldPath: `testimonials.${t.id}.companyLogoUrl`,
      categoryOverride: 'client_company_logo',
    });
  }

  // 9. 3D Setup Planner Saved Previews
  for (const d of dbData.plannerDesigns || []) {
    pushRef(d.preview3dImage, {
      suggestedName: `3D Planner Preview: ${d.name}`,
      entityType: 'planner',
      entityId: d.id,
      entityName: `3D Planner — ${d.name}`,
      pageBucket: '3d-showroom',
      fieldPath: `plannerDesigns.${d.id}.preview3dImage`,
      categoryOverride: 'gallery_image',
    });
  }

  // 9B. Dynamic Cinematic Background Videos & Posters (Page-Wise Admin Control)
  for (const cPage of dbData.cinematicVideoPages || []) {
    const bucket = mapWebsitePageKeyToBucket(cPage.pageKey);
    const pageTitle = cPage.pageLabel || PAGE_BUCKET_LABEL_MAP[bucket] || cPage.pageKey;
    for (const vid of cPage.videos || []) {
      if (vid.desktopVideo?.url) {
        pushRef(vid.desktopVideo.url, {
          suggestedName: `${pageTitle} — ${vid.title || 'Cinematic Background Video'}`,
          entityType: 'website_page',
          entityId: `cinematic:${cPage.pageKey}:${vid.id}`,
          entityName: `${pageTitle} Cinematic Hero Background (Desktop)`,
          pageBucket: bucket,
          fieldPath: `cinematicVideoPages.${cPage.pageKey}.videos.${vid.id}.desktopVideo`,
          deviceTarget: 'desktop',
          categoryOverride: 'video_hero_banner',
          assetTypeOverride: 'video',
          measuredMeta: {
            width: vid.desktopVideo.width,
            height: vid.desktopVideo.height,
            durationSec: vid.desktopVideo.durationSec,
            fileSizeBytes: vid.desktopVideo.fileSizeBytes,
            fileType: vid.desktopVideo.format,
            posterUrl: vid.posterUrl,
          },
        });
      }
      if (vid.mobileVideo?.url) {
        pushRef(vid.mobileVideo.url, {
          suggestedName: `${pageTitle} — ${vid.title || 'Cinematic Video'} (Mobile)`,
          entityType: 'website_page',
          entityId: `cinematic:${cPage.pageKey}:${vid.id}:mobile`,
          entityName: `${pageTitle} Cinematic Hero Background (Mobile)`,
          pageBucket: bucket,
          fieldPath: `cinematicVideoPages.${cPage.pageKey}.videos.${vid.id}.mobileVideo`,
          deviceTarget: 'mobile',
          categoryOverride: 'video_hero_banner',
          assetTypeOverride: 'video',
          measuredMeta: {
            width: vid.mobileVideo.width,
            height: vid.mobileVideo.height,
            durationSec: vid.mobileVideo.durationSec,
            fileSizeBytes: vid.mobileVideo.fileSizeBytes,
            fileType: vid.mobileVideo.format,
            posterUrl: vid.posterUrl,
          },
        });
      }
      if (vid.posterUrl) {
        pushRef(vid.posterUrl, {
          suggestedName: `${pageTitle} — Cinematic Video Poster`,
          entityType: 'website_page',
          entityId: `cinematic:${cPage.pageKey}:${vid.id}:poster`,
          entityName: `${pageTitle} Cinematic Video Poster`,
          pageBucket: bucket,
          fieldPath: `cinematicVideoPages.${cPage.pageKey}.videos.${vid.id}.posterUrl`,
          deviceTarget: 'all',
          categoryOverride: 'main_hero_banner',
          assetTypeOverride: 'image',
        });
      }
    }
  }

  // 10. Local Static Asset Directories (ensure every real file in public/ & src/assets/images/ is audited)
  const localScanDirs: Array<{ dir: string; prefix: string; bucket: MediaPageBucket }> = [
    { dir: path.resolve(ROOT_DIR, 'public', 'images', 'icecream'), prefix: '/images/icecream/', bucket: 'ice-cream-machine' },
    { dir: path.resolve(ROOT_DIR, 'public', 'assets', 'aistudio'), prefix: '/assets/aistudio/', bucket: 'header-footer' },
    { dir: path.resolve(ROOT_DIR, 'src', 'assets', 'images'), prefix: '/src/assets/images/', bucket: 'industrial-machinery' },
    { dir: path.resolve(ROOT_DIR, 'data', 'uploads', 'cinematic-videos'), prefix: '/api/uploads/cinematic-videos/', bucket: 'home' },
  ];

  const seenUrlsInRefs = new Set(occurrences.map((o) => o.url));
  for (const scan of localScanDirs) {
    for (const file of listFilesSafe(scan.dir, scan.prefix)) {
      if (!seenUrlsInRefs.has(file.url)) {
        pushRef(file.url, {
          suggestedName: friendlyNameFromUrl(file.url, ''),
          entityType: 'static_asset',
          entityId: file.fileName,
          entityName: `Local Asset (${scan.prefix})`,
          pageBucket: scan.bucket,
          fieldPath: `static:${file.url}`,
        });
      }
    }
  }

  // Group occurrences by URL
  const groupedByUrl = new Map<string, ScannedOccurrence[]>();
  for (const occ of occurrences) {
    const arr = groupedByUrl.get(occ.url) || [];
    // Deduplicate identical usage IDs
    if (!arr.some((x) => x.usage.id === occ.usage.id)) {
      arr.push(occ);
    }
    groupedByUrl.set(occ.url, arr);
  }

  // Index existing records by URL and ID so Super Admin customizations, versions & drafts are preserved
  const existingByUrl = new Map<string, MediaAssetRecord>();
  const existingById = new Map<string, MediaAssetRecord>();
  for (const rec of existingAssets) {
    existingByUrl.set(rec.url, rec);
    existingById.set(rec.id, rec);
  }

  const mergedAssets: MediaAssetRecord[] = [];
  const handledIds = new Set<string>();

  for (const [url, occs] of groupedByUrl.entries()) {
    const primary = occs[0];
    const usages = occs.map((o) => o.usage);
    const existing = existingByUrl.get(url) || existingById.get(stableMediaIdForUrl(url));
    const probed = probeMediaMetadata(url, existing?.mimeType);

    const measured = occs.find((o) => o.measuredMeta)?.measuredMeta;
    const actualWidth = probed.actualWidth ?? measured?.width ?? existing?.actualWidth ?? null;
    const actualHeight = probed.actualHeight ?? measured?.height ?? existing?.actualHeight ?? null;
    const fileSizeBytes = probed.fileSizeBytes ?? measured?.fileSizeBytes ?? existing?.fileSizeBytes ?? null;
    const durationSeconds = measured?.durationSec ?? existing?.videoConfig?.durationSeconds ?? null;
    const dimensionSource: MediaAssetRecord['dimensionSource'] =
      probed.dimensionSource === 'binary_header' || (measured?.width && measured?.height)
        ? 'binary_header'
        : existing?.dimensionSource === 'browser_measured' && actualWidth && actualHeight
        ? 'browser_measured'
        : 'pending_measurement';

    const uniquePages = Array.from(new Set(usages.map((u) => u.pageLabel)));
    const locationSummary =
      usages.length === 1
        ? `${usages[0].pageLabel} · ${usages[0].entityName}`
        : `${uniquePages.slice(0, 2).join(', ')} (${usages.length} placements)`;

    if (existing) {
      handledIds.add(existing.id);
      mergedAssets.push({
        ...existing,
        actualWidth,
        actualHeight,
        aspectRatio: computeAspectRatioLabel(actualWidth, actualHeight),
        fileSizeBytes,
        videoConfig:
          existing.assetType === 'video'
            ? {
                autoplay: existing.videoConfig?.autoplay ?? true,
                muted: existing.videoConfig?.muted ?? true,
                loop: existing.videoConfig?.loop ?? true,
                posterUrl: measured?.posterUrl || existing.videoConfig?.posterUrl,
                mobileVideoUrl: existing.videoConfig?.mobileVideoUrl,
                startTimeSec: existing.videoConfig?.startTimeSec,
                endTimeSec: existing.videoConfig?.endTimeSec,
                displayPosition: existing.videoConfig?.displayPosition ?? 'hero',
                showDesktop: existing.videoConfig?.showDesktop ?? true,
                showMobile: existing.videoConfig?.showMobile ?? true,
                durationSeconds,
              }
            : existing.videoConfig,
        fileType: measured?.fileType || probed.fileType || existing.fileType,
        dimensionSource,
        pageBucket: existing.pageBucket || primary.usage.pageBucket,
        pageLabel: PAGE_BUCKET_LABEL_MAP[existing.pageBucket || primary.usage.pageBucket] || primary.usage.pageLabel,
        locationSummary,
        usages,
      });
    } else {
      const id = stableMediaIdForUrl(url);
      handledIds.add(id);
      mergedAssets.push({
        id,
        name: friendlyNameFromUrl(url, primary.suggestedName),
        assetType: primary.assetType,
        categoryKey: primary.suggestedCategory,
        url,
        originalUrl: url,
        fileType: measured?.fileType || probed.fileType,
        actualWidth,
        actualHeight,
        aspectRatio: computeAspectRatioLabel(actualWidth, actualHeight),
        fileSizeBytes,
        videoConfig:
          primary.assetType === 'video'
            ? {
                autoplay: true,
                muted: true,
                loop: true,
                posterUrl: measured?.posterUrl || undefined,
                displayPosition: 'hero',
                showDesktop: true,
                showMobile: true,
                durationSeconds,
              }
            : undefined,
        dimensionSource,
        fitMode: primary.suggestedCategory === 'product_main_image' ? 'contain' : 'cover',
        objectPosition: '50% 50%',
        altText: friendlyNameFromUrl(url, primary.suggestedName),
        deviceTarget: primary.usage.deviceTarget,
        pageBucket: primary.usage.pageBucket,
        pageLabel: primary.usage.pageLabel,
        locationSummary,
        status: 'Active',
        usages,
        versions: [
          {
            id: `ver-init-${id}`,
            versionNumber: 1,
            url,
            originalUrl: url,
            fileType: probed.fileType,
            actualWidth,
            actualHeight,
            aspectRatio: computeAspectRatioLabel(actualWidth, actualHeight),
            fileSizeBytes,
            fitMode: primary.suggestedCategory === 'product_main_image' ? 'contain' : 'cover',
            objectPosition: '50% 50%',
            changedAt: now,
            changedBy: 'System Media Audit',
            changedByRole: 'system',
            note: 'Initial asset discovered during complete website media audit.',
            pageOrLocation: locationSummary,
          },
        ],
        draft: null,
        hasUnpublishedDraft: false,
        uploadedAt: now,
        uploadedBy: 'Website Audit',
        updatedAt: now,
        updatedBy: 'Website Audit',
      });
    }
  }

  // Keep standalone uploaded / archived / draft library items that aren't currently bound to a page
  for (const rec of existingAssets) {
    if (!handledIds.has(rec.id)) {
      mergedAssets.push({
        ...rec,
        usages: [],
        locationSummary: rec.status === 'Archived' ? 'Archived (No live placements)' : 'Media Library (Unassigned)',
      });
    }
  }

  return { assets: mergedAssets, lastAuditAt: now };
}

export function computeMediaAuditSummary(
  assets: MediaAssetRecord[],
  guide: MediaSizeGuideItem[],
  lastAuditAt: string
): MediaAuditSummary {
  let imagesCount = 0;
  let videosCount = 0;
  let activeCount = 0;
  let draftCount = 0;
  let archivedCount = 0;
  let dimensionMismatchCount = 0;
  let oversizedCount = 0;
  let unmeasuredCount = 0;

  for (const a of assets) {
    if (a.assetType === 'video') videosCount += 1;
    else imagesCount += 1;

    if (a.status === 'Active') activeCount += 1;
    if (a.status === 'Draft' || a.hasUnpublishedDraft) draftCount += 1;
    if (a.status === 'Archived') archivedCount += 1;

    if (a.status !== 'Archived') {
      const check = validateMediaAgainstGuide(
        {
          actualWidth: a.actualWidth,
          actualHeight: a.actualHeight,
          fileSizeBytes: a.fileSizeBytes,
          categoryKey: a.categoryKey,
          isOptimized: a.isOptimized,
        },
        guide
      );
      if (!check.isDimensionMeasured) unmeasuredCount += 1;
      if (check.hasDimensionMismatch && !a.overrideDimensionWarning) dimensionMismatchCount += 1;
      if (check.isFileSizeTooLarge) oversizedCount += 1;
    }
  }

  return {
    totalAssets: assets.length,
    imagesCount,
    videosCount,
    activeCount,
    draftCount,
    archivedCount,
    dimensionMismatchCount,
    oversizedCount,
    unmeasuredCount,
    lastAuditAt,
  };
}

/**
 * Atomically propagates a published media replacement (oldUrl -> newUrl) across every linked
 * page, banner, testimonial, category, product, and settings entry WITHOUT ever touching 3D models.
 */
export function propagateMediaUrlReplacement(
  dbData: any,
  oldUrl: string,
  newUrl: string,
  options?: { fitMode?: MediaFitMode; objectPosition?: string }
): number {
  if (!oldUrl || !newUrl || oldUrl === newUrl) return 0;
  let replacedCount = 0;
  const swap = (val: string | undefined): string | undefined => {
    if (val === oldUrl) {
      replacedCount += 1;
      return newUrl;
    }
    return val;
  };

  if (dbData.settings) {
    dbData.settings.logoUrl = swap(dbData.settings.logoUrl);
    dbData.settings.qrCodeUrl = swap(dbData.settings.qrCodeUrl);
  }
  if (dbData.websiteGlobalSettings) {
    dbData.websiteGlobalSettings.logoUrl = swap(dbData.websiteGlobalSettings.logoUrl) || dbData.websiteGlobalSettings.logoUrl;
  }

  for (const branch of ['published', 'draft'] as const) {
    const cms = dbData.websiteCms?.[branch];
    if (cms) {
      cms.heroImageUrl = swap(cms.heroImageUrl) || cms.heroImageUrl;
      cms.customFabImageUrl = swap(cms.customFabImageUrl) || cms.customFabImageUrl;
      for (const b of cms.banners || []) {
        b.imageUrl = swap(b.imageUrl) || b.imageUrl;
      }
      for (const s of cms.customSections || []) {
        s.imageUrl = swap(s.imageUrl);
      }
    }
  }

  const pagesObj = dbData.websitePages || {};
  for (const pageKey of Object.keys(pagesObj)) {
    const rec = pagesObj[pageKey];
    for (const branch of ['published', 'draft'] as const) {
      const content = rec?.[branch];
      if (!content) continue;
      content.heroImageUrl = swap(content.heroImageUrl);
      content.heroVideoUrl = swap(content.heroVideoUrl);
      for (const g of content.galleryImages || []) {
        g.imageUrl = swap(g.imageUrl) || g.imageUrl;
      }
      for (const sec of content.sections || []) {
        sec.imageUrl = swap(sec.imageUrl);
        sec.videoUrl = swap(sec.videoUrl);
        for (const item of sec.items || []) {
          item.imageUrl = swap(item.imageUrl);
        }
      }
    }
  }

  if (dbData.aboutUs) {
    if (dbData.aboutUs.hero) dbData.aboutUs.hero.imageUrl = swap(dbData.aboutUs.hero.imageUrl) || dbData.aboutUs.hero.imageUrl;
    if (dbData.aboutUs.vision) dbData.aboutUs.vision.imageUrl = swap(dbData.aboutUs.vision.imageUrl) || dbData.aboutUs.vision.imageUrl;
    if (dbData.aboutUs.mission) dbData.aboutUs.mission.imageUrl = swap(dbData.aboutUs.mission.imageUrl) || dbData.aboutUs.mission.imageUrl;
    for (const cert of dbData.aboutUs.certificates?.items || []) {
      cert.imageUrl = swap(cert.imageUrl) || cert.imageUrl;
    }
    for (const rev of dbData.aboutUs.reviews?.items || []) {
      rev.avatarUrl = swap(rev.avatarUrl);
    }
  }

  for (const cat of dbData.categories || []) {
    cat.bannerImage = swap(cat.bannerImage) || cat.bannerImage;
  }

  for (const prod of dbData.products || []) {
    let prodTouched = false;
    if (Array.isArray(prod.images)) {
      prod.images = prod.images.map((u: string) => {
        if (u === oldUrl) {
          replacedCount += 1;
          prodTouched = true;
          return newUrl;
        }
        return u;
      });
    }
    if (prod.thumbnailUrl === oldUrl) {
      prod.thumbnailUrl = newUrl;
      replacedCount += 1;
      prodTouched = true;
    }
    if (Array.isArray(prod.galleryImages)) {
      prod.galleryImages = prod.galleryImages.map((u: string) => {
        if (u === oldUrl) {
          replacedCount += 1;
          prodTouched = true;
          return newUrl;
        }
        return u;
      });
    }
    if (prod.demoVideoUrl === oldUrl) {
      prod.demoVideoUrl = newUrl;
      replacedCount += 1;
      prodTouched = true;
    }
    if (prod.demoVideoPosterUrl === oldUrl) {
      prod.demoVideoPosterUrl = newUrl;
      replacedCount += 1;
      prodTouched = true;
    }
    if (prodTouched && options?.fitMode) {
      prod.mediaFitMode = options.fitMode;
      if (options.objectPosition) prod.mediaFocalPoint = options.objectPosition;
    }
  }

  for (const stage of dbData.iceCreamProcessFlow || []) {
    stage.imageUrl = swap(stage.imageUrl);
  }

  for (const t of dbData.testimonials || []) {
    t.clientPhotoUrl = swap(t.clientPhotoUrl);
    t.companyLogoUrl = swap(t.companyLogoUrl);
  }

  return replacedCount;
}

/**
 * Checks live dependencies across website entities + historical invoices/document templates
 * so referenced media cannot be permanently deleted.
 */
export function evaluateMediaDeletionSafety(dbData: any, asset: MediaAssetRecord) {
  const extraRefs: Array<{ label: string; pageLabel: string; entityType: string }> = [];
  const urlsToCheck = new Set<string>(
    [asset.url, asset.originalUrl, asset.optimizedUrl].filter((x): x is string => Boolean(x))
  );

  for (const tpl of dbData.documentTemplates || []) {
    if (tpl.logoUrlOverride && urlsToCheck.has(tpl.logoUrlOverride)) {
      extraRefs.push({
        label: `Document Template: ${tpl.name}`,
        pageLabel: 'Document Studio',
        entityType: 'invoice',
      });
    }
  }
  for (const sig of dbData.documentSignatures || []) {
    if (sig.imageUrl && urlsToCheck.has(sig.imageUrl)) {
      extraRefs.push({
        label: `Signature / Stamp: ${sig.label}`,
        pageLabel: 'Document Studio',
        entityType: 'invoice',
      });
    }
  }
  for (const inv of dbData.invoices || []) {
    const snapLogo = inv.documentSnapshot?.companyProfile?.logoUrl;
    if (snapLogo && urlsToCheck.has(snapLogo)) {
      extraRefs.push({
        label: `Invoice ${inv.invoiceNumber}`,
        pageLabel: 'GST Invoices',
        entityType: 'invoice',
      });
      break; // one representative invoice reference is enough to block permanent deletion cleanly
    }
  }

  return checkMediaDeletionSafety(asset, extraRefs);
}

export function sanitizeSizeGuideInput(
  incoming: MediaSizeGuideItem[],
  actorName: string
): MediaSizeGuideItem[] {
  const now = new Date().toISOString();
  const byKey = new Map<MediaCategoryKey, MediaSizeGuideItem>();
  for (const def of DEFAULT_MEDIA_SIZE_GUIDE) {
    byKey.set(def.key, { ...def });
  }
  for (const item of incoming || []) {
    const base = byKey.get(item.key);
    if (!base) continue;
    const width = Math.max(16, Math.min(7680, Math.round(Number(item.recommendedWidth) || base.recommendedWidth)));
    const height = Math.max(16, Math.min(7680, Math.round(Number(item.recommendedHeight) || base.recommendedHeight)));
    const maxKB = Math.max(10, Math.min(102400, Math.round(Number(item.maxFileSizeKB) || base.maxFileSizeKB)));
    const aspectRatio =
      String(item.aspectRatio || '').trim() || computeAspectRatioLabel(width, height);
    byKey.set(item.key, {
      ...base,
      label: String(item.label || base.label).trim() || base.label,
      recommendedWidth: width,
      recommendedHeight: height,
      aspectRatio,
      maxFileSizeKB: maxKB,
      notes: item.notes !== undefined ? String(item.notes).trim() : base.notes,
      updatedAt: now,
      updatedBy: actorName,
    });
  }
  return Array.from(byKey.values());
}

/**
 * Strips script tags, event handlers, and dangerous URIs from SVG uploads so SVGs can never execute JS.
 */
export function sanitizeSvgContent(svgText: string): string {
  return svgText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*(['"])\s*(javascript|vbscript|data:text\/html)[^'"]*\2/gi, '');
}

export function createNextVersionEntry(
  asset: MediaAssetRecord,
  actorName: string,
  actorRole: string,
  note: string,
  override?: Partial<MediaVersionEntry>
): MediaVersionEntry {
  const maxVer = (asset.versions || []).reduce((m, v) => Math.max(m, v.versionNumber || 0), 0);
  return {
    id: `ver-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    versionNumber: maxVer + 1,
    url: override?.url ?? asset.url,
    originalUrl: override?.originalUrl ?? asset.originalUrl,
    optimizedUrl: override?.optimizedUrl ?? asset.optimizedUrl,
    thumbnailUrl: override?.thumbnailUrl ?? asset.thumbnailUrl,
    fileType: override?.fileType ?? asset.fileType,
    actualWidth: override?.actualWidth !== undefined ? override.actualWidth : asset.actualWidth,
    actualHeight: override?.actualHeight !== undefined ? override.actualHeight : asset.actualHeight,
    aspectRatio:
      override?.aspectRatio ??
      computeAspectRatioLabel(
        override?.actualWidth !== undefined ? override.actualWidth : asset.actualWidth,
        override?.actualHeight !== undefined ? override.actualHeight : asset.actualHeight
      ),
    fileSizeBytes: override?.fileSizeBytes !== undefined ? override.fileSizeBytes : asset.fileSizeBytes,
    fitMode: override?.fitMode ?? asset.fitMode,
    objectPosition: override?.objectPosition ?? asset.objectPosition,
    changedAt: new Date().toISOString(),
    changedBy: actorName,
    changedByRole: actorRole,
    note,
    pageOrLocation: asset.locationSummary,
  };
}

export function buildPublicMediaOverrides(assets: MediaAssetRecord[]) {
  const byUrl: Record<
    string,
    {
      fitMode: MediaFitMode;
      objectPosition?: string;
      optimizedUrl?: string;
      thumbnailUrl?: string;
      altText?: string;
      videoConfig?: MediaVideoConfig;
    }
  > = {};
  const heroVideos: Array<{
    id: string;
    name: string;
    url: string;
    mobileVideoUrl?: string;
    posterUrl?: string;
    pageBucket: MediaPageBucket;
    videoConfig: MediaVideoConfig;
  }> = [];

  for (const a of assets) {
    if (a.status !== 'Active') continue;
    byUrl[a.url] = {
      fitMode: a.fitMode,
      objectPosition: a.objectPosition,
      optimizedUrl: a.optimizedUrl,
      thumbnailUrl: a.thumbnailUrl,
      altText: a.altText,
      videoConfig: a.videoConfig,
    };
    if (a.assetType === 'video' && a.videoConfig) {
      heroVideos.push({
        id: a.id,
        name: a.name,
        url: a.url,
        mobileVideoUrl: a.videoConfig.mobileVideoUrl,
        posterUrl: a.videoConfig.posterUrl,
        pageBucket: a.pageBucket,
        videoConfig: a.videoConfig,
      });
    }
  }
  return { byUrl, heroVideos, pageBuckets: MEDIA_PAGE_BUCKETS };
}

export type { MediaAssetDraftPayload, MediaAssetStatus };
