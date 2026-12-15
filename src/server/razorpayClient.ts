/**
 * Server-side Razorpay REST API client (zero SDK dependency, native Node fetch).
 * Uses real Razorpay v1 endpoints with HTTP Basic Auth (`keyId:keySecret`).
 * Never logs or returns keySecret or webhookSecret.
 */

import { CentralPaymentMode } from '../types';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export interface RazorpayResolvedCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  mode: CentralPaymentMode;
  source: 'database_encrypted' | 'environment' | 'none';
}

function buildAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
}

async function razorpayRequest<T = any>(
  creds: { keyId: string; keySecret: string },
  method: 'GET' | 'POST',
  endpoint: string,
  body?: Record<string, any>
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  if (!creds.keyId || !creds.keySecret) {
    return {
      ok: false,
      status: 400,
      error: 'Razorpay Key ID and Key Secret are not configured.',
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${RAZORPAY_API_BASE}${endpoint}`, {
      method,
      headers: {
        Authorization: buildAuthHeader(creds.keyId, creds.keySecret),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text };
    }

    if (!res.ok) {
      const errDesc =
        parsed?.error?.description ||
        parsed?.error?.reason ||
        parsed?.message ||
        `Razorpay API returned HTTP ${res.status}`;
      return { ok: false, status: res.status, data: parsed, error: errDesc };
    }

    return { ok: true, status: res.status, data: parsed };
  } catch (err: any) {
    const msg =
      err?.name === 'AbortError'
        ? 'Razorpay API request timed out. Please verify outbound network connectivity.'
        : err?.message || 'Unable to reach Razorpay API.';
    return { ok: false, status: 502, error: msg };
  }
}

export async function testRazorpayCredentials(creds: {
  keyId: string;
  keySecret: string;
}): Promise<{ ok: boolean; status: number; message: string }> {
  const result = await razorpayRequest(creds, 'GET', '/orders?count=1');
  if (result.ok) {
    return {
      ok: true,
      status: result.status,
      message: 'Connected successfully to Razorpay API.',
    };
  }
  return {
    ok: false,
    status: result.status,
    message: result.error || 'Razorpay authentication failed.',
  };
}

export async function createRazorpayOrderApi(
  creds: { keyId: string; keySecret: string },
  payload: {
    amountPaise: number;
    currency?: 'INR';
    receipt: string;
    notes?: Record<string, string>;
  }
): Promise<{
  ok: boolean;
  order?: { id: string; amount: number; currency: string; receipt: string; status: string };
  error?: string;
}> {
  const res = await razorpayRequest(creds, 'POST', '/orders', {
    amount: Math.round(payload.amountPaise),
    currency: payload.currency || 'INR',
    receipt: payload.receipt.slice(0, 40),
    payment_capture: 1,
    notes: payload.notes || {},
  });
  if (!res.ok || !res.data?.id) {
    return { ok: false, error: res.error || 'Could not create Razorpay order.' };
  }
  return { ok: true, order: res.data };
}

export async function fetchRazorpayPaymentApi(
  creds: { keyId: string; keySecret: string },
  razorpayPaymentId: string
): Promise<{ ok: boolean; payment?: any; error?: string }> {
  const res = await razorpayRequest(
    creds,
    'GET',
    `/payments/${encodeURIComponent(razorpayPaymentId)}`
  );
  if (!res.ok || !res.data?.id) {
    return { ok: false, error: res.error || 'Could not verify Razorpay payment details.' };
  }
  return { ok: true, payment: res.data };
}

export async function createRazorpayDynamicQrApi(
  creds: { keyId: string; keySecret: string },
  payload: {
    amountPaise: number;
    name: string;
    description: string;
    closeByEpoch: number;
    notes?: Record<string, string>;
  }
): Promise<{
  ok: boolean;
  qr?: {
    id: string;
    image_url: string;
    status: string;
    close_by: number;
    payment_amount: number;
  };
  error?: string;
}> {
  const res = await razorpayRequest(creds, 'POST', '/payments/qr_codes', {
    type: 'upi_qr',
    name: payload.name.slice(0, 80),
    usage: 'single_use',
    fixed_amount: true,
    payment_amount: Math.round(payload.amountPaise),
    description: payload.description.slice(0, 250),
    close_by: payload.closeByEpoch,
    notes: payload.notes || {},
  });
  if (!res.ok || !res.data?.id) {
    return {
      ok: false,
      error:
        res.error ||
        'Razorpay Dynamic UPI QR is not enabled on this merchant account. Use Razorpay Checkout or Company Bank QR instead.',
    };
  }
  return { ok: true, qr: res.data };
}

export async function fetchRazorpayQrCodeApi(
  creds: { keyId: string; keySecret: string },
  qrCodeId: string
): Promise<{ ok: boolean; qr?: any; payments?: any[]; error?: string }> {
  const [qrRes, payRes] = await Promise.all([
    razorpayRequest(creds, 'GET', `/payments/qr_codes/${encodeURIComponent(qrCodeId)}`),
    razorpayRequest(creds, 'GET', `/payments/qr_codes/${encodeURIComponent(qrCodeId)}/payments`),
  ]);
  if (!qrRes.ok) {
    return { ok: false, error: qrRes.error || 'Unable to check Razorpay QR status.' };
  }
  return {
    ok: true,
    qr: qrRes.data,
    payments: Array.isArray(payRes.data?.items) ? payRes.data.items : [],
  };
}

export async function createRazorpayPaymentLinkApi(
  creds: { keyId: string; keySecret: string },
  payload: {
    amountPaise: number;
    description: string;
    referenceId: string;
    customerName: string;
    customerEmail?: string;
    customerContact?: string;
    expireByEpoch?: number;
    notes?: Record<string, string>;
  }
): Promise<{
  ok: boolean;
  link?: { id: string; short_url: string; status: string; amount: number };
  error?: string;
}> {
  const res = await razorpayRequest(creds, 'POST', '/payment_links', {
    amount: Math.round(payload.amountPaise),
    currency: 'INR',
    accept_partial: false,
    reference_id: payload.referenceId.slice(0, 40),
    description: payload.description.slice(0, 250),
    customer: {
      name: payload.customerName,
      email: payload.customerEmail || undefined,
      contact: payload.customerContact || undefined,
    },
    notify: { sms: false, email: false },
    reminder_enable: false,
    ...(payload.expireByEpoch ? { expire_by: payload.expireByEpoch } : {}),
    notes: payload.notes || {},
  });
  if (!res.ok || !res.data?.id) {
    return { ok: false, error: res.error || 'Could not generate Razorpay Payment Link.' };
  }
  return { ok: true, link: res.data };
}

export async function createRazorpayRefundApi(
  creds: { keyId: string; keySecret: string },
  payload: {
    razorpayPaymentId: string;
    amountPaise: number;
    notes?: Record<string, string>;
    receipt?: string;
  }
): Promise<{ ok: boolean; refund?: { id: string; status: string; amount: number }; error?: string }> {
  const res = await razorpayRequest(
    creds,
    'POST',
    `/payments/${encodeURIComponent(payload.razorpayPaymentId)}/refund`,
    {
      amount: Math.round(payload.amountPaise),
      speed: 'normal',
      notes: payload.notes || {},
      ...(payload.receipt ? { receipt: payload.receipt.slice(0, 40) } : {}),
    }
  );
  if (!res.ok || !res.data?.id) {
    return { ok: false, error: res.error || 'Razorpay refund API call failed.' };
  }
  return { ok: true, refund: res.data };
}
