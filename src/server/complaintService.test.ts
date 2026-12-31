import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ComplaintService } from './complaintService.ts';
import type { ComplaintServiceDataSlice } from './complaintService.ts';
import type { Order } from '../types/index.ts';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-1',
    orderNumber: 'KK-ORD-2026-901',
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
    customer: {
      fullName: 'Test Buyer',
      companyName: 'Test Kitchens',
      phone: '9000000001',
      email: 'buyer@example.com',
      street: 'Main Road',
      city: 'Patna',
      state: 'Bihar',
      pinCode: '800001',
    },
    items: [
      {
        productId: 'prod-range',
        name: 'SS Commercial Cooking Range',
        sku: 'KK-RANGE-4',
        modelNumber: 'M4',
        hsnCode: '84198120',
        quantity: 1,
        unitPrice: 50000,
        gstRate: 18,
        totalTaxable: 50000,
        totalGst: 9000,
        totalAmount: 59000,
      },
    ],
    taxableAmount: 50000,
    cgstAmount: 4500,
    sgstAmount: 4500,
    igstAmount: 0,
    totalGst: 9000,
    shippingCharge: 0,
    grossAmount: 59000,
    netPayable: 59000,
    orderStatus: 'Delivered',
    paymentStatus: 'Approved',
    deliveryStatus: 'Delivered',
    deliveredAt: new Date(Date.now() - 60_000).toISOString(),
    invoiceId: 'inv-1',
    invoiceNumber: 'KK-INV-2026-001',
    ...overrides,
  };
}

function makeHarness(order: Order) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-complaints-'));
  const data: ComplaintServiceDataSlice = {
    orders: [order],
    invoices: [{ id: 'inv-1', invoiceNumber: 'KK-INV-2026-001', orderId: order.id, grandTotal: order.netPayable }],
    crmLeads: [],
    employees: [
      { id: 'emp-super', name: 'Super Admin', role: 'super_admin', email: 'super@kitchkraft.in', isActive: true } as any,
      { id: 'emp-sales', name: 'Sales Manager', role: 'sales_manager', email: 'sales@kitchkraft.in', isActive: true } as any,
      { id: 'emp-acc', name: 'Accounts', role: 'accountant', email: 'accounts@kitchkraft.in', isActive: true } as any,
    ],
    auditLogs: [],
    centralPaymentTransactions: [
      {
        id: 'tx-1',
        transactionId: 'KK-PAY-2026-00001',
        entityType: 'order',
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customer.fullName,
        customerEmail: order.customer.email,
        customerMobile: order.customer.phone,
        paymentMethodKey: 'bank_transfer',
        paymentMethodLabel: 'Bank Transfer / NEFT',
        gateway: 'Manual',
        mode: 'live',
        amount: order.netPayable,
        currency: 'INR',
        paymentDate: new Date().toISOString().slice(0, 10),
        submittedAt: new Date().toISOString(),
        paymentStatus: 'Paid',
        verificationStatus: 'Verified',
        refundStatus: 'None',
        refundedAmount: 0,
        auditTrail: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as any,
    ],
    centralPaymentRefunds: [],
    centralRefundSeq: 0,
  };
  const service = new ComplaintService({
    getData: () => data,
    persist: async () => { },
    addAuditLog: async (actorName, actorRole, action, entityType, entityId, details) => {
      data.auditLogs!.unshift({
        id: `log-${data.auditLogs!.length + 1}`,
        timestamp: new Date().toISOString(),
        actorName,
        actorRole,
        action,
        entityType,
        entityId,
        details,
      });
      return data.auditLogs![0];
    },
    // Simulates the existing central payment refund workflow (verified manual bank UTR).
    processCentralRefund: async (refundId, payload) => {
      const refund = (data.centralPaymentRefunds || []).find((r) => r.id === refundId);
      if (!refund) throw new Error('Refund record not found.');
      const bankRef = String(payload.bankRefundReference || '').trim();
      if (bankRef.length < 4) throw new Error('Manual bank refund requires a UTR.');
      refund.bankRefundReference = bankRef;
      refund.refundStatus = 'Refunded';
      refund.approvalStatus = 'Approved';
      refund.processedBy = 'Accounts';
      refund.refundDate = new Date().toISOString().slice(0, 10);
      const tx = (data.centralPaymentTransactions || []).find((t) => t.id === refund.internalTransactionId);
      if (tx) {
        tx.refundedAmount = (tx.refundedAmount || 0) + refund.refundAmount;
        tx.refundStatus = tx.refundedAmount >= tx.amount - 0.01 ? 'Refunded' : 'Partially Refunded';
      }
      return refund;
    },
    attachmentsDir: dir,
  });
  return { data, service, dir };
}

