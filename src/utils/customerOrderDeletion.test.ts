import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCustomerOrderDeleteBlockReason,
  isCustomerOrderOwner,
  type CustomerOrderDeletionFacts,
} from './customerOrderDeletion.ts';

function makeOrder(overrides: Partial<CustomerOrderDeletionFacts> = {}): CustomerOrderDeletionFacts {
  return {
    orderNumber: 'KK-ORD-TEST-1',
    customer: { email: 'buyer@example.com' } as CustomerOrderDeletionFacts['customer'],
    orderStatus: 'Pending Payment',
    paymentStatus: 'Unpaid',
    ...overrides,
  };
}

test('customer order ownership is case-insensitive and rejects another account', () => {
  const order = makeOrder();
  assert.equal(isCustomerOrderOwner(order, 'BUYER@example.com'), true);
  assert.equal(isCustomerOrderOwner(order, 'other@example.com'), false);
  assert.equal(isCustomerOrderOwner(order, ''), false);
});

test('customer may remove an unpaid unshipped order from history', () => {
  assert.equal(getCustomerOrderDeleteBlockReason(makeOrder()), null);
});

test('customer deletion blocks shipped, completed, financially committed, and already deleted orders', () => {
  const blockedOrders: CustomerOrderDeletionFacts[] = [
    makeOrder({ orderStatus: 'Dispatched' }),
    makeOrder({ deliveryStatus: 'In Transit' }),
    makeOrder({ orderStatus: 'Delivered', deliveredAt: '2026-12-31T10:00:00.000Z' }),
    makeOrder({ orderStatus: 'Confirmed' }),
    makeOrder({ invoiceNumber: 'KK/INV/2026-27/0001' }),
    makeOrder({ paymentStatus: 'Submitted' }),
    makeOrder({ customerDeletedAt: '2026-12-31T10:00:00.000Z' }),
  ];

  for (const order of blockedOrders) {
    assert.ok(getCustomerOrderDeleteBlockReason(order), `expected ${order.orderStatus} order to be blocked`);
  }
});
