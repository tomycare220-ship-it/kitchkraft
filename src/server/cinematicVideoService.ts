import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type {
  CinematicVideoAuditEntry,
  CinematicVideoDisplaySettings,
  CinematicVideoHistoryEntry,
  CinematicVideoItem,
  CinematicVideoMediaMeta,
  CinematicVideoPageConfig,
  CinematicVideoPageKey,
  CinematicVideoPublicPagePayload,
  CinematicVideoStatus,
} from '../types/index.ts';
import {
  CINEMATIC_VIDEO_PAGES,
  CINEMATIC_VIDEO_RECOMMENDED_SPECS,
  DEFAULT_CINEMATIC_DISPLAY_SETTINGS,
  checkCinematicVideoDeleteSafety,
  computeVideoAspectRatio,
  getCinematicPageDefinition,
  isValidCinematicPageKey,
  sanitizeCinematicMediaUrl,
} from '../utils/cinematicVideos.ts';

const execFileAsync = promisify(execFile);

export const CINEMATIC_VIDEOS_DIR = path.resolve(
  process.cwd(),
  'data',
  'uploads',
  'cinematic-videos'
);

interface SeedVideoSpec {
  pageKey: CinematicVideoPageKey;
  videoId: string;
  title: string;
  description: string;
  videoFileName: string;
  posterFileName: string;
  displayOverrides?: Partial<CinematicVideoDisplaySettings>;
}

const DEFAULT_PRIMARY_SEEDS: SeedVideoSpec[] = [
  {
    pageKey: 'home',
    videoId: 'cin-home-default-01',
    title: 'Homepage Background Video — December 2026',
    description:
      'Homepage background video supplied for the December 2026 website update.',
    videoFileName: 'kitchkraft-home-background-20261214.mp4',
    posterFileName: 'kitchkraft-home-hero-poster.jpg',
    displayOverrides: {
      overlayStyle: 'gradient-navy',
      overlayColor: '#0B162C',
      overlayOpacity: 56,
      brightness: 88,
      contrast: 106,
      saturation: 104,
      textContrastMode: 'light',
    },
  },
  {
    pageKey: 'ice-cream-machine',
    videoId: 'cin-icecream-default-01',
    title: 'Commercial Ice Cream Plant, Continuous Freezers & Pasteurization Line',
    description:
      'Turnkey industrial ice cream manufacturing machinery including pasteurizers, homogenizers, aging vats, and continuous freezers.',
    videoFileName: 'kitchkraft-icecream-machinery-plant.mp4',
    posterFileName: 'kitchkraft-icecream-hero-poster.jpg',
    displayOverrides: {
      overlayStyle: 'gradient-navy',
      overlayColor: '#0A192F',
      overlayOpacity: 58,
      brightness: 90,
      contrast: 105,
      saturation: 106,
      textContrastMode: 'light',
    },
  },
  {
    pageKey: 'industrial-machinery',
    videoId: 'cin-industrial-default-01',
    title: 'Industrial Food Processing, Pulverizers & Automated Packaging Line',
    description:
      'Heavy-duty industrial food processing workshop featuring commercial flour mills, stainless pulverizers, and automated packaging units.',
    videoFileName: 'kitchkraft-industrial-machinery-workshop.mp4',
    posterFileName: 'kitchkraft-industrial-hero-poster.jpg',
    displayOverrides: {
      overlayStyle: 'gradient-navy',
      overlayColor: '#0B162C',
      overlayOpacity: 62,
      brightness: 86,
      contrast: 108,
      saturation: 102,
      textContrastMode: 'light',
    },
  },
];

export interface CinematicVideoServiceDeps {
  getData: () => {
    cinematicVideoPages?: CinematicVideoPageConfig[];
    cinematicVideoAuditLogs?: CinematicVideoAuditEntry[];
  };
  persist: () => Promise<void>;
  addAuditLog: (
    actorName: string,
    actorRole: string,
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ) => Promise<any>;
}

function sanitizeFileBase(name: string): string {
  const base = path.basename(String(name || 'video'), path.extname(String(name || '')));
  const cleaned = base.replace(/[^a-zA-Z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (cleaned || 'cinematic-video').slice(0, 48).toLowerCase();
}

function detectVideoFormatByMagicBytes(buf: Buffer): { ext: '.mp4' | '.webm'; format: 'MP4' | 'WEBM'; mimeType: string } | null {
  if (!buf || buf.length < 12) return null;
  // MP4 / ISO BMFF: 'ftyp' at byte offset 4..8
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ext: '.mp4', format: 'MP4', mimeType: 'video/mp4' };
  }
  // WEBM / Matroska EBML header: 0x1A 0x45 0xDF 0xA3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: '.webm', format: 'WEBM', mimeType: 'video/webm' };
  }
  return null;
}

function detectImageFormatByMagicBytes(buf: Buffer): { ext: '.jpg' | '.png' | '.webp'; mimeType: string } | null {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: '.png', mimeType: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mimeType: 'image/webp' };
  }
  return null;
}

