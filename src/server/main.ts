import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from './db';
import { calculateTax } from '../utils/tax';
import { hasEmployeePermission } from '../utils/erpRbac';
import { getCheckoutDetailsError } from '../utils/checkoutValidation';
import {
  getRequiredPermissionsForRecordAction,
  RecordEntityType,
} from '../utils/recordManagement';
import { CustomerAccountStatus, EmployeePermission, EmployeeRole, InquiryEmailPayloadSnapshot, Product, WebsitePageKey } from '../types';
import { isProductPubliclyVisible, stripRestrictedProductFields } from '../utils/productCatalog';
import { WEBSITE_PAGE_META, isValidWebsitePageKey } from '../utils/websitePages';
import {
  evaluateCouponDiscount,
  getEffectiveProductUnitPrice,
  getMaxOrderableQuantity,
  isProductPurchasableForCart,
} from '../utils/cartLogic';
import { requireFirebaseAuth, FirebaseAuthRequest } from '../middleware/auth.ts';
// NOTE: the optional PostgreSQL blueprint store (../db/users.ts + pg + drizzle-orm) is
// loaded lazily inside the /api/sql/* handlers instead of at boot, so the public
// storefront and AI assistant do not pay the startup cost of an unused DB driver.
type UsersModule = typeof import('../db/users.ts');
let usersModulePromise: Promise<UsersModule> | null = null;
function loadUsersModule(): Promise<UsersModule> {
  if (!usersModulePromise) usersModulePromise = import('../db/users.ts');
  return usersModulePromise;
}
import { orderRealtimeHub } from './orderRealtime.ts';
import { registerComplaintRoutes } from './complaintRoutes.ts';
import { isValidOrderStatus } from '../utils/orderStatus.ts';
import { isCustomerOrderOwner } from '../utils/customerOrderDeletion.ts';
import { isValidUTR } from '../utils/payment-rules.ts';
import { CINEMATIC_VIDEOS_DIR } from './cinematicVideoService.ts';
import { isValidCinematicPageKey } from '../utils/cinematicVideos.ts';
import {
  TRUSTED_BRAND_LOGO_ALLOWED_EXTS,
  TRUSTED_BRAND_LOGO_MAX_BYTES,
  validateBrandLogoFile,
} from '../utils/brandsAndReviews.ts';
import { PROFILE_PHOTOS_DIR } from './userProfileService.ts';
import { canSessionAccessAdminProfiles } from '../utils/profileManagement.ts';
import {
  getEmailConnectionStatus,
  getSmtpDiagnostics,
  isInquiryEmailTransportConfigured,
  isRetryableSmtpErrorCode,
  resolveSmtpConfig,
  sanitizeSmtpErrorText,
  sendCustomerPasswordResetEmail,
  sendInquiryCustomerConfirmationEmail,
  sendInquiryNotificationEmail,
  sendTestInquiryNotificationEmail,
} from './emailService.ts';
import {
  DEFAULT_INQUIRY_RECIPIENT_EMAIL,
  validateRecipientEmail,
} from '../utils/inquiryEmail.ts';
import {
  buildInquiryDedupeKey,
  checkHoneypot,
  isDuplicateRecentLead,
  validateInquirySubmission,
} from '../utils/inquiryValidation.ts';
import {
  AssistantChatTurn,
  GeminiError,
  generateKitchKraftAssistantReply,
  getGeminiHealthStatus,
  getModelAttemptOrder,
  normalizeGeminiError,
  resolveGeminiModelChain,
} from './geminiClient.ts';
import {
  AiAssistantResponsePayload,
  AiEnquiryDraft,
  buildAiProductCard,
  buildAiSystemInstruction,
  buildCatalogFallbackReply,
  buildComparisonTable,
  detectEnquiryDraft,
  detectLanguage,
  formatCandidateForPrompt,
  searchCatalog,
} from '../utils/aiShoppingEngine.ts';
import {
  ICE_CREAM_SECTION_KEYS,
  parseAndValidateVideoEmbedUrl,
} from '../utils/iceCreamPageConfig.ts';

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env' });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');

const app = express();
app.disable('x-powered-by');
// Render (and most managed hosts) terminate TLS at a reverse proxy and forward the real
// client address in X-Forwarded-For. Trust the first proxy hop so `req.ip` (used by the
// auth rate limiter and login audit logs) reflects the real visitor instead of the proxy IP.
app.set('trust proxy', 1);

// Global HTTP security headers (iframe-safe for AI Studio preview while hardening browsers against MIME sniffing & referrer leakage)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Camera & microphone are allowed for same-origin only — required by the AI Shopping
  // Assistant's camera capture (equipment photo) and voice input / AI voice features.
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  if (
    req.path.startsWith('/api/auth') ||
    req.path.startsWith('/api/staff-auth') ||
    req.path.startsWith('/api/profile') ||
    req.path.startsWith('/api/admin') ||
    req.path.startsWith('/api/payments')
  ) {
    res.setHeader('Cache-Control', 'no-store, private');
  }
  next();
});

// Lightweight in-memory sliding-window rate limiter for auth & public submission endpoints
function createRateLimiter(maxRequests: number, windowMs: number, message: string) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const key = String(req.ip || req.socket.remoteAddress || 'unknown');
    const prev = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (prev.length >= maxRequests) {
      res.status(429).json({ error: message });
      return;
    }
    prev.push(now);
    buckets.set(key, prev);
    if (buckets.size > 5000) {
      for (const [k, list] of buckets.entries()) {
        const active = list.filter((ts) => now - ts < windowMs);
        if (active.length === 0) buckets.delete(k);
        else buckets.set(k, active);
      }
    }
    next();
  };
}

const authLoginRateLimiter = createRateLimiter(
  30,
  15 * 60 * 1000,
  'Too many authentication attempts. Please wait a few minutes and try again.'
);
const passwordResetRateLimiter = createRateLimiter(
  10,
  15 * 60 * 1000,
  'Too many password reset requests. Please wait 15 minutes before trying again.'
);
const publicFormRateLimiter = createRateLimiter(
  40,
  15 * 60 * 1000,
  'Too many requests from this IP. Please try again shortly.'
);

