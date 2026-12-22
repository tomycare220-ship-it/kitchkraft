import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPaymentConfirmedRealtimeOrder,
  deriveDeliveryFacts,
  deriveOrderPaymentFacts,
} from './paymentSync.ts';
import { CentralPaymentService, type CentralPaymentDbBridge } from '../server/centralPaymentService.ts';
import type {
  CentralPaymentTransaction,
  Invoice,
  Order,
} from '../types/index.ts';
import { initialSettings } from '../data/initialData.ts';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-sync-1',
    orderNumber: 'KK-ORD-2026-27-901',
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    customer: {
      fullName: 'Sync Test Client',
      companyName: 'Sync Kitchens',
      gstin: '10AAJCK7521N1ZF',
      phone: '9876543210',
      email: 'sync@example.com',
      street: 'Main Road',
      city: 'Patna',
      state: 'Bihar',
      pinCode: '800001',
    },
    items: [],
    taxableAmount: 100000,
    cgstAmount: 9000,
    sgstAmount: 9000,
    igstAmount: 0,
    totalGst: 18000,
    shippingCharge: 0,
    grossAmount: 118000,
    netPayable: 118000,
    orderStatus: 'Pending Payment',
    paymentStatus: 'Unpaid',
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv-sync-1',
    invoiceNumber: 'KK/INV/2026-27/9001',
    invoiceDate: '2026-12-20',
    dueDate: '2026-12-20',
    orderId: 'ord-sync-1',
    customerName: 'Sync Test Client',
    companyName: 'Sync Kitchens',
    email: 'sync@example.com',
    phone: '9876543210',
    billingAddress: 'Main Road, Patna',
    shippingAddress: 'Main Road, Patna',
    placeOfSupply: 'Bihar',
    stateName: 'Bihar',
    stateCode: '10',
    isInterState: false,
    items: [],
    taxableTotal: 100000,
    cgstTotal: 9000,
    sgstTotal: 9000,
    igstTotal: 0,
    totalGst: 18000,
    freightCharges: 0,
    roundOff: 0,
    grandTotal: 118000,
    depositAmount: 0,
    remainingBalance: 118000,
    paymentStatus: 'Payment Pending',
    deposit_amount: 0,
    remaining_balance: 118000,
    payment_status: 'Payment Pending',
    status: 'Unpaid',
    paidAmount: 0,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  } as Invoice;
}