function parseFrameRate(raw?: string): number | null {
  if (!raw || raw === '0/0') return null;
  if (raw.includes('/')) {
    const [numStr, denStr] = raw.split('/');
    const num = Number(numStr);
    const den = Number(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Number((num / den).toFixed(2));
    }
    return null;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null;
}

export async function probeVideoFileWithFfprobe(filePath: string): Promise<{
  width: number | null;
  height: number | null;
  durationSec: number | null;
  fps: number | null;
  fileSizeBytes: number | null;
}> {
  let fileSizeBytes: number | null = null;
  try {
    const st = fs.statSync(filePath);
    fileSizeBytes = st.size;
  } catch {
    return { width: null, height: null, durationSec: null, fps: null, fileSizeBytes: null };
  }

  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height,r_frame_rate,avg_frame_rate,duration',
        '-show_entries',
        'format=duration,size',
        '-of',
        'json',
        filePath,
      ],
      { timeout: 15000 }
    );

    const parsed = JSON.parse(stdout || '{}');
    const stream = Array.isArray(parsed.streams) ? parsed.streams[0] : null;
    const format = parsed.format || {};

    const width = stream?.width ? Number(stream.width) : null;
    const height = stream?.height ? Number(stream.height) : null;
    const rawDuration = Number(format.duration ?? stream?.duration);
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration > 0 ? Number(rawDuration.toFixed(2)) : null;
    const fps =
      parseFrameRate(stream?.avg_frame_rate) ?? parseFrameRate(stream?.r_frame_rate) ?? null;

    return {
      width: width && width > 0 ? width : null,
      height: height && height > 0 ? height : null,
      durationSec,
      fps,
      fileSizeBytes,
    };
  } catch {
    return { width: null, height: null, durationSec: null, fps: null, fileSizeBytes };
  }
}

async function optimizeMp4ForWeb(inputPath: string, outputPath: string): Promise<boolean> {
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        inputPath,
        '-c:v',
        'libx264',
        '-profile:v',
        'high',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-crf',
        '24',
        '-an',
        '-movflags',
        '+faststart',
        outputPath,
      ],
      { timeout: 90000 }
    );
    return fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1024;
  } catch {
    return false;
  }
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeDisplaySettings(raw?: Partial<CinematicVideoDisplaySettings>): CinematicVideoDisplaySettings {
  const base = DEFAULT_CINEMATIC_DISPLAY_SETTINGS;
  const overlayStyles = new Set(['dark', 'gradient-navy', 'gradient-bottom', 'vignette', 'none']);
  const positions = new Set(['center', 'top', 'bottom', 'left', 'right']);
  const fits = new Set(['cover', 'contain']);
  const contrastModes = new Set(['auto', 'light', 'dark']);
  const deviceModes = new Set([
    'same_all_devices',
    'separate_desktop_mobile',
    'static_poster_mobile',
    'disable_mobile',
  ]);

  const rawColor = String(raw?.overlayColor || base.overlayColor).trim();
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : base.overlayColor;

  const startTimeSec = clampNum(raw?.startTimeSec, 0, 600, base.startTimeSec);
  const rawEnd = raw?.endTimeSec;
  const endTimeSec =
    rawEnd === null || rawEnd === undefined || rawEnd === ('' as any)
      ? null
      : Math.max(startTimeSec + 1, clampNum(rawEnd, 1, 600, 15));

  return {
    autoplay: typeof raw?.autoplay === 'boolean' ? raw.autoplay : base.autoplay,
    muted: typeof raw?.muted === 'boolean' ? raw.muted : base.muted,
    loop: typeof raw?.loop === 'boolean' ? raw.loop : base.loop,
    playbackSpeed: Number(clampNum(raw?.playbackSpeed, 0.5, 1.5, base.playbackSpeed).toFixed(2)),
    startTimeSec: Number(startTimeSec.toFixed(1)),
    endTimeSec: endTimeSec !== null ? Number(endTimeSec.toFixed(1)) : null,
    overlayStyle: overlayStyles.has(String(raw?.overlayStyle))
      ? (raw!.overlayStyle as CinematicVideoDisplaySettings['overlayStyle'])
      : base.overlayStyle,
    overlayColor: safeColor,
    overlayOpacity: Math.round(clampNum(raw?.overlayOpacity, 0, 90, base.overlayOpacity)),
    brightness: Math.round(clampNum(raw?.brightness, 50, 150, base.brightness)),
    contrast: Math.round(clampNum(raw?.contrast, 50, 150, base.contrast)),
    saturation: Math.round(clampNum(raw?.saturation, 0, 150, base.saturation)),
    objectPosition: positions.has(String(raw?.objectPosition))
      ? (raw!.objectPosition as CinematicVideoDisplaySettings['objectPosition'])
      : base.objectPosition,
    objectFit: fits.has(String(raw?.objectFit))
      ? (raw!.objectFit as CinematicVideoDisplaySettings['objectFit'])
      : base.objectFit,
    fadeInMs: Math.round(clampNum(raw?.fadeInMs, 0, 2500, base.fadeInMs)),
    fadeOutMs: Math.round(clampNum(raw?.fadeOutMs, 0, 2500, base.fadeOutMs)),
    smoothTransition:
      typeof raw?.smoothTransition === 'boolean' ? raw.smoothTransition : base.smoothTransition,
    textContrastMode: contrastModes.has(String(raw?.textContrastMode))
      ? (raw!.textContrastMode as CinematicVideoDisplaySettings['textContrastMode'])
      : base.textContrastMode,
    deviceMode: deviceModes.has(String(raw?.deviceMode))
      ? (raw!.deviceMode as CinematicVideoDisplaySettings['deviceMode'])
      : base.deviceMode,
  };
}

