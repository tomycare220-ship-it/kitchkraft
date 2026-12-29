import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFieldDiffs,
  evaluateDeletePolicy,
  filterSortPaginateRecords,
  getRequiredPermissionsForRecordAction,
} from './recordManagement';

describe('recordManagement pure logic', () => {
  it('computes field-level diffs accurately and ignores unchanged & sensitive fields', () => {
    const before = {
      customerName: 'Vikram Singh',
      grandTotal: 118000,
      status: 'Draft',
      notes: 'Initial draft',
      passwordHash: 'old-secret',
    };
    const after = {
      customerName: 'Vikram Singh Rajput',
      grandTotal: 129800,
      status: 'Draft',
      notes: 'Updated pricing',
      passwordHash: 'new-secret',
    };

    const diffs = computeFieldDiffs(before, after, {
      customerName: 'Customer Name',
      grandTotal: 'Grand Total',
      status: 'Status',
      notes: 'Notes',
      passwordHash: 'Password',
    });

    assert.equal(diffs.length, 3);
    assert.deepEqual(diffs[0], {
      field: 'customerName',
      label: 'Customer Name',
      before: 'Vikram Singh',
      after: 'Vikram Singh Rajput',
    });
    assert.equal(diffs.some((d) => d.field === 'passwordHash'), false);
    assert.equal(diffs.some((d) => d.field === 'status'), false);
  });

  it('blocks permanent deletion of finalized GST invoices and enforces Cancel with reason', () => {
    const finalizedInv = {
      id: 'inv-1',
      invoiceNumber: 'KK/INV/2026-27/0001',
      status: 'Issued',
      isDraft: false,
    };
    const policy = evaluateDeletePolicy('invoice', finalizedInv, []);
    assert.equal(policy.allowPermanentDelete, false);
    assert.equal(policy.recommendedAction, 'cancel');
    assert.equal(policy.requireReason, true);

    const draftInv = {
      id: 'inv-2',
      invoiceNumber: 'KK/INV/2026-27/0002',
      status: 'Draft',
      isDraft: true,
    };
    const draftPolicy = evaluateDeletePolicy('invoice', draftInv, []);
    assert.equal(draftPolicy.allowPermanentDelete, true);
    assert.equal(draftPolicy.recommendedAction, 'delete');
  });

  it('blocks permanent deletion of converted quotations and recommends Archive with reason', () => {
    const convertedQuote = {
      id: 'qt-1',
      quotationNumber: 'KK/QT/2026-27/0001',
      status: 'Converted',
      convertedInvoiceId: 'inv-1',
    };
    const policy = evaluateDeletePolicy('quotation', convertedQuote, [
      {
        entityType: 'Invoice',
        count: 1,
        references: ['KK/INV/2026-27/0001'],
        blocksHardDelete: true,
        message: 'Linked to GST Invoice KK/INV/2026-27/0001',
      },
    ]);
    assert.equal(policy.allowPermanentDelete, false);
    assert.equal(policy.recommendedAction, 'archive');
    assert.equal(policy.requireReason, true);
    assert.equal(policy.totalLinkedCount, 1);
  });

  it('enforces controlled reversal/void/cancel policies on financial ledgers & linked suppliers', () => {
    const paymentPolicy = evaluateDeletePolicy('payment_entry', { id: 'pay-1', partyName: 'Royal Spice' }, []);
    assert.equal(paymentPolicy.allowPermanentDelete, false);
    assert.equal(paymentPolicy.recommendedAction, 'reverse');
    assert.equal(paymentPolicy.requireReason, true);

    const expensePolicy = evaluateDeletePolicy('expense', { id: 'exp-1', description: 'Factory Diesel' }, []);
    assert.equal(expensePolicy.allowPermanentDelete, false);
    assert.equal(expensePolicy.recommendedAction, 'void');

    const linkedSupplierPolicy = evaluateDeletePolicy('supplier', { id: 'sup-1', name: 'Jindal Steel' }, [
      {
        entityType: 'PurchaseOrder',
        count: 3,
        references: ['KK-PO-001', 'KK-PO-002', 'KK-PO-003'],
        blocksHardDelete: true,
        message: 'Linked to 3 Purchase Orders',
      },
    ]);
    assert.equal(linkedSupplierPolicy.allowPermanentDelete, false);
    assert.equal(linkedSupplierPolicy.recommendedAction, 'archive');
  });

  it('filters by search, status, archived mode, date range, sorts, and paginates accurately', () => {
    const rows = [
      { id: '1', name: 'Alpha Oven', date: '2026-04-01', status: 'Active', amount: 50000, archived: false },
      { id: '2', name: 'Beta Fryer', date: '2026-04-10', status: 'Draft', amount: 25000, archived: false },
      { id: '3', name: 'Alpha Chiller', date: '2026-04-15', status: 'Active', amount: 90000, archived: false },
      { id: '4', name: 'Alpha Legacy', date: '2026-03-01', status: 'Active', amount: 15000, archived: true },
    ];

    const res = filterSortPaginateRecords(rows, {
      search: 'alpha',
      searchExtractor: (r) => [r.name],
      status: 'Active',
      statusExtractor: (r) => r.status,
      archivedExtractor: (r) => r.archived,
      archivedMode: 'active',
      dateFrom: '2026-04-01',
      dateTo: '2026-04-30',
      dateExtractor: (r) => r.date,
      sortBy: 'amount',
      sortDir: 'desc',
      sortExtractors: { amount: (r) => r.amount },
      page: 1,
      pageSize: 1,
    });

    assert.equal(res.activeCount, 3);
    assert.equal(res.archivedCount, 1);
    assert.equal(res.totalCount, 2);
    assert.equal(res.totalPages, 2);
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].id, '3');

    const archOnly = filterSortPaginateRecords(rows, {
      archivedExtractor: (r) => r.archived,
      archivedMode: 'archived',
    });
    assert.equal(archOnly.totalCount, 1);
    assert.equal(archOnly.items[0].id, '4');
  });

  it('allows permanent deletion of every sales order (any status, with or without linked invoice)', () => {
    const unlinkedOrder = { id: 'ord-1', orderNumber: 'KK-ORD-2026-01', orderStatus: 'Pending Payment' };
    const unlinkedPolicy = evaluateDeletePolicy('order', unlinkedOrder, []);
    assert.equal(unlinkedPolicy.allowPermanentDelete, true);
    assert.equal(unlinkedPolicy.recommendedAction, 'delete');
    assert.equal(unlinkedPolicy.requireReason, false);

    // Linked to GST invoice — SUPER_ADMIN may still permanently delete it (dependent
    // invoice/payment rows are cleaned up server-side); a reason is required.
    const linkedOrder = { ...unlinkedOrder, orderStatus: 'Delivered', invoiceNumber: 'KK/INV/2026-27/0001' };
    const linkedPolicy = evaluateDeletePolicy('order', linkedOrder, [
      {
        entityType: 'GST Invoice',
        count: 1,
        references: ['KK/INV/2026-27/0001'],
        blocksHardDelete: true,
        message: 'Linked to GST Invoice KK/INV/2026-27/0001.',
      },
    ]);
    assert.equal(linkedPolicy.allowPermanentDelete, true);
    assert.equal(linkedPolicy.recommendedAction, 'delete');
    assert.equal(linkedPolicy.requireReason, true);
  });

  it('maps RBAC permissions strictly per entity type and action', () => {
    assert.deepEqual(getRequiredPermissionsForRecordAction('invoice', 'cancel'), ['invoices.cancel']);
    assert.deepEqual(getRequiredPermissionsForRecordAction('expense', 'edit'), ['expenses.manage']);
    assert.deepEqual(getRequiredPermissionsForRecordAction('quotation', 'archive'), ['quotations.manage']);
    assert.deepEqual(getRequiredPermissionsForRecordAction('payment_entry', 'reverse'), ['accounting.manage']);
    assert.deepEqual(getRequiredPermissionsForRecordAction('crm_lead', 'delete'), ['crm.manage']);
  });
});