function makeTx(overrides: Partial<CentralPaymentTransaction> = {}): CentralPaymentTransaction {
  return {
    id: 'tx-sync-1',
    transactionId: 'KK-PAY-2026-90001',
    entityType: 'order',
    orderId: 'ord-sync-1',
    orderNumber: 'KK-ORD-2026-27-901',
    invoiceId: 'inv-sync-1',
    invoiceNumber: 'KK/INV/2026-27/9001',
    customerName: 'Sync Test Client',
    customerEmail: 'sync@example.com',
    customerMobile: '9876543210',
    paymentMethodKey: 'company_bank_qr',
    paymentMethodLabel: 'Company Bank / UPI QR',
    gateway: 'Company Bank QR',
    mode: 'live',
    utrReference: 'UTR123456789012',
    amount: 118000,
    currency: 'INR',
    paymentDate: '2026-12-20',
    submittedAt: '2026-12-20T00:00:00.000Z',
    paymentStatus: 'Verification Pending',
    verificationStatus: 'Pending Verification',
    refundStatus: 'None',
    refundedAmount: 0,
    auditTrail: [],
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

function createHarness(initial: {
  orders?: Order[];
  invoices?: Invoice[];
  transactions?: CentralPaymentTransaction[];
}) {
  const data: any = {
    settings: initialSettings,
    orders: initial.orders || [],
    invoices: initial.invoices || [],
    quotations: [],
    bankAccounts: [],
    centralPaymentTransactions: initial.transactions || [],
    centralPaymentRefunds: [],
    razorpayWebhookLogs: [],
  };
  const ledger: any[] = [];
  const changes: any[] = [];
  const bridge: CentralPaymentDbBridge = {
    getData: () => data,
    persist: async () => {},
    addAuditLog: async () => undefined,
    recordAccountingReceipt: async (p) => {
      ledger.push(p);
    },
    onLedgerChange: (change) => changes.push(change),
  };
  const service = new CentralPaymentService(bridge);
  return { data, ledger, changes, service };
}

test('ROOT CAUSE REGRESSION: verifying a payment updates invoice, order, ledger and emits realtime event together', async () => {
  const order = makeOrder();
  const invoice = makeInvoice();
  const tx = makeTx();
  const { data, ledger, changes, service } = createHarness({
    orders: [order],
    invoices: [invoice],
    transactions: [tx],
  });

  await service.verifyTransaction(tx.id, { remarks: 'UTR matched' }, 'Accounts User', 'accountant');

  // Order shows approved + confirmed
  assert.equal(data.orders[0].paymentStatus, 'Approved');
  assert.equal(data.orders[0].orderStatus, 'Confirmed');

  // Invoice section no longer shows Pending: Paid + zero balance
  assert.equal(data.invoices[0].status, 'Paid');
  assert.equal(data.invoices[0].paymentStatus, 'Fully Paid');
  assert.equal(data.invoices[0].payment_status, 'Fully Paid');
  assert.equal(data.invoices[0].paidAmount, 118000);
  assert.equal(data.invoices[0].remainingBalance, 0);
  assert.equal(data.invoices[0].centralPaymentStatus, 'Paid');

  // Receipt issued on the transaction
  assert.ok(data.centralPaymentTransactions[0].receiptNumber);
  assert.equal(data.centralPaymentTransactions[0].verificationStatus, 'Verified');

  // Accounting ledger received exactly one entry
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].amount, 118000);

  // Realtime event published so other dashboards refresh
  assert.equal(changes.length, 1);
  assert.equal(changes[0].kind, 'verified');
});

test('Partial then full payment: invoice moves Payment Pending → Partially Paid → Fully Paid and receipt per payment', async () => {
  const order = makeOrder({ orderStatus: 'Payment Submitted', paymentStatus: 'Submitted' });
  const invoice = makeInvoice();
  const first = makeTx({ id: 'tx-p1', transactionId: 'KK-PAY-2026-90011', amount: 40000, utrReference: 'UTR111111111111' });
  const second = makeTx({
    id: 'tx-p2',
    transactionId: 'KK-PAY-2026-90012',
    amount: 78000,
    utrReference: 'UTR222222222222',
    paymentStatus: 'Verification Pending',
    verificationStatus: 'Pending Verification',
  });
  const { data, service } = createHarness({
    orders: [order],
    invoices: [invoice],
    transactions: [first, second],
  });

  await service.verifyTransaction(first.id, {}, 'Accounts', 'accountant');
  assert.equal(data.invoices[0].status, 'Partially Paid');
  assert.equal(data.invoices[0].paymentStatus, 'Partially Paid');
  assert.equal(data.invoices[0].paidAmount, 40000);
  assert.equal(data.invoices[0].remainingBalance, 78000);
  // Partially paid must NOT be marked Fully Paid / Approved
  assert.notEqual(data.orders[0].paymentStatus, 'Approved');

  await service.verifyTransaction(second.id, {}, 'Accounts', 'accountant');
  assert.equal(data.invoices[0].status, 'Paid');
  assert.equal(data.invoices[0].paymentStatus, 'Fully Paid');
  assert.equal(data.invoices[0].paidAmount, 118000);
  assert.equal(data.invoices[0].remainingBalance, 0);
  assert.equal(data.orders[0].paymentStatus, 'Approved');

  // Two distinct receipts
  const receipts = new Set(data.centralPaymentTransactions.map((t: any) => t.receiptNumber).filter(Boolean));
  assert.equal(receipts.size, 2);
});