function sanitizeVideoMeta(raw: Partial<CinematicVideoMediaMeta> | null | undefined): CinematicVideoMediaMeta | null {
  if (!raw) return null;
  const url = sanitizeCinematicMediaUrl(raw.url);
  if (!url) return null;
  const width = raw.width && Number(raw.width) > 0 ? Math.round(Number(raw.width)) : null;
  const height = raw.height && Number(raw.height) > 0 ? Math.round(Number(raw.height)) : null;
  const durationSec =
    raw.durationSec && Number(raw.durationSec) > 0 ? Number(Number(raw.durationSec).toFixed(2)) : null;
  const fps = raw.fps && Number(raw.fps) > 0 ? Number(Number(raw.fps).toFixed(2)) : null;
  const fileSizeBytes =
    raw.fileSizeBytes && Number(raw.fileSizeBytes) > 0 ? Math.round(Number(raw.fileSizeBytes)) : null;
  const fileName = String(raw.fileName || path.basename(url.split('?')[0]) || 'video.mp4').slice(0, 160);
  const ext = path.extname(fileName).toLowerCase();
  const format =
    String(raw.format || (ext === '.webm' ? 'WEBM' : 'MP4')).toUpperCase() === 'WEBM'
      ? 'WEBM'
      : 'MP4';
  const mimeType = format === 'WEBM' ? 'video/webm' : 'video/mp4';

  return {
    url,
    fileName,
    mimeType,
    format,
    width,
    height,
    aspectRatio:
      raw.aspectRatio && raw.aspectRatio !== 'Unmeasured'
        ? raw.aspectRatio
        : computeVideoAspectRatio(width, height),
    durationSec,
    fps,
    fileSizeBytes,
    optimized: Boolean(raw.optimized),
  };
}

function cloneSnapshot<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

export class CinematicVideoService {
  private readonly deps: CinematicVideoServiceDeps;
  private initialized = false;

  constructor(deps: CinematicVideoServiceDeps) {
    this.deps = deps;
    fs.mkdirSync(CINEMATIC_VIDEOS_DIR, { recursive: true });
  }

  private buildInitialSeedMetaSync(fileName: string): CinematicVideoMediaMeta {
    const filePath = path.join(CINEMATIC_VIDEOS_DIR, fileName);
    let sizeBytes: number | null = null;
    try {
      if (fs.existsSync(filePath)) {
        sizeBytes = fs.statSync(filePath).size;
      }
    } catch {
      sizeBytes = null;
    }
    return {
      url: `/api/uploads/cinematic-videos/${fileName}`,
      fileName,
      mimeType: 'video/mp4',
      format: 'MP4',
      width: 1920,
      height: 1080,
      aspectRatio: '16:9',
      durationSec: 12.0,
      fps: 24,
      fileSizeBytes: sizeBytes,
      optimized: true,
    };
  }

