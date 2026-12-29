import test from 'node:test';
import assert from 'node:assert/strict';
import { CentralPaymentDbBridge, CentralPaymentService } from './centralPaymentService';
import { encryptPaymentSecret } from './paymentCrypto';
import { DEFAULT_PAYMENT_METHODS, buildDefaultCentralPaymentSettings, buildDefaultRazorpayStoredConfig } from '../utils/centralPayment';
import type { Order } from '../types';

const LIVE_KEY_ID = 'rzp_live_guardtestkey1234';
const LIVE_KEY_SECRET = 'live_key_secret_1234567890';
const TEST_KEY_ID = 'rzp_test_guardtestkey1234';
const TEST_KEY_SECRET = 'test_key_secret_1234567890';

function buildOrder(): Order {
  return {
    id: 'order-1',
    orderNumber: 'KK-ORD-0001',
    customer: {
      fullName: 'Test Buyer',
      email: 'test@example.com',
      phone: '9876543210',
      street: '1 Test Industrial Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400001',
    },
    items: [],
    subtotal: 1000,
    netPayable: 1000,
    paymentStatus: 'Unpaid',
    orderStatus: 'Pending Payment',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as unknown as Order;
}

function buildHarness(opts: { mode: string; keyId: string; keySecret: string; liveVerified?: boolean }) {
  const order = buildOrder();
  const settings = buildDefaultCentralPaymentSettings({} as any);
  const razorpay = buildDefaultRazorpayStoredConfig();
  razorpay.mode = opts.mode as any;
  razorpay.enabled = true;
  razorpay.keyIdEncrypted = encryptPaymentSecret(opts.keyId);
  razorpay.keySecretEncrypted = encryptPaymentSecret(opts.keySecret);
  razorpay.webhookSecretEncrypted = encryptPaymentSecret('whsec_guard');
  razorpay.liveVerified = Boolean(opts.liveVerified);
  razorpay.lastConnectionStatus = 'connected';
  const methods = DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m, enabled: m.key === 'razorpay_checkout' }));
  const data: any = {
    settings: settings as any,
    orders: [order],
    invoices: [],
    quotations: [],
    bankAccounts: [],
    centralPaymentSettings: { ...settings, razorpay, methods },
    centralPaymentTransactions: [],
    centralPaymentRefunds: [],
    razorpayWebhookLogs: [],
    centralPaymentSeq: 0,
    centralRefundSeq: 0,
  };
  let persists = 0;
  const bridge: CentralPaymentDbBridge = {
    getData: () => data,
    persist: async () => {
      persists += 1;
    },
    addAuditLog: async () => ({}),
    recordAccountingReceipt: async () => ({}),
  };
  const service = new CentralPaymentService(bridge);
  return { service, data, order, getPersists: () => persists };
}

