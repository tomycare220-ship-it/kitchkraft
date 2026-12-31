import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPLAINT_CATEGORY_LABELS,
  DEFAULT_COMPLAINT_SETTINGS,
  computeComplaintWindow,
  getComplaintStatusBucket,
  isComplaintFinalStatus,
  normalizeComplaintSettings,
  resolveCustomerFacingComplaintMessage,
  resolveDeliveredTimestamp,
  validateComplaintInput,
} from './complaintRules.ts';
import type { Order } from '../types/index.ts';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-test-1',
    orderNumber: 'KK-ORD-TEST-001',
    createdAt: '2026-12-29T08:00:00.000Z',
    customer: {
      fullName: 'Test Customer',
      phone: '9999999999',
      email: 'test@example.com',
      street: 'Test Street',
      city: 'Patna',
      state: 'Bihar',
      pinCode: '800001',
    },
    items: [],
    taxableAmount: 1000,
    cgstAmount: 90,
    sgstAmount: 90,
    igstAmount: 0,
    totalGst: 180,
    shippingCharge: 0,
    grossAmount: 1180,
    netPayable: 1180,
    orderStatus: 'Delivered',
    paymentStatus: 'Approved',
    deliveredAt: '2026-12-29T09:00:00.000Z',
    deliveryStatus: 'Delivered',
    ...overrides,
  };
}

test('resolveDeliveredTimestamp uses order.deliveredAt or falls back to status history', () => {
  const o = makeOrder({ deliveredAt: '2026-12-29T09:00:00.000Z' });
  assert.equal(resolveDeliveredTimestamp(o), '2026-12-29T09:00:00.000Z');

  const o2 = makeOrder({
    deliveredAt: undefined,
    statusHistory: [
      { id: 'h1', status: 'Dispatched', updatedAt: '2026-12-28T10:00:00.000Z', updatedBy: 'Admin' },
      { id: 'h2', status: 'Delivered', updatedAt: '2026-12-29T09:30:00.000Z', updatedBy: 'Admin' },
    ],
  });
  assert.equal(resolveDeliveredTimestamp(o2), '2026-12-29T09:30:00.000Z');
});

test('computeComplaintWindow allows complaints for exactly 10 minutes after delivery', () => {
  const order = makeOrder({ deliveredAt: '2026-12-29T09:00:00.000Z' });

  // At delivery time -> allowed with 10 minutes left
  const atDelivery = computeComplaintWindow(order, 10, new Date('2026-12-29T09:00:00.000Z'));
  assert.equal(atDelivery.canComplain, true);
  assert.equal(atDelivery.deadlinePassed, false);
  assert.equal(atDelivery.minutesRemaining, 10);

  // 5 minutes after delivery -> still allowed, 5 minutes left
  const mid = computeComplaintWindow(order, 10, new Date('2026-12-29T09:05:00.000Z'));
  assert.equal(mid.canComplain, true);
  assert.equal(mid.minutesRemaining, 5);

  // At exactly the deadline -> allowed
  const atDeadline = computeComplaintWindow(order, 10, new Date('2026-12-29T09:10:00.000Z'));
  assert.equal(atDeadline.canComplain, true);
  assert.equal(atDeadline.msRemaining, 0);

  // After the deadline -> blocked
  const after = computeComplaintWindow(order, 10, new Date('2026-12-29T09:10:00.001Z'));
  assert.equal(after.canComplain, false);
  assert.equal(after.deadlinePassed, true);
});

test('computeComplaintWindow blocks orders that are not delivered', () => {
  const order = makeOrder({ orderStatus: 'Dispatched', deliveryStatus: 'Dispatched', deliveredAt: undefined });
  const w = computeComplaintWindow(order, 10, new Date('2026-12-29T09:00:00.000Z'));
  assert.equal(w.isDelivered, false);
  assert.equal(w.canComplain, false);
  assert.equal(w.deadlinePassed, false);
});

test('computeComplaintWindow respects configured window minutes (Super Admin setting)', () => {
  const order = makeOrder({ deliveredAt: '2026-12-29T09:00:00.000Z' });
  const w = computeComplaintWindow(order, 30, new Date('2026-12-29T09:20:00.000Z'));
  assert.equal(w.canComplain, true);
  assert.equal(w.minutesRemaining, 10);

  const w2 = computeComplaintWindow(order, 5, new Date('2026-12-29T09:06:00.000Z'));
  assert.equal(w2.canComplain, false);
});

test('validateComplaintInput rejects invalid category / short message and accepts valid input', () => {
  const enabled = DEFAULT_COMPLAINT_SETTINGS.complaintCategories.map((c) => c.key);
  assert.equal(validateComplaintInput({ category: '', message: 'Valid complaint message', enabledCategories: enabled }).valid, false);
  assert.equal(validateComplaintInput({ category: 'not-a-category', message: 'Valid complaint message', enabledCategories: enabled }).valid, false);
  assert.equal(validateComplaintInput({ category: 'product-damage', message: 'short', enabledCategories: enabled }).valid, false);
  assert.equal(validateComplaintInput({ category: 'product-damage', message: 'The cooking range arrived with a cracked door.', enabledCategories: enabled }).valid, true);
  assert.equal(validateComplaintInput({ category: 'other', message: 'The cooking range arrived with a cracked door.', enabledCategories: enabled.filter((c) => c !== 'other') }).valid, false);
});

