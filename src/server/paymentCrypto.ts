import crypto from 'crypto';

/**
 * Server-only cryptographic utilities for Central Payment Management.
 * - AES-256-GCM encryption for stored gateway secrets (never returned to frontend)
 * - Timing-safe HMAC-SHA256 verification for Razorpay Checkout signatures and Webhooks
 * - Credential masking for Super Admin display
 */

const ENCRYPTION_PREFIX = 'enc:v1:';

function deriveEncryptionKey(): Buffer {
  const secretSource =
    process.env.PAYMENT_SECRET_ENCRYPTION_KEY?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    'kitchkraft-local-dev-payment-key-configure-in-env';
  return crypto.createHash('sha256').update(secretSource, 'utf8').digest();
}

export function encryptPaymentSecret(plainText: string): string {
  const cleaned = String(plainText || '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith(ENCRYPTION_PREFIX)) return cleaned;

  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(cleaned, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTION_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPaymentSecret(cipherText: string): string {
  const cleaned = String(cipherText || '').trim();
  if (!cleaned) return '';
  if (!cleaned.startsWith(ENCRYPTION_PREFIX)) {
    return cleaned;
  }

  try {
    const payload = cleaned.slice(ENCRYPTION_PREFIX.length);
    const parts = payload.split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const key = deriveEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function maskCredentialKey(rawKey: string): string {
  const val = String(rawKey || '').trim();
  if (!val) return '';
  if (val.length <= 8) return '••••••••';
  const prefix = val.slice(0, Math.min(9, val.length - 4));
  const suffix = val.slice(-4);
  return `${prefix}••••${suffix}`;
}

export function computeRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): boolean {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret } = params;
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }
  const expected = computeRazorpayPaymentSignature(razorpayOrderId, razorpayPaymentId, keySecret);
  const actual = String(razorpaySignature).trim().toLowerCase();
  if (expected.length !== actual.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(actual, 'utf8'));
  } catch {
    return false;
  }
}

export function computeRazorpayWebhookSignature(rawBody: string | Buffer, webhookSecret: string): string {
  return crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string | Buffer;
  receivedSignature: string;
  webhookSecret: string;
}): boolean {
  const { rawBody, receivedSignature, webhookSecret } = params;
  if (!receivedSignature || !webhookSecret) return false;
  const expected = computeRazorpayWebhookSignature(rawBody, webhookSecret);
  const actual = String(receivedSignature).trim().toLowerCase();
  if (expected.length !== actual.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(actual, 'utf8'));
  } catch {
    return false;
  }
}