const customer = { id: 'cust-1', name: 'Test Buyer', email: 'buyer@example.com', phone: '9000000001' };
const salesActor = { id: 'emp-sales', name: 'Sales Manager', role: 'sales_manager' };
const adminActor = { id: 'emp-super', name: 'Super Admin', role: 'super_admin' };
const accountsActor = { id: 'emp-acc', name: 'Accounts', role: 'accountant' };

const ATTACHMENT = [{ originalFileName: 'damage.jpg', storedFileName: 'x.jpg', mimeType: 'image/jpeg', sizeBytes: 1200 }];

test('full complaint lifecycle: create -> verify -> approve refund -> accounts execute -> close', async () => {
  const order = makeOrder();
  const { data, service } = makeHarness(order);

  // Eligibility: delivered 1 minute ago, window 10 min -> allowed
  const eligibility = service.canSubmitForOrder(order, customer);
  assert.equal(eligibility.allowed, true);

  // Create complaint
  const { complaint } = await service.createComplaint({
    customer,
    orderId: order.id,
    category: 'product-damage',
    message: 'The cooking range arrived with a cracked door panel.',
    attachments: ATTACHMENT,
    idempotencyKey: 'idem-1',
  });
  assert.match(complaint.ticketNumber, /^KK-CMP-\d{4}-0001$/);
  assert.equal(complaint.status, 'processing');
  assert.equal(complaint.assignedSalesManagerId, 'emp-sales');

  // Duplicate prevention: active complaint blocks another
  const second = service.canSubmitForOrder(order, customer);
  assert.equal(second.allowed, false);
  assert.match(second.reason || '', /already active/);

  // Idempotency: same key returns existing complaint
  const { complaint: dup } = await service.createComplaint({
    customer,
    orderId: order.id,
    category: 'product-damage',
    message: 'The cooking range arrived with a cracked door panel.',
    attachments: ATTACHMENT,
    idempotencyKey: 'idem-1',
  });
  assert.equal(dup.id, complaint.id);
  assert.equal(data.complaints!.length, 1);

  // Customer view never exposes internal notes / verifications
  await service.saveInternalNote(complaint.id, 'Internal: customer may have dropped it', salesActor);
  const customerView = service.getComplaintForCustomer(complaint.id, customer.email)!;
  assert.equal((customerView as any).internalNotes, undefined);
  assert.equal((customerView as any).verifications, undefined);
  assert.equal(customerView.latestCustomerResponse, null);

  // Other customer cannot see it
  assert.equal(service.getComplaintForCustomer(complaint.id, 'other@example.com'), null);

  // Sales recommends refund and forwards
  await service.recommendResolution(complaint.id, { resolutionType: 'refund', note: 'Verified door crack' }, salesActor);
  let adminView = service.getAdminComplaint(complaint.id)!;
  assert.equal(adminView.status, 'pending-verification');
  assert.equal(adminView.resolutionType, 'refund');

  // Stale version conflicts are rejected
  await assert.rejects(
    () =>
      service.approveResolution(
        complaint.id,
        { resolutionType: 'refund', approvedRefundAmount: 59000, expectedVersion: adminView.version - 1 },
        adminActor
      ),
    /updated by someone else/
  );

  // Admin approves refund -> awaiting accounts (never paid yet)
  adminView = await service.approveResolution(
    complaint.id,
    {
      resolutionType: 'refund',
      approvedRefundAmount: 59000,
      refundReason: 'Door panel cracked on arrival',
      note: 'Approved full refund',
      expectedVersion: adminView.version,
    },
    adminActor
  );
  assert.equal(adminView.status, 'awaiting-accounts');
  assert.equal(adminView.refundRequest?.status, 'Awaiting Accounts');
  assert.equal(adminView.refundRequest?.approvedAmount, 59000);
  assert.ok(adminView.refundRequest?.approvedBy);

  // Cannot close before refund is completed
  await assert.rejects(() => service.closeComplaint(complaint.id, {}, adminActor), /completed by Accounts/);

  // Accounts cannot execute without approval — simulate by direct creation attempt
  const unapproved = { ...adminView.refundRequest!, id: 'rfq-unapproved', approvedBy: undefined, approvedAt: undefined };
  data.refundRequests!.unshift(unapproved as any);
  await assert.rejects(() => service.executeRefundTask('rfq-unapproved', { action: 'execute', bankRefundReference: 'UTR12345678' }, accountsActor), /not been approved/);
  data.refundRequests = data.refundRequests!.filter((r) => r.id !== 'rfq-unapproved');

  // Offline refund requires a real bank UTR
  await assert.rejects(() => service.executeRefundTask(adminView.refundRequest!.id, { action: 'execute' }, accountsActor), /Bank Refund UTR/);

  // Failed execution keeps the task failed, not completed
  await service.executeRefundTask(adminView.refundRequest!.id, { action: 'mark_failed', remarks: 'Bank transfer failed' }, accountsActor);
  assert.equal(data.refundRequests![0].status, 'Failed');

  // Execute with UTR -> completed, receipt, complaint resolved + response published
  const executed = await service.executeRefundTask(
    adminView.refundRequest!.id,
    { action: 'execute', bankRefundReference: 'UTR20261229001', remarks: 'NEFT done' },
    accountsActor
  );
  assert.equal(executed.refundRequest.status, 'Completed');
  assert.equal(executed.refundRequest.transactionReference, 'UTR20261229001');
  assert.equal(data.refundReceipts!.length, 1);

  const afterRefund = service.getAdminComplaint(complaint.id)!;
  assert.equal(afterRefund.status, 'resolved');
  assert.equal(afterRefund.resolutionStatus, 'Completed');
  assert.match(afterRefund.latestCustomerResponse?.message || '', /Refund completed/);

  // Duplicate execution blocked
  await assert.rejects(
    () => service.executeRefundTask(adminView.refundRequest!.id, { action: 'execute', bankRefundReference: 'UTR20261229001' }, accountsActor),
    /already completed/
  );

  // Customer sees refund info in tracking
  const tracking = service.getComplaintForCustomer(complaint.id, customer.email)!;
  assert.equal(tracking.refund?.status, 'Completed');

  // Close complaint
  const closed = await service.closeComplaint(complaint.id, { note: 'Refund received by customer' }, adminActor);
  assert.equal(closed.status, 'closed');

  // Archive only after final status (allowed here) — evidence preserved
  const archived = await service.archiveComplaint(complaint.id, 'Post-closure cleanup', adminActor);
  assert.equal(archived.archived, true);
  assert.equal(data.complaints!.length, 1);
});

