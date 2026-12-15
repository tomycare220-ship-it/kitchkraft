export const SIGNATURE_REQUIRED_WIDTH = 600;
export const SIGNATURE_REQUIRED_HEIGHT = 600;
export const SIGNATURE_MAX_BYTES = 600 * 1024; // 600 KB (614,400 bytes)
export const SIGNATURE_ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg'] as const;

export type SignatureMimeType = (typeof SIGNATURE_ALLOWED_MIME_TYPES)[number];

export interface SignatureImageMetadata {
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
}

export interface SignatureValidationResult {
  valid: boolean;
  errors: string[];
  needsResize: boolean;
  needsCompress: boolean;
  unsupportedFormat: boolean;
}

export interface StrictSignatureDataUrlResult {
  valid: boolean;
  error?: string;
  mimeType?: SignatureMimeType;
  width?: number;
  height?: number;
  byteSize?: number;
}

export interface ProcessSignatureOptions {
  mode: 'contain' | 'cover';
  zoom?: number;
  offsetX?: number; // -100 to 100
  offsetY?: number; // -100 to 100
  preserveTransparency?: boolean;
  preferredFormat?: SignatureMimeType;
}

export interface ProcessedSignatureResult {
  dataUrl: string;
  mimeType: SignatureMimeType;
  width: number;
  height: number;
  byteSize: number;
  compressed: boolean;
  transparencyPreserved: boolean;
  note?: string;
}

export function normalizeSignatureMimeType(mime?: string): SignatureMimeType | null {
  const lower = (mime || '').trim().toLowerCase();
  if (lower === 'image/png') return 'image/png';
  if (lower === 'image/jpeg' || lower === 'image/jpg') return 'image/jpeg';
  return null;
}

export function formatBytesKb(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  const kb = safe / 1024;
  return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
}

export function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!base64) return 0;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function decodeBase64ToBytes(base64: string): Uint8Array | null {
  try {
    const clean = base64.replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      const buf = Buffer.from(clean, 'base64');
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    if (typeof atob === 'function') {
      const binary = atob(clean);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }
    return null;
  } catch {
    return null;
  }
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) >>> 0) +
    ((bytes[offset + 2] << 8) >>> 0) +
    (bytes[offset + 3] >>> 0)
  );
}

/**
 * Extracts exact pixel dimensions directly from binary PNG (IHDR) or JPEG (SOF) bytes.
 * Works identically in Node.js (server-side validation) and browser runtimes.
 */
export function parseImageDimensionsFromBytes(
  bytes: Uint8Array
): { mimeType: SignatureMimeType; width: number; height: number } | null {
  if (!bytes || bytes.length < 24) return null;

  // PNG magic header: 89 50 4E 47 0D 0A 1A 0A + IHDR chunk at bytes 12..15
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a &&
    bytes[12] === 0x49 && // 'I'
    bytes[13] === 0x48 && // 'H'
    bytes[14] === 0x44 && // 'D'
    bytes[15] === 0x52 // 'R'
  ) {
    const width = readUint32BE(bytes, 16);
    const height = readUint32BE(bytes, 20);
    if (width > 0 && height > 0) {
      return { mimeType: 'image/png', width, height };
    }
    return null;
  }

  // JPEG SOI marker: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      // Skip fill 0xFF bytes
      while (offset < bytes.length && bytes[offset] === 0xff) {
        offset++;
      }
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      // Standalone markers without length
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > bytes.length) break;
      const segmentLength = readUint16BE(bytes, offset);
      if (segmentLength < 2 || offset + segmentLength > bytes.length) break;

      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 contain image height & width
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < bytes.length) {
        const height = readUint16BE(bytes, offset + 3);
        const width = readUint16BE(bytes, offset + 5);
        if (width > 0 && height > 0) {
          return { mimeType: 'image/jpeg', width, height };
        }
        return null;
      }
      offset += segmentLength;
    }
  }

  return null;
}