  public async ensureInitialized(): Promise<CinematicVideoPageConfig[]> {
    const data = this.deps.getData();
    if (!Array.isArray(data.cinematicVideoPages)) {
      data.cinematicVideoPages = [];
    }
    if (!Array.isArray(data.cinematicVideoAuditLogs)) {
      data.cinematicVideoAuditLogs = [];
    }

    const now = new Date().toISOString();
    let changed = false;

    for (const def of CINEMATIC_VIDEO_PAGES) {
      let existing = data.cinematicVideoPages.find((p) => p.pageKey === def.pageKey);
      if (!existing) {
        const seed = DEFAULT_PRIMARY_SEEDS.find((s) => s.pageKey === def.pageKey);
        const videos: CinematicVideoItem[] = [];
        let activeVideoId: string | null = null;
        let enabled = false;

        if (seed) {
          const filePath = path.join(CINEMATIC_VIDEOS_DIR, seed.videoFileName);
          const meta = this.buildInitialSeedMetaSync(seed.videoFileName);
          if (fs.existsSync(filePath)) {
            const probed = await probeVideoFileWithFfprobe(filePath);
            if (probed.width) meta.width = probed.width;
            if (probed.height) meta.height = probed.height;
            if (probed.durationSec) meta.durationSec = probed.durationSec;
            if (probed.fps) meta.fps = probed.fps;
            if (probed.fileSizeBytes) meta.fileSizeBytes = probed.fileSizeBytes;
            meta.aspectRatio = computeVideoAspectRatio(meta.width, meta.height);
          }

          const item: CinematicVideoItem = {
            id: seed.videoId,
            title: seed.title,
            description: seed.description,
            desktopVideo: meta,
            mobileVideo: null,
            posterUrl: `/api/uploads/cinematic-videos/${seed.posterFileName}`,
            posterFileName: seed.posterFileName,
            display: sanitizeDisplaySettings(seed.displayOverrides),
            priority: 1,
            status: 'published',
            scheduleEnabled: false,
            createdAt: now,
            updatedAt: now,
            updatedBy: 'Super Admin',
          };
          videos.push(item);
          activeVideoId = item.id;
          enabled = true;
        }

        const publishedSnapshot = enabled
          ? {
              enabled: true,
              rotationEnabled: false,
              rotationIntervalSec: 12,
              activeVideoId,
              videos: cloneSnapshot(videos),
              publishedAt: now,
              publishedBy: 'Super Admin',
            }
          : null;

        const initialHistory: CinematicVideoHistoryEntry[] = enabled
          ? [
              {
                id: `cvh-${def.pageKey}-v1`,
                versionNumber: 1,
                pageKey: def.pageKey,
                action: 'publish',
                note: 'Initial published cinematic background video',
                savedAt: now,
                savedBy: 'Super Admin',
                snapshot: {
                  enabled: true,
                  rotationEnabled: false,
                  rotationIntervalSec: 12,
                  activeVideoId,
                  videos: cloneSnapshot(videos),
                },
              },
            ]
          : [];

        existing = {
          pageKey: def.pageKey,
          pageLabel: def.pageLabel,
          pageCategory: def.pageCategory,
          heroPreviewHeading: def.heroPreviewHeading,
          heroPreviewSubheading: def.heroPreviewSubheading,
          heroPreviewPrimaryCta: def.heroPreviewPrimaryCta,
          heroPreviewSecondaryCta: def.heroPreviewSecondaryCta,
          enabled,
          rotationEnabled: false,
          rotationIntervalSec: 12,
          activeVideoId,
          videos,
          publishedSnapshot,
          hasUnpublishedDraft: false,
          history: initialHistory,
          updatedAt: now,
          updatedBy: 'Super Admin',
        };
        data.cinematicVideoPages.push(existing);
        changed = true;
      } else {
        // Keep metadata synced without overwriting admin settings
        if (!existing.heroPreviewHeading) {
          existing.heroPreviewHeading = def.heroPreviewHeading;
          existing.heroPreviewSubheading = def.heroPreviewSubheading;
          existing.heroPreviewPrimaryCta = def.heroPreviewPrimaryCta;
          existing.heroPreviewSecondaryCta = def.heroPreviewSecondaryCta;
          changed = true;
        }
      }
    }

    // Maintain canonical page order
    const order = new Map(CINEMATIC_VIDEO_PAGES.map((p, idx) => [p.pageKey, idx]));
    data.cinematicVideoPages.sort(
      (a, b) => (order.get(a.pageKey) ?? 99) - (order.get(b.pageKey) ?? 99)
    );

    if (changed && !this.initialized) {
      this.initialized = true;
      await this.deps.persist();
    } else {
      this.initialized = true;
    }

    return data.cinematicVideoPages;
  }

  public async getAllPages(): Promise<CinematicVideoPageConfig[]> {
    return this.ensureInitialized();
  }

  public async getPage(pageKey: CinematicVideoPageKey): Promise<CinematicVideoPageConfig> {
    if (!isValidCinematicPageKey(pageKey)) {
      throw new Error(`Unsupported page key "${pageKey}".`);
    }
    const pages = await this.ensureInitialized();
    const found = pages.find((p) => p.pageKey === pageKey);
    if (!found) {
      throw new Error(`Page configuration not found for "${pageKey}".`);
    }
    return found;
  }

  public async getPublicPage(pageKey: CinematicVideoPageKey): Promise<CinematicVideoPublicPagePayload> {
    const page = await this.getPage(pageKey);
    const pub = page.publishedSnapshot;
    if (!pub || !pub.enabled) {
      return {
        pageKey: page.pageKey,
        enabled: false,
        rotationEnabled: false,
        rotationIntervalSec: page.rotationIntervalSec || 12,
        activeVideoId: null,
        videos: [],
        updatedAt: page.updatedAt,
      };
    }

    return {
      pageKey: page.pageKey,
      enabled: pub.enabled,
      rotationEnabled: Boolean(pub.rotationEnabled),
      rotationIntervalSec: pub.rotationIntervalSec || 12,
      activeVideoId: pub.activeVideoId,
      videos: cloneSnapshot(pub.videos || []),
      updatedAt: pub.publishedAt || page.updatedAt,
    };
  }