test('Payment already approved before central ledger existed is reconciled atomically (legacy path)', async () => {
  const order = makeOrder({
    orderStatus: 'Processing',
    paymentStatus: 'Approved',
    paymentProof: {
      id: 'proof-1',
      orderId: 'ord-sync-1',
      customerName: 'Sync Test Client',
      customerEmail: 'sync@example.com',
      customerPhone: '9876543210',
      amount: 118000,
      utrNumber: 'UTR998877665544',
      paymentMethod: 'UPI',
      submittedAt: '2026-12-20T00:00:00.000Z',
      status: 'Approved',
    },
  });
  const invoice = makeInvoice({ id: 'inv-legacy', invoiceNumber: 'KK/INV/2026-27/9002' });
  order.invoiceId = invoice.id;
  order.invoiceNumber = invoice.invoiceNumber;
  const { data, service } = createHarness({ orders: [order], invoices: [invoice], transactions: [] });

  const res = await service.ensureVerifiedOrderTransaction(order.id, {
    verifiedBy: 'Accounts',
    verifiedByRole: 'accountant',
  });

  assert.equal(res.transaction.paymentStatus, 'Paid');
  assert.ok(res.transaction.receiptNumber);
  assert.equal(data.invoices[0].status, 'Paid');
  assert.equal(data.invoices[0].paymentStatus, 'Fully Paid');
  assert.equal(data.invoices[0].remainingBalance, 0);

  // Calling it again is idempotent: same transaction, no duplicate receipt
  const again = await service.ensureVerifiedOrderTransaction(order.id, {
    verifiedBy: 'Accounts',
    verifiedByRole: 'accountant',
  });
  assert.equal(again.transaction.id, res.transaction.id);
  assert.equal(data.centralPaymentTransactions.length, 1);
});

test('Delivery status is independent from payment status (Delivered + Payment Pending stays pending)', () => {
  const deliveredUnpaid = makeOrder({ orderStatus: 'Delivered', deliveredAt: '2026-12-20T10:00:00.000Z' });
  const delivery = deriveDeliveryFacts(deliveredUnpaid, []);
  const payment = deriveOrderPaymentFacts(deliveredUnpaid, []);

  assert.equal(delivery.status, 'Delivered');
  assert.equal(delivery.isDelivered, true);
  assert.equal(payment.customerStatus, 'Unpaid');
  assert.equal(payment.isFullyPaid, false);
  assert.equal(delivery.combinedLabel, 'Delivered · Payment Pending');
});

test('Delivered + partial payment shows Delivered · Partially Paid', () => {
  const order = makeOrder({ orderStatus: 'Delivered', deliveredAt: '2026-12-20T10:00:00.000Z' });
  const partial = makeTx({ paymentStatus: 'Paid', verificationStatus: 'Verified', amount: 40000 });
  const delivery = deriveDeliveryFacts(order, [partial]);
  const payment = deriveOrderPaymentFacts(order, [partial]);

  assert.equal(delivery.isDelivered, true);
  assert.equal(payment.customerStatus, 'Partially Paid');
  assert.equal(delivery.combinedLabel, 'Delivered · Partially Paid');
});

test('Realtime payment-confirmed event carries consistent derived order state', () => {
  const order = makeOrder({ orderStatus: 'Payment Submitted', paymentStatus: 'Submitted' });
  const tx = makeTx({ paymentStatus: 'Paid', verificationStatus: 'Verified' });
  const next = buildPaymentConfirmedRealtimeOrder(order, [tx]);
  assert.equal(next.paymentStatus, 'Approved');
  assert.equal(next.orderStatus, 'Confirmed');
});

test('Rejected transaction resets order payment status instead of leaving it Submitted', async () => {
  const order = makeOrder({ orderStatus: 'Payment Submitted', paymentStatus: 'Submitted' });
  const invoice = makeInvoice();
  const tx = makeTx();
  const { data, service } = createHarness({ orders: [order], invoices: [invoice], transactions: [tx] });

  await service.rejectTransaction(tx.id, { reason: 'UTR not found in bank statement' }, 'Accounts', 'accountant');

  assert.equal(data.centralPaymentTransactions[0].verificationStatus, 'Rejected');
  assert.equal(data.orders[0].orderStatus, 'Payment Rejected');
  assert.equal(data.invoices[0].status, 'Unpaid');
  assert.equal(data.invoices[0].paymentStatus, 'Payment Pending');
});