export function validateSignatureMetadata(meta: SignatureImageMetadata): SignatureValidationResult {
  const errors: string[] = [];
  const normalizedMime = normalizeSignatureMimeType(meta.mimeType);
  const unsupportedFormat = !normalizedMime;
  if (unsupportedFormat) {
    errors.push('Unsupported file format. Only PNG, JPG, and JPEG signature images are allowed.');
  }

  const needsResize =
    meta.width !== SIGNATURE_REQUIRED_WIDTH || meta.height !== SIGNATURE_REQUIRED_HEIGHT;
  if (needsResize) {
    errors.push(
      `Image dimensions are ${meta.width} × ${meta.height} px. Required dimensions are ${SIGNATURE_REQUIRED_WIDTH} × ${SIGNATURE_REQUIRED_HEIGHT} px.`
    );
  }

  const needsCompress = meta.byteSize > SIGNATURE_MAX_BYTES;
  if (needsCompress) {
    errors.push(
      `File size (${formatBytesKb(meta.byteSize)}) exceeds the maximum allowed limit of 600 KB.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    needsResize,
    needsCompress,
    unsupportedFormat,
  };
}

/**
 * Strict validator for base64 data URLs (enforced both on frontend and backend).
 * Rejects SVG/script/invalid MIME, verifies actual binary PNG/JPEG headers,
 * enforces exact 600 × 600 px dimensions and <= 600 KB file size.
 */
export function validateSignatureDataUrlStrict(dataUrl: string): StrictSignatureDataUrlResult {
  const raw = (dataUrl || '').trim();
  if (!raw) {
    return { valid: false, error: 'Signature image is required.' };
  }

  const match = raw.match(/^data:(image\/(?:png|jpeg|jpg));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return {
      valid: false,
      error: 'Invalid signature image format. Only PNG, JPG, and JPEG images are allowed.',
    };
  }

  const declaredMime = normalizeSignatureMimeType(match[1]);
  if (!declaredMime) {
    return {
      valid: false,
      error: 'Unsupported signature format. Only PNG, JPG, and JPEG are supported.',
    };
  }

  const byteSize = estimateDataUrlByteSize(raw);
  if (byteSize <= 0) {
    return { valid: false, error: 'Signature image file is empty or corrupted.' };
  }
  if (byteSize > SIGNATURE_MAX_BYTES) {
    return {
      valid: false,
      error: `Signature image (${formatBytesKb(byteSize)}) exceeds the maximum allowed size of 600 KB. Please compress or resize before saving.`,
      mimeType: declaredMime,
      byteSize,
    };
  }

  const bytes = decodeBase64ToBytes(match[2]);
  if (!bytes) {
    return { valid: false, error: 'Unable to decode signature image data.' };
  }

  const parsed = parseImageDimensionsFromBytes(bytes);
  if (!parsed) {
    return {
      valid: false,
      error: 'Uploaded file is not a valid PNG or JPEG image.',
    };
  }

  if (parsed.width !== SIGNATURE_REQUIRED_WIDTH || parsed.height !== SIGNATURE_REQUIRED_HEIGHT) {
    return {
      valid: false,
      error: `Signature dimensions are ${parsed.width} × ${parsed.height} px. Required dimensions are exactly ${SIGNATURE_REQUIRED_WIDTH} × ${SIGNATURE_REQUIRED_HEIGHT} px.`,
      mimeType: parsed.mimeType,
      width: parsed.width,
      height: parsed.height,
      byteSize,
    };
  }

  return {
    valid: true,
    mimeType: parsed.mimeType,
    width: parsed.width,
    height: parsed.height,
    byteSize,
  };
}

/**
 * Browser-only helper: reads an uploaded File into an HTMLImageElement and inspects its metadata.
 */
export function inspectSignatureFileInBrowser(
  file: File
): Promise<{ dataUrl: string; img: HTMLImageElement; meta: SignatureImageMetadata }> {
  return new Promise((resolve, reject) => {
    const normalizedMime = normalizeSignatureMimeType(file.type);
    if (!normalizedMime) {
      reject(new Error('Unsupported file type. Please upload a PNG, JPG, or JPEG signature image.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected signature file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Selected file could not be read as an image.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve({
          dataUrl,
          img,
          meta: {
            mimeType: normalizedMime,
            byteSize: file.size,
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
          },
        });
      };
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Browser-only helper: crops/resizes an image to exact 600 × 600 px and compresses it
 * to <= 600 KB while preserving PNG alpha transparency whenever possible.
 */
export function processSignatureImageTo600x600(
  img: HTMLImageElement,
  options: ProcessSignatureOptions
): ProcessedSignatureResult {
  const canvas = document.createElement('canvas');
  canvas.width = SIGNATURE_REQUIRED_WIDTH;
  canvas.height = SIGNATURE_REQUIRED_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  const keepPng =
    options.preserveTransparency !== false &&
    (options.preferredFormat === 'image/png' || options.preferredFormat === undefined);

  const renderToCanvas = (targetCtx: CanvasRenderingContext2D, fillWhite: boolean) => {
    targetCtx.clearRect(0, 0, SIGNATURE_REQUIRED_WIDTH, SIGNATURE_REQUIRED_HEIGHT);
    if (fillWhite) {
      targetCtx.fillStyle = '#FFFFFF';
      targetCtx.fillRect(0, 0, SIGNATURE_REQUIRED_WIDTH, SIGNATURE_REQUIRED_HEIGHT);
    }
    const iw = img.naturalWidth || img.width || SIGNATURE_REQUIRED_WIDTH;
    const ih = img.naturalHeight || img.height || SIGNATURE_REQUIRED_HEIGHT;
    const baseScale =
      options.mode === 'cover'
        ? Math.max(SIGNATURE_REQUIRED_WIDTH / iw, SIGNATURE_REQUIRED_HEIGHT / ih)
        : Math.min(SIGNATURE_REQUIRED_WIDTH / iw, SIGNATURE_REQUIRED_HEIGHT / ih);
    const zoom = Math.min(3, Math.max(0.4, options.zoom ?? 1));
    const drawW = iw * baseScale * zoom;
    const drawH = ih * baseScale * zoom;
    const shiftX = ((options.offsetX ?? 0) / 100) * (SIGNATURE_REQUIRED_WIDTH * 0.4);
    const shiftY = ((options.offsetY ?? 0) / 100) * (SIGNATURE_REQUIRED_HEIGHT * 0.4);
    const dx = (SIGNATURE_REQUIRED_WIDTH - drawW) / 2 + shiftX;
    const dy = (SIGNATURE_REQUIRED_HEIGHT - drawH) / 2 + shiftY;
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(img, dx, dy, drawW, drawH);
  };

  if (keepPng) {
    renderToCanvas(ctx, false);
    let dataUrl = canvas.toDataURL('image/png');
    let byteSize = estimateDataUrlByteSize(dataUrl);
    if (byteSize <= SIGNATURE_MAX_BYTES) {
      return {
        dataUrl,
        mimeType: 'image/png',
        width: SIGNATURE_REQUIRED_WIDTH,
        height: SIGNATURE_REQUIRED_HEIGHT,
        byteSize,
        compressed: false,
        transparencyPreserved: true,
      };
    }

    // Attempt alpha-preserving color quantization to keep transparent PNG <= 600 KB
    const imgData = ctx.getImageData(0, 0, SIGNATURE_REQUIRED_WIDTH, SIGNATURE_REQUIRED_HEIGHT);
    const data = imgData.data;
    for (const step of [16, 32, 48]) {
      const quantized = new Uint8ClampedArray(data);
      for (let i = 0; i < quantized.length; i += 4) {
        if (quantized[i + 3] < 16) {
          quantized[i] = 0;
          quantized[i + 1] = 0;
          quantized[i + 2] = 0;
          quantized[i + 3] = 0;
        } else {
          quantized[i] = Math.min(255, Math.round(quantized[i] / step) * step);
          quantized[i + 1] = Math.min(255, Math.round(quantized[i + 1] / step) * step);
          quantized[i + 2] = Math.min(255, Math.round(quantized[i + 2] / step) * step);
          quantized[i + 3] = Math.min(255, Math.round(quantized[i + 3] / 16) * 16);
        }
      }
      ctx.putImageData(new ImageData(quantized, SIGNATURE_REQUIRED_WIDTH, SIGNATURE_REQUIRED_HEIGHT), 0, 0);
      dataUrl = canvas.toDataURL('image/png');
      byteSize = estimateDataUrlByteSize(dataUrl);
      if (byteSize <= SIGNATURE_MAX_BYTES) {
        return {
          dataUrl,
          mimeType: 'image/png',
          width: SIGNATURE_REQUIRED_WIDTH,
          height: SIGNATURE_REQUIRED_HEIGHT,
          byteSize,
          compressed: true,
          transparencyPreserved: true,
          note: `Optimized transparent PNG to ${formatBytesKb(byteSize)} at 600 × 600 px.`,
        };
      }
    }
  }

  // Fallback / JPEG compression path (white background, guaranteed <= 600 KB)
  renderToCanvas(ctx, true);
  let quality = 0.92;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let byteSize = estimateDataUrlByteSize(dataUrl);
  while (byteSize > SIGNATURE_MAX_BYTES && quality > 0.35) {
    quality = Math.max(0.35, Number((quality - 0.08).toFixed(2)));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    byteSize = estimateDataUrlByteSize(dataUrl);
  }

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    width: SIGNATURE_REQUIRED_WIDTH,
    height: SIGNATURE_REQUIRED_HEIGHT,
    byteSize,
    compressed: true,
    transparencyPreserved: false,
    note: keepPng
      ? `Image was compressed to JPEG (${formatBytesKb(byteSize)}) to stay under the 600 KB limit.`
      : `Resized and compressed to JPEG (${formatBytesKb(byteSize)}) at 600 × 600 px.`,
  };
}