test('Live guard: live mode without PAYMENT_LIVE_MODE_ENABLED blocks payment creation', async () => {
  const prev = process.env.PAYMENT_LIVE_MODE_ENABLED;
  delete process.env.PAYMENT_LIVE_MODE_ENABLED;
  try {
    const h = buildHarness({ mode: 'live', keyId: LIVE_KEY_ID, keySecret: LIVE_KEY_SECRET, liveVerified: true });
    await assert.rejects(
      () =>
        h.service.createRazorpayOrderForEntity({
          entityType: 'order',
          entityId: 'order-1',
        }),
      /LIVE Razorpay payments are blocked/i
    );
  } finally {
    if (prev === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prev;
  }
});

test('Live guard: live mode blocks when credentials are not verified even with env opt-in', async () => {
  const prev = process.env.PAYMENT_LIVE_MODE_ENABLED;
  process.env.PAYMENT_LIVE_MODE_ENABLED = 'true';
  try {
    const h = buildHarness({ mode: 'live', keyId: LIVE_KEY_ID, keySecret: LIVE_KEY_SECRET, liveVerified: false });
    await assert.rejects(
      () =>
        h.service.createRazorpayOrderForEntity({
          entityType: 'order',
          entityId: 'order-1',
        }),
      /LIVE Razorpay payments are blocked/i
    );
  } finally {
    if (prev === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prev;
  }
});

test('Live guard: startup reconcile demotes DB live mode to test without PAYMENT_LIVE_MODE_ENABLED', () => {
  const prev = process.env.PAYMENT_LIVE_MODE_ENABLED;
  delete process.env.PAYMENT_LIVE_MODE_ENABLED;
  try {
    const h = buildHarness({ mode: 'live', keyId: LIVE_KEY_ID, keySecret: LIVE_KEY_SECRET, liveVerified: true });
    const changed = h.service.reconcileRazorpayModeOnStartup();
    assert.equal(changed, true);
    assert.equal(h.data.centralPaymentSettings.razorpay.mode, 'test');
    // Credentials are preserved (not deleted) by the demotion.
    assert.ok(h.data.centralPaymentSettings.razorpay.keyIdEncrypted.length > 0);
    assert.ok(h.data.centralPaymentSettings.razorpay.keySecretEncrypted.length > 0);
  } finally {
    if (prev === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prev;
  }
});

test('Live guard: test-mode payments are unaffected by the live guard', async () => {
  const prev = process.env.PAYMENT_LIVE_MODE_ENABLED;
  delete process.env.PAYMENT_LIVE_MODE_ENABLED;
  try {
    const h = buildHarness({ mode: 'test', keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET });
    // Test mode must NOT throw the live-guard error. It may still fail later on network,
    // but the guard error message must not appear.
    let guardError = false;
    try {
      await h.service.createRazorpayOrderForEntity({ entityType: 'order', entityId: 'order-1' });
    } catch (err: any) {
      if (/LIVE Razorpay payments are blocked/i.test(String(err?.message || ''))) guardError = true;
    }
    assert.equal(guardError, false);
  } finally {
    if (prev === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prev;
  }
});

test('Live guard: env LIVE credentials + PAYMENT_LIVE_MODE_ENABLED=true promote DB mode to live', () => {
  const prevOptIn = process.env.PAYMENT_LIVE_MODE_ENABLED;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.PAYMENT_LIVE_MODE_ENABLED = 'true';
  process.env.RAZORPAY_KEY_ID = LIVE_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = LIVE_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_env_live';
  try {
    // DB starts in test mode with (older) DB-encrypted test creds.
    const h = buildHarness({ mode: 'test', keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET });
    const changed = h.service.reconcileRazorpayModeOnStartup();
    assert.equal(changed, true);
    assert.equal(h.data.centralPaymentSettings.razorpay.mode, 'live');
    assert.equal(h.data.centralPaymentSettings.razorpay.liveVerified, true);
  } finally {
    if (prevOptIn === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prevOptIn;
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
  }
});

test('Live guard: env credentials are preferred over DB-encrypted credentials when env pair is complete', () => {
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_KEY_ID = LIVE_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = LIVE_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_env_live';
  try {
    const h = buildHarness({ mode: 'test', keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET });
    // getAdminBundle exposes the masked key + source only (never the secret).
    const bundle = h.service.getAdminBundle(true);
    assert.equal(bundle.razorpay?.keySource, 'environment');
    assert.equal(bundle.razorpay?.maskedKeyId.startsWith('rzp_live_'), true);
    assert.equal(bundle.razorpay?.hasKeySecret, true);
  } finally {
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
  }
});

test('Live guard: env LIVE credential pair alone (Render env vars) promotes to live without extra opt-in', () => {
  const prevOptIn = process.env.PAYMENT_LIVE_MODE_ENABLED;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.PAYMENT_LIVE_MODE_ENABLED;
  process.env.RAZORPAY_KEY_ID = LIVE_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = LIVE_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_env_live';
  try {
    const h = buildHarness({ mode: 'test', keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET });
    const bundleBefore = h.service.getAdminBundle(true);
    assert.equal(bundleBefore.razorpay?.keySource, 'environment');
    const changed = h.service.reconcileRazorpayModeOnStartup();
    assert.equal(changed, true);
    assert.equal(h.data.centralPaymentSettings.razorpay.mode, 'live');
    assert.equal(h.data.centralPaymentSettings.razorpay.liveVerified, true);
  } finally {
    if (prevOptIn === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prevOptIn;
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
  }
});

test('Live guard: LIVE env creds enable customer-facing Razorpay methods when all are disabled (fresh seed)', () => {
  const prevOptIn = process.env.PAYMENT_LIVE_MODE_ENABLED;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.PAYMENT_LIVE_MODE_ENABLED;
  process.env.RAZORPAY_KEY_ID = LIVE_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = LIVE_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_env_live';
  try {
    const h = buildHarness({ mode: 'test', keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET });
    // Simulate a freshly seeded DB where all Razorpay methods default to disabled.
    h.data.centralPaymentSettings.methods = h.data.centralPaymentSettings.methods.map((m: any) => ({
      ...m,
      enabled: m.requiresRazorpay ? false : m.enabled,
    }));
    const changed = h.service.reconcileRazorpayModeOnStartup();
    assert.equal(changed, true);
    const rzpMethods = h.data.centralPaymentSettings.methods.filter((m: any) => m.requiresRazorpay);
    assert.ok(
      rzpMethods.find((m: any) => m.key === 'razorpay_checkout')?.enabled === true,
      'razorpay_checkout should be enabled when gateway goes LIVE'
    );
    assert.ok(
      rzpMethods.find((m: any) => m.key === 'razorpay_payment_link')?.enabled === true,
      'razorpay_payment_link should be enabled when gateway goes LIVE'
    );
  } finally {
    if (prevOptIn === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prevOptIn;
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
  }
});
test('Live guard: DB-verified live credentials + PAYMENT_LIVE_MODE_ENABLED=true promote DB mode to live', () => {
  const prevOptIn = process.env.PAYMENT_LIVE_MODE_ENABLED;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.PAYMENT_LIVE_MODE_ENABLED = 'true';
  try {
    // DB holds verified live creds; mode somehow in test (e.g. restored DB).
    const h = buildHarness({ mode: 'test', keyId: LIVE_KEY_ID, keySecret: LIVE_KEY_SECRET, liveVerified: true });
    const changed = h.service.reconcileRazorpayModeOnStartup();
    assert.equal(changed, true);
    assert.equal(h.data.centralPaymentSettings.razorpay.mode, 'live');
  } finally {
    if (prevOptIn === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prevOptIn;
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
  }
});

test('Webhook signature verification still works when env key pair is set but RAZORPAY_WEBHOOK_SECRET is empty (DB fallback)', async () => {
  const crypto = await import('node:crypto');
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevOptIn = process.env.PAYMENT_LIVE_MODE_ENABLED;
  process.env.RAZORPAY_KEY_ID = LIVE_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = LIVE_KEY_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.PAYMENT_LIVE_MODE_ENABLED = 'true';
  try {
    const h = buildHarness({ mode: 'live', keyId: LIVE_KEY_ID, keySecret: LIVE_KEY_SECRET, liveVerified: true });
    // DB stored webhook secret = 'whsec_guard' (see buildHarness).
    const rawBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_x', amount: 100 } } } });
    const sig = crypto.createHmac('sha256', 'whsec_guard').update(rawBody).digest('hex');
    const res = await h.service.processRazorpayWebhook({
      rawBody,
      parsedBody: JSON.parse(rawBody),
      signatureHeader: sig,
    });
    assert.notEqual(res.status, 400, 'signature must be accepted using the DB-stored webhook secret');
  } finally {
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
    if (prevOptIn === undefined) delete process.env.PAYMENT_LIVE_MODE_ENABLED;
    else process.env.PAYMENT_LIVE_MODE_ENABLED = prevOptIn;
  }
});test('Admin DTO flags webhookSecretLooksLikeUrl when the webhook "secret" is actually a URL', () => {
  const prevW = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevK = process.env.RAZORPAY_KEY_ID;
  const prevS = process.env.RAZORPAY_KEY_SECRET;
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'https://kitchkraft.in/api/payments/razorpay/webhook';
  try {
    const h = buildHarness({ mode: 'live', keyId: LIVE_KEY_ID, keySecret: LIVE_KEY_SECRET, liveVerified: true });
    const bundle = h.service.getAdminBundle(true);
    assert.equal(bundle.razorpay?.webhookSecretLooksLikeUrl, true);
  } finally {
    if (prevW === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevW;
    if (prevK === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevK;
    if (prevS === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevS;
  }
});