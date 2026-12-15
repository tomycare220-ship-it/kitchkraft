import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIGNATURE_MAX_BYTES,
  SIGNATURE_REQUIRED_HEIGHT,
  SIGNATURE_REQUIRED_WIDTH,
  estimateDataUrlByteSize,
  formatBytesKb,
  normalizeSignatureMimeType,
  parseImageDimensionsFromBytes,
  validateSignatureDataUrlStrict,
  validateSignatureMetadata,
} from './signatureValidation';

function makeMinimalPngBytes(width: number, height: number, extraPaddingBytes = 0): Uint8Array {
  const bytes = new Uint8Array(33 + extraPaddingBytes);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length = 13
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  // 'IHDR'
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  // Width (uint32 BE)
  bytes[16] = (width >>> 24) & 0xff;
  bytes[17] = (width >>> 16) & 0xff;
  bytes[18] = (width >>> 8) & 0xff;
  bytes[19] = width & 0xff;
  // Height (uint32 BE)
  bytes[20] = (height >>> 24) & 0xff;
  bytes[21] = (height >>> 16) & 0xff;
  bytes[22] = (height >>> 8) & 0xff;
  bytes[23] = height & 0xff;
  // Bit depth 8, color type 6 (RGBA)
  bytes[24] = 8;
  bytes[25] = 6;
  return bytes;
}

function makeMinimalJpegBytes(width: number, height: number): Uint8Array {
  // SOI (FF D8) + APP0 segment (len 16) + SOF0 (FF C0, len 11) + EOI (FF D9)
  const bytes = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b,
    0x08,
    (height >>> 8) & 0xff, height & 0xff,
    (width >>> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
  return bytes;
}

function toDataUrl(mime: string, bytes: Uint8Array): string {
  return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
}

test('normalizeSignatureMimeType accepts PNG/JPG/JPEG and rejects unsupported formats', () => {
  assert.equal(normalizeSignatureMimeType('image/png'), 'image/png');
  assert.equal(normalizeSignatureMimeType('IMAGE/JPEG'), 'image/jpeg');
  assert.equal(normalizeSignatureMimeType('image/jpg'), 'image/jpeg');
  assert.equal(normalizeSignatureMimeType('image/svg+xml'), null);
  assert.equal(normalizeSignatureMimeType('image/webp'), null);
  assert.equal(normalizeSignatureMimeType('application/pdf'), null);
});

test('parseImageDimensionsFromBytes extracts exact width/height from PNG and JPEG headers', () => {
  const png600 = makeMinimalPngBytes(600, 600);
  assert.deepEqual(parseImageDimensionsFromBytes(png600), {
    mimeType: 'image/png',
    width: 600,
    height: 600,
  });

  const jpgRect = makeMinimalJpegBytes(800, 400);
  assert.deepEqual(parseImageDimensionsFromBytes(jpgRect), {
    mimeType: 'image/jpeg',
    width: 800,
    height: 400,
  });

  assert.equal(parseImageDimensionsFromBytes(new Uint8Array([1, 2, 3, 4])), null);
});

test('validateSignatureMetadata enforces 600x600 dimensions, <= 600KB size, and PNG/JPG format', () => {
  const valid = validateSignatureMetadata({
    mimeType: 'image/png',
    width: SIGNATURE_REQUIRED_WIDTH,
    height: SIGNATURE_REQUIRED_HEIGHT,
    byteSize: 120 * 1024,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);

  const invalidAll = validateSignatureMetadata({
    mimeType: 'image/gif',
    width: 300,
    height: 200,
    byteSize: SIGNATURE_MAX_BYTES + 1024,
  });
  assert.equal(invalidAll.valid, false);
  assert.equal(invalidAll.unsupportedFormat, true);
  assert.equal(invalidAll.needsResize, true);
  assert.equal(invalidAll.needsCompress, true);
  assert.equal(invalidAll.errors.length, 3);
});

test('validateSignatureDataUrlStrict accepts valid 600x600 PNG & JPEG under 600 KB', () => {
  const pngUrl = toDataUrl('image/png', makeMinimalPngBytes(600, 600));
  const resPng = validateSignatureDataUrlStrict(pngUrl);
  assert.equal(resPng.valid, true);
  assert.equal(resPng.width, 600);
  assert.equal(resPng.height, 600);
  assert.equal(resPng.mimeType, 'image/png');

  const jpgUrl = toDataUrl('image/jpeg', makeMinimalJpegBytes(600, 600));
  const resJpg = validateSignatureDataUrlStrict(jpgUrl);
  assert.equal(resJpg.valid, true);
  assert.equal(resJpg.mimeType, 'image/jpeg');
});

test('validateSignatureDataUrlStrict rejects wrong dimensions, oversize payloads, and SVG/XSS payloads', () => {
  const wrongDimUrl = toDataUrl('image/png', makeMinimalPngBytes(512, 512));
  const wrongDim = validateSignatureDataUrlStrict(wrongDimUrl);
  assert.equal(wrongDim.valid, false);
  assert.match(wrongDim.error || '', /600 × 600/);

  const oversizeUrl = toDataUrl('image/png', makeMinimalPngBytes(600, 600, SIGNATURE_MAX_BYTES + 2048));
  const oversize = validateSignatureDataUrlStrict(oversizeUrl);
  assert.equal(oversize.valid, false);
  assert.match(oversize.error || '', /600 KB/);

  const svgXss = 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
  const rejectedSvg = validateSignatureDataUrlStrict(svgXss);
  assert.equal(rejectedSvg.valid, false);
  assert.match(rejectedSvg.error || '', /Only PNG, JPG, and JPEG/);

  const forgedHeader = 'data:image/png;base64,' + Buffer.from('not-actually-a-png-file-payload-1234567890').toString('base64');
  const rejectedForged = validateSignatureDataUrlStrict(forgedHeader);
  assert.equal(rejectedForged.valid, false);
});

test('formatBytesKb and estimateDataUrlByteSize calculate accurately', () => {
  assert.equal(formatBytesKb(1024), '1.0 KB');
  assert.equal(formatBytesKb(600 * 1024), '600 KB');
  const bytes = new Uint8Array(100);
  const url = toDataUrl('image/png', bytes);
  assert.equal(estimateDataUrlByteSize(url), 100);
});
