import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidOrderStatus,
  getNextRecommendedOrderStatus,
  getFulfillmentStepIndex,
  upsertOrderInList,
} from './orderStatus.ts';
import { buildOrderStatusEmailPayload, sendOrderStatusEmail } from '../server/emailService.ts';
import { initialOrders, initialSettings } from '../data/initialData.ts';
import type { Order } from '../types/index.ts';

test('isValidOrderStatus validates Confirmed, Dispatched, Delivered and rejects unknown strings', () => {
  assert.equal(isValidOrderStatus('Confirmed'), true);
  assert.equal(isValidOrderStatus('Processing'), true);
  assert.equal(isValidOrderStatus('Dispatched'), true);
  assert.equal(isValidOrderStatus('Delivered'), true);
  assert.equal(isValidOrderStatus('Cancelled'), true);
  assert.equal(isValidOrderStatus('Refunded'), true);
  assert.equal(isValidOrderStatus('Shipped'), false);
  assert.equal(isValidOrderStatus(''), false);
  assert.equal(isValidOrderStatus(null), false);
});

test('getNextRecommendedOrderStatus follows Confirmed -> Processing -> Dispatched -> Delivered progression', () => {
  assert.equal(getNextRecommendedOrderStatus('Pending Payment'), 'Confirmed');
  assert.equal(getNextRecommendedOrderStatus('Payment Submitted'), 'Confirmed');
  assert.equal(getNextRecommendedOrderStatus('Payment Approved'), 'Confirmed');
  assert.equal(getNextRecommendedOrderStatus('Confirmed'), 'Processing');
  assert.equal(getNextRecommendedOrderStatus('Processing'), 'Dispatched');
  assert.equal(getNextRecommendedOrderStatus('Dispatched'), 'Delivered');
  assert.equal(getNextRecommendedOrderStatus('Delivered'), null);
  assert.equal(getNextRecommendedOrderStatus('Cancelled'), null);

  assert.equal(getFulfillmentStepIndex('Confirmed'), 0);
  assert.equal(getFulfillmentStepIndex('Processing'), 1);
  assert.equal(getFulfillmentStepIndex('Dispatched'), 2);
  assert.equal(getFulfillmentStepIndex('Delivered'), 3);
});

test('upsertOrderInList updates existing orders in place and prepends new orders idempotently', () => {
  const baseOrder = initialOrders[0];
  const updated: Order = {
    ...baseOrder,
    orderStatus: 'Confirmed',
    confirmedAt: '2026-11-30T10:00:00Z',
  };

  const mergedExisting = upsertOrderInList(initialOrders, updated);
  assert.equal(mergedExisting.length, initialOrders.length);
  assert.equal(mergedExisting[0].orderStatus, 'Confirmed');

  const brandNew: Order = {
    ...baseOrder,
    id: 'ord-brand-new',
    orderNumber: 'KK-ORD-2026-999',
  };
  const withNew = upsertOrderInList(mergedExisting, brandNew);
  assert.equal(withNew.length, initialOrders.length + 1);
  assert.equal(withNew[0].id, 'ord-brand-new');

  // Re-applying same create event must NOT duplicate
  const afterDuplicateEvent = upsertOrderInList(withNew, brandNew);
  assert.equal(afterDuplicateEvent.length, initialOrders.length + 1);
});

test('buildOrderStatusEmailPayload generates status-specific copy and escapes HTML safely', () => {
  const sampleOrder: Order = {
    ...initialOrders[0],
    trackingCourier: 'V-Trans Logistics',
    trackingNumber: 'VTR-88442211',
    estimatedDeliveryDate: '2026-12-08',
    customer: {
      ...initialOrders[0].customer,
      fullName: 'Vikram <script>alert(1)</script>',
    },
  };

  const confirmed = buildOrderStatusEmailPayload({
    order: sampleOrder,
    status: 'Confirmed',
    settings: initialSettings,
    note: 'Scheduled for factory fabrication <b>today</b>',
  });
  assert.match(confirmed.subject, /Order Confirmed/i);
  assert.match(confirmed.bodyText, /Order Number: KK-ORD-2026-001/);
  assert.equal(confirmed.bodyHtml.includes('<script>'), false);
  assert.equal(confirmed.bodyHtml.includes('&lt;script&gt;'), true);

  const dispatched = buildOrderStatusEmailPayload({
    order: sampleOrder,
    status: 'Dispatched',
    settings: initialSettings,
  });
  assert.match(dispatched.subject, /Order Dispatched/i);
  assert.match(dispatched.subject, /VTR-88442211/);
  assert.match(dispatched.bodyText, /V-Trans Logistics/);
  assert.match(dispatched.bodyText, /2026-12-08/);

  const delivered = buildOrderStatusEmailPayload({
    order: sampleOrder,
    status: 'Delivered',
    settings: initialSettings,
  });
  assert.match(delivered.subject, /Order Delivered/i);
});

test('sendOrderStatusEmail logs cleanly without SMTP env vars and rejects missing recipient email', async () => {
  const prevHost = process.env.SMTP_HOST;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;

  try {
    const logged = await sendOrderStatusEmail({
      order: initialOrders[0],
      status: 'Confirmed',
      settings: initialSettings,
      triggeredBy: 'Super Admin',
    });
    assert.equal(logged.deliveryStatus, 'Logged (SMTP Not Configured)');
    assert.equal(logged.recipientEmail, initialOrders[0].customer.email);
    assert.equal(logged.status, 'Confirmed');

    const missingEmailOrder: Order = {
      ...initialOrders[0],
      customer: { ...initialOrders[0].customer, email: '' },
    };
    const failed = await sendOrderStatusEmail({
      order: missingEmailOrder,
      status: 'Delivered',
      settings: initialSettings,
      triggeredBy: 'Super Admin',
    });
    assert.equal(failed.deliveryStatus, 'Failed');
  } finally {
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost;
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;
  }
});