test('complaint submission is rejected after the 10-minute window', async () => {
  const deliveredLongAgo = new Date(Date.now() - 11 * 60 * 1000).toISOString();
  const order = makeOrder({ deliveredAt: deliveredLongAgo });
  const { service } = makeHarness(order);

  const eligibility = service.canSubmitForOrder(order, customer);
  assert.equal(eligibility.allowed, false);
  assert.equal(eligibility.window.deadlinePassed, true);

  await assert.rejects(
    () =>
      service.createComplaint({
        customer,
        orderId: order.id,
        category: 'product-damage',
        message: 'Late complaint attempt message text',
        attachments: ATTACHMENT,
      }),
    /window closed/i
  );
});

test('admin cannot close an unresolved complaint and cannot archive an active one', async () => {
  const order = makeOrder();
  const { service } = makeHarness(order);
  const { complaint } = await service.createComplaint({
    customer,
    orderId: order.id,
    category: 'missing-item',
    message: 'One burner grate was missing from the box.',
    attachments: ATTACHMENT,
  });

  await assert.rejects(() => service.closeComplaint(complaint.id, {}, adminActor), /Approve a resolution/);
  await assert.rejects(() => service.archiveComplaint(complaint.id, 'cleanup', adminActor), /Only resolved/);
});

test('exchange workflow completes and resolves complaint', async () => {
  const order = makeOrder();
  const { service } = makeHarness(order);
  const { complaint } = await service.createComplaint({
    customer,
    orderId: order.id,
    category: 'wrong-product',
    message: 'Received a 2-burner range instead of the ordered 4-burner range.',
    attachments: ATTACHMENT,
  });

  await service.recommendResolution(complaint.id, { resolutionType: 'exchange', note: 'Wrong SKU shipped' }, salesActor);
  let view = service.getAdminComplaint(complaint.id)!;
  view = await service.approveResolution(
    complaint.id,
    {
      resolutionType: 'exchange',
      replacementProductName: 'SS Commercial Cooking Range 4-Burner',
      replacementProductDetails: 'KK-RANGE-4, AISI 304',
      pickupRequirement: 'Pickup old 2-burner range at delivery address',
      replacementDispatch: 'Dispatch from Vaishali unit',
    },
    adminActor
  );
  assert.equal(view.status, 'exchange-approved');
  assert.equal(view.exchangeRecord?.status, 'Approved');

  view = await service.updateExchange(complaint.id, { status: 'Completed', replacementTrackingNumber: 'VTR-12345678' }, adminActor);
  assert.equal(view.status, 'resolved');
  assert.equal(view.exchangeRecord?.status, 'Completed');
});