  public async getAllPublicPages(): Promise<Record<CinematicVideoPageKey, CinematicVideoPublicPagePayload>> {
    const pages = await this.ensureInitialized();
    const out = {} as Record<CinematicVideoPageKey, CinematicVideoPublicPagePayload>;
    for (const p of pages) {
      out[p.pageKey] = await this.getPublicPage(p.pageKey);
    }
    return out;
  }

  public async saveUploadedVideoBuffer(
    buffer: Buffer,
    originalName: string,
    options: { optimize?: boolean; target?: 'desktop' | 'mobile' } = {}
  ): Promise<CinematicVideoMediaMeta> {
    if (!buffer || buffer.length === 0) {
      throw new Error('Uploaded video payload is empty.');
    }
    const maxBytes =
      options.target === 'mobile'
        ? CINEMATIC_VIDEO_RECOMMENDED_SPECS.mobile.maxUploadBytes
        : CINEMATIC_VIDEO_RECOMMENDED_SPECS.desktop.maxUploadBytes;
    if (buffer.length > maxBytes) {
      throw new Error(
        `Video file exceeds maximum upload limit of ${Math.round(maxBytes / (1024 * 1024))} MB.`
      );
    }

    const detected = detectVideoFormatByMagicBytes(buffer);
    if (!detected) {
      throw new Error('Invalid video binary. Only genuine MP4 and WEBM video files are accepted.');
    }

    fs.mkdirSync(CINEMATIC_VIDEOS_DIR, { recursive: true });
    const safeBase = sanitizeFileBase(originalName);
    const uid = crypto.randomBytes(4).toString('hex');
    const rawFileName = `${safeBase}-${Date.now()}-${uid}${detected.ext}`;
    const rawPath = path.resolve(CINEMATIC_VIDEOS_DIR, rawFileName);
    if (!rawPath.startsWith(CINEMATIC_VIDEOS_DIR + path.sep)) {
      throw new Error('Invalid upload destination path.');
    }

    fs.writeFileSync(rawPath, buffer);

    let finalFileName = rawFileName;
    let finalPath = rawPath;
    let finalFormat = detected.format;
    let finalMime = detected.mimeType;
    let optimized = false;

    if (options.optimize && detected.ext === '.mp4') {
      const optFileName = `${safeBase}-${Date.now()}-${uid}-opt.mp4`;
      const optPath = path.resolve(CINEMATIC_VIDEOS_DIR, optFileName);
      if (optPath.startsWith(CINEMATIC_VIDEOS_DIR + path.sep)) {
        const ok = await optimizeMp4ForWeb(rawPath, optPath);
        if (ok) {
          // Keep whichever is smaller or always use faststart optimized version
          try {
            fs.unlinkSync(rawPath);
          } catch {
            // ignore cleanup issue
          }
          finalFileName = optFileName;
          finalPath = optPath;
          finalFormat = 'MP4';
          finalMime = 'video/mp4';
          optimized = true;
        }
      }
    }

    const probed = await probeVideoFileWithFfprobe(finalPath);
    return {
      url: `/api/uploads/cinematic-videos/${finalFileName}`,
      fileName: finalFileName,
      mimeType: finalMime,
      format: finalFormat,
      width: probed.width,
      height: probed.height,
      aspectRatio: computeVideoAspectRatio(probed.width, probed.height),
      durationSec: probed.durationSec,
      fps: probed.fps,
      fileSizeBytes: probed.fileSizeBytes ?? buffer.length,
      optimized,
    };
  }

  public async saveUploadedPosterDataUrl(
    dataBase64: string,
    originalName: string
  ): Promise<{ url: string; fileName: string; fileSizeBytes: number; mimeType: string }> {
    const raw = String(dataBase64 || '').trim();
    const base64Body = raw.includes(',') ? raw.split(',').pop() || '' : raw;
    if (!base64Body) {
      throw new Error('Poster image payload is empty.');
    }
    const buf = Buffer.from(base64Body, 'base64');
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
      throw new Error('Poster image must be between 1 byte and 8 MB.');
    }

    const detected = detectImageFormatByMagicBytes(buf);
    if (!detected) {
      throw new Error('Invalid poster image. Only PNG, JPG, and WEBP images are accepted.');
    }

    fs.mkdirSync(CINEMATIC_VIDEOS_DIR, { recursive: true });
    const safeBase = sanitizeFileBase(originalName || 'poster');
    const uid = crypto.randomBytes(4).toString('hex');
    const fileName = `${safeBase}-poster-${Date.now()}-${uid}${detected.ext}`;
    const fullPath = path.resolve(CINEMATIC_VIDEOS_DIR, fileName);
    if (!fullPath.startsWith(CINEMATIC_VIDEOS_DIR + path.sep)) {
      throw new Error('Invalid poster upload destination.');
    }