function isSafePaymentScreenshotUrl(url: unknown): boolean {
  if (url === undefined || url === null || url === '') return true;
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/uploads/') || trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseArg(argName: string): string | undefined {
  const idx = process.argv.indexOf(argName);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

const cliPort = parseArg('--port');
const cliHost = parseArg('--host');
const PORT = Number(cliPort || process.env.PORT || 3000) || 3000;
const HOST = cliHost || process.env.HOST || '0.0.0.0';

// Body parser with 40MB limit and rawBody preservation for Razorpay webhook HMAC verification
app.use(
  express.json({
    limit: '40mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '40mb' }));

// Graceful fallback for legacy seeded hero image reference so zero 404 console errors occur
app.get('/src/assets/images/hero_commercial_kitchen_range.jpg', (_req, res, next) => {
  const exactPath = path.resolve(rootDir, 'src/assets/images/hero_commercial_kitchen_range.jpg');
  if (fs.existsSync(exactPath)) {
    next();
    return;
  }
  const fallbackPath = path.resolve(rootDir, 'src/assets/images/cinematic_home_kitchen_1796634178975.jpg');
  if (fs.existsSync(fallbackPath)) {
    res.sendFile(fallbackPath);
    return;
  }
  next();
});

// Serve generated product studio images reliably in both dev and production builds
app.use('/src/assets/images', express.static(path.resolve(rootDir, 'src/assets/images')));
app.use('/assets/images', express.static(path.resolve(rootDir, 'src/assets/images')));

const PRODUCT_UPLOADS_DIR = path.resolve(rootDir, 'data', 'uploads', 'products');
fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });

const WEBSITE_UPLOADS_DIR = path.resolve(rootDir, 'data', 'uploads', 'website');
fs.mkdirSync(WEBSITE_UPLOADS_DIR, { recursive: true });

const STAFF_UPLOADS_DIR = path.resolve(rootDir, 'data', 'uploads', 'staff');
fs.mkdirSync(STAFF_UPLOADS_DIR, { recursive: true });

const MEDIA_LIB_UPLOADS_DIR = path.resolve(rootDir, 'data', 'uploads', 'media');
fs.mkdirSync(MEDIA_LIB_UPLOADS_DIR, { recursive: true });

const PAYMENT_QR_UPLOADS_DIR = path.resolve(rootDir, 'data', 'uploads', 'payment-qr');
fs.mkdirSync(PAYMENT_QR_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(PROFILE_PHOTOS_DIR, { recursive: true });

const CHEF_WELCOME_UPLOADS_DIR = path.resolve(rootDir, 'data', 'uploads', 'chef-welcome');
fs.mkdirSync(CHEF_WELCOME_UPLOADS_DIR, { recursive: true });

// Serve uploaded 3D Chef Welcome assets (GLB/GLTF models, MP3/WAV/OGG/WEBM voice audio, textures/images)
app.get('/api/uploads/chef-welcome/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(CHEF_WELCOME_UPLOADS_DIR, filename);
  if (!resolved.startsWith(CHEF_WELCOME_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Welcome experience asset not found.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.webm': 'audio/webm',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };
  const contentType = mimeMap[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported asset extension.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

// Serve uploaded user profile photos with strict filename sanitization & nosniff header
app.get('/api/uploads/profile-photos/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(PROFILE_PHOTOS_DIR, filename);
  if (!resolved.startsWith(PROFILE_PHOTOS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Profile photo not found.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
      ? 'image/webp'
      : 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(resolved);
});

const WEBSITE_MEDIA_ALLOWLIST: Record<
  'image' | 'video',
  { exts: string[]; maxBytes: number; contentTypes: Record<string, string> }
> = {
  image: {
    exts: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
    maxBytes: 8 * 1024 * 1024,
    contentTypes: {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    },
  },
  video: {
    exts: ['.mp4', '.webm'],
    maxBytes: 25 * 1024 * 1024,
    contentTypes: {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
    },
  },
};

const SERVED_WEBSITE_MEDIA_CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const MEDIA_ALLOWLIST: Record<
  'image' | 'document' | 'model3d',
  { exts: string[]; maxBytes: number; contentTypes: Record<string, string> }
> = {
  image: {
    exts: ['.png', '.jpg', '.jpeg', '.webp'],
    maxBytes: 5 * 1024 * 1024,
    contentTypes: {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
    },
  },
  document: {
    exts: ['.pdf', '.png', '.jpg', '.jpeg'],
    maxBytes: 10 * 1024 * 1024,
    contentTypes: {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
    },
  },
  model3d: {
    exts: ['.glb', '.gltf'],
    maxBytes: 25 * 1024 * 1024,
    contentTypes: {
      '.glb': 'model/gltf-binary',
      '.gltf': 'model/gltf+json',
    },
  },
};

const SERVED_MEDIA_CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

// Confined product media upload (Images, Spec PDFs, GLB/GLTF 3D Models)
app.post(
  '/api/uploads/product-media',
  requireAnyPermission(['products.create', 'products.edit', 'products.manage', 'showroom3d.manage', 'media.manage']),
  async (req, res) => {
    try {
      const { fileName, dataBase64, kind = 'image' } = req.body || {};
      if (kind !== 'image' && kind !== 'document' && kind !== 'model3d' && kind !== 'video') {
        res.status(400).json({ error: 'Invalid upload kind. Use image, video, document, or model3d.' });
        return;
      }
      const session = (req as any).authSession;
      if (kind === 'model3d' && !hasEmployeePermission(session, 'showroom3d.manage')) {
        res.status(403).json({ error: 'Access denied. Permission "showroom3d.manage" is required to upload 3D models.' });
        return;
      }

      const rules =
        kind === 'video'
          ? WEBSITE_MEDIA_ALLOWLIST.video
          : MEDIA_ALLOWLIST[kind as 'image' | 'document' | 'model3d'];
      const rawName = path.basename(String(fileName || ''));
      const ext = path.extname(rawName).toLowerCase();
      if (!ext || !rules.exts.includes(ext)) {
        res.status(400).json({
          error:
            kind === 'model3d'
              ? 'Invalid 3D model format. Only .glb and .gltf files are accepted (flat images cannot be uploaded as 3D models).'
              : `Unsupported file format "${ext || 'unknown'}". Allowed: ${rules.exts.join(', ')}.`,
        });
        return;
      }

      const rawBase64 = String(dataBase64 || '').trim();
      const base64Body = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
      if (!base64Body) {
        res.status(400).json({ error: 'File payload is empty.' });
        return;
      }

      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Uploaded file is empty or unreadable.' });
        return;
      }
      if (buffer.length > rules.maxBytes) {
        const maxMb = Math.round(rules.maxBytes / (1024 * 1024));
        res.status(400).json({ error: `File size exceeds maximum limit of ${maxMb} MB.` });
        return;
      }

      // Magic-byte sanity check for GLB binary files
      if (ext === '.glb') {
        const magic = buffer.subarray(0, 4).toString('ascii');
        if (magic !== 'glTF') {
          res.status(400).json({ error: 'Invalid .glb binary header. Please upload a valid glTF Binary (.glb) 3D model.' });
          return;
        }
      }

      const safeStoredName = `${kind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const resolvedPath = path.resolve(PRODUCT_UPLOADS_DIR, safeStoredName);
      if (!resolvedPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination path.' });
        return;
      }

      fs.writeFileSync(resolvedPath, buffer);
      res.status(201).json({
        success: true,
        url: `/api/uploads/products/${safeStoredName}`,
        fileName: rawName,
        storedName: safeStoredName,
        sizeBytes: buffer.length,
        mimeType: rules.contentTypes[ext] || 'application/octet-stream',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload product media.' });
    }
  }
);

app.get('/api/uploads/products/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const resolvedPath = path.resolve(PRODUCT_UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType = SERVED_MEDIA_CONTENT_TYPES[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported asset type.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(resolvedPath);
});

// Confined Website Media Uploads (Images & Videos for Page Editors & Global Settings)
const ALL_WEBSITE_CMS_PERMS: EmployeePermission[] = [
  'cms.manage',
  'cms.home',
  'cms.about',
  'cms.products_page',
  'cms.ice_cream_page',
  'cms.industrial_page',
  'cms.showroom_page',
  'cms.contact_page',
  'cms.global_settings',
  'settings.manage',
  'testimonials.manage',
  'media.manage',
];

app.post(
  '/api/uploads/website-media',
  requireAnyPermission(ALL_WEBSITE_CMS_PERMS),
  async (req, res) => {
    try {
      const { fileName, dataBase64, kind = 'image' } = req.body || {};
      if (kind !== 'image' && kind !== 'video') {
        res.status(400).json({ error: 'Invalid upload kind. Use image or video.' });
        return;
      }
      const rules = WEBSITE_MEDIA_ALLOWLIST[kind as 'image' | 'video'];
      const rawName = path.basename(String(fileName || ''));
      const ext = path.extname(rawName).toLowerCase();
      if (!ext || !rules.exts.includes(ext)) {
        res.status(400).json({
          error: `Unsupported file type "${ext || 'unknown'}". Allowed: ${rules.exts.join(', ')}.`,
        });
        return;
      }
      const cleaned = String(dataBase64 || '').includes(',')
        ? String(dataBase64).split(',')[1]
        : String(dataBase64 || '');
      const buffer = Buffer.from(cleaned, 'base64');
      if (!buffer.length) {
        res.status(400).json({ error: 'File payload is empty.' });
        return;
      }
      if (buffer.length > rules.maxBytes) {
        res.status(400).json({
          error: `File exceeds maximum allowed size of ${Math.round(rules.maxBytes / (1024 * 1024))} MB.`,
        });
        return;
      }

      // Basic magic-byte signature validation
      if (ext === '.png' && !(buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)) {
        res.status(400).json({ error: 'Invalid PNG image file header.' });
        return;
      }
      if ((ext === '.jpg' || ext === '.jpeg') && !(buffer[0] === 0xff && buffer[1] === 0xd8)) {
        res.status(400).json({ error: 'Invalid JPEG image file header.' });
        return;
      }
      if (ext === '.gif' && buffer.slice(0, 3).toString('ascii') !== 'GIF') {
        res.status(400).json({ error: 'Invalid GIF image file header.' });
        return;
      }
      if (ext === '.webp' && buffer.slice(0, 4).toString('ascii') !== 'RIFF') {
        res.status(400).json({ error: 'Invalid WebP image file header.' });
        return;
      }
      if (ext === '.mp4' && buffer.length >= 8 && buffer.slice(4, 8).toString('ascii') !== 'ftyp') {
        res.status(400).json({ error: 'Invalid MP4 video file header.' });
        return;
      }

      const safeStoredName = `web-${kind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const resolvedPath = path.resolve(WEBSITE_UPLOADS_DIR, safeStoredName);
      if (!resolvedPath.startsWith(WEBSITE_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination path.' });
        return;
      }
      fs.writeFileSync(resolvedPath, buffer);
      res.status(201).json({
        success: true,
        url: `/api/uploads/website/${safeStoredName}`,
        fileName: rawName,
        storedName: safeStoredName,
        sizeBytes: buffer.length,
        mimeType: rules.contentTypes[ext] || 'application/octet-stream',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload website media.' });
    }
  }
);

// Trusted Brand logo + Product Review image uploads (raster images + sanitized SVG)
const BRAND_LOGO_ALLOWED = TRUSTED_BRAND_LOGO_ALLOWED_EXTS;
const REVIEW_IMAGE_ALLOWED = ['.png', '.jpg', '.jpeg', '.webp'];

// kind: 'brand-logo' | 'review-image'
function handleUploadDataUrl(kind: 'brand-logo' | 'review-image', fileName: string, dataBase64: string) {
  const rawName = path.basename(String(fileName || '').replace(/\\/g, '/'));
  const ext = path.extname(rawName).toLowerCase();
  const allowed = kind === 'brand-logo' ? BRAND_LOGO_ALLOWED : REVIEW_IMAGE_ALLOWED;
  if (!ext || !allowed.includes(ext)) {
    throw new Error(`Unsupported file type "${ext || 'unknown'}". Allowed: ${allowed.join(', ')}.`);
  }
  const maxBytes = kind === 'brand-logo' ? TRUSTED_BRAND_LOGO_MAX_BYTES : 5 * 1024 * 1024;
  const rawPayload = String(dataBase64 || '');
  let declaredMime = '';
  let cleaned = rawPayload;
  if (rawPayload.startsWith('data:')) {
    const dataUrl = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/i.exec(rawPayload);
    if (!dataUrl) throw new Error('Invalid image data URL.');
    declaredMime = dataUrl[1].toLowerCase();
    cleaned = dataUrl[2];
  }
  const maxEncodedLength = Math.ceil(maxBytes / 3) * 4;
  if (cleaned.length > maxEncodedLength) {
    throw new Error(`File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }
  if (!cleaned || cleaned.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('Invalid base64 image payload.');
  }
  const buffer = Buffer.from(cleaned, 'base64');
  if (!buffer.length) throw new Error('File payload is empty.');
  if (buffer.length > maxBytes || buffer.toString('base64').replace(/=+$/, '') !== cleaned.replace(/=+$/, '')) {
    throw new Error('Invalid or oversized image payload.');
  }

  let outBuffer = buffer;
  let outExt = ext;
  if (kind === 'brand-logo') {
    const expectedMime: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
    };
    if (declaredMime && declaredMime !== expectedMime[ext]) {
      throw new Error('The selected file type does not match its image data.');
    }
    const validated = validateBrandLogoFile(rawName, buffer);
    outExt = validated.extension;
    outBuffer = Buffer.from(validated.data);
  } else {
    if (buffer.length > maxBytes) {
      throw new Error(`File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`);
    }
    if (ext === '.png' && !(buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)) {
      throw new Error('Invalid PNG image file header.');
    }
    if ((ext === '.jpg' || ext === '.jpeg') && !(buffer[0] === 0xff && buffer[1] === 0xd8)) {
      throw new Error('Invalid JPEG image file header.');
    }
    if (ext === '.webp' && buffer.slice(0, 4).toString('ascii') !== 'RIFF') {
      throw new Error('Invalid WebP image file header.');
    }
  }

  const safeStoredName = `kk-${kind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${outExt}`;
  const resolvedPath = path.resolve(WEBSITE_UPLOADS_DIR, safeStoredName);
  if (!resolvedPath.startsWith(WEBSITE_UPLOADS_DIR + path.sep)) throw new Error('Invalid file destination path.');
  fs.mkdirSync(WEBSITE_UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(resolvedPath, outBuffer);
  return {
    success: true,
    url: `/api/uploads/website/${safeStoredName}`,
    fileName: rawName,
    storedName: safeStoredName,
    sizeBytes: outBuffer.length,
    mimeType: SERVED_WEBSITE_MEDIA_CONTENT_TYPES[outExt] || 'application/octet-stream',
  };
}

app.post('/api/uploads/brand-logo', requirePermission('cms.global_settings'), (req, res) => {
  try {
    const result = handleUploadDataUrl('brand-logo', String(req.body?.fileName || ''), String(req.body?.dataBase64 || ''));
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to upload brand logo.' });
  }
});

app.post('/api/uploads/review-image', requireAuthenticatedUser, (req, res) => {
  try {
    const session = (req as any).authSession;
    if (!session || session.role !== 'customer') {
      res.status(403).json({ error: 'Please log in as a customer to upload review images.' });
      return;
    }
    const result = handleUploadDataUrl('review-image', String(req.body?.fileName || ''), String(req.body?.dataBase64 || ''));
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to upload review image.' });
  }
});

app.get('/api/uploads/website/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const resolvedPath = path.resolve(WEBSITE_UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(WEBSITE_UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType = SERVED_WEBSITE_MEDIA_CONTENT_TYPES[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported asset type.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(resolvedPath);
});

// Start persistent database initialization immediately (awaited in startServer)
const dbInitPromise = db.init();

// Legacy 301 Redirects: Removed sections redirect cleanly to home or merged category
app.get(
  ['/products/swm-products', '/products/swm', '/swm-products', '/swm', '/ai-studio', '/kitchen-game', '/kitchen-games'],
  (req, res) => {
    res.redirect(301, '/');
  }
);
app.get(['/custom-fabrication', '/products/custom-fabrication'], (req, res) => {
  res.redirect(301, '/industrial-machinery');
});

// --- API Routes ---

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'KitchKraft Industrial ERP & E-Commerce API',
  });
});

// Website & Company Settings
let publicSettingsCache: { loadedAt: number; body: string } | null = null;
app.get('/api/settings', (req, res) => {
  const now = Date.now();
  if (!publicSettingsCache || now - publicSettingsCache.loadedAt >= PUBLIC_CATALOG_CACHE_MS) {
    publicSettingsCache = { loadedAt: now, body: JSON.stringify(db.getSettings()) };
  }
  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
  res.type('application/json').send(publicSettingsCache.body);
});

const handleUpdateSettings = async (req: express.Request, res: express.Response) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || req.body.adminName || 'Super Admin';
    const updated = await db.updateSettings(req.body, actorName);
    invalidatePublicCatalogCaches();
    res.json({ success: true, settings: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

app.post('/api/settings', requirePermission('settings.manage'), handleUpdateSettings);
app.put('/api/settings', requirePermission('settings.manage'), handleUpdateSettings);

// Floating WhatsApp Live Chat Settings (Public Read, Strictly Super Admin Write/Reset)
app.get('/api/whatsapp-settings', (req, res) => {
  res.json(db.getWhatsAppSettings());
});

const handleUpdateWhatsAppSettings = async (req: express.Request, res: express.Response) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const result = await db.updateWhatsAppSettings(req.body || {}, actorName);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update WhatsApp Live Chat settings.' });
  }
};

app.put('/api/whatsapp-settings', requireAdminAuth, handleUpdateWhatsAppSettings);
app.post('/api/whatsapp-settings', requireAdminAuth, handleUpdateWhatsAppSettings);

app.post('/api/whatsapp-settings/reset', requireAdminAuth, async (req, res) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const result = await db.resetWhatsAppSettings(actorName);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to reset WhatsApp Live Chat settings.' });
  }
});

// Digital Header, Live Clock, Date & Global Theme Settings (Public Read, Strictly Super Admin Write/Reset)
app.get('/api/digital-header-settings', (req, res) => {
  res.json(db.getDigitalHeaderSettings());
});

const handleUpdateDigitalHeaderSettings = async (req: express.Request, res: express.Response) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const result = await db.updateDigitalHeaderSettings(req.body || {}, actorName);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to save Digital Header & Theme settings.' });
  }
};

app.put('/api/digital-header-settings', requireAdminAuth, handleUpdateDigitalHeaderSettings);
app.post('/api/digital-header-settings', requireAdminAuth, handleUpdateDigitalHeaderSettings);

app.post('/api/digital-header-settings/reset', requireAdminAuth, async (req, res) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const result = await db.resetDigitalHeaderSettings(actorName);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to restore default Digital Header settings.' });
  }
});

// Admin Dashboard Green Function Box Design Settings (Read for logged-in/public settings, Strictly Super Admin Write/Reset)
app.get('/api/dashboard-design-settings', (_req, res) => {
  res.json(db.getDashboardDesignSettings());
});

const handleUpdateDashboardDesignSettings = async (req: express.Request, res: express.Response) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const result = await db.updateDashboardDesignSettings(req.body || {}, actorName);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to save Dashboard Design settings.' });
  }
};

app.put('/api/dashboard-design-settings', requireAdminAuth, handleUpdateDashboardDesignSettings);
app.post('/api/dashboard-design-settings', requireAdminAuth, handleUpdateDashboardDesignSettings);

app.post('/api/dashboard-design-settings/reset', requireAdminAuth, async (req, res) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const result = await db.resetDashboardDesignSettings(actorName);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to restore default Dashboard Design settings.' });
  }
});

// Website Content Management System (CMS) - Draft / Preview / Publish
app.get('/api/cms', (req, res) => {
  try {
    res.json(db.getPublishedWebsiteCms());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/cms', requirePermission('cms.manage'), (req, res) => {
  try {
    res.json(db.getAdminWebsiteCms());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/cms/draft', requirePermission('cms.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const state = await db.saveWebsiteCmsDraft(req.body || {}, session?.name || 'Super Admin');
    res.json({ success: true, cms: state });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/cms/publish', requirePermission('cms.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const state = await db.publishWebsiteCms(session?.name || 'Super Admin');
    res.json({ success: true, cms: state });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// PAGE-WISE WEBSITE MANAGEMENT API (ALL 7 PAGES + GLOBAL SETTINGS + HISTORY)
// =========================================================================

// Public endpoint: strictly serves PUBLISHED website pages & global settings (never drafts)
app.get('/api/website/published', (req, res) => {
  try {
    res.json(db.getPublishedWebsiteBundle());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Admin endpoint: returns page-wise draft/published bundle & change history
app.get('/api/admin/website/bundle', requireAnyPermission(ALL_WEBSITE_CMS_PERMS), (req, res) => {
  try {
    res.json(db.getAdminWebsiteBundle());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Save draft for a specific page (enforces page-level permission on backend)
app.put(
  '/api/admin/website/pages/:pageKey/draft',
  requireAnyPermission(ALL_WEBSITE_CMS_PERMS),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidWebsitePageKey(pageKey)) {
        res.status(400).json({ error: `Unknown website page "${pageKey}".` });
        return;
      }
      const session = (req as any).authSession;
      const requiredPerm = WEBSITE_PAGE_META[pageKey].permission;
      if (!hasEmployeePermission(session, requiredPerm)) {
        res.status(403).json({
          error: `Access denied. Permission "${requiredPerm}" is required to edit ${WEBSITE_PAGE_META[pageKey].label}.`,
        });
        return;
      }
      const page = await db.saveWebsitePageDraft(
        pageKey as WebsitePageKey,
        req.body || {},
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, page, history: db.getWebsiteChangeHistory() });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save page draft.' });
    }
  }
);

// Publish a specific page live
app.post(
  '/api/admin/website/pages/:pageKey/publish',
  requireAnyPermission(ALL_WEBSITE_CMS_PERMS),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidWebsitePageKey(pageKey)) {
        res.status(400).json({ error: `Unknown website page "${pageKey}".` });
        return;
      }
      const session = (req as any).authSession;
      const requiredPerm = WEBSITE_PAGE_META[pageKey].permission;
      if (!hasEmployeePermission(session, requiredPerm)) {
        res.status(403).json({
          error: `Access denied. Permission "${requiredPerm}" is required to publish ${WEBSITE_PAGE_META[pageKey].label}.`,
        });
        return;
      }
      // If caller also sent latest draft edits in body, persist them before publishing
      if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0 && req.body.headline) {
        await db.saveWebsitePageDraft(
          pageKey as WebsitePageKey,
          req.body,
          session?.name || 'Super Admin',
          session?.role || 'super_admin'
        );
      }
      const result = await db.publishWebsitePage(
        pageKey as WebsitePageKey,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({
        success: true,
        ...result,
        publishedBundle: db.getPublishedWebsiteBundle(),
        history: db.getWebsiteChangeHistory(),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to publish page.' });
    }
  }
);

// Toggle Publish / Unpublish page status
app.post(
  '/api/admin/website/pages/:pageKey/status',
  requireAnyPermission(ALL_WEBSITE_CMS_PERMS),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidWebsitePageKey(pageKey)) {
        res.status(400).json({ error: `Unknown website page "${pageKey}".` });
        return;
      }
      const session = (req as any).authSession;
      const requiredPerm = WEBSITE_PAGE_META[pageKey].permission;
      if (!hasEmployeePermission(session, requiredPerm)) {
        res.status(403).json({ error: `Access denied. Permission "${requiredPerm}" is required.` });
        return;
      }
      const page = await db.setWebsitePagePublishedStatus(
        pageKey as WebsitePageKey,
        Boolean(req.body?.isPublished),
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, page, publishedBundle: db.getPublishedWebsiteBundle() });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update page status.' });
    }
  }
);

// Restore a historical revision snapshot for a page
app.post(
  '/api/admin/website/pages/:pageKey/restore',
  requireAnyPermission(ALL_WEBSITE_CMS_PERMS),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidWebsitePageKey(pageKey)) {
        res.status(400).json({ error: `Unknown website page "${pageKey}".` });
        return;
      }
      const session = (req as any).authSession;
      const requiredPerm = WEBSITE_PAGE_META[pageKey].permission;
      if (!hasEmployeePermission(session, requiredPerm)) {
        res.status(403).json({ error: `Access denied. Permission "${requiredPerm}" is required.` });
        return;
      }
      const revisionId = String(req.body?.revisionId || '');
      if (!revisionId) {
        res.status(400).json({ error: 'revisionId is required.' });
        return;
      }
      const page = await db.restoreWebsitePageRevision(
        pageKey as WebsitePageKey,
        revisionId,
        Boolean(req.body?.publishImmediately),
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({
        success: true,
        page,
        publishedBundle: db.getPublishedWebsiteBundle(),
        history: db.getWebsiteChangeHistory(),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to restore page revision.' });
    }
  }
);

// Save Website Global Settings (does not overwrite page-specific content)
app.put(
  '/api/admin/website/global-settings',
  requireAnyPermission(['cms.global_settings', 'cms.manage', 'settings.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.saveWebsiteGlobalSettings(
        req.body || {},
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({
        success: true,
        ...result,
        publishedBundle: db.getPublishedWebsiteBundle(),
        history: db.getWebsiteChangeHistory(),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save global settings.' });
    }
  }
);

// =========================================================================
// FOOTER MANAGEMENT (Admin Dashboard -> Website Management -> Footer Management)
// =========================================================================
// Public endpoint: returns the LIVE footer settings (used by every website page).
app.get('/api/website/footer', (req, res) => {
  try {
    const bundle = db.getPublishedWebsiteBundle();
    res.json({
      footerSettings: bundle.globalSettings.footerSettings || null,
      globalSettings: bundle.globalSettings,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load footer settings.' });
  }
});

// Admin: read footer settings (Super Admin / footer permission)
app.get(
  '/api/admin/website/footer',
  requireAnyPermission(['cms.global_settings', 'cms.manage', 'settings.manage']),
  (req, res) => {
    try {
      const bundle = db.getAdminWebsiteBundle();
      res.json({
        footerSettings: bundle.globalSettings.footerSettings,
        globalSettings: bundle.globalSettings,
        history: bundle.history,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load footer management data.' });
    }
  }
);

// Super Admin: save / publish footer management changes (persisted to DB).
app.put(
  '/api/admin/website/footer',
  requireAnyPermission(['cms.global_settings', 'cms.manage', 'settings.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const publish = req.body?.publish !== false;
      const payload = req.body?.footerSettings || req.body || {};
      const result = await db.saveFooterSettings(
        payload,
        session?.name || 'Super Admin',
        session?.role || 'super_admin',
        publish
      );
      res.json({
        success: true,
        ...result,
        publishedBundle: db.getPublishedWebsiteBundle(),
        history: db.getWebsiteChangeHistory(),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save footer settings.' });
    }
  }
);

// Public Global Heading Animation Settings
app.get('/api/website/heading-animation', (req, res) => {
  try {
    res.json(db.getHeadingAnimationSettings());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load heading animation settings.' });
  }
});

// Super Admin: Save Global & Per-Page Heading Animation Settings
app.put(
  '/api/admin/website/heading-animation',
  requireAnyPermission(['cms.global_settings', 'cms.manage', 'settings.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.saveHeadingAnimationSettings(
        req.body || {},
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({
        success: true,
        ...result,
        history: db.getWebsiteChangeHistory(),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save heading animation settings.' });
    }
  }
);

// Website Change History Audit Log
app.get(
  '/api/admin/website/history',
  requireAnyPermission([...ALL_WEBSITE_CMS_PERMS, 'audit.view']),
  (req, res) => {
    try {
      res.json(db.getWebsiteChangeHistory());
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

// Enquiry email transport status (public, safe — never exposes credentials or addresses).
// Used by ops checks to confirm SMTP is configured in the running production process.
app.get('/api/inquiries/email-status', (_req, res) => {
  const status = getEmailConnectionStatus(db.getSettings());
  const smtp = resolveSmtpConfig();
  const recipient = db.getInquiryEmailSettings();
  const envRecipientCheck = validateRecipientEmail(process.env.KITCHKRAFT_ENQUIRY_TO || '');
  const effectiveRecipient = envRecipientCheck.valid ? envRecipientCheck.normalized : recipient.recipientEmail;
  const lastLogs = db.getInquiryEmailLogs(10).filter((l) => !l.isTest);
  const lastLog = lastLogs[0];
  const diag = getSmtpDiagnostics();
  res.json({
    configured: status.configured,
    provider: status.provider,
    host: status.host || null,
    port: status.port,
    secure: smtp.secure,
    statusLabel: status.statusLabel,
    detail: status.detail,
    // Names of missing env vars only — never values or credentials.
    missingEnv: smtp.missing,
    // Non-secret configuration diagnostics so an operator can spot a sender mismatch
    // or an obvious placeholder password without ever seeing the password itself.
    senderAddress: diag.from,
    loginAddress: diag.user,
    fromMatchesUser: diag.fromMatchesUser,
    configWarnings: diag.warnings,
    notificationsEnabled: recipient.enabled,
    recipientEmail: effectiveRecipient,
    lastDelivery: lastLog
      ? {
          inquiryId: lastLog.inquiryId,
          status: lastLog.status,
          attempts: lastLog.attempts,
          lastAttemptAt: lastLog.lastAttemptAt,
          error: lastLog.error || null,
          // Customer confirmation copy outcome (sent only after the sales-desk email is accepted).
          customerConfirmationStatus: lastLog.customerConfirmationStatus || null,
          customerConfirmationErrorCode: lastLog.customerConfirmationErrorCode || null,
        }
      : null,
  });
});

// About Us Content & CMS
app.get('/api/about', (req, res) => {
  try {
    res.json(db.getAboutData());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/about', requireAnyPermission(['cms.manage', 'cms.about']), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const updated = await db.updateAboutData(req.body, session?.name || 'Super Admin');
    res.json({ success: true, aboutUs: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/about/reviews', async (req, res) => {
  try {
    const review = await db.addClientReview(req.body, req.body.actorName || 'Client / Admin');
    res.status(201).json({ success: true, review });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/about/reviews/:id', requirePermission('cms.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const review = await db.updateClientReview(req.params.id, req.body, session?.name || 'Super Admin');
    res.json({ success: true, review });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/about/reviews/:id', requirePermission('cms.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const deleted = await db.deleteClientReview(req.params.id, session?.name || 'Super Admin');
    res.json({ success: deleted });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Categories & Products
const PUBLIC_CATALOG_CACHE_MS = 20_000;
const PUBLIC_PRODUCTS_CACHE_MAX = 24;
const publicProductsCache = new Map<string, { loadedAt: number; etag: string; body: string }>();

/** Clears public catalog caches whenever staff mutate products/categories/settings. */
function invalidatePublicCatalogCaches(): void {
  publicProductsCache.clear();
  publicCategoriesCache = null;
  publicSettingsCache = null;
  aiCatalogCache = null;
  // Catalog changed → cached AI answers may reference old prices/stock.
  aiReplyCache.clear();
}
let publicCategoriesCache: { loadedAt: number; etag: string; body: string } | null = null;

app.get('/api/categories', (req, res) => {
  const now = Date.now();
  if (!publicCategoriesCache || now - publicCategoriesCache.loadedAt >= PUBLIC_CATALOG_CACHE_MS) {
    const body = JSON.stringify(db.getCategories());
    publicCategoriesCache = {
      loadedAt: now,
      etag: crypto.createHash('sha1').update(body).digest('hex'),
      body,
    };
  }
  const etag = `"${publicCategoriesCache.etag}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
  if (req.headers['if-none-match'] === etag) {
    res.status(304).end();
    return;
  }
  res.type('application/json').send(publicCategoriesCache.body);
});

app.post('/api/categories', requirePermission('products.categories'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveCategory(req.body || {}, session?.name || 'Super Admin', session?.role || 'super_admin');
    invalidatePublicCatalogCaches();
    res.status(201).json({ success: true, category: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/categories/:id', requirePermission('products.categories'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveCategory(
      { ...(req.body || {}), id: req.params.id },
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    invalidatePublicCatalogCaches();
    res.json({ success: true, category: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/categories/:id', requirePermission('products.categories'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const ok = await db.deleteCategory(req.params.id, session?.name || 'Super Admin', session?.role || 'super_admin');
    if (!ok) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    invalidatePublicCatalogCaches();
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/products', (req, res) => {
  const { category, search, quotationOnly, includeUnpublished, subcategory } = req.query;
  const token = extractBearerToken(req);
  const session = token ? db.getSessionByToken(token) : null;
  const isAuthStaff = Boolean(session && isEmployeeSession(session));
  const isSuperAdmin = Boolean(session && (session.role === 'super_admin' || session.role === 'admin'));

  // Public (non-staff) catalog: served from a short-lived JSON buffer with ETag/304 so
  // repeat visits and the 9 startup API calls don't re-hydrate stock from orders on
  // every request. Staff requests bypass the cache (they can see unpublished/purchase price).
  const cacheable = !isAuthStaff && includeUnpublished !== 'true';
  const publicQueryKey = `${String(category || 'all')}|${String(subcategory || 'all')}|${String(search || '')}|${String(quotationOnly || '')}`;
  if (cacheable) {
    const cached = publicProductsCache.get(publicQueryKey);
    const now = Date.now();
    if (cached && now - cached.loadedAt < PUBLIC_CATALOG_CACHE_MS) {
      const etag = `"${cached.etag}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }
      res.type('application/json').send(cached.body);
      return;
    }
  }

  let products = db.getProducts();

  if (includeUnpublished !== 'true' || !isAuthStaff) {
    products = products.filter((p) => isProductPubliclyVisible(p));
  }

  if (category && category !== 'all') {
    products = products.filter((p) => p.categoryId === category);
  }

  if (subcategory && typeof subcategory === 'string' && subcategory !== 'all') {
    products = products.filter((p) => p.subcategory?.toLowerCase() === subcategory.toLowerCase());
  }

  if (search && typeof search === 'string') {
    const q = search.toLowerCase();
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.modelNumber.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.subcategory && p.subcategory.toLowerCase().includes(q)) ||
        p.description.toLowerCase().includes(q)
    );
  }

  if (quotationOnly === 'true') {
    products = products.filter((p) => p.isQuotationOnly);
  }

  const sanitized = products.map((p) =>
    stripRestrictedProductFields(p, isAuthStaff ? session?.permissions : [], isSuperAdmin)
  );

  if (cacheable) {
    const body = JSON.stringify(sanitized);
    const etag = crypto.createHash('sha1').update(body).digest('hex');
    if (publicProductsCache.size >= PUBLIC_PRODUCTS_CACHE_MAX) publicProductsCache.clear();
    publicProductsCache.set(publicQueryKey, { loadedAt: Date.now(), etag, body });
    res.setHeader('ETag', `"${etag}"`);
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    res.type('application/json').send(body);
    return;
  }

  res.json(sanitized);
});

app.get('/api/admin/products', requirePermission('products.view'), (req, res) => {
  const session = (req as any).authSession;
  const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
  const products = db
    .getProducts()
    .map((p) => stripRestrictedProductFields(p, session?.permissions, isSuperAdmin));
  res.json(products);
});

// Public Industrial Machinery Categories (active only, with live published counts)
app.get('/api/industrial-machinery/categories', (req, res) => {
  try {
    res.json(db.getIndustrialMachineryCategories(false));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load machinery categories.' });
  }
});

// Public Industrial Machinery Server-Side Search, Dynamic Facets, Sort & Pagination
app.get('/api/industrial-machinery/search', (req, res) => {
  try {
    const parseList = (val: unknown): string[] => {
      if (Array.isArray(val)) {
        return val
          .flatMap((v) => String(v || '').split(','))
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (typeof val === 'string') {
        return val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      return [];
    };

    const rawPage = Number(req.query.page);
    const rawPageSize = Number(req.query.pageSize);
    const rawFeatured = String(req.query.featured ?? req.query.featuredOnly ?? '').toLowerCase();

    const result = db.searchIndustrialMachinery({
      category: String(req.query.category ?? req.query.cat ?? 'all'),
      q: String(req.query.q ?? req.query.search ?? ''),
      sort: (req.query.sort as any) || 'featured',
      page: Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1,
      pageSize: Number.isFinite(rawPageSize) && rawPageSize > 0 ? Math.min(100, Math.floor(rawPageSize)) : 12,
      priceRanges: parseList(req.query.priceRanges ?? req.query.price),
      powerTypes: parseList(req.query.powerTypes ?? req.query.power),
      materials: parseList(req.query.materials ?? req.query.material),
      capacities: parseList(req.query.capacities ?? req.query.capacity),
      availabilities: parseList(req.query.availabilities ?? req.query.avail),
      featuredOnly: rawFeatured === '1' || rawFeatured === 'true',
    });

    const token = extractBearerToken(req);
    const session = token ? db.getSessionByToken(token) : null;
    const isAuthStaff = Boolean(session && isEmployeeSession(session));
    const isSuperAdmin = Boolean(session && (session.role === 'super_admin' || session.role === 'admin'));

    res.json({
      ...result,
      items: result.items.map((p) =>
        stripRestrictedProductFields(p, isAuthStaff ? session?.permissions : [], isSuperAdmin)
      ),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to search industrial machinery.' });
  }
});

// Admin: Industrial Machinery Category Management
app.get(
  '/api/admin/industrial-machinery/categories',
  requirePermission('products.view'),
  (req, res) => {
    try {
      res.json(db.getIndustrialMachineryCategories(true));
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load machinery categories.' });
    }
  }
);

app.post(
  '/api/admin/industrial-machinery/categories',
  requireAnyPermission(['products.create', 'products.edit', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.saveIndustrialMachineryCategory(
        req.body || {},
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.status(201).json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to create machinery category.' });
    }
  }
);

app.put(
  '/api/admin/industrial-machinery/categories/reorder',
  requireAnyPermission(['products.edit', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const { orderedIds } = req.body || {};
      if (!Array.isArray(orderedIds)) {
        res.status(400).json({ error: 'orderedIds array is required.' });
        return;
      }
      const categories = await db.reorderIndustrialMachineryCategories(
        orderedIds.map(String),
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, categories });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to reorder machinery categories.' });
    }
  }
);

app.put(
  '/api/admin/industrial-machinery/categories/:id',
  requireAnyPermission(['products.edit', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.saveIndustrialMachineryCategory(
        { ...(req.body || {}), id: req.params.id },
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update machinery category.' });
    }
  }
);

app.delete(
  '/api/admin/industrial-machinery/categories/:id',
  requireAnyPermission(['products.delete', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.deleteIndustrialMachineryCategory(
        req.params.id,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to delete machinery category.' });
    }
  }
);

app.get('/api/products/:id', (req, res) => {
  const product = db.getProductById(req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  const token = extractBearerToken(req);
  const session = token ? db.getSessionByToken(token) : null;
  const isAuthStaff = Boolean(session && isEmployeeSession(session));
  const isSuperAdmin = Boolean(session && (session.role === 'super_admin' || session.role === 'admin'));
  if (!isAuthStaff && !isProductPubliclyVisible(product)) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  res.json(stripRestrictedProductFields(product, isAuthStaff ? session?.permissions : [], isSuperAdmin));
});

app.get('/api/products/:id/references', requirePermission('products.view'), (req, res) => {
  res.json(db.getProductReferences(req.params.id));
});

app.post(
  '/api/products',
  requireAnyPermission(['products.create', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
      const result = await db.saveProduct(req.body, session?.name || 'Admin', {
        actorRole: session?.role || 'super_admin',
        permissions: session?.permissions,
        isSuperAdmin,
      });
      invalidatePublicCatalogCaches();
      broadcastAdminRealtime('product:updated', session?.name || 'Admin', { entityId: result.product.id, entityLabel: result.product.sku, action: 'created' });
      broadcastAdminRealtime('catalogue:updated', session?.name || 'Admin', { entityId: result.product.id, entityLabel: result.product.sku, action: 'created' });
      res.status(201).json({
        success: true,
        product: stripRestrictedProductFields(result.product, session?.permissions, isSuperAdmin),
        blockedFields: result.blockedFields,
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.put(
  '/api/products/reorder',
  requireAnyPermission(['products.edit', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const { updates } = req.body;
      if (!Array.isArray(updates)) {
        res.status(400).json({ error: 'updates array is required' });
        return;
      }
      const products = await db.reorderProducts(updates, session?.name || 'Admin');
      res.json({ success: true, products });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.put(
  '/api/products/:id',
  requireAnyPermission(['products.edit', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
      const result = await db.saveProduct({ ...req.body, id: req.params.id }, session?.name || 'Admin', {
        actorRole: session?.role || 'super_admin',
        permissions: session?.permissions,
        isSuperAdmin,
      });
      invalidatePublicCatalogCaches();
      broadcastAdminRealtime('product:updated', session?.name || 'Admin', { entityId: result.product.id, entityLabel: result.product.sku, action: 'updated' });
      broadcastAdminRealtime('catalogue:updated', session?.name || 'Admin', { entityId: result.product.id, entityLabel: result.product.sku, action: 'updated' });
      res.json({
        success: true,
        product: stripRestrictedProductFields(result.product, session?.permissions, isSuperAdmin),
        blockedFields: result.blockedFields,
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.post(
  '/api/products/:id/duplicate',
  requireAnyPermission(['products.create', 'products.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
      const duplicated = await db.duplicateProduct(
        req.params.id,
        session?.name || 'Admin',
        session?.role || 'super_admin'
      );
      invalidatePublicCatalogCaches();
      res.status(201).json({
        success: true,
        product: stripRestrictedProductFields(duplicated, session?.permissions, isSuperAdmin),
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.post(
  '/api/products/:id/archive',
  requirePermission('products.delete'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const archived = await db.archiveProduct(
        req.params.id,
        session?.name || 'Super Admin',
        session?.role || 'super_admin',
        String(req.body?.reason || '')
      );
      if (!archived) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      broadcastAdminRealtime('catalogue:updated', session?.name || 'Super Admin', { entityId: archived.id, entityLabel: archived.sku, action: 'archived' });
      broadcastAdminRealtime('product:updated', session?.name || 'Super Admin', { entityId: archived.id, entityLabel: archived.sku, action: 'archived' });
      res.json({ success: true, product: archived });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.post(
  '/api/products/:id/restore',
  requirePermission('products.restore'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const restored = await db.restoreProduct(
        req.params.id,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      if (!restored) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      broadcastAdminRealtime('catalogue:updated', session?.name || 'Super Admin', { entityId: restored.id, entityLabel: restored.sku, action: 'restored' });
      broadcastAdminRealtime('product:updated', session?.name || 'Super Admin', { entityId: restored.id, entityLabel: restored.sku, action: 'restored' });
      res.json({ success: true, product: restored });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.delete('/api/products/:id', requirePermission('products.delete'), async (req, res) => {
  try {
    // (public catalog caches are invalidated after the delete succeeds)
    const session = (req as any).authSession;
    const permanent = req.query.permanent === 'true' && (session?.role === 'super_admin' || session?.role === 'admin');
    const result = await db.deleteProduct(
      req.params.id,
      session?.name || 'Admin',
      session?.role || 'super_admin',
      {
        permanent,
        reason: typeof req.query.reason === 'string' ? req.query.reason : undefined,
      }
    );
    if (!result.deleted && !result.archived) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    invalidatePublicCatalogCaches();
    broadcastAdminRealtime('catalogue:updated', session?.name || 'Admin', { entityId: req.params.id, action: result.deleted ? 'deleted' : 'archived' });
    broadcastAdminRealtime('product:updated', session?.name || 'Admin', { entityId: req.params.id, action: result.deleted ? 'deleted' : 'archived' });
    res.json({
      success: true,
      deleted: result.deleted,
      archived: result.archived,
      product: result.product,
      references: result.references,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/product-history', requirePermission('products.view'), (req, res) => {
  const { productId, eventType, limit } = req.query;
  res.json(
    db.getProductHistory({
      productId: typeof productId === 'string' ? productId : undefined,
      eventType: typeof eventType === 'string' ? eventType : undefined,
      limit: limit ? Number(limit) : undefined,
    })
  );
});

// Tax & Cart Calculation endpoint (server-side authoritative calculation)
app.post('/api/calculate-cart', (req, res) => {
  const { items, customerState, shippingCharge = 0 } = req.body;
  if (!items || !Array.isArray(items)) {
    res.status(400).json({ error: 'Items array required' });
    return;
  }

  const isInterState = customerState && customerState.trim().toLowerCase() !== 'gujarat';
  const taxItems = items.map((item: any) => ({
    id: item.productId,
    name: item.name,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    gstRate: item.gstRate || 18,
    discountPercent: item.discountPercent || 0,
  }));

  const result = calculateTax(taxItems, {
    isInterState,
    shippingCharge,
  });

  res.json(result);
});

// Orders (Employees with orders.view see all; authenticated customers see strictly their own orders)
app.get('/api/orders', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const { customerEmail } = req.query;
  let orders = db.getOrders();

  const canViewAll = isEmployeeSession(session) && hasEmployeePermission(session, 'orders.view');
  if (!canViewAll) {
    // Customer can ONLY access their own orders; orders they chose to "Remove from
    // My Orders" stay hidden here (staff still see them; the record is preserved).
    orders = orders.filter(
      (o) =>
        o.customer.email.toLowerCase() === String(session.email || '').toLowerCase() &&
        !o.hiddenForCustomerAt
    );
    res.json(orders);
    return;
  }

  if (customerEmail && typeof customerEmail === 'string') {
    orders = orders.filter((o) => o.customer.email.toLowerCase() === customerEmail.toLowerCase());
  }
  res.json(orders);
});

app.get('/api/orders/:id', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const order = db.getOrderById(req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  const canViewAll = isEmployeeSession(session) && hasEmployeePermission(session, 'orders.view');
  if (!canViewAll && order.customer.email.toLowerCase() !== String(session.email || '').toLowerCase()) {
    res.status(403).json({ error: 'Access denied for this order.' });
    return;
  }
  res.json(order);
});

app.post('/api/orders', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { customer, items, notes, couponCode } = req.body;
    if (!customer || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Missing customer details or order items' });
      return;
    }
    const customerDetailsError = getCheckoutDetailsError(customer);
    if (customerDetailsError) {
      res.status(400).json({ error: customerDetailsError });
      return;
    }

    // Authoritative server-side price, availability, stock, coupon & tax validation
    const settings = db.getSettings();
    const cartSettings = db.getCartSettings();
    const coupons = db.getCoupons();
    const isInterState =
      customer.state && customer.state.trim().toLowerCase() !== 'bihar' && customer.state.trim().toLowerCase() !== 'gujarat';

    // Deduplicate productIds from request to prevent duplicate line manipulation
    const mergedRequestedQty = new Map<string, number>();
    for (const item of items) {
      if (!item || typeof item.productId !== 'string') continue;
      const q = Math.floor(Number(item.quantity));
      if (!Number.isFinite(q) || q <= 0) {
        res.status(400).json({ error: 'Order item quantity must be a positive whole number.' });
        return;
      }
      mergedRequestedQty.set(item.productId, (mergedRequestedQty.get(item.productId) || 0) + q);
    }

    if (mergedRequestedQty.size === 0) {
      res.status(400).json({ error: 'No valid products found in checkout request.' });
      return;
    }

    let rawSubtotal = 0;
    const validatedLines: Array<{
      productId: string;
      name: string;
      sku: string;
      modelNumber: string;
      hsnCode: string;
      quantity: number;
      unitPrice: number;
      gstRate: number;
      rawLineTaxable: number;
    }> = [];

    for (const [productId, quantity] of mergedRequestedQty.entries()) {
      const prod = db.getProductById(productId);
      if (!prod || prod.archived || prod.visibility === 'Unpublished') {
        res.status(400).json({
          error: `Product "${prod?.name || productId}" is no longer available. Please refresh My Cart before checkout.`,
        });
        return;
      }

      if (!isProductPurchasableForCart(prod)) {
        res.status(400).json({
          error: `"${prod.name}" is marked Price on Request or out of stock and cannot be checked out directly. Please submit a Quotation Enquiry.`,
        });
        return;
      }

      const maxQty = getMaxOrderableQuantity(prod, cartSettings);
      if (maxQty <= 0 || quantity > maxQty) {
        res.status(409).json({
          error: `Only ${maxQty} unit(s) of "${prod.name}" are currently available to order. Please update your cart quantity.`,
        });
        return;
      }

      const unitPrice = getEffectiveProductUnitPrice(prod);
      const gstRate = Number(prod.gstRate) || 18;
      const rawLineTaxable = unitPrice * quantity;
      rawSubtotal += rawLineTaxable;

      validatedLines.push({
        productId: prod.id,
        name: prod.name,
        sku: prod.sku || 'KK-STD',
        modelNumber: prod.modelNumber || 'KK-STD',
        hsnCode: prod.hsnCode || '84198120',
        quantity,
        unitPrice,
        gstRate,
        rawLineTaxable,
      });
    }

    if (cartSettings.minOrderAmount > 0 && rawSubtotal < cartSettings.minOrderAmount) {
      res.status(400).json({
        error: `Minimum order value is ₹${cartSettings.minOrderAmount.toLocaleString('en-IN')} (excluding GST).`,
      });
      return;
    }

    // Authoritative server-side coupon evaluation (falls back to customer's stored cart coupon if omitted)
    const savedCart = db.getCustomerCart(session.userId);
    const effectiveCouponCode =
      typeof couponCode === 'string' && couponCode.trim()
        ? couponCode.trim()
        : savedCart.summary.appliedCoupon?.code;

    const couponEval = evaluateCouponDiscount(effectiveCouponCode, rawSubtotal, coupons, cartSettings);
    if (effectiveCouponCode && couponEval.couponError) {
      res.status(400).json({ error: couponEval.couponError });
      return;
    }

    const discountAmount = couponEval.discountAmount;
    const discountRatio = rawSubtotal > 0 ? Math.max(0, rawSubtotal - discountAmount) / rawSubtotal : 1;

    const verifiedOrderItems = validatedLines.map((line) => {
      const discountedUnitPrice = Math.round(line.unitPrice * discountRatio);
      const lineTaxable = Math.round(line.rawLineTaxable * discountRatio);
      const lineGst = Math.round((lineTaxable * line.gstRate) / 100);
      return {
        productId: line.productId,
        name: line.name,
        sku: line.sku,
        modelNumber: line.modelNumber,
        hsnCode: line.hsnCode,
        quantity: line.quantity,
        unitPrice: discountedUnitPrice,
        gstRate: line.gstRate,
        totalTaxable: lineTaxable,
        totalGst: lineGst,
        totalAmount: lineTaxable + lineGst,
      };
    });

    const netTaxable = Math.max(0, rawSubtotal - discountAmount);
    const shippingCharge = netTaxable >= settings.freeShippingThreshold ? 0 : settings.standardShippingFee;
    const taxCalc = calculateTax(
      verifiedOrderItems.map((i) => ({
        id: i.productId,
        name: i.name,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        gstRate: i.gstRate,
      })),
      { isInterState, shippingCharge }
    );

    const couponNote = couponEval.appliedCoupon
      ? `Promo Applied: ${couponEval.appliedCoupon.code} (-₹${discountAmount.toLocaleString('en-IN')})`
      : '';
    const mergedNotes = [notes, couponNote].filter(Boolean).join(' | ');

    const createdOrder = await db.createOrder({
      customer: {
        ...customer,
        fullName: customer.fullName.trim(),
        companyName: customer.companyName?.trim(),
        gstin: customer.gstin?.trim().toUpperCase(),
        phone: customer.phone.trim(),
        email: customer.email.trim().toLowerCase(),
        street: customer.street.trim(),
        city: customer.city.trim(),
        state: customer.state.trim(),
        pinCode: customer.pinCode.trim(),
      },
      items: verifiedOrderItems,
      taxableAmount: taxCalc.taxableAmount,
      cgstAmount: taxCalc.cgstAmount,
      sgstAmount: taxCalc.sgstAmount,
      igstAmount: taxCalc.igstAmount,
      totalGst: taxCalc.totalGst,
      shippingCharge,
      grossAmount: taxCalc.grossAmount,
      netPayable: taxCalc.netPayable,
      notes: mergedNotes || undefined,
    });

    // Clear the authenticated customer's persistent cart after successful order placement
    await db.clearCustomerCart(session.userId);

    orderRealtimeHub.broadcast({
      type: 'order:created',
      order: createdOrder,
      actorName: createdOrder.customer.fullName,
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true, order: createdOrder, discountAmount, appliedCoupon: couponEval.appliedCoupon });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Payment Proof Submission (Authenticated order owner or authorized employee only)
app.post('/api/orders/:id/payment-proof', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const orderId = String(req.params.id || '').trim();
    if (!verifyCustomerEntityAccess(session, 'order', orderId)) {
      res.status(403).json({ error: 'Access denied. You can only submit payment proof for your own orders.' });
      return;
    }
    const { utrNumber, paymentMethod, screenshotUrl, claimedAmount, customerName, customerEmail, customerPhone } = req.body || {};
    const existingOrder = db.getOrderById(orderId);
    if (!existingOrder) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const customerDetailsError = getCheckoutDetailsError(existingOrder.customer);
    if (customerDetailsError) {
      res.status(400).json({ error: `Payment is blocked until the order details are corrected: ${customerDetailsError}` });
      return;
    }
    const cleanUtr = String(utrNumber || '').trim();
    if (!isValidUTR(cleanUtr)) {
      res.status(400).json({ error: 'Enter a valid bank or UPI transaction reference using 8 to 30 letters or numbers.' });
      return;
    }
    const allowedPaymentMethods = ['UPI', 'NEFT', 'RTGS', 'IMPS', 'Direct Bank Transfer', 'Razorpay'] as const;
    const validatedPaymentMethod = allowedPaymentMethods.find((method) => method === paymentMethod);
    if (!validatedPaymentMethod) {
      res.status(400).json({ error: 'Select a valid payment method.' });
      return;
    }
    const paymentAmount = Number(claimedAmount);
    const maxPayable = Number(existingOrder.netPayable) || 0;
    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0 ||
      paymentAmount > maxPayable + 1
    ) {
      res.status(400).json({ error: 'Submitted amount must be greater than zero and cannot exceed the order total.' });
      return;
    }
    if (!isSafePaymentScreenshotUrl(screenshotUrl)) {
      res.status(400).json({ error: 'Invalid payment proof screenshot URL format.' });
      return;
    }

    const updatedOrder = await db.submitPaymentProof(orderId, {
      utrNumber: cleanUtr,
      paymentMethod: validatedPaymentMethod,
      screenshotUrl: typeof screenshotUrl === 'string' ? screenshotUrl.trim() : undefined,
      claimedAmount: paymentAmount,
      customerName:
        session.role === 'customer'
          ? existingOrder.customer.fullName
          : customerName || session.name || existingOrder.customer.fullName,
      customerEmail:
        session.role === 'customer' ? existingOrder.customer.email : customerEmail || existingOrder.customer.email,
      customerPhone:
        session.role === 'customer' ? existingOrder.customer.phone : customerPhone || existingOrder.customer.phone,
    });

    if (!updatedOrder) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    orderRealtimeHub.broadcast({
      type: 'order:updated',
      order: updatedOrder,
      actorName: customerName || updatedOrder.customer.fullName,
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true, order: updatedOrder });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to submit payment proof' });
  }
});

// Admin Payment Verification (Accountant / Super Admin with payments.verify)
app.get('/api/payments/verification-queue', requirePermission('payments.verify'), (req, res) => {
  const orders = db.getOrders();
  const pending = orders.filter((o) => o.paymentStatus === 'Submitted' || o.paymentProof?.status === 'Pending');
  res.json(pending);
});

app.post('/api/payments/verify', requirePermission('payments.verify'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { orderId, action, adminNotes } = req.body;
    if (!orderId || !action) {
      res.status(400).json({ error: 'Order ID and action (approve/reject) are required' });
      return;
    }
    if (action === 'approve') {
      const order = db.getOrderById(String(orderId));
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const customerDetailsError = getCheckoutDetailsError(order.customer);
      if (customerDetailsError) {
        res.status(400).json({
          error: `Payment cannot be approved until the order details are corrected: ${customerDetailsError}`,
        });
        return;
      }
      if (!isValidUTR(order.paymentProof?.utrNumber || '')) {
        res.status(400).json({ error: 'A valid bank or UPI transaction reference is required before approval.' });
        return;
      }
    }

    const result = await db.verifyOrderPayment(
      orderId,
      action,
      adminNotes || '',
      session?.name || 'Accounts Operator',
      session?.userId || 'ADM-01'
    );

    if (!result.success) {
      res.status(400).json({ error: result.error });
      return;
    }

    // CRITICAL SYNC FIX: the legacy approval above flips the order flag only.
    // Reconcile the central ledger so the linked invoice, customer payment
    // history and receipt section all show the same Confirmed / Paid state.
    let reconciledOrder = result.order;
    let reconciledInvoice: any;
    if (result.order && action === 'approve') {
      const reconciled = await db.centralPayments.ensureVerifiedOrderTransaction(result.order.id, {
        utrReference: result.order.paymentProof?.utrNumber,
        verifiedBy: session?.name || 'Accounts Operator',
        verifiedByRole: session?.role || 'accountant',
        remark: adminNotes || undefined,
      });
      reconciledOrder = reconciled.order || result.order;
      reconciledInvoice = reconciled.invoice;
    } else if (result.order && action === 'reject') {
      // Rejecting through the legacy route only flipped the order flag. Clear the
      // order's pending proof state and let the ledger recalculation re-derive the
      // order / invoice statuses from verified payments so nothing stays stuck on
      // "Payment Submitted".
      try {
        const resynced = await db.centralPayments.resyncOrderPaymentState(
          result.order.id,
          session?.name || 'Accounts Operator'
        );
        if (resynced?.order) {
          reconciledOrder = resynced.order;
          reconciledInvoice = resynced.invoice;
        }
      } catch {
        // A resync failure must never mask the rejected order status.
      }
    }

    if (reconciledOrder) {
      orderRealtimeHub.broadcast({
        type: action === 'approve' ? 'payment:verified' : 'payment:rejected',
        order: reconciledOrder,
        invoice: reconciledInvoice,
        actorName: session?.name || 'Accounts Operator',
        customerEmail: reconciledOrder.customer?.email,
        timestamp: new Date().toISOString(),
      } as any);
    }

    res.json({ success: true, order: reconciledOrder, invoice: reconciledInvoice });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/orders/:id/status', requirePermission('orders.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const {
      status,
      courier,
      trackingNumber,
      estimatedDeliveryDate,
      note,
      sendEmailNotification,
    } = req.body || {};

    if (!isValidOrderStatus(status)) {
      res.status(400).json({ error: 'A valid order status is required (e.g. Confirmed, Processing, Dispatched, Delivered).' });
      return;
    }

    const actorName = session?.name || 'Admin';
    const result = await db.updateOrderStatus(
      req.params.id,
      status,
      {
        courier,
        trackingNumber,
        estimatedDeliveryDate,
        note,
        sendEmailNotification: sendEmailNotification !== false,
      },
      actorName
    );
    if (!result) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    orderRealtimeHub.broadcast({
      type: status === 'Delivered' || status === 'Dispatched' ? 'delivery:updated' : 'order:status_changed',
      order: result.order,
      statusEntry: result.statusEntry,
      emailNotification: result.emailNotification,
      actorName,
      customerEmail: result.order.customer?.email,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      order: result.order,
      statusEntry: result.statusEntry,
      emailNotification: result.emailNotification,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders/:id/resend-notification', requirePermission('orders.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const actorName = session?.name || 'Admin';
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const result = await db.resendOrderStatusEmail(req.params.id, actorName, note);
    if (!result) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    orderRealtimeHub.broadcast({
      type: 'order:email_sent',
      order: result.order,
      emailNotification: result.emailNotification,
      actorName,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      order: result.order,
      emailNotification: result.emailNotification,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Quotations (Employees with quotations.manage see all; authenticated customers see strictly own quotations)
app.get('/api/quotations', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const all = db.getQuotations();
  const canViewAll =
    isEmployeeSession(session) && hasEmployeePermission(session, 'quotations.manage');
  if (!canViewAll) {
    res.json(all.filter((q) => (q.email || '').toLowerCase() === String(session.email || '').toLowerCase()));
    return;
  }
  res.json(all);
});

app.get('/api/quotations/:id', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const q = db.getQuotationById(req.params.id);
  if (!q) {
    res.status(404).json({ error: 'Quotation not found' });
    return;
  }
  const canViewAll =
    isEmployeeSession(session) && hasEmployeePermission(session, 'quotations.manage');
  if (!canViewAll && (q.email || '').toLowerCase() !== String(session.email || '').toLowerCase()) {
    res.status(403).json({ error: 'Access denied for this quotation.' });
    return;
  }
  res.json(q);
});

app.post('/api/quotations', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveQuotationVersioned(req.body, session?.name || 'Sales Manager', session?.role || 'sales_manager');
    res.json({ success: true, quotation: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/quotations/:id', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveQuotationVersioned(
      { ...req.body, id: req.params.id },
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, quotation: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/quotations/:id/duplicate', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const copy = await db.duplicateQuotation(req.params.id, session?.name || 'Sales Manager', session?.role || 'sales_manager');
    if (!copy) {
      res.status(404).json({ error: 'Quotation not found' });
      return;
    }
    res.json({ success: true, quotation: copy });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/quotations/:id/status', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { status, approvalStatus } = req.body;
    const canApprove = hasEmployeePermission(session, 'quotations.approve');
    const safeApproval = canApprove ? approvalStatus : undefined;
    const updated = await db.updateQuotationStatus(
      req.params.id,
      status,
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager',
      safeApproval
    );
    if (!updated) {
      res.status(404).json({ error: 'Quotation not found' });
      return;
    }
    res.json({ success: true, quotation: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Convert Quotation to Sales Order
app.post('/api/quotations/:id/convert-to-order', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const q = db.getQuotationById(req.params.id);
    if (!q) {
      res.status(404).json({ error: 'Quotation not found' });
      return;
    }

    const customerAddress = {
      fullName: q.customerName,
      companyName: q.companyName,
      email: q.email,
      phone: q.phone,
      street: q.shippingAddress || q.billingAddress,
      city: 'Patna',
      state: q.placeOfSupply || 'Bihar',
      pinCode: '844101',
      gstin: q.gstin,
    };

    const orderItems = q.items.map((qi) => ({
      productId: qi.productId || 'custom',
      name: qi.description,
      sku: qi.sku || 'KK-QT-ITEM',
      modelNumber: 'KK-CUSTOM',
      hsnCode: qi.hsnCode || '84198120',
      quantity: qi.quantity,
      unitPrice: qi.unitPrice,
      gstRate: qi.gstRate,
      totalTaxable: qi.taxableAmount,
      totalGst: (qi.taxableAmount * qi.gstRate) / 100,
      totalAmount: qi.totalAmount,
    }));

    const order = await db.createOrder({
      customer: customerAddress,
      items: orderItems,
      taxableAmount: q.taxableAmount,
      cgstAmount: q.cgstAmount,
      sgstAmount: q.sgstAmount,
      igstAmount: q.igstAmount,
      totalGst: q.cgstAmount + q.sgstAmount + q.igstAmount,
      shippingCharge: q.freightInstallationCharges,
      grossAmount: q.grandTotal,
      netPayable: q.grandTotal,
      notes: `Converted from Quotation ${q.quotationNumber}. ${q.notes || ''}`,
    });

    q.status = 'Converted';
    q.convertedOrderId = order.id;
    await db.saveQuotationVersioned(q, session?.name || 'Sales Manager', session?.role || 'sales_manager');

    orderRealtimeHub.broadcast({
      type: 'order:created',
      order,
      actorName: session?.name || 'Sales Manager',
      timestamp: new Date().toISOString(),
    });

    res.json({ success: true, order, quotation: q });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function getPublicBaseUrlFromRequest(req: express.Request): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'https';
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || req.get('host') || '';
  if (host && /^[a-zA-Z0-9.:-]+$/.test(host)) {
    return `${proto === 'http' ? 'http' : 'https'}://${host}`;
  }
  return process.env.APP_URL || 'https://www.kitchkraft.in';
}

// Convert Quotation directly to GST Invoice (Accountant / Super Admin with invoices.manage)
app.post('/api/quotations/:id/convert-to-invoice', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.convertQuotationToInvoice(
      req.params.id,
      session?.name || 'Accountant',
      session?.role || 'accountant',
      getPublicBaseUrlFromRequest(req)
    );
    if (!result) {
      res.status(404).json({ error: 'Quotation not found' });
      return;
    }
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Quotation Archive / Restore / Safe Permanent Delete
app.post('/api/quotations/:id/archive', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const quotation = await db.archiveQuotation(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, quotation });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/quotations/:id/restore', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const quotation = await db.restoreQuotation(
      req.params.id,
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, quotation });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/quotations/:id', requirePermission('quotations.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const reason = String(req.query.reason || req.body?.reason || '');
    const result = await db.deleteQuotation(
      req.params.id,
      reason,
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Public Invoice Authenticity Verification (non-sensitive summary fields only — never exposes PII or line items)
app.get('/api/invoices/verify/:token', (req, res) => {
  const rawToken = String(req.params.token || '').trim();
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(rawToken)) {
    res.status(400).json({ error: 'Invalid invoice verification token format.' });
    return;
  }
  const verification = db.getPublicInvoiceVerification(rawToken);
  if (!verification) {
    res.status(404).json({ error: 'No verified finalized KitchKraft Tax Invoice matches this QR verification code.' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json(verification);
});

// Invoices (Employees with invoices.manage see all; authenticated customers see strictly own invoices)
app.get('/api/invoices', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const all = db.getInvoices();
  const canViewAll =
    isEmployeeSession(session) && hasEmployeePermission(session, 'invoices.manage');
  if (!canViewAll) {
    res.json(all.filter((inv) => (inv.email || '').toLowerCase() === String(session.email || '').toLowerCase() && !inv.isDraft));
    return;
  }
  res.json(all);
});

app.get('/api/invoices/:id', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const inv = db.getInvoiceById(req.params.id);
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }
  const canViewAll =
    isEmployeeSession(session) && hasEmployeePermission(session, 'invoices.manage');
  if (!canViewAll && (inv.email || '').toLowerCase() !== String(session.email || '').toLowerCase()) {
    res.status(403).json({ error: 'Access denied for this invoice.' });
    return;
  }
  res.json(inv);
});

app.post('/api/invoices', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveCustomInvoice(
      { ...req.body, publicBaseUrl: getPublicBaseUrlFromRequest(req) },
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.status(201).json({ success: true, invoice: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/invoices/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveCustomInvoice(
      { ...req.body, id: req.params.id, publicBaseUrl: getPublicBaseUrlFromRequest(req) },
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, invoice: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/invoices/:id/duplicate', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const copy = await db.duplicateInvoice(req.params.id, session?.name || 'Accountant', session?.role || 'accountant');
    if (!copy) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json({ success: true, invoice: copy });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/invoices/:id/cancel', requirePermission('invoices.cancel'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const inv = await db.cancelInvoice(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json({ success: true, invoice: inv });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Draft Invoice Delete (Finalized/Issued GST Invoices are strictly rejected)
app.delete('/api/invoices/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.deleteDraftInvoice(
      req.params.id,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/invoices/:id/payments', requirePermission('invoices.manage'), (req, res) => {
  const inv = db.getInvoiceById(req.params.id);
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found' });
    return;
  }
  const payments = db.getInvoicePayments(inv.id);
  const confirmedReceivedTotal = Number((inv.paidAmount || 0).toFixed(2));
  const outstandingLedgerBalance = Number(Math.max(0, inv.grandTotal - confirmedReceivedTotal).toFixed(2));
  res.json({
    invoice: inv,
    payments,
    confirmedReceivedTotal,
    outstandingLedgerBalance,
  });
});

app.post('/api/invoices/:id/record-payment', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.recordInvoicePayment(
      req.params.id,
      req.body,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    // Publish the payment update so every dashboard and the customer portal
    // refresh their invoice, payment and receipt sections in real time.
    const linkedOrder = result.invoice?.orderId ? db.getOrderById(result.invoice.orderId) : undefined;
    orderRealtimeHub.broadcast({
      type: 'payment:verified',
      order: linkedOrder,
      invoice: result.invoice,
      actorName: session?.name || 'Accountant',
      customerEmail: result.invoice?.email || linkedOrder?.customer?.email,
      timestamp: new Date().toISOString(),
    } as any);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// DOCUMENT STUDIO (TEMPLATES, SIGNATURES, TERMS, BANKS, NUMBERING) & CHALLANS
// =========================================================================

app.get('/api/document-studio/config', requireEmployeeAuth, (req, res) => {
  res.json(db.getDocumentStudioConfig());
});

app.post('/api/document-studio/templates', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveDocumentTemplate(req.body, session?.name || 'Admin', session?.role || 'super_admin');
    res.status(201).json({ success: true, template: saved, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/document-studio/templates/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveDocumentTemplate(
      { ...req.body, id: req.params.id },
      session?.name || 'Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, template: saved, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/document-studio/templates/:id/duplicate', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const copy = await db.duplicateDocumentTemplate(req.params.id, session?.name || 'Admin', session?.role || 'super_admin');
    if (!copy) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    res.json({ success: true, template: copy, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/document-studio/templates/:id/set-default', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const tpl = await db.setDefaultDocumentTemplate(req.params.id, session?.name || 'Admin', session?.role || 'super_admin');
    if (!tpl) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    res.json({ success: true, template: tpl, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/document-studio/templates/restore-default', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const documentType = req.body?.documentType;
    if (!['invoice', 'quotation', 'challan'].includes(documentType)) {
      res.status(400).json({ error: 'Valid documentType (invoice, quotation, challan) is required.' });
      return;
    }
    const tpl = await db.restoreDefaultDocumentTemplate(documentType, session?.name || 'Admin', session?.role || 'super_admin');
    res.json({ success: true, template: tpl, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/document-studio/templates/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const deleted = await db.deleteDocumentTemplate(req.params.id, session?.name || 'Admin', session?.role || 'super_admin');
    res.json({ success: deleted, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Signatures & Company Seal (Authorized Super Admin, Accountant & Sales Manager roles)
app.post(
  '/api/document-studio/signatures',
  requireAnyPermission(['settings.manage', 'invoices.manage', 'quotations.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const sig = await db.saveDocumentSignature(
        req.body,
        session?.name || 'Admin',
        session?.role || 'super_admin'
      );
      res.status(201).json({ success: true, signature: sig, config: db.getDocumentStudioConfig() });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.put(
  '/api/document-studio/signatures/:id',
  requireAnyPermission(['settings.manage', 'invoices.manage', 'quotations.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const sig = await db.saveDocumentSignature(
        { ...req.body, id: req.params.id },
        session?.name || 'Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, signature: sig, config: db.getDocumentStudioConfig() });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

app.delete(
  '/api/document-studio/signatures/:id',
  requireAnyPermission(['settings.manage', 'invoices.manage', 'quotations.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const deleted = await db.deleteDocumentSignature(
        req.params.id,
        session?.name || 'Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: deleted, config: db.getDocumentStudioConfig() });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// Terms & Conditions Templates
app.post('/api/document-studio/terms', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const terms = await db.saveTermsTemplate(req.body, session?.name || 'Admin', session?.role || 'super_admin');
    res.status(201).json({ success: true, terms, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/document-studio/terms/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const terms = await db.saveTermsTemplate(
      { ...req.body, id: req.params.id },
      session?.name || 'Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, terms, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/document-studio/terms/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const deleted = await db.deleteTermsTemplate(req.params.id, session?.name || 'Admin', session?.role || 'super_admin');
    res.json({ success: deleted, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Bank Account Profiles
app.post('/api/document-studio/banks', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const bank = await db.saveBankAccount(req.body, session?.name || 'Admin', session?.role || 'super_admin');
    res.status(201).json({ success: true, bank, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/document-studio/banks/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const bank = await db.saveBankAccount(
      { ...req.body, id: req.params.id },
      session?.name || 'Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, bank, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/document-studio/banks/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const deleted = await db.deleteBankAccount(req.params.id, session?.name || 'Admin', session?.role || 'super_admin');
    res.json({ success: deleted, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Document Numbering Series
app.put('/api/document-studio/numbering', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const numbering = await db.updateDocumentNumbering(req.body || {}, session?.name || 'Admin', session?.role || 'super_admin');
    res.json({ success: true, numbering, config: db.getDocumentStudioConfig() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Delivery Challans
app.get('/api/challans', requireEmployeeAuth, (req, res) => {
  const { invoiceId } = req.query;
  let list = db.getDeliveryChallans();
  if (invoiceId && typeof invoiceId === 'string') {
    list = list.filter((c) => c.invoiceId === invoiceId || c.referenceInvoiceNo === invoiceId);
  }
  res.json(list);
});

app.get('/api/challans/:id', requireEmployeeAuth, (req, res) => {
  const ch = db.getDeliveryChallanById(req.params.id);
  if (!ch) {
    res.status(404).json({ error: 'Delivery Challan not found' });
    return;
  }
  res.json(ch);
});

app.post('/api/challans', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveDeliveryChallan(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    res.status(201).json({ success: true, challan: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/challans/:id', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveDeliveryChallan(
      { ...req.body, id: req.params.id },
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, challan: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/challans/:id/status', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const updated = await db.updateDeliveryChallanStatus(
      req.params.id,
      req.body || {},
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    if (!updated) {
      res.status(404).json({ error: 'Delivery Challan not found' });
      return;
    }
    res.json({ success: true, challan: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/challans/:id/cancel', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const challan = await db.cancelDeliveryChallan(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, challan });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/challans/:id/archive', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const challan = await db.archiveDeliveryChallan(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, challan });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/challans/:id/restore', requirePermission('invoices.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const challan = await db.restoreDeliveryChallan(
      req.params.id,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, challan });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// CRM Leads (Sales Manager / Super Admin with crm.manage)
app.get('/api/crm/leads', requirePermission('crm.manage'), (req, res) => {
  res.json(db.getCRMLeads());
});

app.post('/api/crm/leads', requirePermission('crm.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const lead = await db.saveCRMLead(req.body, session?.name || 'Sales Staff');
    res.json({ success: true, lead });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/crm/leads/:id', requirePermission('crm.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const lead = await db.updateCRMLeadAudited(
      req.params.id,
      req.body,
      session?.name || 'Sales Staff',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, lead });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/crm/leads/:id/archive', requirePermission('crm.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const lead = await db.archiveCRMLead(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, lead });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/crm/leads/:id/restore', requirePermission('crm.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const lead = await db.restoreCRMLead(
      req.params.id,
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, lead });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/crm/leads/:id', requirePermission('crm.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.deleteCRMLead(
      req.params.id,
      String(req.query.reason || req.body?.reason || ''),
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ERP Suppliers, Purchases, Expenses, Payments, Notes, Inventory & Financial Summary
app.get('/api/erp/suppliers', requirePermission('suppliers.manage'), (req, res) => {
  res.json(db.getSuppliers());
});

app.post('/api/erp/suppliers', requirePermission('suppliers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const supplier = await db.saveSupplier(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    res.status(201).json({ success: true, supplier });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/erp/suppliers/:id', requirePermission('suppliers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const supplier = await db.saveSupplier(
      { ...req.body, id: req.params.id },
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, supplier });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/suppliers/:id/archive', requirePermission('suppliers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const supplier = await db.archiveSupplier(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, supplier });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/suppliers/:id/restore', requirePermission('suppliers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const supplier = await db.restoreSupplier(
      req.params.id,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, supplier });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/erp/suppliers/:id', requirePermission('suppliers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.deleteSupplier(
      req.params.id,
      String(req.query.reason || req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/erp/purchase-orders', requirePermission('purchases.manage'), (req, res) => {
  res.json(db.getPurchaseOrders());
});

app.post('/api/erp/purchase-orders', requirePermission('purchases.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const po = await db.savePurchaseOrderFull(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    res.status(201).json({ success: true, purchaseOrder: po });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/erp/purchase-orders/:id', requirePermission('purchases.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const po = await db.savePurchaseOrderFull(
      { ...req.body, id: req.params.id },
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, purchaseOrder: po });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/purchase-orders/:id/cancel', requirePermission('purchases.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const po = await db.cancelPurchaseOrder(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, purchaseOrder: po });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/purchase-orders/:id/archive', requirePermission('purchases.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const po = await db.archivePurchaseOrder(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, purchaseOrder: po });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/purchase-orders/:id/restore', requirePermission('purchases.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const po = await db.restorePurchaseOrder(
      req.params.id,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, purchaseOrder: po });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/erp/expenses', requirePermission('expenses.manage'), (req, res) => {
  res.json(db.getExpenses());
});

app.post('/api/erp/expenses', requirePermission('expenses.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const expense = await db.addExpense(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    res.status(201).json({ success: true, expense });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/erp/expenses/:id', requirePermission('expenses.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const expense = await db.updateExpense(
      req.params.id,
      req.body,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, expense });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/expenses/:id/void', requirePermission('expenses.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const expense = await db.voidExpense(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, expense });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/expenses/:id/restore', requirePermission('expenses.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const expense = await db.restoreExpense(
      req.params.id,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, expense });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/erp/payments', requirePermission('accounting.manage'), (req, res) => {
  res.json(db.getPaymentEntries());
});

app.post('/api/erp/payments', requirePermission('accounting.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const entry = await db.recordPaymentEntry(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    res.status(201).json({ success: true, payment: entry });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/erp/payments/:id', requirePermission('accounting.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const payment = await db.updatePaymentEntry(
      req.params.id,
      req.body,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, payment });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/payments/:id/reverse', requirePermission('accounting.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.reversePaymentEntry(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/erp/credit-debit-notes', requirePermission('accounting.manage'), (req, res) => {
  res.json(db.getCreditDebitNotes());
});

app.post('/api/erp/credit-debit-notes', requirePermission('accounting.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const note = await db.createCreditDebitNote(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    res.status(201).json({ success: true, note });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/erp/credit-debit-notes/:id', requirePermission('accounting.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const note = await db.updateCreditDebitNote(
      req.params.id,
      req.body,
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, note });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/credit-debit-notes/:id/cancel', requirePermission('accounting.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const note = await db.cancelCreditDebitNote(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, note });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/erp/stock-movements', requireAnyPermission(['inventory.manage', 'products.view']), (req, res) => {
  res.json(db.getStockMovements());
});

app.post('/api/erp/stock-adjust', requirePermission('inventory.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const moveType = String(req.body?.movementType || '');
    if (
      (moveType === 'Manual Adjustment' || moveType === 'Opening Stock') &&
      !hasEmployeePermission(session, 'inventory.adjust')
    ) {
      res.status(403).json({
        error: 'Access denied. Permission "inventory.adjust" is required for manual stock or opening stock adjustments.',
      });
      return;
    }
    const result = await db.recordAuditedStockAdjustment(req.body, session?.name || 'Accountant', session?.role || 'accountant');
    broadcastAdminRealtime('stock:updated', session?.name || 'Accountant', {
      entityId: result.product.id,
      entityLabel: result.product.sku,
      action: String(req.body?.movementType || 'adjustment'),
    });
    broadcastAdminRealtime('product:updated', session?.name || 'Accountant', {
      entityId: result.product.id,
      entityLabel: result.product.sku,
      action: 'stock_changed',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/erp/stock-movements/:id/reverse', requirePermission('inventory.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.reverseStockMovement(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    broadcastAdminRealtime('stock:updated', session?.name || 'Accountant', {
      entityId: (result as any)?.product?.id || req.params.id,
      entityLabel: (result as any)?.product?.sku,
      action: 'reversed',
    });
    broadcastAdminRealtime('product:updated', session?.name || 'Accountant', {
      entityId: (result as any)?.product?.id || req.params.id,
      action: 'stock_reversed',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Admin Customer Master Records (View, Edit, Status, Archive, Restore)
// RBAC: view = customers.view (Super Admin, Sales Manager, Accounts);
// edit = customers.manage (Super Admin, Sales Manager); status/delete = super_admin only.
app.get('/api/admin/customers', requirePermission('customers.view'), (_req, res) => {
  res.json(db.listAdminCustomers());
});

app.put('/api/admin/customers/:id', requirePermission('customers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    // Strip privileged fields from the general edit payload to prevent accidental escalation.
    const body = { ...(req.body || {}) };
    delete body.accountStatus;
    delete body.passwordHash;
    delete body.password;
    delete body.archived;
    delete body.archivedAt;
    delete body.archivedBy;
    delete body.archiveReason;
    delete body.isActive;
    const customer = await db.updateAdminCustomer(
      req.params.id,
      body,
      session?.name || 'Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, customer });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Change account status: Active / Inactive / Suspended / Pending Verification / Deleted / Archived
// Restricted to Super Admin (governance operation).
app.post('/api/admin/customers/:id/status', requirePermission('customers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can change customer account status.' });
      return;
    }
    const allowed: CustomerAccountStatus[] = ['Active', 'Inactive', 'Suspended', 'Pending Verification', 'Deleted / Archived'];
    const status = String(req.body?.status || '') as CustomerAccountStatus;
    if (!allowed.includes(status)) {
      res.status(400).json({ error: `Invalid status. Allowed: ${allowed.join(', ')}` });
      return;
    }
    const customer = await db.setAdminCustomerStatus(
      req.params.id,
      status,
      String(req.body?.reason || ''),
      session?.name || 'Super Admin',
      'super_admin'
    );
    res.json({ success: true, customer });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Archive (soft delete) — Super Admin only. Financial/order/invoice/payment records are preserved.
app.post('/api/admin/customers/:id/archive', requirePermission('customers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can archive customer accounts.' });
      return;
    }
    const customer = await db.archiveAdminCustomer(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Super Admin',
      'super_admin'
    );
    res.json({ success: true, customer });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/customers/:id/restore', requirePermission('customers.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can restore customer accounts.' });
      return;
    }
    const customer = await db.restoreAdminCustomer(
      req.params.id,
      session?.name || 'Super Admin',
      'super_admin'
    );
    res.json({ success: true, customer });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Admin Order Permitted Details Edit & Controlled Cancellation
app.put('/api/orders/:id/details', requirePermission('orders.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const order = await db.updateAdminOrderDetails(
      req.params.id,
      req.body || {},
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/orders/:id/cancel', requirePermission('orders.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const order = await db.cancelAdminOrder(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Sales Manager',
      session?.role || 'sales_manager'
    );
    res.json({ success: true, order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Customer: "Delete order" from their own Order History.
// Soft deletion only: the record, invoice and payment data stay intact for staff/audit
// and the order is simply hidden from the customer's own order list. Owner-only.
//
// Rules (validated server-side, never trusted from the client):
//   • authenticated customer and the order's owner (email match) are required;
//   • orders already shipped/dispatched, in transit, delivered, completed, confirmed,
//     processing, invoiced, paid or under payment verification can NOT be deleted —
//     the API answers 409 with a clear message and the UI shows it;
//   • an order with an active complaint can NOT be deleted (evidence must be kept);
//   • the customer-deletion permission toggles must be enabled by the admin.
app.delete('/api/orders/:id/customer', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    if (isEmployeeSession(session)) {
      // Staff should use the admin delete path (DELETE /api/orders/:id).
      res.status(400).json({ error: 'Use the admin order deletion for staff accounts.' });
      return;
    }
    if (!session || session.role !== 'customer') {
      res.status(403).json({ error: 'Only the customer who placed the order can delete it.' });
      return;
    }
    const cmpSettings = db.complaints.getSettings();
    if (!cmpSettings.customerDeletionPermissions.allowCustomerHideOrders || !cmpSettings.deletionPermissions.allowCustomerHide) {
      res.status(403).json({ error: 'Deleting orders from your Order History is currently disabled by the administrator.' });
      return;
    }
    const targetOrder = db.getOrderById(req.params.id);
    if (!targetOrder) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    // Ownership check: a customer can never delete another customer's order.
    if (!isCustomerOrderOwner(targetOrder, String(session.email || ''))) {
      res.status(403).json({ error: 'Access denied. You can only delete your own orders.' });
      return;
    }
    // Business rule: shipped / completed / confirmed / invoiced orders cannot be deleted.
    const blockReason = db.getCustomerOrderDeleteBlockReason(targetOrder);
    if (blockReason) {
      res.status(409).json({ error: blockReason, blocked: true, orderStatus: targetOrder.orderStatus });
      return;
    }
    // Customers cannot remove an order from history while an active complaint is open on it.
    const activeComplaint = db.complaints
      .listComplaintsForCustomer(session.email || '')
      .some((c) => c.orderId === targetOrder.id && !['resolved', 'rejected', 'closed'].includes(c.status));
    if (activeComplaint) {
      res.status(409).json({
        error: 'This order has an active complaint. Evidence must be preserved until the complaint is resolved or closed.',
      });
      return;
    }
    const result = await db.deleteOrderForCustomer(
      req.params.id,
      String(session.email || ''),
      session.name || 'Customer'
    );
    orderRealtimeHub.broadcast({
      type: 'order:hidden_for_customer' as any,
      order: { ...targetOrder },
      customerEmail: String(session.email || '').toLowerCase(),
      actorName: session.name || 'Customer',
      timestamp: new Date().toISOString(),
    } as any);
    res.json({ success: true, ...result });
  } catch (err: any) {
    const message = err?.message || 'Could not delete the order.';
    res.status(400).json({ error: message });
  }
});

// Customer: restore a previously hidden order back into their Order History.
app.post('/api/orders/:id/customer/restore', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    if (isEmployeeSession(session)) {
      res.status(400).json({ error: 'Use the admin route for staff accounts.' });
      return;
    }
    const result = await db.restoreHiddenOrderForCustomer(
      req.params.id,
      String(session.email || ''),
      session.name || 'Customer'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not restore the order.' });
  }
});

// Permanently delete a sales order (hard delete).
// SUPER_ADMIN may delete ANY order in ANY status (Pending Payment, Payment Submitted,
// Confirmed, Processing, Dispatched, Delivered, Cancelled, Failed…) — dependent records
// (invoices, payment txns, challans, ledger entries) are removed/detached in the same
// atomic db mutation. Other staff (orders.manage) can only delete orders with no linked
// GST invoice (the invoice guard is enforced inside db.deleteAdminOrder).
app.delete('/api/orders/:id', requirePermission('orders.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const reason = String(req.query.reason || req.body?.reason || '');
    const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
    const result = await db.deleteAdminOrder(
      req.params.id,
      reason,
      session?.name || 'Sales Manager',
      isSuperAdmin ? 'super_admin' : session?.role || 'sales_manager'
    );
    broadcastAdminRealtime('catalogue:updated', session?.name || 'Super Admin', {
      entityId: req.params.id,
      entityLabel: result.orderNumber,
      action: 'order_deleted',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Bulk permanent delete (SUPER_ADMIN only) — used by the Sales Orders "Delete Selected" /
// "Delete Duplicate" helper. Accepts up to 200 order ids; runs the same per-order hard
// delete + dependent cleanup; never throws on one bad id (returns per-id results).
app.post('/api/orders/bulk-delete', requirePermission('orders.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isSuperAdmin = session?.role === 'super_admin' || session?.role === 'admin';
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can bulk-delete sales orders.' });
      return;
    }
    const rawIds: unknown[] = Array.isArray(req.body?.orderIds) ? (req.body.orderIds as unknown[]) : [];
    const ids: string[] = Array.from(
      new Set(rawIds.map((x) => String(x || '').trim()).filter((s) => s.length > 0))
    ).slice(0, 200);
    if (ids.length === 0) {
      res.status(400).json({ error: 'No order ids provided.' });
      return;
    }
    const reason = String(req.body?.reason || 'Bulk delete / duplicate cleanup by Super Admin');
    const deleted: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of ids) {
      try {
        const r = await db.deleteAdminOrder(id, reason, session?.name || 'Super Admin', 'super_admin');
        deleted.push(r.orderNumber || id);
      } catch (e: any) {
        failed.push({ id, error: e?.message || 'Delete failed' });
      }
    }
    if (deleted.length > 0) {
      broadcastAdminRealtime('catalogue:updated', session?.name || 'Super Admin', { action: 'orders_bulk_deleted' });
    }
    res.json({ success: true, deletedCount: deleted.length, deleted, failed });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Bulk delete failed.' });
  }
});

// Centralized Record History & Linked-Record Policy Inspection (Strict RBAC per Entity Type)
app.get('/api/admin/record-history', requireEmployeeAuth, (req, res) => {
  const session = (req as any).authSession;
  const entityType = req.query.entityType ? (String(req.query.entityType) as RecordEntityType) : undefined;
  const entityId = req.query.entityId ? String(req.query.entityId) : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 100;

  if (entityType) {
    const reqPerms = getRequiredPermissionsForRecordAction(entityType, 'history');
    const allowed =
      hasEmployeePermission(session, 'audit.view') ||
      reqPerms.some((p) => hasEmployeePermission(session, p as EmployeePermission));
    if (!allowed) {
      res.status(403).json({ error: 'Access denied for this record history.' });
      return;
    }
  } else if (!hasEmployeePermission(session, 'audit.view')) {
    res.status(403).json({ error: 'Global record history requires audit.view permission.' });
    return;
  }

  res.json(db.getRecordHistory({ entityType, entityId, limit }));
});

app.get('/api/admin/records/:entityType/:id/links', requireEmployeeAuth, (req, res) => {
  const session = (req as any).authSession;
  const entityType = String(req.params.entityType) as RecordEntityType;
  const reqPerms = getRequiredPermissionsForRecordAction(entityType, 'view');
  const allowed =
    hasEmployeePermission(session, 'audit.view') ||
    reqPerms.some((p) => hasEmployeePermission(session, p as EmployeePermission));
  if (!allowed) {
    res.status(403).json({ error: 'Access denied for inspecting this record.' });
    return;
  }

  const summary = db.getRecordLinkSummary(entityType, req.params.id);
  if (!summary) {
    res.status(404).json({ error: 'Record not found.' });
    return;
  }
  res.json(summary);
});

app.get('/api/erp/financial-summary', requirePermission('reports.financial'), (req, res) => {
  res.json(db.getFinancialSummary());
});

// ERP & Dashboard Overview Metrics (Authenticated employees)
app.get('/api/erp/metrics', requireEmployeeAuth, (req, res) => {
  res.json(db.getMetrics());
});

// E-Way Bill Management (Official Portal + Server-Only NIC/GSP API Layer)
app.get('/api/eway-bills/config-status', requirePermission('ewaybill.manage'), (req, res) => {
  res.json(db.getEWayBillConfigStatus());
});

app.put('/api/eway-bills/rules', requirePermission('ewaybill.config'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const rules = await db.updateEWayBillRules(req.body || {}, session?.name || 'Super Admin', session?.role || 'super_admin');
    res.json({ success: true, rules });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/eway-bills', requirePermission('ewaybill.manage'), (req, res) => {
  res.json(db.getEWayBills());
});

app.post('/api/eway-bills/generate', requirePermission('ewaybill.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { payload, saveAsPendingIfUnconfigured = true } = req.body || {};
    if (!payload) {
      res.status(400).json({ error: 'E-Way Bill payload is required.' });
      return;
    }
    const result = await db.submitEWayBillRequest(
      payload,
      { saveAsPendingIfUnconfigured: Boolean(saveAsPendingIfUnconfigured) },
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/eway-bills/:id/part-b', requirePermission('ewaybill.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const record = await db.updateEWayBillPartB(req.params.id, req.body || {}, session?.name || 'Accountant', session?.role || 'accountant');
    res.json({ success: true, record });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/eway-bills/:id/cancel', requirePermission('ewaybill.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const record = await db.cancelEWayBill(
      req.params.id,
      String(req.body?.reason || ''),
      session?.name || 'Accountant',
      session?.role || 'accountant'
    );
    res.json({ success: true, record });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Super Admin: Employee, Role, Permission, Login History & Database Backup
app.get('/api/admin/employees', requirePermission('employees.manage'), (req, res) => {
  res.json(db.getEmployees());
});

app.post('/api/admin/employees', requirePermission('employees.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const employee = await db.createEmployee(req.body || {}, session?.name || 'Super Admin');
    res.status(201).json({ success: true, employee });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/employees/:id', requirePermission('employees.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const employee = await db.updateEmployee(req.params.id, req.body || {}, session?.name || 'Super Admin');
    if (!employee) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    res.json({ success: true, employee });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/employees/:id/reset-password', requirePermission('employees.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const ok = await db.resetEmployeePasswordByAdmin(
      req.params.id,
      String(req.body?.newPassword || ''),
      session?.name || 'Super Admin'
    );
    if (!ok) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/admin/login-history', requirePermission('employees.manage'), (req, res) => {
  res.json(db.getLoginHistory());
});

app.get('/api/admin/backup', requirePermission('backup.manage'), (req, res) => {
  const backup = db.getSafeDatabaseBackup();
  res.setHeader('Content-Disposition', `attachment; filename="kitchkraft-backup-${new Date().toISOString().split('T')[0]}.json"`);
  res.json(backup);
});

// Audit Logs (Super Admin / Authorized Audit View Only)
app.get('/api/audit-logs', requirePermission('audit.view'), (req, res) => {
  res.json(db.getAuditLogs());
});

// --- Client Testimonials Management (Verified Hospitality & Industrial Clients) ---
app.get('/api/testimonials', (_req, res) => {
  res.json(db.getPublicTestimonials());
});

app.get('/api/admin/testimonials', requirePermission('testimonials.manage'), (_req, res) => {
  res.json(db.getAdminTestimonials());
});

app.post('/api/admin/testimonials', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const testimonial = await db.createTestimonial(
      req.body || {},
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.status(201).json({ success: true, testimonial });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create testimonial.' });
  }
});

app.put('/api/admin/testimonials/:id', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const testimonial = await db.updateTestimonial(
      req.params.id,
      req.body || {},
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, testimonial });
  } catch (err: any) {
    const status = String(err.message || '').toLowerCase().includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message || 'Failed to update testimonial.' });
  }
});

app.patch('/api/admin/testimonials/:id/status', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { status, showOnHomepage } = req.body || {};
    const testimonial = await db.setTestimonialStatus(
      req.params.id,
      status,
      typeof showOnHomepage === 'boolean' ? showOnHomepage : undefined,
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, testimonial });
  } catch (err: any) {
    const code = String(err.message || '').toLowerCase().includes('not found') ? 404 : 400;
    res.status(code).json({ error: err.message || 'Failed to update testimonial status.' });
  }
});

app.post('/api/admin/testimonials/:id/archive', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const testimonial = await db.archiveTestimonial(
      req.params.id,
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, testimonial });
  } catch (err: any) {
    const code = String(err.message || '').toLowerCase().includes('not found') ? 404 : 400;
    res.status(code).json({ error: err.message || 'Failed to archive testimonial.' });
  }
});

app.post('/api/admin/testimonials/:id/restore', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const testimonial = await db.restoreTestimonial(
      req.params.id,
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, testimonial });
  } catch (err: any) {
    const code = String(err.message || '').toLowerCase().includes('not found') ? 404 : 400;
    res.status(code).json({ error: err.message || 'Failed to restore testimonial.' });
  }
});

app.delete('/api/admin/testimonials/:id', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const deleted = await db.deleteTestimonial(
      req.params.id,
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, ...deleted });
  } catch (err: any) {
    const code = String(err.message || '').toLowerCase().includes('not found') ? 404 : 400;
    res.status(code).json({ error: err.message || 'Failed to delete testimonial.' });
  }
});

app.put('/api/admin/testimonials-reorder', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const testimonials = await db.reorderTestimonials(
      req.body?.orderedIds,
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, testimonials });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to reorder testimonials.' });
  }
});

app.put('/api/admin/testimonials-settings', requirePermission('testimonials.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const settings = await db.updateTestimonialsSettings(
      req.body || {},
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update testimonial settings.' });
  }
});

// --- Trusted Brands (Home Page "Trusted by Leading Brands" slider) ---
app.get('/api/trusted-brands', (_req, res) => {
  try {
    res.json(db.getPublicTrustedBrandsBundle());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load brands.' });
  }
});

app.get('/api/admin/trusted-brands', requirePermission('cms.global_settings'), (_req, res) => {
  try {
    res.json(db.listAdminTrustedBrands());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load brands.' });
  }
});

app.post('/api/admin/trusted-brands', requirePermission('cms.global_settings'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const brand = await db.createTrustedBrand(req.body || {}, session?.name || 'Super Admin', session?.role || 'super_admin');
    res.status(201).json({ success: true, brand });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create brand.' });
  }
});

app.put('/api/admin/trusted-brands/:id', requirePermission('cms.global_settings'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const brand = await db.updateTrustedBrand(req.params.id, req.body || {}, session?.name || 'Super Admin', session?.role || 'super_admin');
    res.json({ success: true, brand });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update brand.' });
  }
});

app.delete('/api/admin/trusted-brands/:id', requirePermission('cms.global_settings'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.deleteTrustedBrand(req.params.id, session?.name || 'Super Admin', session?.role || 'super_admin');
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to delete brand.' });
  }
});

app.put('/api/admin/trusted-brands-reorder', requirePermission('cms.global_settings'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const brands = await db.reorderTrustedBrands(Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [], session?.name || 'Super Admin', session?.role || 'super_admin');
    res.json({ success: true, brands });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to reorder brands.' });
  }
});

app.put('/api/admin/trusted-brands-settings', requirePermission('cms.global_settings'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const settings = await db.updateTrustedBrandsSettings(req.body || {}, session?.name || 'Super Admin', session?.role || 'super_admin');
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update brand settings.' });
  }
});

// --- Customer Product Reviews ---
// Public: published reviews + genuine average/count for a product
app.get('/api/products/:productId/reviews', (req, res) => {
  try {
    const data = db.getPublicProductReviews(String(req.params.productId || ''));
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load product reviews.' });
  }
});

// Customer: server-authoritative post-delivery review eligibility for one product
app.get('/api/customer/products/:productId/review-eligibility', requireAuthenticatedUser, (req, res) => {
  try {
    const session = (req as any).authSession;
    if (!session || session.role !== 'customer') {
      res.status(403).json({ error: 'Customer login required.' });
      return;
    }
    res.json(db.getCustomerDeliveryEligibility(session.userId, String(req.params.productId || '')));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to verify review eligibility.' });
  }
});

// Public summaries for a batch of product ids (product catalog star display)
app.post('/api/products/review-summaries', (req, res) => {
  try {
    const ids: string[] = Array.isArray(req.body?.productIds) ? req.body.productIds.map((x: any) => String(x)) : [];
    res.json(db.getPublicReviewSummaries(ids));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load review summaries.' });
  }
});

// Customer: submit a review (must be authenticated as customer; verified purchase computed server-side)
app.post('/api/products/:productId/reviews', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    if (!session || session.role !== 'customer') {
      res.status(403).json({ error: 'Please log in as a customer to submit a product review.' });
      return;
    }
    const productId = String(req.params.productId || '');
    const body = req.body || {};
    const images = Array.isArray(body.images)
      ? body.images.map((img: any) => ({ url: String(img?.url || ''), fileName: img?.fileName, sizeBytes: img?.sizeBytes }))
      : [];
    const result = await db.submitProductReview(session.userId, {
      productId,
      rating: Number(body.rating),
      title: body.title,
      reviewText: body.reviewText,
      images,
    });
    if (!result.success) {
      res.status(400).json({ error: result.error || 'Could not submit review.' });
      return;
    }
    res.status(201).json({ success: true, review: result.review });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not submit review.' });
  }
});

// Customer: edit own review
app.put('/api/products/reviews/:reviewId', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    if (!session || session.role !== 'customer') {
      res.status(403).json({ error: 'Customer login required.' });
      return;
    }
    const body = req.body || {};
    const result = await db.updateOwnProductReview(session.userId, String(req.params.reviewId || ''), {
      rating: Number(body.rating),
      title: body.title,
      reviewText: body.reviewText,
      images: Array.isArray(body.images) ? body.images : undefined,
    });
    if (!result.success) {
      res.status(400).json({ error: result.error || 'Could not update review.' });
      return;
    }
    res.json({ success: true, review: result.review });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not update review.' });
  }
});

// Customer: view own reviews
app.get('/api/customer/my-reviews', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    if (!session || session.role !== 'customer') {
      res.status(403).json({ error: 'Customer login required.' });
      return;
    }
    res.json({ reviews: db.listCustomerProductReviews(session.userId) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load your reviews.' });
  }
});

// --- Admin: Customer Product Reviews Manager ---
// View: existing review-related CMS perms; moderation: Super Admin / testimonials.manage (Sales Manager may respond only).
const REVIEW_VIEW_PERMS: EmployeePermission[] = ['testimonials.manage', 'cms.manage', 'cms.global_settings', 'orders.manage', 'products.view'];

app.get('/api/admin/product-reviews', requireAnyPermission(REVIEW_VIEW_PERMS), (req, res) => {
  try {
    const session = (req as any).authSession;
    const canModerate =
      session?.role === 'super_admin' || session?.role === 'admin' || hasEmployeePermission(session, 'testimonials.manage');
    const canRespond =
      canModerate || hasEmployeePermission(session, 'orders.manage') || (session?.role === 'sales_manager') === true;
    const status = req.query.status ? String(req.query.status) : undefined;
    const verified = req.query.verified ? String(req.query.verified) : undefined;
    const rating = req.query.rating ? Number(req.query.rating) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const data = db.listAdminProductReviews({ status, verified, rating, search });
    res.json({ ...data, permissions: { canModerate, canRespond } });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load reviews.' });
  }
});

app.post('/api/admin/product-reviews/:id/:action', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const action = String(req.params.action || '');
    const isSuper = session?.role === 'super_admin' || session?.role === 'admin';
    const canModerate = isSuper || hasEmployeePermission(session, 'testimonials.manage');
    const canRespond = canModerate || session?.role === 'sales_manager' || hasEmployeePermission(session, 'orders.manage');
    const allowed = ['publish', 'reject', 'hide', 'unhide', 'report', 'delete', 'restore', 'respond', 'edit'];
    if (!allowed.includes(action)) {
      res.status(400).json({ error: 'Invalid review action.' });
      return;
    }
    if (action === 'respond') {
      if (!canRespond) {
        res.status(403).json({ error: 'You do not have permission to respond to reviews.' });
        return;
      }
    } else if (!canModerate) {
      res.status(403).json({ error: 'Only Super Admin / authorized CMS managers can moderate reviews.' });
      return;
    }
    if ((action === 'delete' || action === 'restore') && !isSuper && !hasEmployeePermission(session, 'testimonials.manage')) {
      res.status(403).json({ error: 'Deletion / restoration requires higher authorization.' });
      return;
    }
    const review = await db.moderateProductReview(
      String(req.params.id),
      action as any,
      {
        reason: req.body?.reason,
        responseText: req.body?.responseText,
        rating: req.body?.rating,
        title: req.body?.title,
        reviewText: req.body?.reviewText,
      },
      session?.name || 'Super Admin',
      session?.role || 'super_admin'
    );
    res.json({ success: true, review });
  } catch (err: any) {
    const code = String(err?.message || '').toLowerCase().includes('not found') ? 404 : 400;
    res.status(code).json({ error: err?.message || 'Failed to update review.' });
  }
});

app.delete('/api/admin/product-reviews/:id/response', requireAnyPermission(REVIEW_VIEW_PERMS), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isSuper = session?.role === 'super_admin' || session?.role === 'admin';
    const canModerate = isSuper || hasEmployeePermission(session, 'testimonials.manage') || session?.role === 'sales_manager';
    if (!canModerate) {
      res.status(403).json({ error: 'You do not have permission to delete admin responses.' });
      return;
    }
    const review = await db.deleteProductReviewResponse(String(req.params.id), session?.name || 'Super Admin', session?.role || 'super_admin');
    res.json({ success: true, review });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to delete admin response.' });
  }
});

// --- Admin / Inventory / Catalogue Real-Time Broadcast Helper ---
// Notifies every connected staff dashboard (Super Admin, Accounts, Sales Manager, Staff)
// that an administrative / product / stock / catalogue record changed, so they can refresh
// without a manual page reload. Customer-scoped sockets never receive these events.
type AdminRealtimeEventType =
  | 'staff:updated'
  | 'administration:updated'
  | 'product:updated'
  | 'stock:updated'
  | 'catalogue:updated';

function broadcastAdminRealtime(
  type: AdminRealtimeEventType,
  actorName: string,
  meta?: { entityId?: string; entityLabel?: string; action?: string }
): void {
  try {
    orderRealtimeHub.broadcast({
      type,
      actorName,
      timestamp: new Date().toISOString(),
      ...(meta ? ({ ...meta } as any) : {}),
    } as any);
  } catch {
    // Real-time notification is best-effort; never fail the API request because of it.
  }
}

// --- Auth Helpers & Strict Server-Side RBAC Middleware ---
function extractBearerToken(req: express.Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function isEmployeeSession(session: any): boolean {
  return Boolean(
    session &&
      (session.role === 'super_admin' ||
        session.role === 'sales_manager' ||
        session.role === 'accountant' ||
        session.role === 'admin')
  );
}

function requireAuthenticatedUser(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const session = db.getSessionByToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please log in to continue.' });
    return;
  }
  (req as any).authSession = session;
  next();
}

function requireEmployeeAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const session = db.getSessionByToken(token);
  if (!session) {
    res.status(401).json({ error: 'Employee authentication required. Your session may have expired.' });
    return;
  }
  if (!isEmployeeSession(session)) {
    res.status(403).json({ error: 'Access denied. Authorized KitchKraft staff role required.' });
    return;
  }
  (req as any).authSession = session;
  next();
}

function requirePermission(permission: EmployeePermission) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = extractBearerToken(req);
    const session = db.getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Authentication required. Please sign in again.' });
      return;
    }
    if (!isEmployeeSession(session)) {
      res.status(403).json({ error: 'Access denied. Employee authorization required.' });
      return;
    }
    if (!hasEmployeePermission(session, permission)) {
      res.status(403).json({
        error: `Access denied. Your role (${session.role}) does not have permission "${permission}".`,
      });
      return;
    }
    (req as any).authSession = session;
    next();
  };
}

function requireAnyPermission(permissions: EmployeePermission[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = extractBearerToken(req);
    const session = db.getSessionByToken(token);
    if (!session) {
      res.status(401).json({ error: 'Authentication required. Please sign in again.' });
      return;
    }
    if (!isEmployeeSession(session)) {
      res.status(403).json({ error: 'Access denied. Employee authorization required.' });
      return;
    }
    const allowed = permissions.some((p) => hasEmployeePermission(session, p));
    if (!allowed) {
      res.status(403).json({
        error: `Access denied. Your role (${session.role}) is not authorized for this action.`,
      });
      return;
    }
    (req as any).authSession = session;
    next();
  };
}

function requireAdminAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const session = db.getSessionByToken(token);
  if (!session) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  if (session.role !== 'super_admin' && session.role !== 'admin') {
    res.status(403).json({ error: 'Access denied. Super Admin authorization required.' });
    return;
  }
  (req as any).authSession = session;
  next();
}

function requireStaffAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const session = db.getSessionByToken(token);
  if (!session || session.role !== 'staff') {
    res.status(401).json({ error: 'Staff authentication required. Please sign in through Staff Site Login.' });
    return;
  }
  const liveCheck = db.validateLiveStaffSession(session);
  if (!liveCheck.valid || !liveCheck.staff) {
    if (token) {
      db.revokeSessionToken(token).catch(() => {});
    }
    res.status(403).json({
      error: liveCheck.reason || 'Your Website Staff Login access has been revoked or changed by Super Admin.',
    });
    return;
  }
  (req as any).staffSession = session;
  (req as any).staffProfile = liveCheck.staff;
  next();
}

// Authentication endpoints
app.post('/api/auth/login', authLoginRateLimiter, async (req, res) => {
  try {
    const rawIdentifier = String(req.body?.identifier || req.body?.email || '').trim();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!rawIdentifier) {
      res.status(400).json({ error: 'Registered email or mobile number is required.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Account password is required to sign in.' });
      return;
    }

    const result = await db.loginCustomer(rawIdentifier, password);
    if (!result.success || !result.user || !result.token) {
      res.status(401).json({ error: result.error || 'Login failed' });
      return;
    }

    res.json({
      success: true,
      user: result.user,
      token: result.token,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/register', authLoginRateLimiter, async (req, res) => {
  try {
    const { fullName, email, phone, password, companyName, gstin } = req.body || {};
    if (!email || !fullName) {
      res.status(400).json({ error: 'Name and email are required.' });
      return;
    }
    if (!password || String(password).trim().length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const result = await db.registerCustomer({
      fullName,
      email,
      phone,
      password,
      companyName,
      gstin,
    });

    if (!result.success || !result.user || !result.token) {
      res.status(400).json({ error: result.error || 'Registration failed' });
      return;
    }

    res.json({
      success: true,
      user: result.user,
      token: result.token,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/google', authLoginRateLimiter, requireFirebaseAuth, async (req, res) => {
  const firebaseUser = (req as FirebaseAuthRequest).firebaseUser;
  const signInProvider = firebaseUser?.firebase?.sign_in_provider;
  const email = typeof firebaseUser?.email === 'string' ? firebaseUser.email : '';
  if (signInProvider !== 'google.com' || !email || firebaseUser?.email_verified !== true) {
    res.status(401).json({ error: 'Use a verified Google account to continue.' });
    return;
  }

  try {
    const result = await db.loginCustomerWithGoogle(
      email,
      typeof firebaseUser.name === 'string' ? firebaseUser.name : ''
    );
    if (!result.success || !result.user || !result.token) {
      res.status(401).json({ error: result.error || 'Google sign-in failed.' });
      return;
    }

    res.json({ success: true, user: result.user, token: result.token });
  } catch {
    res.status(500).json({ error: 'Google sign-in could not be completed. Please try again.' });
  }
});

app.post('/api/auth/customer-password-reset/request', passwordResetRateLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!validateRecipientEmail(email).valid) {
    res.status(400).json({ error: 'Enter the email address registered to your customer account.' });
    return;
  }
  if (!isInquiryEmailTransportConfigured()) {
    res.status(503).json({
      error: 'Password reset email is not configured. Please contact KitchKraft support.',
    });
    return;
  }

  try {
    const reset = await db.createCustomerPasswordReset(email);
    if (!reset) {
      res.json({
        success: true,
        message: 'If a customer account matches that email, a reset code will be sent.',
      });
      return;
    }

    const delivery = await sendCustomerPasswordResetEmail({
      recipientEmail: reset.recipientEmail,
      recipientName: reset.recipientName,
      code: reset.code,
    });
    if (!delivery.sent) {
      await db.cancelCustomerPasswordReset(email, reset.requestId);
      console.error('Customer password reset email delivery failed:', delivery.error);
      res.status(502).json({
        error: 'We could not send the reset email. Please try again later or contact support.',
      });
      return;
    }

    res.json({
      success: true,
      message: 'If a customer account matches that email, a reset code will be sent.',
    });
  } catch {
    res.status(500).json({ error: 'Could not request a password reset. Please try again later.' });
  }
});

app.post('/api/auth/customer-password-reset/complete', passwordResetRateLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!validateRecipientEmail(email).valid || !/^\d{6}$/.test(code) || newPassword.length < 6) {
    res.status(400).json({
      error: 'Enter the registered email, six-digit reset code, and a password of at least 6 characters.',
    });
    return;
  }

  try {
    const result = await db.completeCustomerPasswordReset(email, code, newPassword);
    if (!result.success) {
      res.status(400).json({ error: result.error || 'Password reset failed.' });
      return;
    }
    res.json({
      success: true,
      message: 'Password updated. You can now sign in with your new password.',
    });
  } catch {
    res.status(500).json({ error: 'Password reset could not be completed. Please try again later.' });
  }
});

app.post('/api/auth/admin-login', authLoginRateLimiter, async (req, res) => {
  try {
    const identifier = String(req.body.identifier || req.body.email || '').trim();
    const password = String(req.body.password || '');
    const rawRole = String(req.body.selectedRole || req.body.role || '').trim();

    const validRoles: EmployeeRole[] = ['super_admin', 'sales_manager', 'accountant'];
    if (!validRoles.includes(rawRole as EmployeeRole)) {
      res.status(400).json({
        error: 'Please select a valid employee login role: Super Admin, Sales Manager, or Accountant.',
      });
      return;
    }
    if (!identifier || !password) {
      res.status(400).json({ error: 'Employee email/username/mobile and password are required.' });
      return;
    }

    const result = await db.authenticateEmployee(identifier, password, rawRole as EmployeeRole, {
      ipAddress: req.ip || (req.headers['x-forwarded-for'] as string) || 'local',
      userAgent: req.headers['user-agent'] || '',
    });

    if (!result.success || !result.user || !result.token) {
      res.status(result.statusCode || 401).json({ error: result.error || 'Authentication failed.' });
      return;
    }

    res.json({
      success: true,
      user: result.user,
      token: result.token,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/admin-forgot-password', passwordResetRateLimiter, async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    if (!identifier) {
      res.status(400).json({ error: 'Enter your registered employee email, username, or mobile number.' });
      return;
    }
    const result = await db.requestEmployeePasswordReset(identifier);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/admin-reset-password', passwordResetRateLimiter, async (req, res) => {
  try {
    const { identifier, code, newPassword } = req.body || {};
    const result = await db.completeEmployeePasswordReset(
      String(identifier || ''),
      String(code || ''),
      String(newPassword || '')
    );
    if (!result.success) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ success: true, message: 'Password updated successfully. You may now sign in with your new password.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    await db.recordStaffLogoutByToken(token);
    await db.revokeSessionToken(token);
  }
  res.json({ success: true, loggedOut: true });
});

app.get('/api/auth/me', requireAuthenticatedUser, async (req, res) => {
  const session = (req as any).authSession;
  if (session.role === 'staff') {
    const live = db.validateLiveStaffSession(session);
    if (!live.valid || !live.staff) {
      const token = extractBearerToken(req);
      if (token) await db.revokeSessionToken(token);
      res.status(401).json({ error: live.reason || 'Staff access revoked.' });
      return;
    }
    res.json({
      success: true,
      user: {
        id: live.staff.id,
        name: live.staff.fullName,
        username: live.staff.loginUsername || live.staff.employeeCode,
        email: live.staff.email || '',
        phone: live.staff.mobile,
        role: 'staff',
        staffRecordId: live.staff.id,
        employeeCode: live.staff.employeeCode,
        department: live.staff.department,
        designation: live.staff.designation,
        workLocation: live.staff.workLocation,
        selectedWorkLocation: session.selectedWorkLocation || live.staff.workLocation,
        staffSelfPermissions: live.staff.selfPermissions,
        staffLoginHistoryId: session.staffLoginHistoryId,
        profilePhotoUrl: live.staff.photoUrl,
        fullName: live.staff.fullName,
        loginDisplayName: live.staff.fullName,
        lastLoginAt: live.staff.lastLoginAt,
        profileUpdatedAt: live.staff.updatedAt,
        sessionExpiresAt: session.expiresAt,
      },
    });
    return;
  }
  res.json({
    success: true,
    user: {
      id: session.userId,
      name: session.loginDisplayName || session.name,
      fullName: session.fullName || session.name,
      loginDisplayName: session.loginDisplayName || session.name,
      username: session.username,
      email: session.email,
      phone: session.phone,
      companyName: session.companyName,
      gstin: session.gstin,
      department: session.department,
      designation: session.designation,
      profilePhotoUrl: session.profilePhotoUrl,
      lastLoginAt: session.lastLoginAt,
      profileUpdatedAt: session.profileUpdatedAt,
      role: session.role,
      permissions: session.permissions,
      restrictedModules: session.restrictedModules,
      sessionExpiresAt: session.expiresAt,
    },
  });
});

// --- Unified Self-Service User Profile API (Super Admin, Sales Manager, Accounts, Staff, Customer) ---
// Strictly scoped to the authenticated session's own unique userId — never returns another user's profile.
app.get('/api/profile/me', requireAuthenticatedUser, (req, res) => {
  try {
    const session = (req as any).authSession;
    const profile = db.userProfiles.getProfileById(session.userId);
    if (!profile) {
      res.status(404).json({ error: 'Profile record not found for your account.' });
      return;
    }
    const activity = db.userProfiles.getActivityTimeline(session.userId);
    res.json({ success: true, profile, activity });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Unable to load profile.' });
  }
});

app.put('/api/profile/me', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const profile = await db.userProfiles.updateOwnProfile(session, req.body || {});
    const activity = db.userProfiles.getActivityTimeline(session.userId);
    res.json({ success: true, profile, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to update profile.' });
  }
});

app.post('/api/profile/me/photo', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { fileName, dataBase64, mimeType } = req.body || {};
    const result = await db.userProfiles.uploadProfilePhoto(
      session.userId,
      { fileName, dataBase64, mimeType },
      { name: session.loginDisplayName || session.name, role: session.role }
    );
    const activity = db.userProfiles.getActivityTimeline(session.userId);
    res.json({ success: true, ...result, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to upload profile photo.' });
  }
});

app.delete('/api/profile/me/photo', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const profile = await db.userProfiles.removeProfilePhoto(session.userId, {
      name: session.loginDisplayName || session.name,
      role: session.role,
    });
    const activity = db.userProfiles.getActivityTimeline(session.userId);
    res.json({ success: true, profile, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to remove profile photo.' });
  }
});

// --- Admin User Profiles Management API (Strict RBAC: Super Admin or explicitly authorized admins only) ---
app.get('/api/admin/user-profiles', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'view')) {
    res.status(403).json({ error: 'Access denied. You do not have permission to view other user profiles.' });
    return;
  }
  const profiles = db.userProfiles.listAllProfiles();
  res.json({
    success: true,
    profiles,
    permissions: {
      canManage: canSessionAccessAdminProfiles(session, 'manage'),
      canStatus: canSessionAccessAdminProfiles(session, 'status'),
    },
  });
});

app.get('/api/admin/user-profiles/:userId', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'view')) {
    res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
    return;
  }
  const targetUserId = String(req.params.userId || '').trim();
  const profile = db.userProfiles.getProfileById(targetUserId);
  if (!profile) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  const activity = db.userProfiles.getActivityTimeline(targetUserId);
  res.json({ success: true, profile, activity });
});

app.put('/api/admin/user-profiles/:userId', requireAuthenticatedUser, async (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'manage')) {
    res.status(403).json({ error: 'Access denied. Permission "user_profiles.manage" required.' });
    return;
  }
  try {
    const targetUserId = String(req.params.userId || '').trim();
    const profile = await db.userProfiles.adminUpdateProfile(targetUserId, req.body || {}, {
      name: session.loginDisplayName || session.name,
      role: session.role,
    });
    const activity = db.userProfiles.getActivityTimeline(targetUserId);
    res.json({ success: true, profile, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to update user profile.' });
  }
});

app.post('/api/admin/user-profiles/:userId/photo', requireAuthenticatedUser, async (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'manage')) {
    res.status(403).json({ error: 'Access denied. Permission "user_profiles.manage" required.' });
    return;
  }
  try {
    const targetUserId = String(req.params.userId || '').trim();
    const { fileName, dataBase64, mimeType } = req.body || {};
    const result = await db.userProfiles.uploadProfilePhoto(
      targetUserId,
      { fileName, dataBase64, mimeType },
      { name: session.loginDisplayName || session.name, role: session.role }
    );
    const activity = db.userProfiles.getActivityTimeline(targetUserId);
    res.json({ success: true, ...result, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to upload user profile photo.' });
  }
});

app.delete('/api/admin/user-profiles/:userId/photo', requireAuthenticatedUser, async (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'manage')) {
    res.status(403).json({ error: 'Access denied. Permission "user_profiles.manage" required.' });
    return;
  }
  try {
    const targetUserId = String(req.params.userId || '').trim();
    const profile = await db.userProfiles.removeProfilePhoto(targetUserId, {
      name: session.loginDisplayName || session.name,
      role: session.role,
    });
    const activity = db.userProfiles.getActivityTimeline(targetUserId);
    res.json({ success: true, profile, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to remove user profile photo.' });
  }
});

app.patch('/api/admin/user-profiles/:userId/status', requireAuthenticatedUser, async (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'status')) {
    res.status(403).json({ error: 'Access denied. Permission "user_profiles.status" required.' });
    return;
  }
  try {
    const targetUserId = String(req.params.userId || '').trim();
    const isActive = Boolean(req.body?.isActive);
    const profile = await db.userProfiles.adminSetAccountStatus(targetUserId, isActive, {
      id: session.userId,
      name: session.loginDisplayName || session.name,
      role: session.role,
    });
    const activity = db.userProfiles.getActivityTimeline(targetUserId);
    res.json({ success: true, profile, activity });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to update account status.' });
  }
});

app.post('/api/admin/user-profiles/:userId/reset-password', requireAuthenticatedUser, async (req, res) => {
  const session = (req as any).authSession;
  if (!canSessionAccessAdminProfiles(session, 'manage')) {
    res.status(403).json({ error: 'Access denied. Permission "user_profiles.manage" required.' });
    return;
  }
  try {
    const targetUserId = String(req.params.userId || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    await db.userProfiles.adminResetUserPassword(targetUserId, newPassword, {
      name: session.loginDisplayName || session.name,
      role: session.role,
    });
    const activity = db.userProfiles.getActivityTimeline(targetUserId);
    res.json({
      success: true,
      message: 'Password reset successfully. Existing user sessions have been revoked.',
      activity,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to reset user password.' });
  }
});

// --- Customer Profile & Saved Addresses (Authenticated & Ownership-Enforced) ---
app.get('/api/customer/profile', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const account = db.getCustomerById(session.userId);
  if (!account) {
    res.json({
      id: session.userId,
      name: session.name,
      email: session.email,
      phone: session.phone || '',
      companyName: session.companyName || '',
      gstin: session.gstin || '',
      addresses: [],
    });
    return;
  }
  res.json({
    id: account.id,
    name: account.name,
    email: account.email,
    phone: account.phone,
    altPhone: account.altPhone || '',
    dateOfBirth: account.dateOfBirth || '',
    companyName: account.companyName || '',
    businessType: account.businessType || '',
    gstin: account.gstin || '',
    panNumber: account.panNumber || '',
    businessAddress: account.businessAddress || '',
    billingAddress: account.billingAddress || '',
    shippingAddress: account.shippingAddress || '',
    state: account.state || '',
    district: account.district || '',
    city: account.city || '',
    pinCode: account.pinCode || '',
    customerCategory: account.customerCategory || '',
    profilePhotoUrl: account.profilePhotoUrl || '',
    accountStatus: account.accountStatus || (account.archived ? 'Deleted / Archived' : account.isActive === false ? 'Inactive' : 'Active'),
    addresses: account.addresses || [],
    createdAt: account.createdAt,
  });
});

app.put('/api/customer/profile', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { name, phone, companyName, gstin, newPassword } = req.body;
    const updated = await db.updateCustomerProfile(session.userId, {
      name,
      phone,
      companyName,
      gstin,
      newPassword,
    });
    if (!updated) {
      res.status(404).json({ error: 'Customer profile not found.' });
      return;
    }
    res.json({
      success: true,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        companyName: updated.companyName,
        gstin: updated.gstin,
        role: 'customer',
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customer/addresses', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const addresses = await db.saveCustomerAddress(session.userId, req.body);
    if (!addresses) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }
    res.json({ success: true, addresses });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/addresses/:id', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const cmpSettings = db.complaints.getSettings();
    if (!cmpSettings.customerDeletionPermissions.allowCustomerDeleteAddresses) {
      res.status(403).json({ error: 'Deleting saved addresses is currently disabled by the administrator.' });
      return;
    }
    const addresses = await db.deleteCustomerAddress(session.userId, req.params.id);
    if (!addresses) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }
    await db.complaints.logDeletion({
      entityType: 'customer_address',
      entityId: req.params.id,
      recordLabel: req.params.id,
      action: 'soft_delete',
      actorId: String(session.userId || session.id || ''),
      actorName: session.name || 'Customer',
      actorRole: 'customer',
      reason: 'Customer deleted a saved address (personal record)',
    });
    res.json({ success: true, addresses });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Customer Wishlist API (Strict Ownership via Verified Token) ---
app.get('/api/customer/wishlist', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const items = db.getCustomerWishlist(session.userId);
  res.json({
    items,
    productIds: items.map((i) => i.productId),
    count: items.length,
  });
});

app.post('/api/customer/wishlist', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { productId } = req.body;
    if (!productId || typeof productId !== 'string') {
      res.status(400).json({ error: 'Valid productId is required.' });
      return;
    }
    const result = await db.addToWishlist(session.userId, productId);
    if (!result.success) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({
      success: true,
      alreadyExists: result.alreadyExists,
      items: result.items,
      productIds: result.items.map((i) => i.productId),
      count: result.items.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/wishlist/:productId', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const items = await db.removeFromWishlist(session.userId, req.params.productId);
    res.json({
      success: true,
      items,
      productIds: items.map((i) => i.productId),
      count: items.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customer/wishlist/merge', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const productIds = Array.isArray(req.body.productIds) ? req.body.productIds : [];
    const items = await db.mergeGuestWishlist(session.userId, productIds);
    res.json({
      success: true,
      items,
      productIds: items.map((i) => i.productId),
      count: items.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Customer Product Comparison API (Strict Ownership + Admin Limit Enforcement) ---
app.get('/api/compare/settings', (req, res) => {
  res.json(db.getCompareSettings());
});

app.get('/api/customer/compare', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const state = db.getCustomerCompare(session.userId);
  res.json({
    ...state,
    count: state.products.length,
  });
});

app.post('/api/customer/compare', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { productId } = req.body;
    if (!productId || typeof productId !== 'string') {
      res.status(400).json({ error: 'Valid productId is required.' });
      return;
    }
    const result = await db.addToCompare(session.userId, productId);
    if (!result.success) {
      const status = result.reason === 'limit_reached' ? 409 : 404;
      res.status(status).json({
        success: false,
        reason: result.reason,
        error: result.error,
        products: result.products,
        productIds: result.productIds,
        maxCompareItems: result.maxCompareItems,
        count: result.products.length,
      });
      return;
    }
    res.json({
      success: true,
      reason: result.reason,
      products: result.products,
      productIds: result.productIds,
      maxCompareItems: result.maxCompareItems,
      count: result.products.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/compare/:productId', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const state = await db.removeFromCompare(session.userId, req.params.productId);
    res.json({
      success: true,
      ...state,
      count: state.products.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/compare', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const state = await db.clearCustomerCompare(session.userId);
    res.json({
      success: true,
      ...state,
      count: state.products.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customer/compare/merge', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const productIds = Array.isArray(req.body.productIds) ? req.body.productIds : [];
    const state = await db.mergeGuestCompare(session.userId, productIds);
    res.json({
      success: true,
      ...state,
      count: state.products.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Admin Wishlist & Compare Management (Authorized Staff + Audit Logged) ---
app.get('/api/admin/wishlist-compare/analytics', requirePermission('customers.view'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const logView = req.query.audit === 'true';
    const analytics = await db.getWishlistCompareAnalytics(session.name, session.role, logView);
    res.json(analytics);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/compare/settings', requirePermission('settings.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { maxCompareItems, allowCrossCategory } = req.body;
    const updated = await db.updateCompareSettings(
      { maxCompareItems, allowCrossCategory },
      session.name,
      session.role
    );
    res.json({ success: true, settings: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Customer-Wise Persistent Shopping Cart (Strictly Authenticated & Owner-Scoped) ---
app.get('/api/customer/cart', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const cart = db.getCustomerCart(session.userId);
  res.json(cart);
});

app.post('/api/customer/cart/items', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { productId, quantity } = req.body;
    if (!productId || typeof productId !== 'string') {
      res.status(400).json({ error: 'Valid productId is required.' });
      return;
    }
    const result = await db.addItemToCustomerCart(
      session.userId,
      productId,
      typeof quantity === 'number' ? quantity : 1
    );
    if (!result.success) {
      const status = result.reason === 'out_of_stock' ? 409 : 400;
      res.status(status).json({
        success: false,
        reason: result.reason,
        error: result.error,
        cart: result.cart,
      });
      return;
    }
    res.json({
      success: true,
      reason: result.reason,
      cart: result.cart,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/customer/cart/items/:productId', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const quantity = Number(req.body.quantity);
    if (!Number.isFinite(quantity)) {
      res.status(400).json({ error: 'Valid numeric quantity is required.' });
      return;
    }
    const result = await db.updateCustomerCartItemQuantity(
      session.userId,
      req.params.productId,
      quantity
    );
    if (!result.success) {
      res.status(400).json({
        success: false,
        reason: result.reason,
        error: result.error,
        cart: result.cart,
      });
      return;
    }
    res.json({
      success: true,
      reason: result.reason,
      cart: result.cart,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/cart/items/:productId', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const cart = await db.removeItemFromCustomerCart(session.userId, req.params.productId);
    res.json({ success: true, cart });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customer/cart/coupon', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const code = typeof req.body.code === 'string' ? req.body.code : '';
    const result = await db.applyCustomerCartCoupon(session.userId, code);
    if (!result.success) {
      res.status(400).json({ success: false, error: result.error, cart: result.cart });
      return;
    }
    res.json({ success: true, cart: result.cart });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/cart/coupon', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const cart = await db.removeCustomerCartCoupon(session.userId);
    res.json({ success: true, cart });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customer/cart/cleanup', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const cart = await db.cleanupUnavailableCartItems(session.userId);
    res.json({ success: true, cart });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customer/cart', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const cart = await db.clearCustomerCart(session.userId);
    res.json({ success: true, cart });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Admin Customer Cart Management (Authorized Staff + Audit Logged) ---
app.get('/api/admin/carts/analytics', requirePermission('customers.view'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const logView = req.query.audit === 'true';
    const analytics = await db.getAdminCartAnalytics(session.name, session.role, logView);
    res.json(analytics);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/carts/settings', requirePermission('settings.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.updateAdminCartSettings(req.body || {}, session.name, session.role);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/carts/coupons', requirePermission('settings.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const saved = await db.saveAdminCoupon(req.body || {}, session.name, session.role);
    res.json({ success: true, coupon: saved, coupons: db.getCoupons() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/carts/coupons/:code', requirePermission('settings.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const removed = await db.deleteAdminCoupon(req.params.code, session.name, session.role);
    if (!removed) {
      res.status(404).json({ error: 'Coupon not found' });
      return;
    }
    res.json({ success: true, coupons: db.getCoupons() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Direct Customer Inquiry / Custom Fabrication Request
//
// Delivery chain: validate -> duplicate guard -> save CRM lead -> email the KitchKraft
// sales desk (kitchkraftindustries@gmail.com) -> persist delivery log -> respond with the
// real email status so the UI never claims a success that did not happen.
//
// Recipient: every enquiry is delivered to the Super Admin configured recipient, which
// defaults to and is enforced to kitchkraftindustries@gmail.com.
const inquiryDedupeCache = new Map<string, number>();
const INQUIRY_DEDUPE_WINDOW_MS = 2 * 60 * 1000; // ignore identical re-submits within 2 minutes
const REQUIRED_INQUIRY_RECIPIENT = DEFAULT_INQUIRY_RECIPIENT_EMAIL;

// Background auto-retry for failed enquiry notification emails (safe, bounded).
// Only transient SMTP failures are retried (never smtp_not_configured / auth errors),
// and each log is updated in place so one enquiry is never emailed twice.
const inquiryEmailRetryTimers = new Map<string, ReturnType<typeof setTimeout>>();
const INQUIRY_EMAIL_RETRY_DELAYS_MS = [60_000, 5 * 60_000]; // 1 min, then 5 min after that
const customerConfirmationRetryTimers = new Map<string, ReturnType<typeof setTimeout>>();
const customerConfirmationRetryInFlight = new Set<string>();

function scheduleInquiryEmailAutoRetry(
  logId: string,
  payload: any,
  recipientEmail: string,
  websiteSettings: any,
  attemptIndex = 0
): void {
  const delay = INQUIRY_EMAIL_RETRY_DELAYS_MS[attemptIndex];
  if (delay === undefined || inquiryEmailRetryTimers.has(logId)) return;
  const timer = setTimeout(async () => {
    inquiryEmailRetryTimers.delete(logId);
    try {
      const existing = db.getInquiryEmailLogById(logId);
      if (!existing || existing.status === 'sent') return; // already delivered — never double-send
      if (!isInquiryEmailTransportConfigured()) return; // SMTP not set up on this server
      const result = await sendInquiryNotificationEmail({ inquiry: payload, recipientEmail, settings: websiteSettings });
      const nowIso = new Date().toISOString();
      await db.updateInquiryEmailLog(logId, (prev) => ({
        ...prev,
        status: result.sent ? 'sent' : 'failed',
        provider: result.provider,
        messageId: result.messageId || prev.messageId,
        errorCode: result.sent ? undefined : result.errorCode,
        error: result.sent ? undefined : result.error,
        attempts: (prev.attempts || 1) + 1,
        lastAttemptAt: nowIso,
        sentAt: result.sent ? nowIso : prev.sentAt,
        triggeredBy: 'Automatic retry (Website Inquiry)',
      }));
      if (result.sent) {
        console.info('[InquiryEmail] Auto-retry delivered enquiry email log=' + logId + ' messageId=' + result.messageId);
        // The sales-desk copy is now delivered — send the customer confirmation copy if it
        // was never sent (tracked separately, so a customer bounce never affects the log).
        const currentLog = db.getInquiryEmailLogById(logId);
        if (currentLog && currentLog.customerConfirmationStatus !== 'sent' && payload?.email) {
          try {
            const confirmation = await sendInquiryCustomerConfirmationEmail({ inquiry: payload, settings: websiteSettings });
            const confirmationAttemptAt = new Date().toISOString();
            const updated = await db.updateInquiryEmailLog(logId, (prev) => ({
              ...prev,
              customerConfirmationStatus: confirmation.sent ? 'sent' : 'failed',
              customerConfirmationErrorCode: confirmation.sent ? undefined : confirmation.errorCode,
              customerConfirmationMessageId: confirmation.sent ? confirmation.messageId : prev.customerConfirmationMessageId,
              customerConfirmationAttempts: (prev.customerConfirmationAttempts || 0) + 1,
              customerConfirmationLastAttemptAt: confirmationAttemptAt,
            }));
            if (
              !confirmation.sent &&
              updated &&
              isRetryableSmtpErrorCode(confirmation.errorCode)
            ) {
              scheduleCustomerConfirmationAutoRetry(
                logId,
                payload,
                websiteSettings,
                Math.max(0, (updated.customerConfirmationAttempts || 1) - 1)
              );
            }
          } catch {
            await db.updateInquiryEmailLog(logId, (prev) => ({
              ...prev,
              customerConfirmationStatus: 'failed',
              customerConfirmationErrorCode: 'smtp_dispatch_exception',
              customerConfirmationAttempts: (prev.customerConfirmationAttempts || 0) + 1,
              customerConfirmationLastAttemptAt: new Date().toISOString(),
            }));
          }
        }
      } else {
        console.warn(
          '[InquiryEmail] Auto-retry attempt ' +
            (attemptIndex + 1) +
            ' failed log=' +
            logId +
            ': ' +
            sanitizeSmtpErrorText(String(result.error || ''), resolveSmtpConfig().pass).slice(0, 160)
        );
        // Only schedule another automatic attempt for TRANSIENT failures (never for an
        // invalid recipient, auth failure or misconfiguration — those need operator action).
        if (isRetryableSmtpErrorCode(result.errorCode)) {
          scheduleInquiryEmailAutoRetry(logId, payload, recipientEmail, websiteSettings, attemptIndex + 1);
        }
      }
    } catch (e: any) {
      console.error('[InquiryEmail] Auto-retry crashed:', e?.message || e);
    }
  }, delay);
  // Don't keep the process alive only for a retry timer.
  if (typeof timer === 'object' && timer && typeof (timer as any).unref === 'function') (timer as any).unref();
  inquiryEmailRetryTimers.set(logId, timer);
}

function scheduleCustomerConfirmationAutoRetry(
  logId: string,
  payload: InquiryEmailPayloadSnapshot,
  websiteSettings: any,
  attemptIndex = 0
): void {
  const delay = INQUIRY_EMAIL_RETRY_DELAYS_MS[attemptIndex];
  if (delay === undefined || customerConfirmationRetryTimers.has(logId)) return;
  const timer = setTimeout(async () => {
    customerConfirmationRetryTimers.delete(logId);
    if (customerConfirmationRetryInFlight.has(logId)) return;
    customerConfirmationRetryInFlight.add(logId);
    try {
      const existing = db.getInquiryEmailLogById(logId);
      if (
        !existing ||
        existing.status !== 'sent' ||
        existing.customerConfirmationStatus === 'sent' ||
        (existing.customerConfirmationStatus !== 'pending' &&
          !isRetryableSmtpErrorCode(existing.customerConfirmationErrorCode)) ||
        !isInquiryEmailTransportConfigured()
      ) {
        return;
      }

      const result = await sendInquiryCustomerConfirmationEmail({ inquiry: payload, settings: websiteSettings });
      const nowIso = new Date().toISOString();
      const updated = await db.updateInquiryEmailLog(logId, (prev) => ({
        ...prev,
        customerConfirmationStatus: result.sent ? 'sent' : 'failed',
        customerConfirmationErrorCode: result.sent ? undefined : result.errorCode,
        customerConfirmationMessageId: result.sent ? result.messageId : prev.customerConfirmationMessageId,
        customerConfirmationAttempts: (prev.customerConfirmationAttempts || 1) + 1,
        customerConfirmationLastAttemptAt: nowIso,
      }));

      if (result.sent) {
        console.info(`[InquiryEmail] Customer confirmation retry delivered log=${logId}`);
      } else {
        console.warn(
          `[InquiryEmail] Customer confirmation retry failed log=${logId} code=${result.errorCode || 'smtp_send_failed'}`
        );
        if (updated && isRetryableSmtpErrorCode(result.errorCode)) {
          scheduleCustomerConfirmationAutoRetry(logId, payload, websiteSettings, attemptIndex + 1);
        }
      }
    } catch (err: any) {
      console.error('[InquiryEmail] Customer confirmation retry crashed:', err?.message || err);
    } finally {
      customerConfirmationRetryInFlight.delete(logId);
    }
  }, delay);
  if (typeof timer === 'object' && timer && typeof (timer as any).unref === 'function') timer.unref();
  customerConfirmationRetryTimers.set(logId, timer);
}

function pruneInquiryDedupeCache(now: number): void {
  for (const [key, ts] of inquiryDedupeCache.entries()) {
    if (now - ts > INQUIRY_DEDUPE_WINDOW_MS) inquiryDedupeCache.delete(key);
  }
}

type InquiryEmailMeta = {
  status: 'sent' | 'failed' | 'disabled';
  logId?: string;
  errorCode?: string;
  errorMessage?: string;
  retryable?: boolean;
  retryScheduled?: boolean;
  recipientEmail?: string;
  /** Status of the courtesy confirmation email sent to the customer. */
  customerConfirmation?: { status: 'sent' | 'failed' | 'skipped'; errorCode?: string };
};

/**
 * Shared enquiry-email dispatch used by every public enquiry endpoint
 * (/api/inquiries, /api/ice-cream-plant/inquiry, /api/planner/quotation).
 * The lead is already persisted by the caller; this only handles email + logging and
 * never throws — it returns the honest delivery outcome for the UI to display.
 */
async function dispatchInquiryNotificationEmail(params: {
  inquiryId: string;
  snapshot: InquiryEmailPayloadSnapshot;
  sourceLabel?: string;
}): Promise<InquiryEmailMeta> {
  try {
    const inquiryEmailSettings = db.getInquiryEmailSettings();
    const websiteSettings = db.getSettings();
    const envRecipientCheck = validateRecipientEmail(process.env.KITCHKRAFT_ENQUIRY_TO || '');
    const recipientEmail = envRecipientCheck.valid
      ? envRecipientCheck.normalized
      : validateRecipientEmail(inquiryEmailSettings.recipientEmail).valid
      ? inquiryEmailSettings.recipientEmail
      : REQUIRED_INQUIRY_RECIPIENT;

    if (!inquiryEmailSettings.enabled) {
      const nowIso = new Date().toISOString();
      const logRecord = await db.recordInquiryEmailLog({
        inquiryId: params.inquiryId,
        customerName: params.snapshot.customerName,
        customerEmail: params.snapshot.email,
        customerPhone: params.snapshot.phone,
        recipientEmail,
        subject: `New Product Enquiry – Kitchkraft – ${params.snapshot.customerName}`,
        status: 'disabled',
        provider: 'Notifications Disabled',
        error: 'Automatic inquiry email notifications are currently disabled in Super Admin settings.',
        attempts: 0,
        isTest: false,
        createdAt: nowIso,
        lastAttemptAt: nowIso,
        triggeredBy: params.sourceLabel || 'Automatic (Website Inquiry)',
        payloadSnapshot: params.snapshot,
      });
      return { status: 'disabled', logId: logRecord.id, recipientEmail };
    }

    if (!isInquiryEmailTransportConfigured()) {
      console.error(
        '[InquiryEmail] SMTP is not configured on this server — set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM. Enquiry was saved (ID ' +
          params.inquiryId +
          ').'
      );
    }
    const sendResult = await sendInquiryNotificationEmail({
      inquiry: params.snapshot,
      recipientEmail,
      settings: websiteSettings,
    });
    const nowIso = new Date().toISOString();
    const logRecord = await db.recordInquiryEmailLog({
      inquiryId: params.inquiryId,
      customerName: params.snapshot.customerName,
      customerEmail: params.snapshot.email,
      customerPhone: params.snapshot.phone,
      recipientEmail: sendResult.recipientEmail || recipientEmail,
      subject: sendResult.subject,
      status: sendResult.sent ? 'sent' : 'failed',
      provider: sendResult.provider,
      messageId: sendResult.messageId,
      errorCode: sendResult.sent ? undefined : sendResult.errorCode,
      error: sendResult.error,
      attempts: 1,
      isTest: false,
      createdAt: nowIso,
      lastAttemptAt: nowIso,
      sentAt: sendResult.sent ? nowIso : undefined,
      triggeredBy: params.sourceLabel || 'Automatic (Website Inquiry)',
      payloadSnapshot: params.snapshot,
      // Customer confirmation copy is tracked separately on the same log row so the
      // admin dashboard and the public email-status probe show its real outcome.
      customerConfirmationStatus:
        sendResult.sent && params.snapshot.email ? 'pending' : 'skipped',
    });
    const meta: InquiryEmailMeta = {
      status: logRecord.status,
      logId: logRecord.id,
      errorCode: sendResult.sent ? undefined : (sendResult.errorCode || 'smtp_send_failed'),
      errorMessage: sendResult.sent ? undefined : (sendResult.error || 'Email delivery failed.'),
      retryable: sendResult.sent ? undefined : isRetryableSmtpErrorCode(sendResult.errorCode),
      recipientEmail: sendResult.recipientEmail || recipientEmail,
    };
    if (!sendResult.sent) {
      const diag = getSmtpDiagnostics();
      // Secret-safe diagnostic: never prints SMTP_PASS. The code + relay response tell the
      // operator exactly what to fix (auth vs network vs sender mismatch).
      console.error(
        '[InquiryEmail] Delivery failed for lead ' +
          params.inquiryId +
          ' | code=' +
          (sendResult.errorCode || 'smtp_send_failed') +
          ' | host=' +
          diag.host +
          ':' +
          diag.port +
          ' | relay=' +
          sanitizeSmtpErrorText(String(sendResult.error || 'unknown error'), resolveSmtpConfig().pass).slice(0, 220) +
          (diag.warnings.length ? ' | warnings=' + diag.warnings.join(' ; ') : '')
      );
      // Only transient failures are scheduled for an automatic retry (network/timeout).
      // Auth/config/recipient errors need an operator action and are never retried.
      const isTransientFailure =
        isInquiryEmailTransportConfigured() &&
        sendResult.provider !== 'SMTP (Not Configured)' &&
        isRetryableSmtpErrorCode(sendResult.errorCode);
      if (isTransientFailure) {
        scheduleInquiryEmailAutoRetry(logRecord.id, params.snapshot, recipientEmail, websiteSettings);
        meta.retryScheduled = true;
        meta.retryable = true;
      } else {
        meta.retryable = false;
      }
    }

    // Customer confirmation email. This is a courtesy copy to the customer and is
    // tracked separately so a customer-side bounce never masks the admin delivery.
    let customerConfirmation: { status: 'sent' | 'failed' | 'skipped'; errorCode?: string } = {
      status: 'skipped',
      errorCode: !isInquiryEmailTransportConfigured()
        ? 'smtp_not_configured'
        : !sendResult.sent
        ? sendResult.errorCode || 'sales_desk_email_failed'
        : undefined,
    };
    if (sendResult.sent && params.snapshot.email) {
      customerConfirmationRetryInFlight.add(logRecord.id);
      try {
        const confirmation = await sendInquiryCustomerConfirmationEmail({
          inquiry: params.snapshot,
          settings: websiteSettings,
        });
        customerConfirmation = {
          status: confirmation.sent ? 'sent' : 'failed',
          errorCode: confirmation.sent ? undefined : confirmation.errorCode,
        };
        const confirmationAttemptAt = new Date().toISOString();
        await db.updateInquiryEmailLog(logRecord.id, (prev) => ({
          ...prev,
          customerConfirmationStatus: customerConfirmation.status,
          customerConfirmationErrorCode: customerConfirmation.errorCode,
          customerConfirmationMessageId: confirmation.messageId,
          customerConfirmationAttempts: 1,
          customerConfirmationLastAttemptAt: confirmationAttemptAt,
        }));
        if (!confirmation.sent && isRetryableSmtpErrorCode(confirmation.errorCode)) {
          scheduleCustomerConfirmationAutoRetry(logRecord.id, params.snapshot, websiteSettings);
        }
        if (!confirmation.sent) {
          console.warn(
            '[InquiryEmail] Customer confirmation failed for lead ' +
              params.inquiryId +
              ' | code=' +
              (confirmation.errorCode || 'smtp_send_failed') +
              ' | ' +
              sanitizeSmtpErrorText(String(confirmation.error || ''), resolveSmtpConfig().pass).slice(0, 180)
          );
        }
      } catch (confErr: any) {
        customerConfirmation = { status: 'failed', errorCode: 'smtp_dispatch_exception' };
        console.error(
          '[InquiryEmail] Customer confirmation crashed:',
          sanitizeSmtpErrorText(String(confErr?.message || confErr), resolveSmtpConfig().pass)
        );
        await db.updateInquiryEmailLog(logRecord.id, (prev) => ({
          ...prev,
          customerConfirmationStatus: 'failed',
          customerConfirmationErrorCode: 'smtp_dispatch_exception',
          customerConfirmationAttempts: 1,
          customerConfirmationLastAttemptAt: new Date().toISOString(),
        }));
      } finally {
        customerConfirmationRetryInFlight.delete(logRecord.id);
      }
    }
    meta.customerConfirmation = customerConfirmation;
    // Persist skipped outcomes too, so the dashboard never confuses "not attempted"
    // with a successful customer confirmation.
    if (!sendResult.sent || !params.snapshot.email) {
      await db.updateInquiryEmailLog(logRecord.id, (prev) => ({
        ...prev,
        customerConfirmationStatus: customerConfirmation.status,
        customerConfirmationErrorCode: customerConfirmation.errorCode,
      }));
    }
    return meta;
  } catch (notifyErr: any) {
    console.error(
      '[InquiryEmail] Unexpected error while dispatching notification:',
      sanitizeSmtpErrorText(String(notifyErr?.message || notifyErr), resolveSmtpConfig().pass)
    );
    return {
      status: 'failed',
      errorCode: 'smtp_dispatch_exception',
      errorMessage: 'Unexpected email dispatch error.',
      retryable: false,
    };
  }
}

app.post('/api/inquiries', publicFormRateLimiter, async (req, res) => {
  try {
    // Honeypot spam guard: a hidden field real users never see. If a bot fills it, we
    // answer with a generic 400 rejected response and never create a lead or send email.
    if (checkHoneypot(req.body || {}).spam) {
      console.warn('[Inquiry] Honeypot triggered — likely spam submission rejected.');
      res.status(400).json({
        error: 'Your enquiry could not be accepted. Please check the details and try again.',
        spam: true,
      });
      return;
    }

    const validation = validateInquirySubmission(req.body || {});
    if (!validation.valid || !validation.value) {
      res.status(400).json({
        error: validation.errors[0] || 'Please check the enquiry details and try again.',
        errors: validation.errors,
      });
      return;
    }
    const input = validation.value;

    // Duplicate-submission guard: the same customer + message within the window is a
    // double-click / retry — return the original acknowledgement without sending twice.
    const dedupeKey = buildInquiryDedupeKey({
      email: input.email,
      phone: input.phone,
      message: input.message,
      productId: input.productId,
    });
    const nowMs = Date.now();
    pruneInquiryDedupeCache(nowMs);
    const previousAt = inquiryDedupeCache.get(dedupeKey);
    if (previousAt && nowMs - previousAt < INQUIRY_DEDUPE_WINDOW_MS) {
      res.status(409).json({
        error: 'This enquiry was already submitted moments ago. Please wait a little before sending it again.',
        duplicate: true,
      });
      return;
    }
    // Persistent duplicate check (survives a PM2 restart which clears the in-memory
    // window): a CRM lead with the same email + phone + requirements created within
    // the window means this exact enquiry was already received.
    try {
      const recentLeads = db.getCRMLeads().slice(0, 40);
      if (
        isDuplicateRecentLead(recentLeads, { email: input.email, phone: input.phone, message: input.message }, nowMs, INQUIRY_DEDUPE_WINDOW_MS)
      ) {
        res.status(409).json({
          error: 'This enquiry was already submitted moments ago. Please wait a little before sending it again.',
          duplicate: true,
        });
        inquiryDedupeCache.set(dedupeKey, nowMs);
        return;
      }
    } catch {
      // Never let the duplicate check break a real enquiry.
    }
    // NOTE: the in-memory dedupe key is only stamped AFTER the lead is saved successfully
    // (see below). Stamping it here would block a genuine retry if the save threw.
    const lead = await db.saveCRMLead({
      title:
        input.source === 'Custom Fabrication Enquiry'
          ? `Custom Fabrication Enquiry: ${input.resolvedProductName}`
          : `Inquiry: ${input.resolvedProductName}`,
      contactPerson: input.name,
      companyName: input.companyName,
      email: input.email,
      phone: input.phone,
      city: input.city,
      source: input.source,
      productId: input.productId,
      productName: input.productName,
      estimatedBudget: input.estimatedBudget,
      requirements: input.quantity ? `Quantity: ${input.quantity} | ${input.message}` : input.message,
      stage: 'New',
    }, input.name || 'Website Visitor');

    // Mark this exact enquiry as seen so a rapid double-click / network retry gets the
    // 409 duplicate response and never creates a second lead.
    inquiryDedupeCache.set(dedupeKey, Date.now());

    // The database save is the authoritative outcome for the customer-facing confirmation.
    // Email delivery is tracked and reported separately (never mixed into "saved").
    let dbSaveMeta: { status: 'saved'; leadId: string; savedAt: string } = {
      status: 'saved',
      leadId: lead.id,
      savedAt: lead.createdAt || new Date().toISOString(),
    };

    // Automatic Email Notification. The enquiry is already saved safely, so an email
    // failure never loses the lead — it is logged and reported honestly to the UI.
    const submittedAt = lead.createdAt || new Date().toISOString();
    const emailNotificationMeta: InquiryEmailMeta = await dispatchInquiryNotificationEmail({
      inquiryId: lead.id,
      sourceLabel: 'Automatic (Website Inquiry)',
      snapshot: {
        inquiryId: lead.id,
        customerName: input.name,
        phone: input.phone,
        email: input.email,
        companyName: input.companyName || undefined,
        city: input.city || undefined,
        subject: input.subject || undefined,
        productOrService: input.resolvedProductName,
        message: input.message,
        submittedAt,
        source: lead.source || 'Website Inquiry',
        quantity: input.quantity || undefined,
      },
    });

    // Customer-facing message states BOTH outcomes clearly and separately — it never claims
    // an email was sent unless the SMTP relay actually accepted the message.
    const customerConfirmSent = emailNotificationMeta.customerConfirmation?.status === 'sent';
    const emailNote =
      emailNotificationMeta.status === 'sent'
        ? 'An email notification has been sent to the KitchKraft sales team.' +
          (customerConfirmSent ? ' A confirmation copy has also been emailed to you.' : '')
        : emailNotificationMeta.status === 'disabled'
        ? 'Automatic email notification is currently turned off, but your enquiry is visible to our sales team.'
        : 'Your enquiry is saved and visible to our sales team. The automatic email notification could not be delivered right now' +
          (emailNotificationMeta.retryScheduled ? ' — a retry has been scheduled automatically.' : '.');

    res.json({
      success: true,
      leadId: lead.id,
      lead,
      dbSave: dbSaveMeta,
      emailNotification: emailNotificationMeta,
      message: `Thank you for contacting Kitchkraft. Our team will get back to you shortly. Enquiry saved successfully. ${emailNote}`,
      customerMessage: 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.',
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to submit the enquiry. Please try again.' });
  }
});

// Super Admin: Contact Us Inquiry Email Notification Settings, Connection Status, Test & Authorized Retry
app.get('/api/admin/contact-inquiry-email/settings', requireAdminAuth, (_req, res) => {
  try {
    const settings = db.getInquiryEmailSettings();
    const connectionStatus = getEmailConnectionStatus(db.getSettings());
    const logs = db.getInquiryEmailLogs(40);
    // If an env override (KITCHKRAFT_ENQUIRY_TO) is active, report the effective recipient
    // so the admin panel never displays a setting that is not actually receiving mail.
    const envRecipientCheck = validateRecipientEmail(process.env.KITCHKRAFT_ENQUIRY_TO || '');
    const effectiveRecipient = envRecipientCheck.valid ? envRecipientCheck.normalized : undefined;
    res.json({
      settings,
      effectiveRecipient,
      recipientSource: effectiveRecipient ? 'env' : 'admin',
      connectionStatus,
      logs,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load inquiry email settings.' });
  }
});

app.put('/api/admin/contact-inquiry-email/settings', requireAdminAuth, async (req, res) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const { recipientEmail, enabled } = req.body || {};

    if (recipientEmail !== undefined) {
      const check = validateRecipientEmail(recipientEmail);
      if (!check.valid) {
        res.status(400).json({ error: check.error || 'Please provide a valid notification email address.' });
        return;
      }
    }

    const updated = await db.updateInquiryEmailSettings(
      {
        ...(recipientEmail !== undefined ? { recipientEmail } : {}),
        ...(typeof enabled === 'boolean' ? { enabled } : {}),
      },
      actorName
    );
    const connectionStatus = getEmailConnectionStatus(db.getSettings());
    res.json({
      success: true,
      settings: updated,
      connectionStatus,
      message: 'Inquiry email notification settings saved successfully.',
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update inquiry email settings.' });
  }
});

app.post('/api/admin/contact-inquiry-email/test', requireAdminAuth, async (req, res) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const activeSettings = db.getInquiryEmailSettings();
    const targetEmail =
      typeof req.body?.recipientEmail === 'string' && req.body.recipientEmail.trim()
        ? req.body.recipientEmail.trim()
        : activeSettings.recipientEmail;

    const emailCheck = validateRecipientEmail(targetEmail);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error || 'Please enter a valid recipient email address.' });
      return;
    }

    const websiteSettings = db.getSettings();
    const sendResult = await sendTestInquiryNotificationEmail({
      recipientEmail: emailCheck.normalized,
      triggeredBy: actorName,
      settings: websiteSettings,
    });

    const nowIso = new Date().toISOString();
    const log = await db.recordInquiryEmailLog({
      inquiryId: 'TEST-EMAIL',
      customerName: `${actorName} (Test)`,
      customerEmail: emailCheck.normalized,
      customerPhone: '—',
      recipientEmail: emailCheck.normalized,
      subject: sendResult.subject,
      status: sendResult.sent ? 'sent' : 'failed',
      provider: sendResult.provider,
      messageId: sendResult.messageId,
      error: sendResult.error,
      attempts: 1,
      isTest: true,
      createdAt: nowIso,
      lastAttemptAt: nowIso,
      sentAt: sendResult.sent ? nowIso : undefined,
      triggeredBy: actorName,
    });

    const connectionStatus = getEmailConnectionStatus(websiteSettings);
    if (!sendResult.sent) {
      res.status(502).json({
        success: false,
        error: sendResult.error || 'Email provider failed to send test email.',
        errorCode: sendResult.errorCode || 'smtp_send_failed',
        retryable: isRetryableSmtpErrorCode(sendResult.errorCode),
        log,
        connectionStatus,
      });
      return;
    }

    res.json({
      success: true,
      message: `Test email accepted by ${sendResult.provider} for ${emailCheck.normalized}.`,
      messageId: sendResult.messageId,
      log,
      connectionStatus,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to run test email dispatch.' });
  }
});

app.post('/api/admin/contact-inquiry-email/logs/:logId/retry', requireAdminAuth, async (req, res) => {
  try {
    const authSession = (req as any).authSession;
    const actorName = authSession?.name || 'Super Admin';
    const existingLog = db.getInquiryEmailLogById(req.params.logId);
    if (!existingLog) {
      res.status(404).json({ error: 'Inquiry email delivery log not found.' });
      return;
    }
    if (!existingLog.payloadSnapshot) {
      res.status(400).json({ error: 'This log entry does not contain a retryable inquiry payload.' });
      return;
    }

    const activeSettings = db.getInquiryEmailSettings();
    const requestedRecipient =
      typeof req.body?.recipientEmail === 'string' && req.body.recipientEmail.trim()
        ? req.body.recipientEmail.trim()
        : activeSettings.recipientEmail;

    const emailCheck = validateRecipientEmail(requestedRecipient);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error || 'Invalid recipient email address.' });
      return;
    }

    const websiteSettings = db.getSettings();
    // Duplicate-email guard: if the sales-desk copy was already accepted by the relay, a
    // second Retry click must not send it again — report the existing receipt instead.
    if (existingLog.status === 'sent') {
      if (
        (existingLog.customerConfirmationStatus === 'failed' ||
          existingLog.customerConfirmationStatus === 'pending') &&
        existingLog.payloadSnapshot.email
      ) {
        if (customerConfirmationRetryInFlight.has(existingLog.id)) {
          res.status(409).json({ error: 'The customer confirmation retry is already in progress.' });
          return;
        }
        const pendingTimer = customerConfirmationRetryTimers.get(existingLog.id);
        if (pendingTimer) {
          clearTimeout(pendingTimer);
          customerConfirmationRetryTimers.delete(existingLog.id);
        }
        customerConfirmationRetryInFlight.add(existingLog.id);
        try {
          const confirmation = await sendInquiryCustomerConfirmationEmail({
            inquiry: existingLog.payloadSnapshot,
            settings: websiteSettings,
          });
          const nowIso = new Date().toISOString();
          const updatedLog = await db.updateInquiryEmailLog(existingLog.id, (prev) => ({
            ...prev,
            customerConfirmationStatus: confirmation.sent ? 'sent' : 'failed',
            customerConfirmationErrorCode: confirmation.sent ? undefined : confirmation.errorCode,
            customerConfirmationMessageId: confirmation.sent
              ? confirmation.messageId
              : prev.customerConfirmationMessageId,
            customerConfirmationAttempts: (prev.customerConfirmationAttempts || 0) + 1,
            customerConfirmationLastAttemptAt: nowIso,
            triggeredBy: `Customer confirmation retry by ${actorName}`,
          }));
          if (!confirmation.sent) {
            if (isRetryableSmtpErrorCode(confirmation.errorCode) && updatedLog) {
              scheduleCustomerConfirmationAutoRetry(
                existingLog.id,
                existingLog.payloadSnapshot,
                websiteSettings,
                (updatedLog.customerConfirmationAttempts || 1) - 1
              );
            }
            res.status(502).json({
              success: false,
              error: confirmation.error || 'Customer confirmation was not accepted by the email provider.',
              errorCode: confirmation.errorCode || 'smtp_send_failed',
              retryable: isRetryableSmtpErrorCode(confirmation.errorCode),
              log: updatedLog,
              connectionStatus: getEmailConnectionStatus(websiteSettings),
            });
            return;
          }
          res.json({
            success: true,
            message: `Customer confirmation accepted for ${existingLog.payloadSnapshot.email}. No duplicate sales notification was sent.`,
            messageId: confirmation.messageId,
            log: updatedLog,
            connectionStatus: getEmailConnectionStatus(websiteSettings),
          });
          return;
        } finally {
          customerConfirmationRetryInFlight.delete(existingLog.id);
        }
      }
      res.json({
        success: true,
        alreadySent: true,
        message: `This enquiry notification was already accepted by the email provider (${existingLog.sentAt || existingLog.lastAttemptAt}). No duplicate email was sent.`,
        messageId: existingLog.messageId,
        log: existingLog,
        connectionStatus: getEmailConnectionStatus(websiteSettings),
      });
      return;
    }
    const sendResult = await sendInquiryNotificationEmail({
      inquiry: existingLog.payloadSnapshot,
      recipientEmail: emailCheck.normalized,
      settings: websiteSettings,
    });

    // On success, also send the customer confirmation copy (tracked on the same log row).
    let confirmationOutcome: { status: 'sent' | 'failed' | 'skipped'; errorCode?: string } = {
      status: 'skipped',
    };
    let confirmationMessageId: string | undefined;
    if (sendResult.sent && existingLog.payloadSnapshot.email) {
      try {
        const confirmation = await sendInquiryCustomerConfirmationEmail({
          inquiry: existingLog.payloadSnapshot,
          settings: websiteSettings,
        });
        confirmationOutcome = {
          status: confirmation.sent ? 'sent' : 'failed',
          errorCode: confirmation.sent ? undefined : confirmation.errorCode,
        };
        confirmationMessageId = confirmation.messageId;
      } catch {
        confirmationOutcome = { status: 'failed', errorCode: 'smtp_dispatch_exception' };
      }
    }

    const nowIso = new Date().toISOString();
    const updatedLog = await db.updateInquiryEmailLog(existingLog.id, (prev) => ({
      ...prev,
      recipientEmail: emailCheck.normalized,
      status: sendResult.sent ? 'sent' : 'failed',
      provider: sendResult.provider,
      messageId: sendResult.messageId || prev.messageId,
      errorCode: sendResult.sent ? undefined : sendResult.errorCode,
      error: sendResult.sent ? undefined : sendResult.error,
      attempts: (prev.attempts || 0) + 1,
      lastAttemptAt: nowIso,
      sentAt: sendResult.sent ? nowIso : prev.sentAt,
      triggeredBy: `Retry by ${actorName}`,
      customerConfirmationStatus: sendResult.sent
        ? confirmationOutcome.status
        : prev.customerConfirmationStatus,
      customerConfirmationErrorCode: sendResult.sent
        ? confirmationOutcome.errorCode
        : prev.customerConfirmationErrorCode,
      customerConfirmationMessageId: sendResult.sent
        ? confirmationMessageId
        : prev.customerConfirmationMessageId,
      customerConfirmationAttempts: sendResult.sent && existingLog.payloadSnapshot?.email
        ? (prev.customerConfirmationAttempts || 0) + 1
        : prev.customerConfirmationAttempts,
      customerConfirmationLastAttemptAt: sendResult.sent && existingLog.payloadSnapshot?.email
        ? nowIso
        : prev.customerConfirmationLastAttemptAt,
    }));

    const connectionStatus = getEmailConnectionStatus(websiteSettings);
    if (!sendResult.sent) {
      res.status(502).json({
        success: false,
        error: sendResult.error || 'Retry failed — email provider did not accept message.',
        errorCode: sendResult.errorCode || 'smtp_send_failed',
        retryable: isRetryableSmtpErrorCode(sendResult.errorCode),
        log: updatedLog,
        connectionStatus,
      });
      return;
    }

    if (
      confirmationOutcome.status === 'failed' &&
      isRetryableSmtpErrorCode(confirmationOutcome.errorCode) &&
      updatedLog
    ) {
      scheduleCustomerConfirmationAutoRetry(
        existingLog.id,
        existingLog.payloadSnapshot,
        websiteSettings,
        (updatedLog.customerConfirmationAttempts || 1) - 1
      );
    }

    res.json({
      success: true,
      message: `Inquiry notification retried and accepted for ${emailCheck.normalized}.`,
      messageId: sendResult.messageId,
      log: updatedLog,
      connectionStatus,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to retry inquiry notification email.' });
  }
});

// Ice Cream Machinery Page Manager (Public Published Layout + 3 Independent Section Videos)
app.get('/api/ice-cream-page/config', (_req, res) => {
  try {
    const state = db.getIceCreamPageManagerState();
    res.json({
      config: state.published,
      publishedAt: state.publishedAt,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load Ice Cream page configuration.' });
  }
});

app.get(
  '/api/admin/ice-cream-page/config',
  requirePermission('cms.ice_cream_page'),
  (_req, res) => {
    try {
      res.json({ state: db.getIceCreamPageManagerState() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load Ice Cream page manager state.' });
    }
  }
);

app.put(
  '/api/admin/ice-cream-page/config',
  requirePermission('cms.ice_cream_page'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const incoming = req.body?.config || req.body || {};
      const mode: 'draft' | 'publish' = req.body?.mode === 'draft' ? 'draft' : 'publish';

      // Strictly validate any supplied YouTube/Vimeo embed URLs across all 3 slots
      if (incoming?.sections && typeof incoming.sections === 'object') {
        for (const slotKey of ICE_CREAM_SECTION_KEYS) {
          const slot = incoming.sections[slotKey];
          if (slot?.video?.sourceType === 'embed' && slot?.video?.embedUrl) {
            const checked = parseAndValidateVideoEmbedUrl(slot.video.embedUrl);
            if (!checked.valid) {
              res.status(400).json({
                error: `${slotKey}: ${checked.error || 'Invalid video embed URL.'}`,
              });
              return;
            }
          }
        }
      }

      const state = await db.saveIceCreamPageManagerConfig(
        incoming,
        mode,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({
        success: true,
        state,
        message:
          mode === 'publish'
            ? 'Ice Cream Machinery Page changes published to the live website.'
            : 'Ice Cream Machinery Page draft saved successfully.',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save Ice Cream page configuration.' });
    }
  }
);

app.post(
  '/api/admin/ice-cream-page/upload-video',
  requirePermission('cms.ice_cream_page'),
  express.raw({
    type: ['video/mp4', 'video/webm', 'application/octet-stream'],
    limit: '85mb',
  }),
  async (req, res) => {
    try {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const rawName = String(req.query.fileName || req.headers['x-file-name'] || 'ice-cream-video.mp4');
      const optimize = String(req.query.optimize || '').toLowerCase() === 'true';
      const meta = await db.cinematicVideos.saveUploadedVideoBuffer(buf, rawName, {
        optimize,
        target: 'desktop',
      });
      res.status(201).json({ success: true, video: meta });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload video file.' });
    }
  }
);

app.post(
  '/api/admin/ice-cream-page/upload-poster',
  requirePermission('cms.ice_cream_page'),
  async (req, res) => {
    try {
      const { fileName, dataBase64 } = req.body || {};
      const poster = await db.cinematicVideos.saveUploadedPosterDataUrl(
        String(dataBase64 || ''),
        String(fileName || 'poster.jpg')
      );
      res.status(201).json({ success: true, poster });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload poster image.' });
    }
  }
);

app.delete(
  '/api/admin/ice-cream-page/videos/:slotKey',
  requirePermission('cms.ice_cream_page'),
  async (req, res) => {
    try {
      const slotKey = String(req.params.slotKey || '');
      if (!ICE_CREAM_SECTION_KEYS.includes(slotKey as any)) {
        res.status(400).json({ error: 'Invalid Ice Cream video section slot.' });
        return;
      }
      const session = (req as any).authSession;
      const mode: 'draft' | 'publish' = req.query.mode === 'publish' ? 'publish' : 'draft';
      const state = await db.removeIceCreamSectionVideo(
        slotKey as any,
        mode,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, state });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to remove video from section.' });
    }
  }
);

// 3D Cinematic Chef Welcome Experience Manager (Public Published Config + Super Admin CRUD, Versioning & Asset Uploads)
app.get('/api/chef-welcome/config', (_req, res) => {
  try {
    const state = db.getChefWelcomeManagerState();
    res.json({
      config: state.published,
      publishedAt: state.publishedAt,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load 3D Chef Welcome configuration.' });
  }
});

app.get(
  '/api/admin/chef-welcome/config',
  requirePermission('cms.chef_welcome'),
  (_req, res) => {
    try {
      res.json({ state: db.getChefWelcomeManagerState() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load Chef Welcome Experience Manager.' });
    }
  }
);

app.put(
  '/api/admin/chef-welcome/config',
  requirePermission('cms.chef_welcome'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const incoming = req.body?.config || req.body || {};
      const mode: 'draft' | 'publish' = req.body?.mode === 'draft' ? 'draft' : 'publish';
      const note = typeof req.body?.note === 'string' ? req.body.note : undefined;

      const state = await db.saveChefWelcomeManagerConfig(
        incoming,
        mode,
        session?.name || 'Super Admin',
        session?.role || 'super_admin',
        note
      );
      res.json({
        success: true,
        state,
        message:
          mode === 'publish'
            ? '3D Cinematic Chef Welcome Experience published live to the website.'
            : '3D Cinematic Chef Welcome draft saved securely.',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save 3D Chef Welcome configuration.' });
    }
  }
);

app.post(
  '/api/admin/chef-welcome/restore/:versionId',
  requirePermission('cms.chef_welcome'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const versionId = String(req.params.versionId || '').trim();
      const mode: 'draft' | 'publish' = req.body?.mode === 'publish' ? 'publish' : 'draft';
      const state = await db.restoreChefWelcomeVersion(
        versionId,
        mode,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({
        success: true,
        state,
        message:
          mode === 'publish'
            ? 'Selected welcome version restored and published live.'
            : 'Selected welcome version loaded into draft.',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to restore welcome version.' });
    }
  }
);

function detectChefWelcomeUploadSignature(
  kind: 'model' | 'audio' | 'image',
  buf: Buffer,
  rawName: string
): { valid: boolean; ext?: string; mimeType?: string; error?: string } {
  if (!buf || buf.length < 4) {
    return { valid: false, error: 'Uploaded file is empty or corrupted.' };
  }
  const lowerExt = path.extname(rawName || '').toLowerCase();

  if (kind === 'model') {
    if (buf.length > 25 * 1024 * 1024) {
      return { valid: false, error: '3D model exceeds the 25 MB maximum upload size.' };
    }
    // GLB binary magic: 0x67 0x6C 0x54 0x46 ("glTF")
    if (buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46) {
      return { valid: true, ext: '.glb', mimeType: 'model/gltf-binary' };
    }
    // GLTF JSON structure
    if (lowerExt === '.gltf' || buf.slice(0, 64).toString('utf8').trimStart().startsWith('{')) {
      try {
        const parsed = JSON.parse(buf.toString('utf8'));
        if (parsed && typeof parsed === 'object' && parsed.asset && typeof parsed.asset === 'object') {
          return { valid: true, ext: '.gltf', mimeType: 'model/gltf+json' };
        }
      } catch {
        // invalid json
      }
    }
    return { valid: false, error: 'Invalid 3D model file. Please upload a valid .GLB or .GLTF file.' };
  }

  if (kind === 'audio') {
    if (buf.length > 15 * 1024 * 1024) {
      return { valid: false, error: 'Audio file exceeds the 15 MB maximum upload size.' };
    }
    // WAV: RIFF....WAVE
    if (
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WAVE'
    ) {
      return { valid: true, ext: '.wav', mimeType: 'audio/wav' };
    }
    // OGG: OggS
    if (buf.toString('ascii', 0, 4) === 'OggS') {
      return { valid: true, ext: '.ogg', mimeType: 'audio/ogg' };
    }
    // WEBM: EBML 0x1A 0x45 0xDF 0xA3
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return { valid: true, ext: '.webm', mimeType: 'audio/webm' };
    }
    // MP3: ID3 tag or MPEG sync frame (0xFF 0xE0+)
    if (
      buf.toString('ascii', 0, 3) === 'ID3' ||
      (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
    ) {
      return { valid: true, ext: '.mp3', mimeType: 'audio/mpeg' };
    }
    return {
      valid: false,
      error: 'Invalid audio file. Please upload a genuine MP3, WAV, OGG, or WEBM audio file.',
    };
  }

  // kind === 'image'
  if (buf.length > 10 * 1024 * 1024) {
    return { valid: false, error: 'Image file exceeds the 10 MB maximum upload size.' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { valid: true, ext: '.png', mimeType: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { valid: true, ext: '.jpg', mimeType: 'image/jpeg' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { valid: true, ext: '.webp', mimeType: 'image/webp' };
  }
  return { valid: false, error: 'Invalid image file. Please upload a genuine PNG, JPG, or WEBP image.' };
}

app.post(
  '/api/admin/chef-welcome/upload-asset',
  requirePermission('cms.chef_welcome'),
  express.raw({
    type: [
      'application/octet-stream',
      'model/gltf-binary',
      'model/gltf+json',
      'audio/*',
      'image/*',
    ],
    limit: '26mb',
  }),
  async (req, res) => {
    try {
      const kindRaw = String(req.query.kind || 'image').trim().toLowerCase();
      if (kindRaw !== 'model' && kindRaw !== 'audio' && kindRaw !== 'image') {
        res.status(400).json({ error: 'Invalid asset kind. Must be model, audio, or image.' });
        return;
      }
      const kind = kindRaw as 'model' | 'audio' | 'image';
      const rawName = String(req.query.fileName || req.headers['x-file-name'] || `asset-${kind}`);
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

      const sig = detectChefWelcomeUploadSignature(kind, buf, rawName);
      if (!sig.valid || !sig.ext || !sig.mimeType) {
        res.status(400).json({ error: sig.error || 'Unsupported or invalid file content.' });
        return;
      }

      const safeBase = path
        .basename(rawName, path.extname(rawName))
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || kind;
      const storedName = `${kind}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}${sig.ext}`;
      const destPath = path.resolve(CHEF_WELCOME_UPLOADS_DIR, storedName);
      if (!destPath.startsWith(CHEF_WELCOME_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid target storage path.' });
        return;
      }

      await fs.promises.writeFile(destPath, buf);
      res.status(201).json({
        success: true,
        asset: {
          url: `/api/uploads/chef-welcome/${storedName}`,
          fileName: path.basename(rawName).slice(0, 120) || storedName,
          storedName,
          sizeBytes: buf.length,
          mimeType: sig.mimeType,
          kind,
        },
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload welcome experience asset.' });
    }
  }
);

// Ice Cream Plant API Routes
app.get('/api/ice-cream-plant/process-flow', (req, res) => {
  res.json(db.getIceCreamProcessFlow());
});

app.put('/api/ice-cream-plant/process-flow', requirePermission('products.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { stages } = req.body;
    if (!Array.isArray(stages)) {
      return res.status(400).json({ error: 'stages array is required' });
    }
    const updated = await db.updateIceCreamProcessFlow(stages, session?.name || 'Admin');
    res.json({ success: true, stages: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ice-cream-plant/comparison', (req, res) => {
  res.json(db.getIceCreamComparison());
});

app.put('/api/ice-cream-plant/comparison', requirePermission('products.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { comparison } = req.body;
    if (!comparison || !Array.isArray(comparison.rows)) {
      return res.status(400).json({ error: 'valid comparison object with rows is required' });
    }
    const updated = await db.updateIceCreamComparison(comparison, session?.name || 'Admin');
    res.json({ success: true, comparison: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ice-cream-plant/inquiry', async (req, res) => {
  try {
    const body = req.body || {};
    const fullName = String(body.fullName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const plantScale = String(body.plantScale || '').trim();
    if (!fullName || !phone || !email || !plantScale) {
      return res.status(400).json({ error: 'Full name, phone, email, and plant scale are required.' });
    }
    // Reuse the shared enquiry validation so email/phone format + sanitisation match the rest of the site.
    const validation = validateInquirySubmission({
      name: fullName,
      email,
      phone,
      companyName: body.companyName,
      city: body.city,
      equipmentInterest: 'Ice Cream Plant Machinery',
      message: `Ice Cream Plant Inquiry — Scale: ${plantScale}${body.plannedCapacity ? ` | Capacity: ${body.plannedCapacity}` : ''}${body.additionalRequirements ? ` | ${body.additionalRequirements}` : ''}`,
    });
    if (!validation.valid || !validation.value) {
      return res.status(400).json({ error: validation.errors[0] || 'Please check the inquiry details and try again.' });
    }
    const input = validation.value;
    const result = await db.createIceCreamInquiry(req.body, fullName);
    const emailMeta = await dispatchInquiryNotificationEmail({
      inquiryId: result.lead.id,
      sourceLabel: 'Automatic (Ice Cream Plant Inquiry)',
      snapshot: {
        inquiryId: result.lead.id,
        customerName: input.name,
        phone: input.phone,
        email: input.email,
        companyName: input.companyName || undefined,
        city: input.city || undefined,
        productOrService: `Ice Cream Plant Setup (${plantScale} scale)`,
        message: input.message,
        submittedAt: result.lead.createdAt || new Date().toISOString(),
        source: 'Website Inquiry',
      },
    });
    res.json({
      success: true,
      referenceNumber: result.referenceNumber,
      quotationId: result.quotation.id,
      leadId: result.lead.id,
      emailNotification: emailMeta,
      customerMessage: 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.',
      message: `Your inquiry has been registered successfully with reference number ${result.referenceNumber}. Our plant project engineer will contact you shortly with the layout and pricing document.`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- 3D Showroom & 3D Setup Planner Routes ---
app.get('/api/planner/materials', (req, res) => {
  res.json(db.getPlannerMaterials());
});

app.get('/api/planner/designs', requireAuthenticatedUser, (req, res) => {
  const session = (req as any).authSession;
  const designs = db.getCustomerPlannerDesigns(session.userId);
  res.json({ designs });
});

app.get('/api/planner/cad-settings', (_req, res) => {
  res.json(db.getPlannerCadSettings());
});

app.post('/api/planner/designs', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const cadSettings = db.getPlannerCadSettings();
    if (session.role === 'sales_manager' && !cadSettings.rolePermissions.sales_manager.canSaveProjects) {
      return res.status(403).json({ error: 'Sales Manager role is not permitted to save planner projects.' });
    }
    if (session.role === 'accountant' && !cadSettings.rolePermissions.accountant.canSaveProjects) {
      return res.status(403).json({ error: 'Accounts role is not permitted to save planner projects.' });
    }

    const {
      room,
      items,
      customShapes,
      utilityRoutes,
      drawings,
      layers,
      snapSettings,
      versionNote,
      name,
      kitchenType,
      unit,
      wallFinishId,
      floorFinishId,
      id,
      saveAsNewVersion,
      layout2dImage,
      preview3dImage,
      notes,
    } = req.body || {};
    if (!room || typeof room.lengthM !== 'number' || typeof room.widthM !== 'number' || room.lengthM <= 0 || room.widthM <= 0) {
      return res.status(400).json({ error: 'Valid room dimensions are required to save a design.' });
    }
    const allowedUnits = new Set(['mm', 'cm', 'ft', 'in', 'm']);
    const normalizedUnit = allowedUnits.has(String(unit)) ? (String(unit) as 'mm' | 'cm' | 'ft' | 'in' | 'm') : 'ft';
    const saved = await db.savePlannerDesign(
      session.userId,
      session.name,
      session.email,
      {
        id,
        saveAsNewVersion: Boolean(saveAsNewVersion),
        versionNote: typeof versionNote === 'string' ? versionNote.slice(0, 120) : undefined,
        name,
        kitchenType,
        unit: normalizedUnit,
        room,
        items: Array.isArray(items) ? items : [],
        customShapes: Array.isArray(customShapes) ? customShapes : [],
        utilityRoutes: Array.isArray(utilityRoutes) ? utilityRoutes : [],
        drawings: Array.isArray(drawings) ? drawings : [],
        layers: Array.isArray(layers) ? layers : undefined,
        snapSettings,
        wallFinishId,
        floorFinishId,
        layout2dImage,
        preview3dImage,
        notes,
      }
    );
    res.status(201).json({ success: true, design: saved });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to save design.' });
  }
});

app.post('/api/planner/designs/:id/restore-version', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const versionNumber = Number(req.body?.version);
    if (!Number.isInteger(versionNumber) || versionNumber < 1) {
      return res.status(400).json({ error: 'Valid positive version number is required.' });
    }
    const isAdmin = ['super_admin', 'admin', 'sales_manager'].includes(session.role);
    const restored = await db.restorePlannerDesignVersion(session.userId, req.params.id, versionNumber, isAdmin);
    if (!restored) {
      return res.status(404).json({ error: 'Design or requested version not found.' });
    }
    res.json({ success: true, design: restored });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to restore project version.' });
  }
});

app.delete('/api/planner/designs/:id', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isAdmin = ['super_admin', 'admin', 'sales_manager'].includes(session.role);
    const deleted = await db.deletePlannerDesign(session.userId, req.params.id, isAdmin);
    if (!deleted) {
      return res.status(404).json({ error: 'Design not found or access denied.' });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to delete design.' });
  }
});

app.post('/api/planner/designs/:id/duplicate', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const duplicated = await db.duplicatePlannerDesign(session.userId, req.params.id);
    if (!duplicated) {
      return res.status(404).json({ error: 'Design not found or access denied.' });
    }
    res.status(201).json({ success: true, design: duplicated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to duplicate design.' });
  }
});

app.post('/api/planner/designs/:id/share', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isAdmin = ['super_admin', 'admin', 'sales_manager'].includes(session.role);
    const result = await db.ensureDesignShareToken(session.userId, req.params.id, isAdmin);
    if (!result) {
      return res.status(404).json({ error: 'Design not found or access denied.' });
    }
    res.json({
      success: true,
      shareToken: result.shareToken,
      sharePath: `/?view=planner&sharedDesign=${encodeURIComponent(result.shareToken)}`,
      design: result.design,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to generate share link.' });
  }
});

app.get('/api/planner/shared/:token', (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!token) return res.status(400).json({ error: 'Share token is required.' });
  const shared = db.getSharedPlannerDesign(token);
  if (!shared) return res.status(404).json({ error: 'Shared kitchen design link not found or expired.' });
  res.json({ success: true, design: shared });
});

app.post('/api/planner/quotation', publicFormRateLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const customerName = String(body.customerName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const room = body.room;

    if (!customerName || !phone || !email) {
      return res.status(400).json({ error: 'Customer name, mobile number, and email address are required.' });
    }
    if (!room || typeof room.lengthM !== 'number' || typeof room.widthM !== 'number' || room.lengthM <= 0 || room.widthM <= 0) {
      return res.status(400).json({ error: 'Valid room dimensions are required.' });
    }
    const validation = validateInquirySubmission({
      name: customerName,
      email,
      phone,
      companyName: body.companyName,
      city: body.city,
      equipmentInterest: body.kitchenType || 'Commercial Kitchen',
      message: `3D Kitchen Setup Planner Quotation — Kitchen Type: ${body.kitchenType || 'Commercial Kitchen'} | Room: ${room.lengthM}m × ${room.widthM}m${body.additionalRequirements ? ` | ${body.additionalRequirements}` : ''}`,
    });
    if (!validation.valid || !validation.value) {
      return res.status(400).json({ error: validation.errors[0] || 'Please check the enquiry details and try again.' });
    }
    const input = validation.value;

    // Attach customerId if valid Bearer session is present
    let customerId: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const session = db.getSessionByToken(authHeader.slice(7).trim());
      if (session) customerId = session.userId;
    }

    const allowedQuoteUnits = new Set(['mm', 'cm', 'ft', 'in', 'm']);
    const normalizedQuoteUnit = allowedQuoteUnits.has(String(body.unit))
      ? (String(body.unit) as 'mm' | 'cm' | 'ft' | 'in' | 'm')
      : 'ft';

    const result = await db.createPlannerQuotationRequest({
      designId: body.designId,
      customerId,
      customerName: input.name,
      companyName: input.companyName,
      phone: input.phone,
      email: input.email,
      city: input.city,
      state: String(body.state || '').trim(),
      kitchenType: body.kitchenType || 'Commercial Kitchen',
      unit: normalizedQuoteUnit,
      room,
      items: Array.isArray(body.items) ? body.items : [],
      wallFinishId: body.wallFinishId || db.getPlannerMaterials().defaultWallFinishId,
      floorFinishId: body.floorFinishId || db.getPlannerMaterials().defaultFloorFinishId,
      layout2dImage: body.layout2dImage,
      preview3dImage: body.preview3dImage,
      additionalRequirements: body.additionalRequirements,
    });

    const plannerEmailMeta = await dispatchInquiryNotificationEmail({
      inquiryId: result.lead.id,
      sourceLabel: 'Automatic (3D Setup Planner Quotation)',
      snapshot: {
        inquiryId: result.lead.id,
        customerName: input.name,
        phone: input.phone,
        email: input.email,
        companyName: input.companyName || undefined,
        city: input.city || undefined,
        productOrService: `3D Kitchen Setup — ${body.kitchenType || 'Commercial Kitchen'}`,
        message: input.message,
        submittedAt: result.lead.createdAt || new Date().toISOString(),
        source: '3D Setup Planner Quotation',
      },
    });

    res.status(201).json({
      success: true,
      enquiryNumber: result.enquiry.enquiryNumber,
      enquiry: result.enquiry,
      leadId: result.lead.id,
      emailNotification: plannerEmailMeta,
      customerMessage: 'Thank you for contacting Kitchkraft. Our team will get back to you shortly.',
      message: `Your kitchen setup quotation request has been registered with Enquiry ID ${result.enquiry.enquiryNumber}.`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to submit planner quotation request.' });
  }
});

// Admin-only 3D Showroom & 3D Setup Planner Management Routes
app.put('/api/admin/products/:id/3d', requireAdminAuth, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const updated = await db.updateProduct3DConfig(req.params.id, req.body || {}, session?.name || 'Admin');
    if (!updated) return res.status(404).json({ error: 'Product not found.' });
    res.json({ success: true, product: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update product 3D configuration.' });
  }
});

app.get('/api/admin/3d-catalog-audit', requireAdminAuth, (req, res) => {
  res.json({ report: db.getCatalog3DIntegrationReport() });
});

app.get('/api/admin/planner/designs', requireAdminAuth, (req, res) => {
  res.json({ designs: db.getAllPlannerDesigns() });
});

app.get('/api/admin/planner/enquiries', requireAdminAuth, (req, res) => {
  res.json({ enquiries: db.getPlannerEnquiries() });
});

app.put('/api/admin/planner/enquiries/:id', requireAdminAuth, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const updated = await db.updatePlannerEnquiry(req.params.id, req.body || {}, session?.name || 'Admin');
    if (!updated) return res.status(404).json({ error: 'Planner enquiry not found.' });
    res.json({ success: true, enquiry: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update planner enquiry.' });
  }
});

app.post('/api/admin/planner/enquiries/:id/create-quotation', requireAdminAuth, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const result = await db.convertPlannerEnquiryToQuotation(req.params.id, session?.name || 'Admin');
    if (!result) return res.status(404).json({ error: 'Planner enquiry not found.' });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to generate quotation from planner enquiry.' });
  }
});

app.put('/api/admin/planner/materials', requireAdminAuth, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const updated = await db.updatePlannerMaterials(req.body || {}, session?.name || 'Admin');
    res.json({ success: true, materials: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update planner materials.' });
  }
});

app.put('/api/admin/planner/cad-settings', requireAdminAuth, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const isSuper = session?.role === 'super_admin' || session?.role === 'admin';
    const current = db.getPlannerCadSettings();
    const salesAllowed = session?.role === 'sales_manager' && current.rolePermissions.sales_manager.canManageSettings;
    const acctAllowed = session?.role === 'accountant' && current.rolePermissions.accountant.canManageSettings;
    if (!isSuper && !salesAllowed && !acctAllowed) {
      return res.status(403).json({ error: 'Super Admin access is required to modify CAD Planner settings.' });
    }
    const updated = await db.updatePlannerCadSettings(req.body || {}, session?.name || 'Super Admin');
    res.json({ success: true, settings: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update CAD planner settings.' });
  }
});

app.post('/api/admin/planner/convert-shape-to-product', requireAdminAuth, async (req, res) => {
  try {
    const session = (req as any).authSession;
    if (session?.role !== 'super_admin' && session?.role !== 'admin') {
      return res.status(403).json({ error: 'Only Super Admin can convert a custom shape into a catalog product.' });
    }
    const shape = req.body?.shape;
    if (!shape || !shape.name || typeof shape.lengthM !== 'number' || typeof shape.widthM !== 'number') {
      return res.status(400).json({ error: 'Valid custom shape payload is required.' });
    }
    const product = await db.convertCustomShapeToProduct(shape, session?.name || 'Super Admin');
    res.status(201).json({ success: true, product });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to convert custom shape to product.' });
  }
});

// --- Cloud SQL User Sync Routes ---
app.get('/api/sql/me', requireFirebaseAuth, async (req, res) => {
  try {
    const authUser = (req as FirebaseAuthRequest).firebaseUser!;
    const { getOrCreateSqlUser } = await loadUsersModule();
    const sqlUser = await getOrCreateSqlUser(
      authUser.uid,
      authUser.email || `${authUser.uid}@firebase.local`,
      authUser.name || '',
      authUser.picture || ''
    );
    res.json({ user: sqlUser });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not synchronize account.' });
  }
});

app.get('/api/sql/blueprints', requireFirebaseAuth, async (req, res) => {
  try {
    const authUser = (req as FirebaseAuthRequest).firebaseUser!;
    const { getOrCreateSqlUser, listUserBlueprints } = await loadUsersModule();
    await getOrCreateSqlUser(
      authUser.uid,
      authUser.email || `${authUser.uid}@firebase.local`,
      authUser.name || '',
      authUser.picture || ''
    );
    const blueprints = await listUserBlueprints(authUser.uid);
    res.json({ blueprints });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not load saved blueprints.' });
  }
});

app.post('/api/sql/blueprints', requireFirebaseAuth, async (req, res) => {
  try {
    const authUser = (req as FirebaseAuthRequest).firebaseUser!;
    const { title, machineCategory, notes, aiModel } = req.body || {};
    if (!title || typeof title !== 'string' || !notes || typeof notes !== 'string') {
      res.status(400).json({ error: 'title and notes are required.' });
      return;
    }
    const { getOrCreateSqlUser, createUserBlueprint } = await loadUsersModule();
    const sqlUser = await getOrCreateSqlUser(
      authUser.uid,
      authUser.email || `${authUser.uid}@firebase.local`,
      authUser.name || '',
      authUser.picture || ''
    );
    const blueprint = await createUserBlueprint(sqlUser.id, {
      title,
      machineCategory: typeof machineCategory === 'string' ? machineCategory : 'Commercial Kitchen',
      notes,
      aiModel: typeof aiModel === 'string' ? aiModel : 'planner',
    });
    res.status(201).json({ blueprint });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not save blueprint.' });
  }
});

app.delete('/api/sql/blueprints/:id', requireFirebaseAuth, async (req, res) => {
  try {
    const authUser = (req as FirebaseAuthRequest).firebaseUser!;
    const blueprintId = Number(req.params.id);
    if (!Number.isInteger(blueprintId) || blueprintId <= 0) {
      res.status(400).json({ error: 'Valid blueprint ID is required.' });
      return;
    }
    const { getOrCreateSqlUser, deleteUserBlueprint } = await loadUsersModule();
    const sqlUser = await getOrCreateSqlUser(
      authUser.uid,
      authUser.email || `${authUser.uid}@firebase.local`,
      authUser.name || '',
      authUser.picture || ''
    );
    const deleted = await deleteUserBlueprint(sqlUser.id, blueprintId);
    res.json({ success: deleted });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not delete blueprint.' });
  }
});

// ==========================================
// ADMINISTRATION MODULE: STAFF REGISTER, ATTENDANCE, PAYROLL, LEAVES, SITES & STAFF PORTAL APIs
// ==========================================

const STAFF_UPLOAD_EXTS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

app.post(
  '/api/uploads/staff-media',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const { fileName, dataBase64, kind = 'photo' } = req.body || {};
      const rawName = path.basename(String(fileName || ''));
      const ext = path.extname(rawName).toLowerCase();
      if (!ext || !STAFF_UPLOAD_EXTS[ext]) {
        res.status(400).json({ error: 'Allowed formats: PNG, JPG, JPEG, WEBP, or PDF.' });
        return;
      }
      if (kind === 'photo' && ext === '.pdf') {
        res.status(400).json({ error: 'Employee photo must be an image (PNG, JPG, JPEG, WEBP).' });
        return;
      }
      const rawBase64 = String(dataBase64 || '').trim();
      const body = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
      const buffer = Buffer.from(body, 'base64');
      if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
        res.status(400).json({ error: 'File must be between 1 byte and 8 MB.' });
        return;
      }
      const safeKind = kind === 'document' ? 'document' : 'photo';
      // Magic-byte validation for PDF and image uploads
      if (ext === '.pdf' && buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
        res.status(400).json({ error: 'Invalid PDF file header.' });
        return;
      }
      if (ext === '.png' && !(buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)) {
        res.status(400).json({ error: 'Invalid PNG image header.' });
        return;
      }
      if ((ext === '.jpg' || ext === '.jpeg') && !(buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
        res.status(400).json({ error: 'Invalid JPEG image header.' });
        return;
      }
      if (ext === '.webp' && !(buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP')) {
        res.status(400).json({ error: 'Invalid WEBP image header.' });
        return;
      }
      const storedName = `staff-${safeKind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const resolvedPath = path.resolve(STAFF_UPLOADS_DIR, storedName);
      if (!resolvedPath.startsWith(STAFF_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination path.' });
        return;
      }
      fs.writeFileSync(resolvedPath, buffer);
      res.status(201).json({
        success: true,
        url: `/api/uploads/staff/${storedName}`,
        fileName: rawName,
        sizeBytes: buffer.length,
        mimeType: STAFF_UPLOAD_EXTS[ext],
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Staff file upload failed.' });
    }
  }
);

app.get('/api/uploads/staff/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const isPrivateDocument = !filename.startsWith('staff-photo-') || ext === '.pdf';
  if (isPrivateDocument) {
    const token = extractBearerToken(req);
    const session = db.getSessionByToken(token);
    if (!session || (!isEmployeeSession(session) && session.role !== 'staff')) {
      res.status(401).json({ error: 'Authentication required to access private staff documents.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
  }
  const resolvedPath = path.resolve(STAFF_UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(STAFF_UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const contentType = STAFF_UPLOAD_EXTS[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported file type.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolvedPath);
});

// Staff Site Login Authentication (Isolated from Customer & Admin Login)
app.post('/api/staff-auth/login', authLoginRateLimiter, async (req, res) => {
  try {
    const { identifier, password, workLocation } = req.body || {};
    if (!identifier || !password || !workLocation) {
      res.status(400).json({ error: 'Staff ID / Username / Mobile, Password, and Work Location are required.' });
      return;
    }
    const result = await db.authenticateStaffMember(
      String(identifier),
      String(password),
      workLocation,
      {
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
      }
    );
    if (!result.success || !result.user || !result.token) {
      res.status(401).json({ error: result.error || 'Staff login failed.' });
      return;
    }
    res.json({ success: true, user: result.user, token: result.token });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Staff authentication error.' });
  }
});

// Staff Self-Only Portal Endpoints (strictly scoped to authenticated staffId)
app.get('/api/staff/me/dashboard', requireStaffAuth, (req, res) => {
  try {
    const staffSession = (req as any).staffSession;
    const data = db.getStaffSelfDashboardData(staffSession.staffRecordId);
    if (!data) {
      res.status(404).json({ error: 'Staff profile not found.' });
      return;
    }
    res.json({ success: true, ...data });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load staff dashboard.' });
  }
});

app.get('/api/staff/me/monthly-attendance', requireStaffAuth, (req, res) => {
  try {
    const staffSession = (req as any).staffSession;
    const staffProfile = (req as any).staffProfile;
    if (!staffProfile.selfPermissions.includes('my_monthly_attendance')) {
      res.status(403).json({ error: 'Monthly attendance view is not enabled for your account.' });
      return;
    }
    const now = new Date();
    const year = Number(req.query.year) || now.getFullYear();
    const month = Number(req.query.month) || now.getMonth() + 1;
    const rows = db.getMonthlyAttendanceRegister(year, month, { staffId: staffSession.staffRecordId });
    res.json({ success: true, summary: rows[0] || null });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load monthly attendance.' });
  }
});

app.post('/api/staff/me/attendance', requireStaffAuth, async (req, res) => {
  try {
    const staffSession = (req as any).staffSession;
    const { action, workLocation, remarks } = req.body || {};
    if (action !== 'check_in' && action !== 'check_out') {
      res.status(400).json({ error: 'Action must be check_in or check_out.' });
      return;
    }
    const record = await db.markStaffSelfAttendance(
      staffSession.staffRecordId,
      action,
      workLocation || staffSession.selectedWorkLocation,
      remarks
    );
    res.json({ success: true, record });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not mark self attendance.' });
  }
});

app.post('/api/staff/me/leave-requests', requireStaffAuth, async (req, res) => {
  try {
    const staffSession = (req as any).staffSession;
    const staffProfile = (req as any).staffProfile;
    if (!staffProfile.selfPermissions.includes('leave_request')) {
      res.status(403).json({ error: 'Leave request submission is not enabled for your account.' });
      return;
    }
    const { leaveType, fromDate, toDate, reason } = req.body || {};
    const record = await db.createLeaveRequest(
      {
        staffId: staffSession.staffRecordId,
        leaveType,
        fromDate,
        toDate,
        reason,
        autoApprove: false,
      },
      staffProfile.fullName,
      'staff'
    );
    res.status(201).json({ success: true, leaveRequest: record });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not submit leave request.' });
  }
});

app.get('/api/staff/me/ot-od-summary', requireStaffAuth, (req, res) => {
  try {
    const staffSession = (req as any).staffSession;
    const month = req.query.month ? String(req.query.month) : undefined;
    const summary = db.getStaffSelfOtOdSummary(staffSession.staffRecordId, month);
    if (!summary) {
      res.status(404).json({ error: 'Staff profile not found.' });
      return;
    }
    res.json({ success: true, summary });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load OT & OD summary.' });
  }
});

app.post('/api/staff/me/ot-od-request', requireStaffAuth, async (req, res) => {
  try {
    const staffSession = (req as any).staffSession;
    const { date, requestType, checkInTime, checkOutTime, reason, otConsentConfirmed } = req.body || {};
    if (requestType !== 'ot' && requestType !== 'od') {
      res.status(400).json({ error: 'requestType must be ot or od.' });
      return;
    }
    const record = await db.submitStaffSelfOtOdRequest(staffSession.staffRecordId, {
      date,
      requestType,
      checkInTime,
      checkOutTime,
      reason,
      otConsentConfirmed,
    });
    res.status(201).json({ success: true, record });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not submit OT/OD request.' });
  }
});

// Admin — Staff Register
app.get(
  '/api/admin/administration/staff',
  requireAnyPermission([
    'admin_staff.view',
    'admin_staff.manage',
    'admin_attendance.manage',
    'admin_payroll.manage',
    'admin_site_login.manage',
    'admin_leave.manage',
    'admin_reports.export',
    'admin_ot_od.view',
    'admin_ot_od.approve',
    'admin_shifts.manage',
  ]),
  (req, res) => {
    const staff = db.getStaffMembers({
      search: String(req.query.search || ''),
      status: String(req.query.status || 'ALL'),
      department: String(req.query.department || 'ALL'),
      workLocation: String(req.query.workLocation || 'ALL'),
      staffCategory: String(req.query.staffCategory || 'ALL'),
    });
    res.json({ success: true, staff });
  }
);

app.post(
  '/api/admin/administration/staff',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const staff = await db.createStaffMember(req.body || {}, session.name, session.role);
      broadcastAdminRealtime('staff:updated', session.name, { entityId: staff.id, entityLabel: staff.employeeCode, action: 'created' });
      res.status(201).json({ success: true, staff });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not add staff record.' });
    }
  }
);

app.put(
  '/api/admin/administration/staff/:id',
  requireAnyPermission(['admin_staff.manage', 'admin_site_login.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.updateStaffMember(req.params.id, req.body || {}, session.name, session.role);
      broadcastAdminRealtime('staff:updated', session.name, { entityId: req.params.id, entityLabel: (result as any)?.staff?.employeeCode, action: 'updated' });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not update staff record.' });
    }
  }
);

app.patch(
  '/api/admin/administration/staff/:id/status',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const { status, remarks } = req.body || {};
      const staff = await db.setStaffStatus(req.params.id, status, remarks, session.name, session.role);
      broadcastAdminRealtime('staff:updated', session.name, { entityId: req.params.id, entityLabel: staff.employeeCode, action: 'status' });
      res.json({ success: true, staff });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not update staff status.' });
    }
  }
);

app.delete(
  '/api/admin/administration/staff/:id',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.deleteStaffMemberForCleanup(req.params.id, session.name, session.role);
      broadcastAdminRealtime('staff:updated', session.name, { entityId: req.params.id, action: 'deleted' });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not delete staff record.' });
    }
  }
);

// Admin — Staff Recycle Bin (soft-deleted records, restorable)
app.get(
  '/api/admin/administration/staff-trash',
  requireAnyPermission(['admin_staff.view', 'admin_staff.manage']),
  (req, res) => {
    res.json({ success: true, staff: db.getStaffTrash() });
  }
);

app.post(
  '/api/admin/administration/staff-trash/:id/restore',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const staff = await db.restoreStaffMember(req.params.id, session.name, session.role);
      broadcastAdminRealtime('staff:updated', session.name, { entityId: req.params.id, action: 'restored' });
      res.json({ success: true, staff });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not restore staff record.' });
    }
  }
);

app.delete(
  '/api/admin/administration/staff-trash/:id',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.permanentlyDeleteStaffMember(req.params.id, session.name, session.role);
      broadcastAdminRealtime('staff:updated', session.name, { entityId: req.params.id, action: 'permanently_deleted' });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not permanently delete staff record.' });
    }
  }
);

// Admin — Department & Designation Master Data
app.get(
  '/api/admin/administration/staff-departments',
  requireAnyPermission(['admin_staff.view', 'admin_staff.manage', 'admin_reports.export']),
  (req, res) => {
    res.json({ success: true, departments: db.getStaffDepartments() });
  }
);

app.post(
  '/api/admin/administration/staff-departments',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const department = await db.saveStaffDepartment(req.body || {}, session.name, session.role);
      broadcastAdminRealtime('administration:updated', session.name, { entityId: department.id, entityLabel: department.name, action: 'department_saved' });
      res.status(201).json({ success: true, department });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not save department.' });
    }
  }
);

app.delete(
  '/api/admin/administration/staff-departments/:id',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const department = await db.deleteStaffDepartment(req.params.id, session.name, session.role);
      broadcastAdminRealtime('administration:updated', session.name, { entityId: req.params.id, entityLabel: department.name, action: 'department_deactivated' });
      res.json({ success: true, department });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not deactivate department.' });
    }
  }
);

app.get(
  '/api/admin/administration/staff-designations',
  requireAnyPermission(['admin_staff.view', 'admin_staff.manage', 'admin_reports.export']),
  (req, res) => {
    res.json({ success: true, designations: db.getStaffDesignations() });
  }
);

app.post(
  '/api/admin/administration/staff-designations',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const designation = await db.saveStaffDesignation(req.body || {}, session.name, session.role);
      broadcastAdminRealtime('administration:updated', session.name, { entityId: designation.id, entityLabel: designation.name, action: 'designation_saved' });
      res.status(201).json({ success: true, designation });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not save designation.' });
    }
  }
);

app.delete(
  '/api/admin/administration/staff-designations/:id',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const designation = await db.deleteStaffDesignation(req.params.id, session.name, session.role);
      broadcastAdminRealtime('administration:updated', session.name, { entityId: req.params.id, entityLabel: designation.name, action: 'designation_deactivated' });
      res.json({ success: true, designation });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not deactivate designation.' });
    }
  }
);

// Admin — Custom Staff Fields
app.get(
  '/api/admin/administration/staff-custom-fields',
  requireAnyPermission(['admin_staff.view', 'admin_staff.manage']),
  (req, res) => {
    res.json({ success: true, fields: db.getStaffCustomFields() });
  }
);

app.post(
  '/api/admin/administration/staff-custom-fields',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const field = await db.saveStaffCustomField(req.body || {}, session.name, session.role);
      res.status(201).json({ success: true, field });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not save custom field.' });
    }
  }
);

app.post(
  '/api/admin/administration/staff-custom-fields/reorder',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(String) : [];
      const fields = await db.reorderStaffCustomFields(orderedIds, session.name, session.role);
      res.json({ success: true, fields });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not reorder custom fields.' });
    }
  }
);

app.delete(
  '/api/admin/administration/staff-custom-fields/:id',
  requirePermission('admin_staff.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const hardDelete = req.query.hard === '1' || req.query.hard === 'true';
      const result = await db.deleteStaffCustomField(req.params.id, hardDelete, session.name, session.role);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not remove custom field.' });
    }
  }
);

// Admin — Daily & Monthly Attendance Register
app.get(
  '/api/admin/administration/attendance/daily',
  requireAnyPermission(['admin_attendance.manage', 'admin_reports.export', 'admin_payroll.manage']),
  (req, res) => {
    const records = db.getDailyAttendance({
      date: req.query.date ? String(req.query.date) : undefined,
      month: req.query.month ? String(req.query.month) : undefined,
      staffId: req.query.staffId ? String(req.query.staffId) : undefined,
      department: req.query.department ? String(req.query.department) : undefined,
    });
    res.json({ success: true, records });
  }
);

app.post(
  '/api/admin/administration/attendance/daily',
  requirePermission('admin_attendance.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [req.body];
      const records = await db.saveDailyAttendanceBatch(entries, session.name, session.role);
      res.json({ success: true, records });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save attendance.' });
    }
  }
);

app.get(
  '/api/admin/administration/attendance/monthly',
  requireAnyPermission(['admin_attendance.manage', 'admin_reports.export', 'admin_payroll.manage']),
  (req, res) => {
    const now = new Date();
    const year = Number(req.query.year) || now.getFullYear();
    const month = Number(req.query.month) || now.getMonth() + 1;
    const rows = db.getMonthlyAttendanceRegister(year, month, {
      department: req.query.department ? String(req.query.department) : undefined,
      workLocation: req.query.workLocation ? String(req.query.workLocation) : undefined,
      staffId: req.query.staffId ? String(req.query.staffId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json({ success: true, year, month, rows });
  }
);

app.patch(
  '/api/admin/administration/attendance/:id/edit-time',
  requirePermission('admin_attendance.manage'),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const record = await db.editAttendanceTimeWithAudit(
        req.params.id,
        req.body || {},
        session.name,
        session.role
      );
      res.json({ success: true, record });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to edit attendance time.' });
    }
  }
);

app.post(
  '/api/admin/administration/attendance/:id/review-ot-od',
  requireAnyPermission(['admin_ot_od.approve', 'admin_attendance.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const { target, decision, approvedOtHours, odCredit, remarks, otConsentConfirmed } = req.body || {};
      if ((target !== 'ot' && target !== 'od') || (decision !== 'Approved' && decision !== 'Rejected')) {
        res.status(400).json({ error: 'Valid target (ot/od) and decision (Approved/Rejected) are required.' });
        return;
      }
      const record = await db.reviewAttendanceOtOd(
        req.params.id,
        { target, decision, approvedOtHours, odCredit, remarks, otConsentConfirmed },
        session.name,
        session.role
      );
      res.json({ success: true, record });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to review OT/OD entry.' });
    }
  }
);

app.get(
  '/api/admin/administration/ot-dashboard',
  requireAnyPermission([
    'admin_ot_od.view',
    'admin_ot_od.approve',
    'admin_attendance.manage',
    'admin_payroll.manage',
    'admin_reports.export',
  ]),
  (req, res) => {
    try {
      const data = db.getAdminOtOdDashboard('ot', {
        month: req.query.month ? String(req.query.month) : undefined,
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
        staffId: req.query.staffId ? String(req.query.staffId) : undefined,
        department: req.query.department ? String(req.query.department) : undefined,
        attendanceStatus: req.query.attendanceStatus ? String(req.query.attendanceStatus) : undefined,
        approvalStatus: req.query.approvalStatus ? String(req.query.approvalStatus) : undefined,
        paymentStatus: req.query.paymentStatus ? String(req.query.paymentStatus) : undefined,
      });
      res.json({ success: true, ...data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load Overtime dashboard.' });
    }
  }
);

app.get(
  '/api/admin/administration/od-dashboard',
  requireAnyPermission([
    'admin_ot_od.view',
    'admin_ot_od.approve',
    'admin_attendance.manage',
    'admin_payroll.manage',
    'admin_reports.export',
  ]),
  (req, res) => {
    try {
      const data = db.getAdminOtOdDashboard('od', {
        month: req.query.month ? String(req.query.month) : undefined,
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
        staffId: req.query.staffId ? String(req.query.staffId) : undefined,
        department: req.query.department ? String(req.query.department) : undefined,
        attendanceStatus: req.query.attendanceStatus ? String(req.query.attendanceStatus) : undefined,
        approvalStatus: req.query.approvalStatus ? String(req.query.approvalStatus) : undefined,
        paymentStatus: req.query.paymentStatus ? String(req.query.paymentStatus) : undefined,
      });
      res.json({ success: true, ...data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load Over Day dashboard.' });
    }
  }
);

// Admin — Leave & Holiday Management
app.get(
  '/api/admin/administration/holidays',
  requireAnyPermission(['admin_leave.manage', 'admin_attendance.manage', 'admin_reports.export']),
  (req, res) => {
    const year = req.query.year ? Number(req.query.year) : undefined;
    res.json({ success: true, holidays: db.getHolidays(year) });
  }
);

app.post('/api/admin/administration/holidays', requirePermission('admin_leave.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const holiday = await db.saveHoliday(req.body || {}, session.name, session.role);
    res.status(201).json({ success: true, holiday });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to save holiday.' });
  }
});

app.delete('/api/admin/administration/holidays/:id', requirePermission('admin_leave.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    await db.deleteHoliday(req.params.id, session.name, session.role);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to delete holiday.' });
  }
});

app.get(
  '/api/admin/administration/leaves',
  requireAnyPermission(['admin_leave.manage', 'admin_reports.export']),
  (req, res) => {
    const leaves = db.getLeaveRequests({
      staffId: req.query.staffId ? String(req.query.staffId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json({ success: true, leaves });
  }
);

app.post('/api/admin/administration/leaves', requirePermission('admin_leave.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const leaveRequest = await db.createLeaveRequest(req.body || {}, session.name, session.role);
    res.status(201).json({ success: true, leaveRequest });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to record leave.' });
  }
});

app.patch('/api/admin/administration/leaves/:id/decision', requirePermission('admin_leave.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { decision, remarks } = req.body || {};
    if (decision !== 'Approved' && decision !== 'Rejected') {
      res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
      return;
    }
    const leaveRequest = await db.decideLeaveRequest(req.params.id, decision, remarks, session.name, session.role);
    res.json({ success: true, leaveRequest });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to process leave decision.' });
  }
});

// Admin — Project / Customer Sites & Login History
app.get(
  '/api/admin/administration/project-sites',
  requireAnyPermission(['admin_site_login.manage', 'admin_reports.export', 'admin_staff.view']),
  (req, res) => {
    res.json({ success: true, projectSites: db.getProjectSites() });
  }
);

app.post('/api/admin/administration/project-sites', requirePermission('admin_site_login.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const site = await db.saveProjectSite(req.body || {}, session.name, session.role);
    res.status(201).json({ success: true, projectSite: site });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to save project site.' });
  }
});

app.delete('/api/admin/administration/project-sites/:id', requirePermission('admin_site_login.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    await db.deleteProjectSite(req.params.id, session.name, session.role);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to delete project site.' });
  }
});

app.get(
  '/api/admin/administration/login-history',
  requireAnyPermission(['admin_site_login.manage', 'admin_reports.export']),
  (req, res) => {
    const history = db.getStaffLoginHistory({
      staffId: req.query.staffId ? String(req.query.staffId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json({ success: true, history });
  }
);

// Admin — Salary Advances & Monthly Payroll
app.get(
  '/api/admin/administration/advances',
  requireAnyPermission(['admin_payroll.manage', 'admin_payroll.pay', 'admin_reports.export']),
  (req, res) => {
    const advances = db.getSalaryAdvances({
      staffId: req.query.staffId ? String(req.query.staffId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json({ success: true, advances });
  }
);

app.post('/api/admin/administration/advances', requirePermission('admin_payroll.pay'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const advance = await db.createSalaryAdvance(req.body || {}, session.name, session.role);
    res.status(201).json({ success: true, advance });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to record salary advance.' });
  }
});

app.get(
  '/api/admin/administration/salaries',
  requireAnyPermission(['admin_payroll.manage', 'admin_payroll.approve', 'admin_payroll.pay', 'admin_reports.export']),
  (req, res) => {
    const salaries = db.getMonthlySalaries({
      salaryMonth: req.query.salaryMonth ? String(req.query.salaryMonth) : undefined,
      staffId: req.query.staffId ? String(req.query.staffId) : undefined,
      paymentStatus: req.query.paymentStatus ? String(req.query.paymentStatus) : undefined,
    });
    res.json({ success: true, salaries });
  }
);

app.post('/api/admin/administration/salaries/generate', requirePermission('admin_payroll.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { salaryMonth } = req.body || {};
    const result = await db.generateMonthlySalaries(String(salaryMonth || ''), session.name, session.role);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to generate monthly salaries.' });
  }
});

app.put('/api/admin/administration/salaries/:id', requirePermission('admin_payroll.manage'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const salary = await db.updateMonthlySalaryAdjustments(req.params.id, req.body || {}, session.name, session.role);
    res.json({ success: true, salary });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update salary record.' });
  }
});

app.patch('/api/admin/administration/salaries/:id/status', requirePermission('admin_payroll.approve'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const { payrollStatus } = req.body || {};
    if (payrollStatus !== 'Reviewed' && payrollStatus !== 'Approved' && payrollStatus !== 'Locked') {
      res.status(400).json({ error: 'payrollStatus must be Reviewed, Approved, or Locked.' });
      return;
    }
    const salary = await db.approveOrLockMonthlySalary(req.params.id, payrollStatus, session.name, session.role);
    res.json({ success: true, salary });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update payroll status.' });
  }
});

app.post('/api/admin/administration/salaries/:id/payments', requirePermission('admin_payroll.pay'), async (req, res) => {
  try {
    const session = (req as any).authSession;
    const salary = await db.recordSalaryPayment(req.params.id, req.body || {}, session.name, session.role);
    res.json({ success: true, salary });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to record salary payment.' });
  }
});

// Admin — Administration Settings & Audit Logs
app.get(
  '/api/admin/administration/settings',
  requireAnyPermission([
    'admin_settings.manage',
    'admin_shifts.manage',
    'admin_staff.view',
    'admin_attendance.manage',
    'admin_payroll.manage',
    'admin_leave.manage',
    'admin_ot_od.view',
  ]),
  (req, res) => {
    res.json({ success: true, settings: db.getAdministrationSettings() });
  }
);

app.put(
  '/api/admin/administration/settings',
  requireAnyPermission(['admin_settings.manage', 'admin_shifts.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const settings = await db.updateAdministrationSettings(req.body || {}, session.name, session.role);
      res.json({ success: true, settings });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update administration settings.' });
    }
  }
);

app.get(
  '/api/admin/administration/shift-settings',
  requireAnyPermission(['admin_shifts.manage', 'admin_settings.manage', 'admin_attendance.manage', 'admin_payroll.manage', 'admin_ot_od.view']),
  (req, res) => {
    res.json({ success: true, settings: db.getAdministrationSettings() });
  }
);

app.put(
  '/api/admin/administration/shift-settings',
  requireAnyPermission(['admin_shifts.manage', 'admin_settings.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const settings = await db.updateAdministrationSettings(req.body || {}, session.name, session.role);
      res.json({ success: true, settings });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save shift & working hours settings.' });
    }
  }
);

app.get(
  '/api/admin/administration/audit-logs',
  requireAnyPermission(['admin_staff.view', 'admin_settings.manage', 'audit.view']),
  (req, res) => {
    const staffId = req.query.staffId ? String(req.query.staffId) : undefined;
    res.json({ success: true, logs: db.getStaffAuditLogs(staffId) });
  }
);

// =========================================================================
// WEBSITE MEDIA LIBRARY, COMPLETE AUDIT & SUPER ADMIN MEDIA MANAGEMENT API
// =========================================================================

app.get('/api/media/public-config', async (_req, res) => {
  try {
    await db.ensureMediaAuditInitialized(false);
    res.json({ success: true, ...db.getPublicMediaConfig() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load public media config.' });
  }
});

// Confined secure media library file serving
app.get('/api/uploads/media/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const resolvedPath = path.resolve(MEDIA_LIB_UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(MEDIA_LIB_UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType = SERVED_WEBSITE_MEDIA_CONTENT_TYPES[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported media type.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (ext === '.svg') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(resolvedPath);
});

async function writeConfinedMediaLibraryFile(
  fileName: string,
  dataBase64: string,
  kind: 'image' | 'video'
): Promise<{
  url: string;
  storedName: string;
  sizeBytes: number;
  mimeType: string;
  fileType: string;
  actualWidth: number | null;
  actualHeight: number | null;
}> {
  const { parseImageBinaryDimensions, inferFileTypeFromUrl } = await import('../utils/mediaLibrary.ts');
  const { sanitizeSvgContent } = await import('./mediaStore.ts');

  const allowedImageExts = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico'];
  const allowedVideoExts = ['.mp4', '.webm'];
  const allowed = kind === 'video' ? allowedVideoExts : allowedImageExts;
  const maxBytes = kind === 'video' ? 28 * 1024 * 1024 : 12 * 1024 * 1024;

  const rawName = path.basename(String(fileName || ''));
  const ext = path.extname(rawName).toLowerCase();
  if (!ext || !allowed.includes(ext)) {
    throw new Error(`Unsupported ${kind} format "${ext || 'unknown'}". Allowed: ${allowed.join(', ')}.`);
  }

  const cleaned = String(dataBase64 || '').includes(',')
    ? String(dataBase64).split(',').pop() || ''
    : String(dataBase64 || '');
  let buffer: Buffer = Buffer.from(cleaned, 'base64');
  if (!buffer.length) throw new Error('Uploaded file payload is empty.');
  if (buffer.length > maxBytes) {
    throw new Error(`File exceeds maximum upload limit of ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }

  // Strict magic-byte signature validation
  if (ext === '.png' && !(buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)) {
    throw new Error('Invalid PNG file signature.');
  }
  if ((ext === '.jpg' || ext === '.jpeg') && !(buffer[0] === 0xff && buffer[1] === 0xd8)) {
    throw new Error('Invalid JPEG file signature.');
  }
  if (ext === '.gif' && buffer.subarray(0, 3).toString('ascii') !== 'GIF') {
    throw new Error('Invalid GIF file signature.');
  }
  if (ext === '.webp' && buffer.subarray(0, 4).toString('ascii') !== 'RIFF') {
    throw new Error('Invalid WebP file signature.');
  }
  if (ext === '.mp4' && (buffer.length < 12 || buffer.subarray(4, 8).toString('ascii') !== 'ftyp')) {
    throw new Error('Invalid MP4 video file signature.');
  }
  if (ext === '.webm' && !(buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3)) {
    throw new Error('Invalid WebM video file signature.');
  }
  if (ext === '.svg') {
    const rawSvg = buffer.toString('utf8');
    if (!rawSvg.includes('<svg')) throw new Error('Invalid SVG file.');
    buffer = Buffer.from(sanitizeSvgContent(rawSvg), 'utf8');
  }

  const storedName = `media-${kind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const resolvedPath = path.resolve(MEDIA_LIB_UPLOADS_DIR, storedName);
  if (!resolvedPath.startsWith(MEDIA_LIB_UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid media destination path.');
  }
  fs.writeFileSync(resolvedPath, buffer);

  const parsed = kind === 'image' ? parseImageBinaryDimensions(buffer, ext) : null;
  const mimeType = SERVED_WEBSITE_MEDIA_CONTENT_TYPES[ext] || 'application/octet-stream';
  return {
    url: `/api/uploads/media/${storedName}`,
    storedName,
    sizeBytes: buffer.length,
    mimeType,
    fileType: parsed?.format || inferFileTypeFromUrl(storedName, mimeType),
    actualWidth: parsed?.width ?? null,
    actualHeight: parsed?.height ?? null,
  };
}

app.post(
  '/api/admin/media/upload',
  requireAnyPermission(['media.manage', 'cms.manage', 'products.edit']),
  async (req, res) => {
    try {
      const {
        fileName,
        dataBase64,
        kind = 'image',
        optimizedFileName,
        optimizedBase64,
        thumbnailFileName,
        thumbnailBase64,
      } = req.body || {};

      if (kind !== 'image' && kind !== 'video') {
        res.status(400).json({ error: 'Invalid upload kind. Use image or video.' });
        return;
      }

      const originalFile = await writeConfinedMediaLibraryFile(fileName, dataBase64, kind);
      let optimizedFile: Awaited<ReturnType<typeof writeConfinedMediaLibraryFile>> | null = null;
      let thumbnailFile: Awaited<ReturnType<typeof writeConfinedMediaLibraryFile>> | null = null;

      if (kind === 'image' && optimizedBase64 && optimizedFileName) {
        optimizedFile = await writeConfinedMediaLibraryFile(optimizedFileName, optimizedBase64, 'image');
      }
      if (kind === 'image' && thumbnailBase64 && thumbnailFileName) {
        thumbnailFile = await writeConfinedMediaLibraryFile(thumbnailFileName, thumbnailBase64, 'image');
      }

      const primary = optimizedFile || originalFile;
      res.status(201).json({
        success: true,
        url: primary.url,
        originalUrl: originalFile.url,
        optimizedUrl: optimizedFile?.url,
        thumbnailUrl: thumbnailFile?.url,
        sizeBytes: primary.sizeBytes,
        originalSizeBytes: originalFile.sizeBytes,
        mimeType: primary.mimeType,
        fileType: primary.fileType,
        actualWidth: primary.actualWidth,
        actualHeight: primary.actualHeight,
        isOptimized: Boolean(optimizedFile),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Media upload failed.' });
    }
  }
);

app.get(
  '/api/admin/media/audit',
  requireAnyPermission(['media.view', 'media.manage', 'cms.manage']),
  async (_req, res) => {
    try {
      const result = await db.ensureMediaAuditInitialized(false);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load media library audit.' });
    }
  }
);

app.post(
  '/api/admin/media/rescan',
  requireAnyPermission(['media.view', 'media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.ensureMediaAuditInitialized(true, session?.name || 'Super Admin', session?.role || 'super_admin');
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to rescan website media.' });
    }
  }
);

app.get(
  '/api/admin/media/size-guide',
  requireAnyPermission(['media.view', 'media.manage', 'cms.manage', 'products.view']),
  (_req, res) => {
    res.json({ success: true, sizeGuide: db.getMediaSizeGuide() });
  }
);

app.put(
  '/api/admin/media/size-guide',
  requireAnyPermission(['media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      const sizeGuide = await db.updateMediaSizeGuide(items, session.name, session.role);
      res.json({ success: true, sizeGuide });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update media size guide.' });
    }
  }
);

app.post(
  '/api/admin/media/size-guide/reset',
  requireAnyPermission(['media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const sizeGuide = await db.resetMediaSizeGuide(session.name, session.role);
      res.json({ success: true, sizeGuide });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to reset media size guide.' });
    }
  }
);

app.post(
  '/api/admin/media/assets',
  requireAnyPermission(['media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const asset = await db.createMediaAsset(req.body || {}, session.name, session.role);
      res.status(201).json({ success: true, asset });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to register media asset.' });
    }
  }
);

app.put(
  '/api/admin/media/assets/:id',
  requireAnyPermission(['media.manage', 'media.publish', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const body = req.body || {};
      if (body.publishNow && !hasEmployeePermission(session, 'media.publish') && !hasEmployeePermission(session, 'cms.manage')) {
        res.status(403).json({ error: 'Permission "media.publish" is required to publish media changes.' });
        return;
      }
      const result = await db.updateOrReplaceMediaAsset(
        String(req.params.id),
        body,
        session.name,
        session.role
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update media asset.' });
    }
  }
);

app.patch(
  '/api/admin/media/assets/:id/dimensions',
  requireAnyPermission(['media.view', 'media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const asset = await db.recordMeasuredMediaDimensions(String(req.params.id), req.body || {});
      if (!asset) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }
      res.json({ success: true, asset });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update measured dimensions.' });
    }
  }
);

app.post(
  '/api/admin/media/assets/:id/publish',
  requireAnyPermission(['media.publish', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.publishMediaAssetDraft(String(req.params.id), session.name, session.role);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to publish media draft.' });
    }
  }
);

app.post(
  '/api/admin/media/assets/:id/restore',
  requireAnyPermission(['media.publish', 'media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const versionId = String(req.body?.versionId || '');
      if (!versionId) {
        res.status(400).json({ error: 'versionId is required.' });
        return;
      }
      const result = await db.restoreMediaAssetVersion(
        String(req.params.id),
        versionId,
        session.name,
        session.role
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to restore previous media version.' });
    }
  }
);

app.get(
  '/api/admin/media/assets/:id/deletion-safety',
  requireAnyPermission(['media.view', 'media.delete', 'media.manage', 'cms.manage']),
  (req, res) => {
    try {
      const safety = db.getMediaDeletionSafety(String(req.params.id));
      res.json({ success: true, safety });
    } catch (err: any) {
      res.status(404).json({ error: err?.message || 'Media asset not found.' });
    }
  }
);

app.delete(
  '/api/admin/media/assets/:id',
  requireAnyPermission(['media.delete', 'media.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const mode = req.query.mode === 'delete' ? 'delete' : 'archive';
      if (mode === 'delete' && !hasEmployeePermission(session, 'media.delete') && !hasEmployeePermission(session, 'cms.manage')) {
        res.status(403).json({ error: 'Permission "media.delete" is required to permanently delete media.' });
        return;
      }
      const result = await db.archiveOrDeleteMediaAsset(
        String(req.params.id),
        mode,
        session.name,
        session.role
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(err?.statusCode || 400).json({
        error: err?.message || 'Could not remove media asset.',
        dependencies: err?.dependencies || [],
      });
    }
  }
);

// =========================================================================
// PREMIUM 3D CINEMATIC WELCOME POPUP, LATEST OFFERS & ANNOUNCEMENTS ROUTES
// =========================================================================

app.get('/api/welcome-popup/public', async (_req, res) => {
  try {
    const bundle = await db.getWelcomePopupPublicBundle();
    res.json({ success: true, ...bundle });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load welcome popup announcements.' });
  }
});

app.get(
  '/api/admin/welcome-popup',
  requireAnyPermission(['announcements.view', 'announcements.manage', 'cms.manage']),
  async (_req, res) => {
    try {
      const bundle = await db.getWelcomePopupAdminBundle();
      res.json({ success: true, ...bundle });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load welcome popup management data.' });
    }
  }
);

app.put(
  '/api/admin/welcome-popup/settings',
  requireAnyPermission(['announcements.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const settings = await db.updateWelcomePopupSettings(
        req.body || {},
        session.name,
        session.role
      );
      res.json({ success: true, settings });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update welcome popup settings.' });
    }
  }
);

app.post(
  '/api/admin/welcome-popup/upload',
  requireAnyPermission(['announcements.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const { fileName, dataBase64 } = req.body || {};
      const ext = path.extname(path.basename(String(fileName || ''))).toLowerCase();
      const allowedPosterExts = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
      if (!allowedPosterExts.includes(ext)) {
        res.status(400).json({
          error: `Unsupported poster format "${ext || 'unknown'}". Allowed: JPG, PNG, WebP, GIF.`,
        });
        return;
      }
      const saved = await writeConfinedMediaLibraryFile(fileName, dataBase64, 'image');
      const { computeAspectRatioLabel } = await import('../utils/mediaLibrary.ts');
      res.status(201).json({
        success: true,
        url: saved.url,
        actualWidth: saved.actualWidth,
        actualHeight: saved.actualHeight,
        aspectRatio: computeAspectRatioLabel(saved.actualWidth, saved.actualHeight),
        fileSizeBytes: saved.sizeBytes,
        fileType: saved.fileType,
        mimeType: saved.mimeType,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Poster upload failed.' });
    }
  }
);

app.post(
  '/api/admin/welcome-popup/announcements',
  requireAnyPermission(['announcements.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const body = req.body || {};
      const wantsPublish = !body.saveAsDraft && (body.status === 'Published' || !body.status);
      if (
        wantsPublish &&
        !hasEmployeePermission(session, 'announcements.publish') &&
        !hasEmployeePermission(session, 'cms.manage')
      ) {
        res.status(403).json({
          error: 'Permission "announcements.publish" is required to publish announcements directly. Save as Draft instead.',
        });
        return;
      }
      const announcement = await db.createWelcomePopupAnnouncement(body, session.name, session.role);
      res.status(201).json({ success: true, announcement });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to create welcome popup announcement.' });
    }
  }
);

app.put(
  '/api/admin/welcome-popup/announcements/:id',
  requireAnyPermission(['announcements.manage', 'announcements.publish', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const body = req.body || {};
      if (
        body.status === 'Published' &&
        !hasEmployeePermission(session, 'announcements.publish') &&
        !hasEmployeePermission(session, 'cms.manage')
      ) {
        res.status(403).json({
          error: 'Permission "announcements.publish" is required to publish announcements.',
        });
        return;
      }
      const announcement = await db.updateWelcomePopupAnnouncement(
        String(req.params.id),
        body,
        session.name,
        session.role
      );
      res.json({ success: true, announcement });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update welcome popup announcement.' });
    }
  }
);

app.post(
  '/api/admin/welcome-popup/announcements/reorder',
  requireAnyPermission(['announcements.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
      const announcements = await db.reorderWelcomePopupAnnouncements(
        orderedIds.map((x: any) => String(x || '')).filter(Boolean),
        session.name,
        session.role
      );
      res.json({ success: true, announcements });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to reorder slides.' });
    }
  }
);

app.post(
  '/api/admin/welcome-popup/announcements/:id/status',
  requireAnyPermission(['announcements.publish', 'announcements.manage', 'announcements.delete', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const status = String(req.body?.status || '') as any;
      if (
        (status === 'Published' || status === 'Unpublished') &&
        !hasEmployeePermission(session, 'announcements.publish') &&
        !hasEmployeePermission(session, 'cms.manage')
      ) {
        res.status(403).json({ error: 'Permission "announcements.publish" is required.' });
        return;
      }
      if (
        status === 'Archived' &&
        !hasEmployeePermission(session, 'announcements.delete') &&
        !hasEmployeePermission(session, 'announcements.manage') &&
        !hasEmployeePermission(session, 'cms.manage')
      ) {
        res.status(403).json({ error: 'Permission "announcements.delete" is required to archive.' });
        return;
      }
      const announcement = await db.setWelcomePopupAnnouncementStatus(
        String(req.params.id),
        status,
        session.name,
        session.role
      );
      res.json({ success: true, announcement });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update announcement status.' });
    }
  }
);

app.post(
  '/api/admin/welcome-popup/announcements/:id/duplicate',
  requireAnyPermission(['announcements.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const announcement = await db.duplicateWelcomePopupAnnouncement(
        String(req.params.id),
        session.name,
        session.role
      );
      res.status(201).json({ success: true, announcement });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to duplicate announcement.' });
    }
  }
);

app.post(
  '/api/admin/welcome-popup/announcements/:id/restore-version',
  requireAnyPermission(['announcements.publish', 'announcements.manage', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const versionNumber = Number(req.body?.versionNumber);
      if (!Number.isFinite(versionNumber) || versionNumber < 1) {
        res.status(400).json({ error: 'A valid versionNumber is required.' });
        return;
      }
      const announcement = await db.restoreWelcomePopupAnnouncementVersion(
        String(req.params.id),
        versionNumber,
        session.name,
        session.role
      );
      res.json({ success: true, announcement });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to restore announcement version.' });
    }
  }
);

app.delete(
  '/api/admin/welcome-popup/announcements/:id',
  requireAnyPermission(['announcements.delete', 'cms.manage']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = await db.deleteWelcomePopupAnnouncement(
        String(req.params.id),
        session.name,
        session.role
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to delete announcement.' });
    }
  }
);

// =============================================================================
// CENTRAL PAYMENT MANAGEMENT SYSTEM ROUTES
// =============================================================================

const PAYMENT_QR_MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function verifyCustomerEntityAccess(
  session: any,
  entityType: 'order' | 'invoice' | 'quotation',
  entityId: string
): boolean {
  if (!session) return false;
  if (isEmployeeSession(session)) {
    if (entityType === 'order') {
      return hasEmployeePermission(session, 'orders.manage') || hasEmployeePermission(session, 'payments.verify');
    }
    if (entityType === 'invoice') {
      return hasEmployeePermission(session, 'invoices.manage') || hasEmployeePermission(session, 'payments.verify');
    }
    return hasEmployeePermission(session, 'quotations.manage') || hasEmployeePermission(session, 'payments.verify');
  }
  if (session.role !== 'customer') return false;
  const email = String(session.email || '').trim().toLowerCase();
  if (!email) return false;
  if (entityType === 'order') {
    const order = db.getOrderById(entityId) || db.getOrders().find((o) => o.orderNumber === entityId);
    return Boolean(order && order.customer.email.toLowerCase() === email);
  }
  if (entityType === 'invoice') {
    const inv = db.getInvoiceById(entityId) || db.getInvoices().find((i) => i.invoiceNumber === entityId);
    return Boolean(inv && inv.email.toLowerCase() === email);
  }
  const qt = db.getQuotationById(entityId) || db.getQuotations().find((q) => q.quotationNumber === entityId);
  return Boolean(qt && qt.email.toLowerCase() === email);
}

// 1. Confined Company Payment QR Upload (Super Admin payments.config only; preserves original bytes untouched)
app.post(
  '/api/uploads/payment-qr',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const { fileName, dataBase64 } = req.body || {};
      const rawName = path.basename(String(fileName || 'company-qr.png'));
      const ext = path.extname(rawName).toLowerCase();
      if (!PAYMENT_QR_MIME_MAP[ext]) {
        res.status(400).json({ error: 'Only PNG, JPG, JPEG, or WEBP QR image files are supported.' });
        return;
      }

      const rawBase64 = String(dataBase64 || '').trim();
      const base64Body = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
      if (!base64Body) {
        res.status(400).json({ error: 'Uploaded QR image payload is empty.' });
        return;
      }

      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Uploaded QR image is unreadable.' });
        return;
      }
      if (buffer.length > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'QR image exceeds maximum allowed size of 5 MB.' });
        return;
      }

      // Magic-byte validation to ensure genuine image file
      const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
      const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const isWebp =
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP';
      if (!isPng && !isJpeg && !isWebp) {
        res.status(400).json({ error: 'Invalid image binary header. Please upload a real PNG, JPG, or WEBP QR image.' });
        return;
      }

      const storedName = `qr-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const resolvedPath = path.resolve(PAYMENT_QR_UPLOADS_DIR, storedName);
      if (!resolvedPath.startsWith(PAYMENT_QR_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(resolvedPath, buffer);
      res.status(201).json({
        success: true,
        url: `/api/uploads/payment-qr/${storedName}`,
        fileName: rawName,
        mimeType: PAYMENT_QR_MIME_MAP[ext],
        sizeBytes: buffer.length,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload Company Payment QR.' });
    }
  }
);

app.get('/api/uploads/payment-qr/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType = PAYMENT_QR_MIME_MAP[ext];
  if (!contentType) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const resolved = path.resolve(PAYMENT_QR_UPLOADS_DIR, filename);
  if (!resolved.startsWith(PAYMENT_QR_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'QR image not found.' });
    return;
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.sendFile(resolved);
});

// 2. Public Payment Configuration (NEVER returns secrets or disabled methods)
app.get('/api/payments/public-config', (_req, res) => {
  try {
    res.json(db.centralPayments.getPublicConfig());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load payment configuration.' });
  }
});

// 3. Customer-scoped Payment History (strict ownership)
app.get('/api/payments/customer/history', requireAuthenticatedUser, (req, res) => {
  try {
    const session = (req as any).authSession;
    const history = db.centralPayments.getCustomerPaymentHistory({
      id: session.userId,
      email: session.email,
      phone: session.phone,
    });
    res.json(history);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load payment history.' });
  }
});

// 4. Customer / Order / Invoice / Quotation Payment Submissions & Razorpay Actions
app.post('/api/payments/orders/:orderId/manual-submit', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const orderId = String(req.params.orderId);
    if (!verifyCustomerEntityAccess(session, 'order', orderId)) {
      res.status(403).json({ error: 'Access denied to this order.' });
      return;
    }
    if (!isSafePaymentScreenshotUrl(req.body?.screenshotUrl)) {
      res.status(400).json({ error: 'Invalid payment screenshot URL format.' });
      return;
    }
    const tx = await db.centralPayments.submitManualPayment({
      entityType: 'order',
      entityId: orderId,
      paymentMethodKey: req.body?.paymentMethodKey || 'company_bank_qr',
      utrReference: req.body?.utrReference || '',
      requestedAmount:
        req.body?.requestedAmount !== undefined && req.body?.requestedAmount !== null && req.body?.requestedAmount !== ''
          ? Number(req.body.requestedAmount)
          : undefined,
      screenshotUrl: req.body?.screenshotUrl,
      paymentDate: req.body?.paymentDate,
      remarks: req.body?.remarks,
      customerId: session.role === 'customer' ? session.userId : undefined,
      actorName: session.name,
      actorRole: session.role,
    });
    res.status(201).json({ success: true, transaction: tx });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to submit payment.' });
  }
});

app.post('/api/payments/orders/:orderId/razorpay-order', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const orderId = String(req.params.orderId);
    if (!verifyCustomerEntityAccess(session, 'order', orderId)) {
      res.status(403).json({ error: 'Access denied to this order.' });
      return;
    }
    const result = await db.centralPayments.createRazorpayOrderForEntity({
      entityType: 'order',
      entityId: orderId,
      requestedAmount:
        req.body?.requestedAmount !== undefined && req.body?.requestedAmount !== null && req.body?.requestedAmount !== ''
          ? Number(req.body.requestedAmount)
          : undefined,
      customerId: session.role === 'customer' ? session.userId : undefined,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create Razorpay order.' });
  }
});

app.post('/api/payments/orders/:orderId/razorpay-verify', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const orderId = String(req.params.orderId);
    if (!verifyCustomerEntityAccess(session, 'order', orderId)) {
      res.status(403).json({ error: 'Access denied to this order.' });
      return;
    }
    const tx = await db.centralPayments.verifyRazorpayCheckoutPayment({
      entityType: 'order',
      entityId: orderId,
      razorpayOrderId: String(req.body?.razorpayOrderId || ''),
      razorpayPaymentId: String(req.body?.razorpayPaymentId || ''),
      razorpaySignature: String(req.body?.razorpaySignature || ''),
    });
    res.json({ success: true, transaction: tx });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Razorpay payment verification failed.' });
  }
});

app.post('/api/payments/orders/:orderId/razorpay-qr', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const orderId = String(req.params.orderId);
    if (!verifyCustomerEntityAccess(session, 'order', orderId)) {
      res.status(403).json({ error: 'Access denied to this order.' });
      return;
    }
    const result = await db.centralPayments.createRazorpayDynamicQrForEntity({
      entityType: 'order',
      entityId: orderId,
      customerId: session.role === 'customer' ? session.userId : undefined,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not generate Razorpay Dynamic QR.' });
  }
});

app.get('/api/payments/razorpay-qr/:qrCodeId/status', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const qrCodeId = String(req.params.qrCodeId || '').trim();
    const tx = db.centralPayments.getTransactionByQrCodeId(qrCodeId);
    if (!tx) {
      res.status(404).json({ error: 'Dynamic QR transaction not found.' });
      return;
    }
    const isAuthorizedEmployee =
      isEmployeeSession(session) &&
      (hasEmployeePermission(session, 'payments.verify') || hasEmployeePermission(session, 'orders.view'));
    const isOwner =
      session.role === 'customer' &&
      ((tx.customerId && tx.customerId === session.userId) ||
        (tx.customerEmail &&
          tx.customerEmail.toLowerCase() === String(session.email || '').trim().toLowerCase()));
    if (!isAuthorizedEmployee && !isOwner) {
      res.status(403).json({ error: 'Access denied for this payment QR status.' });
      return;
    }
    const result = await db.centralPayments.checkRazorpayDynamicQrStatus(qrCodeId);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not verify Razorpay QR status.' });
  }
});

app.post('/api/payments/documents/:type/:id/manual-submit', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const type = req.params.type === 'invoice' ? 'invoice' : req.params.type === 'quotation' ? 'quotation' : null;
    if (!type) {
      res.status(400).json({ error: 'Document type must be invoice or quotation.' });
      return;
    }
    const docId = String(req.params.id);
    if (!verifyCustomerEntityAccess(session, type, docId)) {
      res.status(403).json({ error: 'Access denied to this document.' });
      return;
    }
    if (!isSafePaymentScreenshotUrl(req.body?.screenshotUrl)) {
      res.status(400).json({ error: 'Invalid payment screenshot URL format.' });
      return;
    }
    const tx = await db.centralPayments.submitManualPayment({
      entityType: type,
      entityId: docId,
      paymentMethodKey: req.body?.paymentMethodKey || 'company_bank_qr',
      utrReference: req.body?.utrReference || '',
      requestedAmount:
        req.body?.requestedAmount !== undefined ? Number(req.body.requestedAmount) : undefined,
      screenshotUrl: req.body?.screenshotUrl,
      paymentDate: req.body?.paymentDate,
      remarks: req.body?.remarks,
      customerId: session.role === 'customer' ? session.userId : undefined,
      actorName: session.name,
      actorRole: session.role,
    });
    res.status(201).json({ success: true, transaction: tx });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to submit document payment.' });
  }
});

app.post('/api/payments/documents/:type/:id/razorpay-order', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const type = req.params.type === 'invoice' ? 'invoice' : req.params.type === 'quotation' ? 'quotation' : null;
    if (!type) {
      res.status(400).json({ error: 'Document type must be invoice or quotation.' });
      return;
    }
    const docId = String(req.params.id);
    if (!verifyCustomerEntityAccess(session, type, docId)) {
      res.status(403).json({ error: 'Access denied to this document.' });
      return;
    }
    const result = await db.centralPayments.createRazorpayOrderForEntity({
      entityType: type,
      entityId: docId,
      requestedAmount:
        req.body?.requestedAmount !== undefined ? Number(req.body.requestedAmount) : undefined,
      customerId: session.role === 'customer' ? session.userId : undefined,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create Razorpay order.' });
  }
});

app.post('/api/payments/documents/:type/:id/razorpay-verify', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const type = req.params.type === 'invoice' ? 'invoice' : req.params.type === 'quotation' ? 'quotation' : null;
    if (!type) {
      res.status(400).json({ error: 'Document type must be invoice or quotation.' });
      return;
    }
    const docId = String(req.params.id);
    if (!verifyCustomerEntityAccess(session, type, docId)) {
      res.status(403).json({ error: 'Access denied to this document.' });
      return;
    }
    const tx = await db.centralPayments.verifyRazorpayCheckoutPayment({
      entityType: type,
      entityId: docId,
      razorpayOrderId: String(req.body?.razorpayOrderId || ''),
      razorpayPaymentId: String(req.body?.razorpayPaymentId || ''),
      razorpaySignature: String(req.body?.razorpaySignature || ''),
    });
    res.json({ success: true, transaction: tx });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Razorpay verification failed.' });
  }
});

app.post('/api/payments/documents/:type/:id/razorpay-qr', requireAuthenticatedUser, async (req, res) => {
  try {
    const session = (req as any).authSession;
    const type = req.params.type === 'invoice' ? 'invoice' : req.params.type === 'quotation' ? 'quotation' : null;
    if (!type) {
      res.status(400).json({ error: 'Document type must be invoice or quotation.' });
      return;
    }
    const docId = String(req.params.id);
    if (!verifyCustomerEntityAccess(session, type, docId)) {
      res.status(403).json({ error: 'Access denied to this document.' });
      return;
    }
    const result = await db.centralPayments.createRazorpayDynamicQrForEntity({
      entityType: type,
      entityId: docId,
      requestedAmount:
        req.body?.requestedAmount !== undefined ? Number(req.body.requestedAmount) : undefined,
      customerId: session.role === 'customer' ? session.userId : undefined,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not generate Razorpay Dynamic QR.' });
  }
});

// 5. Razorpay Webhook Endpoint (validates rawBody against x-razorpay-signature)
app.post('/api/payments/razorpay/webhook', async (req, res) => {
  try {
    const rawBody: Buffer | string = (req as any).rawBody || JSON.stringify(req.body || {});
    const signatureHeader = String(req.headers['x-razorpay-signature'] || '');
    const eventIdHeader = req.headers['x-razorpay-event-id']
      ? String(req.headers['x-razorpay-event-id'])
      : undefined;
    const result = await db.centralPayments.processRazorpayWebhook({
      rawBody,
      parsedBody: req.body,
      signatureHeader,
      eventIdHeader,
    });
    res.status(result.status).json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Webhook processing error.' });
  }
});

// 6. Admin Payment Management Routes (Strictly RBAC-enforced)
app.get(
  '/api/admin/payments/settings',
  requireAnyPermission(['payments.config', 'payments.view']),
  (req, res) => {
    try {
      const session = (req as any).authSession;
      const includeGatewayConfig = hasEmployeePermission(session, 'payments.config');
      const origin = `${req.protocol}://${req.get('host')}`;
      res.json(db.centralPayments.getAdminBundle(includeGatewayConfig, origin));
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load payment settings.' });
    }
  }
);

app.post(
  '/api/admin/payments/bank-accounts',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const account = await db.centralPayments.saveBankAccount(
        req.body || {},
        session.name,
        session.role
      );
      res.status(201).json({ success: true, account });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save bank account.' });
    }
  }
);

app.patch(
  '/api/admin/payments/bank-accounts/:id',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const bankAccounts = await db.centralPayments.setBankAccountState(
        String(req.params.id),
        req.body || {},
        session.name,
        session.role
      );
      res.json({ success: true, bankAccounts });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update bank account status.' });
    }
  }
);

app.delete(
  '/api/admin/payments/bank-accounts/:id',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const bankAccounts = await db.centralPayments.deleteBankAccount(
        String(req.params.id),
        session.name,
        session.role
      );
      res.json({ success: true, bankAccounts });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to delete bank account.' });
    }
  }
);

app.post(
  '/api/admin/payments/qr-codes',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const qr = await db.centralPayments.savePaymentQr(req.body || {}, session.name, session.role);
      res.status(201).json({ success: true, qr });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save Company Payment QR.' });
    }
  }
);

app.patch(
  '/api/admin/payments/qr-codes/:id',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const paymentQrs = await db.centralPayments.setPaymentQrState(
        String(req.params.id),
        req.body || {},
        session.name,
        session.role
      );
      res.json({ success: true, paymentQrs });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update QR status.' });
    }
  }
);

app.delete(
  '/api/admin/payments/qr-codes/:id',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const paymentQrs = await db.centralPayments.deletePaymentQr(
        String(req.params.id),
        session.name,
        session.role
      );
      res.json({ success: true, paymentQrs });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to remove Company Payment QR.' });
    }
  }
);

app.put(
  '/api/admin/payments/methods',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const methods = await db.centralPayments.updatePaymentMethods(
        Array.isArray(req.body?.methods) ? req.body.methods : [],
        session.name,
        session.role
      );
      res.json({ success: true, methods });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update payment methods.' });
    }
  }
);

app.put(
  '/api/admin/payments/document-display',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const documentDisplay = await db.centralPayments.updateDocumentDisplaySettings(
        req.body || {},
        session.name,
        session.role
      );
      res.json({ success: true, documentDisplay });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update PDF payment display settings.' });
    }
  }
);

app.put(
  '/api/admin/payments/razorpay',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const origin = `${req.protocol}://${req.get('host')}`;
      const razorpay = await db.centralPayments.updateRazorpaySettings(
        req.body || {},
        session.name,
        session.role,
        origin
      );
      res.json({ success: true, razorpay });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update Razorpay settings.' });
    }
  }
);

app.post(
  '/api/admin/payments/razorpay/test-connection',
  requireAnyPermission(['payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const origin = `${req.protocol}://${req.get('host')}`;
      const result = await db.centralPayments.testRazorpayConnection(
        req.body || {},
        session.name,
        session.role,
        origin
      );
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ ok: false, message: err?.message || 'Razorpay connection test failed.' });
    }
  }
);

app.get(
  '/api/admin/payments/dashboard',
  requireAnyPermission(['payments.view', 'payments.verify', 'payments.config']),
  (_req, res) => {
    try {
      res.json(db.centralPayments.getDashboardMetrics());
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to compute payment dashboard metrics.' });
    }
  }
);

// One-click reconciliation: re-derive every order / invoice payment status from the
// verified transaction ledger (Super Admin / Accounts).
app.post(
  '/api/admin/payments/reconcile',
  requireAnyPermission(['payments.config', 'payments.verify']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const result = db.centralPayments.reconcileNow();
      await db.addAuditLog(
        session?.name || 'Admin',
        session?.role || 'super_admin',
        'PAYMENT_STATUS_RECONCILED',
        'CentralPaymentTransaction',
        'ledger',
        `Manual reconciliation: ${result.reconciledOrders} order(s), ${result.reconciledInvoices} invoice(s), ${result.backfilledTransactions} receipt row(s).`
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Reconciliation failed.' });
    }
  }
);

app.get(
  '/api/admin/payments/transactions',
  requireAnyPermission(['payments.view', 'payments.verify', 'payments.config']),
  (req, res) => {
    try {
      const q = req.query || {};
      const transactions = db.centralPayments.listTransactions({
        dateFrom: q.dateFrom ? String(q.dateFrom) : undefined,
        dateTo: q.dateTo ? String(q.dateTo) : undefined,
        customer: q.customer ? String(q.customer) : undefined,
        orderNumber: q.orderNumber ? String(q.orderNumber) : undefined,
        invoiceNumber: q.invoiceNumber ? String(q.invoiceNumber) : undefined,
        quotationNumber: q.quotationNumber ? String(q.quotationNumber) : undefined,
        paymentMethodKey: q.paymentMethodKey ? String(q.paymentMethodKey) : undefined,
        paymentStatus: q.paymentStatus ? String(q.paymentStatus) : undefined,
        gateway: q.gateway ? String(q.gateway) : undefined,
        verificationStatus: q.verificationStatus ? String(q.verificationStatus) : undefined,
        mode: q.mode ? String(q.mode) : undefined,
      });
      res.json({ transactions });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load payment transactions.' });
    }
  }
);

app.post(
  '/api/admin/payments/transactions/:id/verify',
  requireAnyPermission(['payments.verify']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const transaction = await db.centralPayments.verifyTransaction(
        String(req.params.id),
        { remarks: req.body?.remarks },
        session.name,
        session.role
      );
      res.json({ success: true, transaction });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to verify payment.' });
    }
  }
);

app.post(
  '/api/admin/payments/transactions/:id/reject',
  requireAnyPermission(['payments.verify']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const transaction = await db.centralPayments.rejectTransaction(
        String(req.params.id),
        { reason: String(req.body?.reason || '') },
        session.name,
        session.role
      );
      res.json({ success: true, transaction });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to reject payment.' });
    }
  }
);

app.post(
  '/api/admin/payments/transactions/:id/remark',
  requireAnyPermission(['payments.verify']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const transaction = await db.centralPayments.addTransactionRemark(
        String(req.params.id),
        String(req.body?.remark || ''),
        session.name,
        session.role
      );
      res.json({ success: true, transaction });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save remark.' });
    }
  }
);

app.post(
  '/api/admin/payments/documents/:type/:id/payment-link',
  requireAnyPermission(['payments.links', 'payments.verify', 'payments.config']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const type =
        req.params.type === 'order' || req.params.type === 'invoice' || req.params.type === 'quotation'
          ? req.params.type
          : null;
      if (!type) {
        res.status(400).json({ error: 'Invalid document type.' });
        return;
      }
      const result = await db.centralPayments.createPaymentLinkForEntity(
        {
          entityType: type,
          entityId: String(req.params.id),
          requestedAmount:
            req.body?.requestedAmount !== undefined ? Number(req.body.requestedAmount) : undefined,
        },
        session.name,
        session.role
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to generate payment link.' });
    }
  }
);

app.get(
  '/api/admin/payments/refunds',
  requireAnyPermission(['payments.refund', 'payments.view']),
  (_req, res) => {
    try {
      res.json({ refunds: db.centralPayments.listRefunds() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load refunds.' });
    }
  }
);

app.post(
  '/api/admin/payments/refunds',
  requireAnyPermission(['payments.refund']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const refund = await db.centralPayments.requestRefund(
        {
          transactionId: String(req.body?.transactionId || ''),
          refundAmount: Number(req.body?.refundAmount || 0),
          reason: String(req.body?.reason || ''),
        },
        session.name,
        session.role
      );
      res.status(201).json({ success: true, refund });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to create refund request.' });
    }
  }
);

app.post(
  '/api/admin/payments/refunds/:id/process',
  requireAnyPermission(['payments.refund']),
  async (req, res) => {
    try {
      const session = (req as any).authSession;
      const refund = await db.centralPayments.processRefund(
        String(req.params.id),
        {
          action: req.body?.action === 'reject' ? 'reject' : 'approve_and_execute',
          bankRefundReference: req.body?.bankRefundReference,
          remarks: req.body?.remarks,
        },
        session.name,
        session.role
      );
      res.json({ success: true, refund });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to process refund.' });
    }
  }
);

app.get(
  '/api/admin/payments/webhooks',
  requireAnyPermission(['payments.config']),
  (_req, res) => {
    try {
      res.json({ logs: db.centralPayments.listWebhookLogs() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load webhook logs.' });
    }
  }
);

// ============================================================================
// CUSTOMER COMPLAINTS, RESOLUTIONS, REFUND TASKS & SETTINGS
// ============================================================================
registerComplaintRoutes(app);

// ============================================================================
// DYNAMIC CINEMATIC BACKGROUND VIDEO MANAGEMENT & HTTP RANGE STREAMING
// ============================================================================

const CINEMATIC_SERVE_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

// Strictly confined file streaming with HTTP Range (206 Partial Content) support for smooth scrubbing
app.get('/api/uploads/cinematic-videos/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName.includes('..') || safeName.includes('\0')) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const ext = path.extname(safeName).toLowerCase();
  const contentType = CINEMATIC_SERVE_MIME[ext];
  if (!contentType) {
    res.status(403).json({ error: 'Unsupported media file extension.' });
    return;
  }
  const resolved = path.resolve(CINEMATIC_VIDEOS_DIR, safeName);
  if (!resolved.startsWith(CINEMATIC_VIDEOS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }

  const stat = fs.statSync(resolved);
  const fileSize = stat.size;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  // Cinematic hero videos are content-hashed by their unique filename, so they can be
  // cached aggressively: 30 days for browsers, 7 days for shared/CDN caches. Repeat
  // visits and mobile page loads then start playback from cache instantly.
  res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=604800, stale-while-revalidate=86400');
  res.setHeader('ETag', `"${Math.round(stat.mtimeMs).toString(16)}-${fileSize.toString(16)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch.replace(/^W\//, '') === res.getHeader('ETag')) {
    res.status(304).end();
    return;
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
    const [startRaw, endRaw] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = startRaw ? parseInt(startRaw, 10) : 0;
    const end = endRaw ? Math.min(parseInt(endRaw, 10), fileSize - 1) : fileSize - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));
    fs.createReadStream(resolved, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(fileSize));
  fs.createReadStream(resolved).pipe(res);
});

// Public per-page endpoint (lazy loads only the requested page's published cinematic video)
app.get('/api/cinematic-videos/public', async (_req, res) => {
  try {
    const pages = await db.cinematicVideos.getAllPublicPages();
    res.json({ pages });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load cinematic background videos.' });
  }
});

app.get('/api/cinematic-videos/public/:pageKey', async (req, res) => {
  try {
    const pageKey = String(req.params.pageKey || '');
    if (!isValidCinematicPageKey(pageKey)) {
      res.status(404).json({ error: 'Unknown website page.' });
      return;
    }
    const payload = await db.cinematicVideos.getPublicPage(pageKey);
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load page background video.' });
  }
});

// Admin endpoints (Super Admin by default; delegated only via explicit RBAC permissions)
app.get(
  '/api/admin/cinematic-videos',
  requireAnyPermission(['cinematic_videos.view', 'cinematic_videos.manage']),
  async (_req, res) => {
    try {
      const pages = await db.cinematicVideos.getAllPages();
      const auditLogs = db.cinematicVideos.listAuditLogs();
      res.json({ pages, auditLogs });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load cinematic video manager.' });
    }
  }
);

app.post(
  '/api/admin/cinematic-videos/upload-video',
  requireAnyPermission(['cinematic_videos.manage']),
  express.raw({
    type: ['video/mp4', 'video/webm', 'application/octet-stream'],
    limit: '85mb',
  }),
  async (req, res) => {
    try {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const rawName = String(req.query.fileName || req.headers['x-file-name'] || 'cinematic-video.mp4');
      const optimize = String(req.query.optimize || '').toLowerCase() === 'true';
      const target = req.query.target === 'mobile' ? 'mobile' : 'desktop';
      const meta = await db.cinematicVideos.saveUploadedVideoBuffer(buf, rawName, {
        optimize,
        target,
      });
      res.status(201).json({ success: true, video: meta });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload video file.' });
    }
  }
);

app.post(
  '/api/admin/cinematic-videos/upload-poster',
  requireAnyPermission(['cinematic_videos.manage']),
  async (req, res) => {
    try {
      const { fileName, dataBase64 } = req.body || {};
      const poster = await db.cinematicVideos.saveUploadedPosterDataUrl(
        String(dataBase64 || ''),
        String(fileName || 'poster.jpg')
      );
      res.status(201).json({ success: true, poster });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to upload poster image.' });
    }
  }
);

app.put(
  '/api/admin/cinematic-videos/pages/:pageKey',
  requireAnyPermission(['cinematic_videos.manage']),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidCinematicPageKey(pageKey)) {
        res.status(400).json({ error: 'Invalid website page key.' });
        return;
      }
      const session = (req as any).authSession;
      const page = await db.cinematicVideos.savePageConfig(
        pageKey,
        req.body || {},
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, page });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save cinematic video settings.' });
    }
  }
);

app.patch(
  '/api/admin/cinematic-videos/pages/:pageKey/toggle',
  requireAnyPermission(['cinematic_videos.manage']),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidCinematicPageKey(pageKey)) {
        res.status(400).json({ error: 'Invalid website page key.' });
        return;
      }
      const session = (req as any).authSession;
      const page = await db.cinematicVideos.togglePageEnabled(
        pageKey,
        Boolean(req.body?.enabled),
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, page });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to toggle page background video.' });
    }
  }
);

app.post(
  '/api/admin/cinematic-videos/pages/:pageKey/restore/:historyId',
  requireAnyPermission(['cinematic_videos.manage']),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidCinematicPageKey(pageKey)) {
        res.status(400).json({ error: 'Invalid website page key.' });
        return;
      }
      const session = (req as any).authSession;
      const page = await db.cinematicVideos.restoreVersion(
        pageKey,
        String(req.params.historyId || ''),
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, page });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to restore previous version.' });
    }
  }
);

app.delete(
  '/api/admin/cinematic-videos/pages/:pageKey/videos/:videoId',
  requireAnyPermission(['cinematic_videos.manage']),
  async (req, res) => {
    try {
      const pageKey = String(req.params.pageKey || '');
      if (!isValidCinematicPageKey(pageKey)) {
        res.status(400).json({ error: 'Invalid website page key.' });
        return;
      }
      const session = (req as any).authSession;
      const confirmed = String(req.query.confirmed || req.body?.confirmed || '').toLowerCase() === 'true';
      const result = await db.cinematicVideos.deleteVideo(
        pageKey,
        String(req.params.videoId || ''),
        confirmed,
        session?.name || 'Super Admin',
        session?.role || 'super_admin'
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      const code = err?.statusCode === 409 ? 409 : 400;
      res.status(code).json({
        error: err?.message || 'Failed to delete video.',
        requiresConfirmation: Boolean(err?.requiresConfirmation),
      });
    }
  }
);

// -----------------------------------------------------------------------------
// KitchKraft AI Shopping Assistant Chat (Public, Rate-Limited, Server-Side Gemini API)
// -----------------------------------------------------------------------------
// Multilingual (EN/HI/Hinglish) + multimodal (image/voice-transcribed text) +
// live catalog retrieval + honest scoring + comparison + enquiry confirmation.
// -----------------------------------------------------------------------------
const aiChatRateBucket = new Map<string, number[]>();
const AI_CHAT_WINDOW_MS = 60_000;
const AI_CHAT_MAX_PER_WINDOW = 30;
const AI_IMAGE_MAX_BASE64_CHARS = 4_000_000; // ~3 MB decoded — generous but bounded
const AI_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

// Short-TTL cache for the public catalog snapshot so the assistant doesn't rebuild a
// full hydration on every chat turn. Invalidated naturally as the catalog rarely changes
// inside a minute (the assistant is advisory; the DB stays the source of truth).
let aiCatalogCache: { loadedAt: number; products: Product[] } | null = null;
const AI_CATALOG_CACHE_MS = 30_000;

// Short-lived reply cache: identical text questions within 10 minutes are answered
// instantly without another Gemini round-trip (reduces latency + quota usage).
// Keyed by language + normalised text + the exact candidate set so a changed catalog
// never serves a stale answer. Image requests are never cached.
const aiReplyCache = new Map<string, { at: number; payload: AiAssistantResponsePayload }>();
const AI_REPLY_CACHE_MS = 10 * 60 * 1000;
const AI_REPLY_CACHE_MAX = 200;
function getAiCatalogSnapshot(): Product[] {
  const now = Date.now();
  if (aiCatalogCache && now - aiCatalogCache.loadedAt < AI_CATALOG_CACHE_MS) {
    return aiCatalogCache.products;
  }
  const products = db.getProducts().filter((p) => isProductPubliclyVisible(p));
  aiCatalogCache = { loadedAt: now, products };
  return products;
}

app.get('/api/ai/health', (_req, res) => {
  const health = getGeminiHealthStatus();
  res.json({
    provider: 'google-gemini',
    configured: health.configured,
    model: health.model,
    source: health.source,
    keyFingerprint: health.keyFingerprint,
    reason: health.reason || null,
    catalogConnected: true,
    market: 'India (Domestic) (INR)',
    // Current model attempt priority (quota/404-cooled models moved to the back).
    modelOrder: getModelAttemptOrder(resolveGeminiModelChain()),
  });
});

app.post('/api/ai/assistant-chat', async (req, res) => {
  try {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'local')
        .split(',')[0]
        .trim() || 'local';
    const now = Date.now();
    const recent = (aiChatRateBucket.get(clientIp) || []).filter(
      (ts) => now - ts < AI_CHAT_WINDOW_MS
    );
    if (recent.length >= AI_CHAT_MAX_PER_WINDOW) {
      res.status(429).json({
        error: 'Too many messages in a short time. Please wait a moment and try again.',
      });
      return;
    }
    recent.push(now);
    aiChatRateBucket.set(clientIp, recent);

    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const requestedLanguage =
      req.body?.language === 'en' || req.body?.language === 'hi' || req.body?.language === 'hinglish'
        ? (req.body.language as 'en' | 'hi' | 'hinglish')
        : null;

    // Multimodal image input — validated strictly (mime allowlist + bounded size).
    let image: { mimeType: string; dataBase64: string } | null = null;
    if (req.body?.image && typeof req.body.image === 'object') {
      const mime = String(req.body.image.mimeType || '').toLowerCase();
      const data = String(req.body.image.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
      if (!AI_IMAGE_MIME_TYPES.has(mime)) {
        res.status(400).json({ error: 'Unsupported image type. Please use JPG, JPEG, PNG or WEBP.' });
        return;
      }
      if (!data || data.length > AI_IMAGE_MAX_BASE64_CHARS) {
        res.status(400).json({ error: 'Image is too large. Please upload an image under 3 MB.' });
        return;
      }
      if (!/^[A-Za-z0-9+/=]+$/.test(data)) {
        res.status(400).json({ error: 'Invalid image data.' });
        return;
      }
      image = { mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime, dataBase64: data };
    }

    if (!rawMessage && !image) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }
    if (rawMessage.length > 1000) {
      res.status(400).json({ error: 'Message is too long (maximum 1000 characters).' });
      return;
    }
    const messageForModel = rawMessage || 'Please identify the equipment in this photo and suggest matching products from the KitchKraft catalog.';

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const safeHistory: AssistantChatTurn[] = rawHistory
      .slice(-10)
      .filter(
        (item: any) =>
          item &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .map((item: any) => ({
        role: item.role as 'user' | 'assistant',
        text: item.text.trim().slice(0, 1000),
      }));

    const pageContext =
      typeof req.body?.pageContext === 'string'
        ? req.body.pageContext.trim().slice(0, 120)
        : 'Website';

    // Language: explicit user switch wins; otherwise auto-detect from the customer text.
    const language = requestedLanguage || detectLanguage(rawMessage || 'Show me a commercial kitchen machine');

    // Fast path: an identical text question was answered recently — return it immediately.
    const replyCacheKey = image
      ? ''
      : `${language}|${rawMessage.toLowerCase().replace(/\s+/g, ' ').trim()}|${pageContext}`;

    const settings = db.getSettings();
    const categories = db
      .getCategories()
      .map((c) => c.name)
      .filter(Boolean)
      .slice(0, 24);

    // 1) Retrieve real catalog candidates (honest, deterministic keyword + constraint score).
    const catalog = getAiCatalogSnapshot();
    const wantsComparison = /compare|comparison|vs\b|versus|difference between|tulna|muqabla/i.test(rawMessage);
    const ranked = searchCatalog(catalog, rawMessage || 'kitchen equipment', { limit: wantsComparison ? 4 : 4 });
    const topMatches = ranked.slice(0, 4);

    // 2) Enquiry draft (requires customer confirmation — the UI shows a form below the chat).
    const enquiryDraft: AiEnquiryDraft | null = detectEnquiryDraft(rawMessage, topMatches[0]?.product || null);

    // 3) Build the grounded system instruction from ONLY the retrieved catalog data.
    const systemInstruction = buildAiSystemInstruction({
      language,
      companyName: settings.companyName || 'KitchKraft Industries Pvt. Ltd.',
      phone: settings.phone || '',
      email: settings.email || '',
      gstin: settings.gstin || '',
      pageContext,
      categories,
      candidateLines: topMatches.map((m) => formatCandidateForPrompt(m.product, m.score)),
      catalogSize: catalog.length,
      wantsComparison,
      hasImage: Boolean(image),
      enquiryDraft,
    });

    // The cache is only valid if the catalog candidates are the same (catalog may change).
    const candidateFingerprint = topMatches.map((m) => m.product.id).join(',');
    const fullCacheKey = replyCacheKey ? `${replyCacheKey}|${candidateFingerprint}` : '';
    if (fullCacheKey) {
      const cached = aiReplyCache.get(fullCacheKey);
      if (cached && Date.now() - cached.at < AI_REPLY_CACHE_MS) {
        res.json({ success: true, ...cached.payload, cached: true });
        return;
      }
    }

    const products = topMatches.map((m) => buildAiProductCard(m.product, m.score, m.reason));
    const comparison =
      wantsComparison && topMatches.length >= 2
        ? buildComparisonTable(topMatches.map((m) => m.product))
        : null;

    let reply: string;
    let fallback = false;
    try {
      reply = await generateKitchKraftAssistantReply({
        message: messageForModel,
        history: safeHistory,
        systemInstruction,
        image,
        temperature: 0.4,
        maxOutputTokens: 900,
      });
    } catch (genErr: any) {
      const norm = genErr instanceof GeminiError ? genErr : normalizeGeminiError(genErr);
      // Quota-exhausted / timed-out / temporarily-unavailable model: still answer with
      // real catalog data (no invented content) rather than failing the chat.
      const degradable =
        norm.code === 'quota_exhausted' || norm.code === 'timeout' || norm.code === 'upstream_error';
      if (!degradable) throw norm;
      console.warn(
        `[KitchKraft AI] falling back to catalog answer (code=${norm.code}); products=${products.length}`
      );
      reply = buildCatalogFallbackReply({
        language,
        cards: products,
        wantsComparison,
        enquiryDraft,
        hasImage: Boolean(image),
        reason: norm.code === 'quota_exhausted' ? 'quota' : 'timeout',
      });
      fallback = true;
    }

    const payload: AiAssistantResponsePayload = {
      reply,
      language,
      products,
      comparison,
      enquiryDraft,
      catalogConnected: true,
      model: getGeminiHealthStatus().model,
    };

    // Do not cache fallback answers (the model may be available again in a minute).
    if (fallback && fullCacheKey) {
      res.json({ success: true, ...payload, fallback: true });
      return;
    }

    if (fullCacheKey) {
      if (aiReplyCache.size >= AI_REPLY_CACHE_MAX) aiReplyCache.clear();
      aiReplyCache.set(fullCacheKey, { at: Date.now(), payload });
    }

    res.json({ success: true, ...payload });
  } catch (err: any) {
    const normalized = err instanceof GeminiError ? err : normalizeGeminiError(err);
    console.error(
      `[KitchKraft AI] /api/ai/assistant-chat failed code=${normalized.code} status=${normalized.statusCode}`
    );
    res.status(normalized.statusCode).json({
      error: normalized.message,
      code: normalized.code,
    });
  }
});

// Setup Vite middleware in dev or static serving in production
async function startServer() {
  const server = http.createServer(app);

  // One-time catch-up: if SMTP is configured (now or after a fix), retry the most
  // recent enquiries whose notification email previously failed. Bounded to 25 and
  // guarded on `status !== 'sent'` so it can never email the same enquiry twice.
  async function recoverFailedInquiryEmailsOnce(): Promise<void> {
    if (!isInquiryEmailTransportConfigured()) return;
    try {
      const settings = db.getSettings();
      const emailSettings = db.getInquiryEmailSettings();
      if (!emailSettings.enabled) return;
      const failedLogs = db
        .getInquiryEmailLogs(60)
        .filter(
          (l) =>
            l.status === 'failed' &&
            l.payloadSnapshot &&
            !l.isTest &&
            isRetryableSmtpErrorCode(l.errorCode) &&
            l.attempts < 3
        )
        .slice(0, 25);
      const failedCustomerCopies = db
        .getInquiryEmailLogs(60)
        .filter(
          (l) =>
            l.status === 'sent' &&
            (l.customerConfirmationStatus === 'failed' ||
              l.customerConfirmationStatus === 'pending') &&
            l.payloadSnapshot?.email &&
            !l.isTest &&
            (l.customerConfirmationStatus === 'pending' ||
              isRetryableSmtpErrorCode(l.customerConfirmationErrorCode)) &&
            (l.customerConfirmationAttempts || 0) < 3
        )
        .slice(0, 25);
      if (failedLogs.length === 0 && failedCustomerCopies.length === 0) return;
      console.info(
        `[InquiryEmail] Startup recovery: retrying ${failedLogs.length} sales notification(s) and ${failedCustomerCopies.length} customer confirmation(s)`
      );
      for (const log of failedLogs) {
        const fresh = db.getInquiryEmailLogById(log.id);
        if (!fresh || fresh.status === 'sent') continue; // never double-send
        const recipient = validateRecipientEmail(emailSettings.recipientEmail).valid
          ? emailSettings.recipientEmail
          : REQUIRED_INQUIRY_RECIPIENT;
        const result = await sendInquiryNotificationEmail({
          inquiry: log.payloadSnapshot!,
          recipientEmail: recipient,
          settings,
        });
        const nowIso = new Date().toISOString();
        await db.updateInquiryEmailLog(log.id, (prev) => ({
          ...prev,
          status: result.sent ? 'sent' : 'failed',
          provider: result.provider,
          messageId: result.messageId || prev.messageId,
          errorCode: result.sent ? undefined : result.errorCode,
          error: result.sent ? undefined : result.error,
          attempts: (prev.attempts || 1) + 1,
          lastAttemptAt: nowIso,
          sentAt: result.sent ? nowIso : prev.sentAt,
          triggeredBy: 'Startup recovery retry',
        }));
        if (result.sent) {
          console.info(`[InquiryEmail] Startup recovery delivered log=${log.id}`);
          if (log.payloadSnapshot?.email) {
            const confirmation = await sendInquiryCustomerConfirmationEmail({
              inquiry: log.payloadSnapshot,
              settings,
            });
            const confirmationAt = new Date().toISOString();
            const updated = await db.updateInquiryEmailLog(log.id, (prev) => ({
              ...prev,
              customerConfirmationStatus: confirmation.sent ? 'sent' : 'failed',
              customerConfirmationErrorCode: confirmation.sent ? undefined : confirmation.errorCode,
              customerConfirmationMessageId: confirmation.sent
                ? confirmation.messageId
                : prev.customerConfirmationMessageId,
              customerConfirmationAttempts: (prev.customerConfirmationAttempts || 0) + 1,
              customerConfirmationLastAttemptAt: confirmationAt,
            }));
            if (
              !confirmation.sent &&
              updated &&
              (updated.customerConfirmationAttempts || 0) < 3 &&
              isRetryableSmtpErrorCode(confirmation.errorCode)
            ) {
              scheduleCustomerConfirmationAutoRetry(
                log.id,
                log.payloadSnapshot,
                settings,
                (updated.customerConfirmationAttempts || 1) - 1
              );
            }
          }
        } else {
          console.warn(`[InquiryEmail] Startup recovery failed log=${log.id}: [${result.errorCode || 'smtp_send_failed'}] ${(result.error || '').slice(0, 160)}`);
          const latest = db.getInquiryEmailLogById(log.id);
          if (latest && latest.attempts < 3 && isRetryableSmtpErrorCode(result.errorCode)) {
            scheduleInquiryEmailAutoRetry(log.id, log.payloadSnapshot!, recipient, settings, latest.attempts - 1);
          }
        }
      }
      for (const log of failedCustomerCopies) {
        const fresh = db.getInquiryEmailLogById(log.id);
        if (
          !fresh ||
          fresh.status !== 'sent' ||
          customerConfirmationRetryInFlight.has(log.id) ||
          (fresh.customerConfirmationStatus !== 'failed' &&
            fresh.customerConfirmationStatus !== 'pending') ||
          !fresh.payloadSnapshot?.email
        ) {
          continue;
        }
        const result = await sendInquiryCustomerConfirmationEmail({
          inquiry: fresh.payloadSnapshot,
          settings,
        });
        const nowIso = new Date().toISOString();
        const updated = await db.updateInquiryEmailLog(log.id, (prev) => ({
          ...prev,
          customerConfirmationStatus: result.sent ? 'sent' : 'failed',
          customerConfirmationErrorCode: result.sent ? undefined : result.errorCode,
          customerConfirmationMessageId: result.sent ? result.messageId : prev.customerConfirmationMessageId,
          customerConfirmationAttempts: (prev.customerConfirmationAttempts || 0) + 1,
          customerConfirmationLastAttemptAt: nowIso,
        }));
        if (result.sent) {
          console.info(`[InquiryEmail] Startup recovery delivered customer confirmation log=${log.id}`);
        } else {
          console.warn(
            `[InquiryEmail] Startup recovery customer confirmation failed log=${log.id} code=${result.errorCode || 'smtp_send_failed'}`
          );
          if (updated && (updated.customerConfirmationAttempts || 0) < 3 && isRetryableSmtpErrorCode(result.errorCode)) {
            scheduleCustomerConfirmationAutoRetry(
              log.id,
              fresh.payloadSnapshot,
              settings,
              (updated.customerConfirmationAttempts || 1) - 1
            );
          }
        }
      }
    } catch (e: any) {
      console.warn('[InquiryEmail] Startup recovery skipped:', e?.message || e);
    }
  }

  if (process.env.NODE_ENV === 'production') {
    await dbInitPromise;
    // Run after the server is listening so it never delays boot/health checks.
    server.once('listening', () => {
      setTimeout(() => void recoverFailedInquiryEmailsOnce(), 8000);
    });
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          // Vite emits content-hashed files under /assets — cache them forever.
          if (/[\\/]assets[\\/]/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|mp4|webm|mp3)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      // HTML shell must always revalidate so new deploys show up immediately.
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const [, vite] = await Promise.all([
      dbInitPromise,
      createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
        },
        appType: 'spa',
      }),
    ]);
    app.use(vite.middlewares);
  }

  orderRealtimeHub.attach(server, db);

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[KitchKraft Server] Port ${PORT} is already in use.`);
      process.exit(1);
    } else {
      console.error('[KitchKraft Server] Server error:', err);
    }
  });

  await new Promise<void>((resolve) => {
    server.listen(PORT, HOST, () => {
      console.log(`[KitchKraft Server] Running on http://${HOST}:${PORT}`);
      resolve();
    });
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('[KitchKraft Server] Failed to start:', err);
  process.exit(1);
});