test('complaint categories include all required labels', () => {
  assert.equal(COMPLAINT_CATEGORY_LABELS['product-damage'], 'Product Damage');
  assert.equal(COMPLAINT_CATEGORY_LABELS['manufacturing-defect'], 'Manufacturing Defect');
  assert.equal(COMPLAINT_CATEGORY_LABELS['missing-item'], 'Missing Item');
  assert.equal(COMPLAINT_CATEGORY_LABELS['wrong-product'], 'Wrong Product');
  assert.equal(COMPLAINT_CATEGORY_LABELS['delivery-damage'], 'Delivery Damage');
  assert.equal(COMPLAINT_CATEGORY_LABELS['installation-service'], 'Installation / Service Issue');
  assert.equal(COMPLAINT_CATEGORY_LABELS.other, 'Other');
});

test('DEFAULT_COMPLAINT_SETTINGS uses a 10-minute default window and safe refund defaults', () => {
  const s = normalizeComplaintSettings(undefined);
  assert.equal(s.complaintWindowMinutes, 10);
  assert.deepEqual(s.allowedImageFormats.sort(), ['jpeg', 'jpg', 'png', 'webp']);
  assert.equal(s.accountsRefundButtonEnabled, true);
  assert.equal(s.deletionPermissions.allowCustomerHide, true);
});

test('normalizeComplaintSettings clamps unsafe window values and invalid formats', () => {
  const s = normalizeComplaintSettings({ complaintWindowMinutes: 0, allowedImageFormats: ['exe', 'jpg'], maxImagesPerComplaint: 999 });
  assert.equal(s.complaintWindowMinutes, 10);
  assert.deepEqual(s.allowedImageFormats, ['jpg']);
  assert.equal(s.maxImagesPerComplaint, DEFAULT_COMPLAINT_SETTINGS.maxImagesPerComplaint);
});

test('status buckets map all complaint statuses to dashboard filters', () => {
  assert.equal(getComplaintStatusBucket('processing'), 'new');
  assert.equal(getComplaintStatusBucket('pending-verification'), 'pending-verification');
  assert.equal(getComplaintStatusBucket('under-review'), 'under-review');
  assert.equal(getComplaintStatusBucket('exchange-requested'), 'exchange');
  assert.equal(getComplaintStatusBucket('exchange-approved'), 'exchange');
  assert.equal(getComplaintStatusBucket('service-approved'), 'service');
  assert.equal(getComplaintStatusBucket('refund-requested'), 'refund');
  assert.equal(getComplaintStatusBucket('awaiting-accounts'), 'awaiting-accounts');
  assert.equal(getComplaintStatusBucket('awaiting-customer'), 'awaiting-customer');
  assert.equal(getComplaintStatusBucket('resolved'), 'resolved');
  assert.equal(getComplaintStatusBucket('rejected'), 'rejected-closed');
  assert.equal(getComplaintStatusBucket('closed'), 'rejected-closed');
});

test('isComplaintFinalStatus returns true only for resolved / rejected / closed', () => {
  assert.equal(isComplaintFinalStatus('resolved'), true);
  assert.equal(isComplaintFinalStatus('rejected'), true);
  assert.equal(isComplaintFinalStatus('closed'), true);
  assert.equal(isComplaintFinalStatus('processing'), false);
  assert.equal(isComplaintFinalStatus('awaiting-accounts'), false);
});

test('resolveCustomerFacingComplaintMessage never shows fake resolved status until a response is published', () => {
  const pending = resolveCustomerFacingComplaintMessage({
    latestCustomerResponse: undefined,
    status: 'processing',
    responseSummary: undefined,
  });
  assert.equal(pending.text, 'Processing — Your complaint is under review.');
  assert.equal(pending.isPending, true);

  const published = resolveCustomerFacingComplaintMessage({
    latestCustomerResponse: undefined,
    status: 'processing',
    responseSummary: 'Refund approved. Your refund is awaiting Accounts processing.',
  });
  assert.equal(published.isPending, true);

  const responded = resolveCustomerFacingComplaintMessage({
    latestCustomerResponse: {
      message: 'Refund approved. Your refund is awaiting Accounts processing.',
      authorName: 'Super Admin',
      authorRole: 'super_admin',
      publishedAt: '2026-12-29T10:00:00.000Z',
    },
    status: 'awaiting-accounts',
    responseSummary: 'Refund approved. Your refund is awaiting Accounts processing.',
  });
  assert.equal(responded.isPending, false);
  assert.equal(responded.text, 'Refund approved. Your refund is awaiting Accounts processing.');
});