    fs.writeFileSync(fullPath, buf);
    return {
      url: `/api/uploads/cinematic-videos/${fileName}`,
      fileName,
      fileSizeBytes: buf.length,
      mimeType: detected.mimeType,
    };
  }

  private recordAuditEntry(
    pageKey: CinematicVideoPageKey,
    action: string,
    actor: string,
    actorRole: string,
    details: string
  ): void {
    const data = this.deps.getData();
    if (!Array.isArray(data.cinematicVideoAuditLogs)) {
      data.cinematicVideoAuditLogs = [];
    }
    data.cinematicVideoAuditLogs.unshift({
      id: `cva-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      pageKey,
      action,
      actor,
      actorRole,
      timestamp: new Date().toISOString(),
      details,
    });
    if (data.cinematicVideoAuditLogs.length > 200) {
      data.cinematicVideoAuditLogs.length = 200;
    }
  }

  public async savePageConfig(
    pageKey: CinematicVideoPageKey,
    payload: {
      enabled?: boolean;
      rotationEnabled?: boolean;
      rotationIntervalSec?: number;
      activeVideoId?: string | null;
      videos?: Array<Partial<CinematicVideoItem>>;
      mode?: 'draft' | 'publish';
      changeNote?: string;
    },
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<CinematicVideoPageConfig> {
    const page = await this.getPage(pageKey);
    const now = new Date().toISOString();
    const mode: 'draft' | 'publish' = payload.mode === 'draft' ? 'draft' : 'publish';

    const allowedStatuses = new Set<CinematicVideoStatus>([
      'published',
      'draft',
      'scheduled',
      'disabled',
      'archived',
    ]);

    const existingMap = new Map(page.videos.map((v) => [v.id, v]));
    const incomingVideos = Array.isArray(payload.videos) ? payload.videos : page.videos;

    const sanitizedVideos: CinematicVideoItem[] = [];
    for (let i = 0; i < incomingVideos.length; i++) {
      const rawItem = incomingVideos[i];
      const existing = rawItem.id ? existingMap.get(rawItem.id) : undefined;
      const desktopVideo = sanitizeVideoMeta(rawItem.desktopVideo);
      if (!desktopVideo) {
        throw new Error(`Video #${i + 1} is missing a valid desktop MP4/WEBM file.`);
      }
      const mobileVideo = rawItem.mobileVideo ? sanitizeVideoMeta(rawItem.mobileVideo) : null;
      const posterUrl = sanitizeCinematicMediaUrl(rawItem.posterUrl || existing?.posterUrl || '');

      let status: CinematicVideoStatus = allowedStatuses.has(rawItem.status as CinematicVideoStatus)
        ? (rawItem.status as CinematicVideoStatus)
        : mode === 'publish'
        ? 'published'
        : 'draft';

      if (mode === 'publish' && status === 'draft') {
        status = 'published';
      }

      const id =
        String(rawItem.id || '').trim() ||
        `cin-${pageKey}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

      sanitizedVideos.push({
        id,
        title: String(rawItem.title || desktopVideo.fileName || `${page.pageLabel} Video ${i + 1}`)
          .trim()
          .slice(0, 120),
        description: String(rawItem.description || '').trim().slice(0, 400),
        desktopVideo,
        mobileVideo,
        posterUrl,
        posterFileName: String(rawItem.posterFileName || existing?.posterFileName || '').slice(0, 140),
        display: sanitizeDisplaySettings(rawItem.display || existing?.display),
        priority: Math.max(1, Math.round(Number(rawItem.priority ?? i + 1) || i + 1)),
        status,
        scheduleEnabled: Boolean(rawItem.scheduleEnabled),
        startDate: rawItem.startDate ? String(rawItem.startDate).trim() : undefined,
        endDate: rawItem.endDate ? String(rawItem.endDate).trim() : undefined,
        createdAt: existing?.createdAt || rawItem.createdAt || now,
        updatedAt: now,
        updatedBy: actorName,
      });
    }

    const enabled = typeof payload.enabled === 'boolean' ? payload.enabled : page.enabled;
    const rotationEnabled =
      typeof payload.rotationEnabled === 'boolean' ? payload.rotationEnabled : page.rotationEnabled;
    const rotationIntervalSec = Math.round(
      clampNum(payload.rotationIntervalSec, 4, 120, page.rotationIntervalSec || 12)
    );

    let activeVideoId: string | null =
      payload.activeVideoId !== undefined ? payload.activeVideoId : page.activeVideoId;
    if (activeVideoId && !sanitizedVideos.some((v) => v.id === activeVideoId)) {
      activeVideoId = sanitizedVideos[0]?.id || null;
    }
    if (!activeVideoId && sanitizedVideos.length > 0) {
      activeVideoId = sanitizedVideos[0].id;
    }

    const nextVersionNumber =
      (page.history || []).reduce((max, h) => Math.max(max, h.versionNumber || 0), 0) + 1;

    const historyEntry: CinematicVideoHistoryEntry = {
      id: `cvh-${pageKey}-v${nextVersionNumber}-${Date.now()}`,
      versionNumber: nextVersionNumber,
      pageKey,
      action: mode === 'publish' ? 'publish' : 'save_draft',
      note:
        String(payload.changeNote || '').trim() ||
        (mode === 'publish'
          ? `Published ${sanitizedVideos.length} background video(s) for ${page.pageLabel}`
          : `Saved draft changes for ${page.pageLabel}`),
      savedAt: now,
      savedBy: actorName,
      snapshot: {
        enabled,
        rotationEnabled,
        rotationIntervalSec,
        activeVideoId,
        videos: cloneSnapshot(sanitizedVideos),
      },
    };

    page.enabled = enabled;
    page.rotationEnabled = rotationEnabled;
    page.rotationIntervalSec = rotationIntervalSec;
    page.activeVideoId = activeVideoId;
    page.videos = sanitizedVideos;
    page.updatedAt = now;
    page.updatedBy = actorName;
    page.history = [historyEntry, ...(page.history || [])].slice(0, 25);

    if (mode === 'publish') {
      page.publishedSnapshot = {
        enabled,
        rotationEnabled,
        rotationIntervalSec,
        activeVideoId,
        videos: cloneSnapshot(sanitizedVideos),
        publishedAt: now,
        publishedBy: actorName,
      };
      page.hasUnpublishedDraft = false;
    } else {
      page.hasUnpublishedDraft = true;
    }

    const detailMsg = `${mode === 'publish' ? 'Published' : 'Saved draft'} cinematic background video configuration for ${page.pageLabel} (v${nextVersionNumber}, enabled=${enabled}, videos=${sanitizedVideos.length}).`;
    this.recordAuditEntry(pageKey, mode === 'publish' ? 'PUBLISH' : 'SAVE_DRAFT', actorName, actorRole, detailMsg);
    await this.deps.addAuditLog(
      actorName,
      actorRole,
      mode === 'publish' ? 'CINEMATIC_VIDEO_PUBLISHED' : 'CINEMATIC_VIDEO_DRAFT_SAVED',
      'CinematicVideoPage',
      pageKey,
      detailMsg
    );
    await this.deps.persist();
    return page;
  }

  public async togglePageEnabled(
    pageKey: CinematicVideoPageKey,
    enabled: boolean,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<CinematicVideoPageConfig> {
    const page = await this.getPage(pageKey);
    const now = new Date().toISOString();

    if (enabled && page.videos.length === 0) {
      throw new Error(
        `Upload at least one MP4/WEBM video for "${page.pageLabel}" before enabling its background video.`
      );
    }

    page.enabled = Boolean(enabled);
    page.updatedAt = now;
    page.updatedBy = actorName;

    if (page.publishedSnapshot) {
      page.publishedSnapshot.enabled = Boolean(enabled);
      page.publishedSnapshot.publishedAt = now;
      page.publishedSnapshot.publishedBy = actorName;
    } else if (enabled && page.videos.length > 0) {
      page.publishedSnapshot = {
        enabled: true,
        rotationEnabled: page.rotationEnabled,
        rotationIntervalSec: page.rotationIntervalSec,
        activeVideoId: page.activeVideoId || page.videos[0].id,
        videos: cloneSnapshot(page.videos),
        publishedAt: now,
        publishedBy: actorName,
      };
      page.hasUnpublishedDraft = false;
    }

    const nextVersionNumber =
      (page.history || []).reduce((max, h) => Math.max(max, h.versionNumber || 0), 0) + 1;
    page.history = [
      {
        id: `cvh-${pageKey}-v${nextVersionNumber}-${Date.now()}`,
        versionNumber: nextVersionNumber,
        pageKey,
        action: 'toggle' as const,
        note: enabled ? `Enabled cinematic video on ${page.pageLabel}` : `Disabled cinematic video on ${page.pageLabel}`,
        savedAt: now,
        savedBy: actorName,
        snapshot: {
          enabled: page.enabled,
          rotationEnabled: page.rotationEnabled,
          rotationIntervalSec: page.rotationIntervalSec,
          activeVideoId: page.activeVideoId,
          videos: cloneSnapshot(page.videos),
        },
      },
      ...(page.history || []),
    ].slice(0, 25);

    const details = `${enabled ? 'Enabled' : 'Disabled'} cinematic background video on ${page.pageLabel}.`;
    this.recordAuditEntry(pageKey, 'TOGGLE_ENABLED', actorName, actorRole, details);
    await this.deps.addAuditLog(
      actorName,
      actorRole,
      'CINEMATIC_VIDEO_TOGGLED',
      'CinematicVideoPage',
      pageKey,
      details
    );
    await this.deps.persist();
    return page;
  }

  public async restoreVersion(
    pageKey: CinematicVideoPageKey,
    historyId: string,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<CinematicVideoPageConfig> {
    const page = await this.getPage(pageKey);
    const target = (page.history || []).find((h) => h.id === historyId);
    if (!target) {
      throw new Error('Selected version snapshot was not found in history.');
    }

    const now = new Date().toISOString();
    const restoredSnapshot = cloneSnapshot(target.snapshot);

    page.enabled = restoredSnapshot.enabled;
    page.rotationEnabled = restoredSnapshot.rotationEnabled;
    page.rotationIntervalSec = restoredSnapshot.rotationIntervalSec;
    page.activeVideoId = restoredSnapshot.activeVideoId;
    page.videos = restoredSnapshot.videos;
    page.publishedSnapshot = {
      ...cloneSnapshot(restoredSnapshot),
      publishedAt: now,
      publishedBy: actorName,
    };
    page.hasUnpublishedDraft = false;
    page.updatedAt = now;
    page.updatedBy = actorName;

    const nextVersionNumber =
      (page.history || []).reduce((max, h) => Math.max(max, h.versionNumber || 0), 0) + 1;
    page.history = [
      {
        id: `cvh-${pageKey}-v${nextVersionNumber}-${Date.now()}`,
        versionNumber: nextVersionNumber,
        pageKey,
        action: 'restore' as const,
        note: `Restored Version #${target.versionNumber} (${target.note})`,
        savedAt: now,
        savedBy: actorName,
        snapshot: cloneSnapshot(restoredSnapshot),
      },
      ...(page.history || []),
    ].slice(0, 25);

    const details = `Restored ${page.pageLabel} cinematic background video to Version #${target.versionNumber}.`;
    this.recordAuditEntry(pageKey, 'RESTORE_VERSION', actorName, actorRole, details);
    await this.deps.addAuditLog(
      actorName,
      actorRole,
      'CINEMATIC_VIDEO_RESTORED',
      'CinematicVideoPage',
      pageKey,
      details
    );
    await this.deps.persist();
    return page;
  }

  public async deleteVideo(
    pageKey: CinematicVideoPageKey,
    videoId: string,
    confirmed: boolean,
    actorName = 'Super Admin',
    actorRole = 'super_admin'
  ): Promise<{ page: CinematicVideoPageConfig; deletedId: string }> {
    const page = await this.getPage(pageKey);
    const target = page.videos.find((v) => v.id === videoId);
    if (!target) {
      throw new Error('Video entry not found on this page.');
    }

    const safety = checkCinematicVideoDeleteSafety(page, videoId, confirmed);
    if (!safety.allowed) {
      const err: any = new Error(safety.reason || 'Confirmation required to delete active live video.');
      err.statusCode = 409;
      err.requiresConfirmation = true;
      throw err;
    }

    const now = new Date().toISOString();
    const nextVersionNumber =
      (page.history || []).reduce((max, h) => Math.max(max, h.versionNumber || 0), 0) + 1;

    // Backup before deletion so restore is always possible
    const backupHistory: CinematicVideoHistoryEntry = {
      id: `cvh-${pageKey}-v${nextVersionNumber}-${Date.now()}`,
      versionNumber: nextVersionNumber,
      pageKey,
      action: 'delete_video',
      note: `Backup before removing "${target.title}"`,
      savedAt: now,
      savedBy: actorName,
      snapshot: {
        enabled: page.enabled,
        rotationEnabled: page.rotationEnabled,
        rotationIntervalSec: page.rotationIntervalSec,
        activeVideoId: page.activeVideoId,
        videos: cloneSnapshot(page.videos),
      },
    };

    page.videos = page.videos.filter((v) => v.id !== videoId);
    if (page.activeVideoId === videoId) {
      page.activeVideoId = page.videos[0]?.id || null;
    }
    if (page.videos.length === 0) {
      page.enabled = false;
    }
    page.history = [backupHistory, ...(page.history || [])].slice(0, 25);

    if (page.publishedSnapshot) {
      page.publishedSnapshot.videos = page.publishedSnapshot.videos.filter((v) => v.id !== videoId);
      if (page.publishedSnapshot.activeVideoId === videoId) {
        page.publishedSnapshot.activeVideoId = page.publishedSnapshot.videos[0]?.id || null;
      }
      if (page.publishedSnapshot.videos.length === 0) {
        page.publishedSnapshot.enabled = false;
      }
      page.publishedSnapshot.publishedAt = now;
      page.publishedSnapshot.publishedBy = actorName;
    }

    page.updatedAt = now;
    page.updatedBy = actorName;

    const details = `Removed cinematic video "${target.title}" from ${getCinematicPageDefinition(pageKey).pageLabel}.`;
    this.recordAuditEntry(pageKey, 'DELETE_VIDEO', actorName, actorRole, details);
    await this.deps.addAuditLog(
      actorName,
      actorRole,
      'CINEMATIC_VIDEO_DELETED',
      'CinematicVideoPage',
      pageKey,
      details
    );
    await this.deps.persist();
    return { page, deletedId: videoId };
  }

  public listAuditLogs(): CinematicVideoAuditEntry[] {
    const data = this.deps.getData();
    return Array.isArray(data.cinematicVideoAuditLogs) ? data.cinematicVideoAuditLogs : [];
  }
}