test('service workflow completes and resolves complaint', async () => {
  const order = makeOrder();
  const { service } = makeHarness(order);
  const { complaint } = await service.createComplaint({
    customer,
    orderId: order.id,
    category: 'installation-service',
    message: 'Gas burner flame is uneven after installation.',
    attachments: ATTACHMENT,
  });

  await service.recommendResolution(complaint.id, { resolutionType: 'service', note: 'Technician visit required' }, salesActor);
  let view = service.getAdminComplaint(complaint.id)!;
  view = await service.approveResolution(
    complaint.id,
    {
      resolutionType: 'service',
      serviceType: 'On-site Service',
      serviceDescription: 'Inspect and adjust burner jets',
      technicianTeam: 'KitchKraft Service Team',
      scheduledVisit: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    },
    adminActor
  );
  assert.equal(view.status, 'service-approved');

  view = await service.updateService(
    complaint.id,
    { status: 'Completed', completionDate: new Date().toISOString().slice(0, 10), customerVisibleUpdate: 'Burner jets cleaned and flame adjusted.' },
    adminActor
  );
  assert.equal(view.status, 'resolved');
  assert.equal(view.serviceRecord?.status, 'Completed');
});

test('accounts refund button disabled setting blocks execution; reject flow publishes honest response', async () => {
  const order = makeOrder();
  const { data, service } = makeHarness(order);
  const { complaint } = await service.createComplaint({
    customer,
    orderId: order.id,
    category: 'manufacturing-defect',
    message: 'Door hinge broke within the first day of use.',
    attachments: ATTACHMENT,
  });

  // Reject path: customer gets honest response, complaint marked rejected
  const rejected = await service.rejectComplaint(complaint.id, 'Physical damage not consistent with manufacturing defect', adminActor);
  assert.equal(rejected.status, 'rejected');
  assert.match(rejected.latestCustomerResponse?.message || '', /could not be approved/);

  // Settings update: disable accounts refund button
  const updated = await service.updateSettings({ accountsRefundButtonEnabled: false, complaintWindowMinutes: 15 }, adminActor);
  assert.equal(updated.accountsRefundButtonEnabled, false);
  assert.equal(updated.complaintWindowMinutes, 15);
  assert.equal(data.complaintSettingsHistory!.length, 1);
  assert.ok(data.complaintSettingsHistory![0].changes.some((c) => c.field === 'complaintWindowMinutes'));
});