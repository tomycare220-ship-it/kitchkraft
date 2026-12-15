import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canEmployeeAccessModule,
  hasEmployeePermission,
  resolveEffectivePermissions,
  calculateDocumentLinesAndTotals,
  validateEWayBillPayload,
  computeAccountingFinancialSummary,
  resolveStateCode,
  extractStateCodeFromGstin,
} from './erpRbac';

describe('Role-Based Access Control (RBAC) Matrix', () => {
  it('grants Super Admin full permissions across all modules', () => {
    const superAdmin = { role: 'super_admin' as const };
    assert.equal(hasEmployeePermission(superAdmin, 'cms.manage'), true);
    assert.equal(hasEmployeePermission(superAdmin, 'employees.manage'), true);
    assert.equal(hasEmployeePermission(superAdmin, 'ewaybill.manage'), true);
    assert.equal(canEmployeeAccessModule(superAdmin, 'website'), true);
    assert.equal(canEmployeeAccessModule(superAdmin, 'staff'), true);
    assert.equal(canEmployeeAccessModule(superAdmin, 'audit'), true);
  });

  it('restricts Sales Manager from Website CMS, Settings, Staff, Accounting & E-Way Bill by default', () => {
    const sales = { role: 'sales_manager' as const };
    assert.equal(canEmployeeAccessModule(sales, 'crm'), true);
    assert.equal(canEmployeeAccessModule(sales, 'quotations'), true);
    assert.equal(canEmployeeAccessModule(sales, 'orders'), true);
    assert.equal(canEmployeeAccessModule(sales, 'customers'), true);
    assert.equal(canEmployeeAccessModule(sales, 'website'), false);
    assert.equal(canEmployeeAccessModule(sales, 'settings'), false);
    assert.equal(canEmployeeAccessModule(sales, 'staff'), false);
    assert.equal(canEmployeeAccessModule(sales, 'erp'), false);
    assert.equal(canEmployeeAccessModule(sales, 'eway-bill'), false);
    assert.equal(canEmployeeAccessModule(sales, 'audit'), false);
  });

  it('allows Accountant full ERP, Invoices, Quotations, Purchases, Inventory & E-Way Bill while blocking CMS/Settings/Staff/Audit', () => {
    const accountant = { role: 'accountant' as const };
    assert.equal(canEmployeeAccessModule(accountant, 'invoices'), true);
    assert.equal(canEmployeeAccessModule(accountant, 'quotations'), true);
    assert.equal(canEmployeeAccessModule(accountant, 'erp'), true);
    assert.equal(canEmployeeAccessModule(accountant, 'purchases'), true);
    assert.equal(canEmployeeAccessModule(accountant, 'eway-bill'), true);
    assert.equal(canEmployeeAccessModule(accountant, 'reports'), true);
    assert.equal(canEmployeeAccessModule(accountant, 'website'), false);
    assert.equal(canEmployeeAccessModule(accountant, 'settings'), false);
    assert.equal(canEmployeeAccessModule(accountant, 'staff'), false);
    assert.equal(canEmployeeAccessModule(accountant, 'audit'), false);
  });

  it('supports Super Admin granting custom permissions and restricting specific modules', () => {
    const customSales = {
      role: 'sales_manager' as const,
      permissions: resolveEffectivePermissions('sales_manager', ['reports.financial']),
      restrictedModules: ['orders'],
    };
    assert.equal(canEmployeeAccessModule(customSales, 'reports'), true);
    assert.equal(canEmployeeAccessModule(customSales, 'orders'), false);
    assert.equal(canEmployeeAccessModule({ role: 'customer' }, 'dashboard'), false);
  });
});

describe('GST Invoice & Quotation Calculations', () => {
  it('computes intra-state CGST + SGST with line discount, freight GST, round-off, and INR words', () => {
    const res = calculateDocumentLinesAndTotals(
      [
        {
          description: 'Four Burner Commercial Range',
          hsnCode: '84198120',
          quantity: 2,
          unit: 'Nos',
          rate: 48500,
          discountPercent: 10,
          gstRate: 18,
        },
      ],
      { isInterState: false, freightCharges: 2000, freightGstRate: 18 }
    );
    // Gross = 97000, discount = 9700, taxable items = 87300, + freight 2000 = 89300
    assert.equal(res.subtotal, 97000);
    assert.equal(res.discountTotal, 9700);
    assert.equal(res.taxableTotal, 89300);
    assert.equal(res.igstTotal, 0);
    assert.equal(res.cgstTotal, 8037);
    assert.equal(res.sgstTotal, 8037);
    assert.equal(res.totalGst, 16074);
    assert.equal(res.grandTotal, 105374);
    assert.ok(res.amountInWords.includes('One Lakh Five Thousand Three Hundred Seventy Four'));
  });

  it('computes inter-state IGST accurately and extracts state codes', () => {
    assert.equal(resolveStateCode('Bihar'), '10');
    assert.equal(resolveStateCode('Delhi'), '07');
    assert.equal(extractStateCodeFromGstin('10AABCK4829E1Z7'), '10');

    const res = calculateDocumentLinesAndTotals(
      [
        {
          description: 'SS Work Table',
          hsnCode: '94032090',
          quantity: 1,
          unit: 'Nos',
          rate: 12500,
          gstRate: 18,
        },
      ],
      { isInterState: true }
    );
    assert.equal(res.cgstTotal, 0);
    assert.equal(res.sgstTotal, 0);
    assert.equal(res.igstTotal, 2250);
    assert.equal(res.grandTotal, 14750);
  });
});

describe('E-Way Bill Payload Validation', () => {
  const defaultRules = {
    gstConsignmentThresholdInr: 50000,
    requireVehicleForRoad: true,
    enforceSixDigitPin: true,
    allowManualPortalFallback: true,
    updatedAt: '2026-01-01',
    updatedBy: 'Super Admin',
  };

  it('validates complete Road E-Way Bill payload and warns when below configurable threshold', () => {
    const validRes = validateEWayBillPayload(
      {
        invoiceNumber: 'KK/2026-27/0051',
        invoiceDate: '2026-11-28',
        supplierGstin: '10AABCK4829E1Z7',
        recipientGstin: '24AADCR4567E1Z5',
        goodsDescription: 'Four Burner Commercial Range',
        hsnCode: '84198120',
        quantity: 1,
        taxableValue: 40000,
        totalInvoiceValue: 47200,
        fromAddress: 'Harprasad, Jandaha, Vaishali, Bihar',
        fromPinCode: '844505',
        toAddress: 'SG Highway, Ahmedabad, Gujarat',
        toPinCode: '380054',
        approxDistanceKm: 1520,
        transportMode: 'Road',
        vehicleNumber: 'BR01GA4521',
      },
      defaultRules
    );
    assert.equal(validRes.valid, true);
    assert.equal(validRes.warnings.length, 1);
  });

  it('rejects missing PIN, bad GSTIN, and missing Road vehicle/transporter', () => {
    const invalidRes = validateEWayBillPayload(
      {
        invoiceNumber: 'KK/2026-27/0052',
        invoiceDate: '2026-11-28',
        supplierGstin: 'INVALID',
        goodsDescription: 'Deep Freezer',
        hsnCode: '84185000',
        quantity: 1,
        taxableValue: 65000,
        totalInvoiceValue: 76700,
        fromAddress: 'Vaishali',
        fromPinCode: '8445',
        toAddress: 'Patna',
        toPinCode: '800001',
        approxDistanceKm: 45,
        transportMode: 'Road',
      },
      defaultRules
    );
    assert.equal(invalidRes.valid, false);
    assert.ok(invalidRes.errors.some((e) => e.includes('Supplier GSTIN')));
    assert.ok(invalidRes.errors.some((e) => e.includes('From) PIN')));
    assert.ok(invalidRes.errors.some((e) => e.includes('Vehicle Number')));
  });
});

describe('Accountant Financial Summary', () => {
  it('computes Today Sales, Monthly Sales, Receivables, Payables, and GST liability accurately', () => {
    const summary = computeAccountingFinancialSummary({
      nowDate: new Date('2026-11-28T10:00:00Z'),
      invoices: [
        {
          id: 'inv-1',
          invoiceNumber: 'KK/2026-27/01',
          invoiceDate: '2026-11-28',
          dueDate: '2026-12-10',
          customerName: 'A',
          companyName: 'A Co',
          email: 'a@a.com',
          phone: '9999999999',
          billingAddress: 'Patna',
          shippingAddress: 'Patna',
          placeOfSupply: 'Bihar',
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
          amountInWords: '',
          status: 'Partially Paid',
          paidAmount: 50000,
          bankDetails: { bankName: '', accountHolder: '', accountNumber: '', ifscCode: '', branch: '', upiId: '' },
        },
        {
          id: 'inv-cancelled',
          invoiceNumber: 'KK/2026-27/02',
          invoiceDate: '2026-11-28',
          dueDate: '2026-12-10',
          customerName: 'B',
          companyName: 'B Co',
          email: 'b@b.com',
          phone: '9999999999',
          billingAddress: 'Patna',
          shippingAddress: 'Patna',
          placeOfSupply: 'Bihar',
          isInterState: false,
          items: [],
          taxableTotal: 50000,
          cgstTotal: 4500,
          sgstTotal: 4500,
          igstTotal: 0,
          totalGst: 9000,
          freightCharges: 0,
          roundOff: 0,
          grandTotal: 59000,
          amountInWords: '',
          status: 'Cancelled',
          paidAmount: 0,
          bankDetails: { bankName: '', accountHolder: '', accountNumber: '', ifscCode: '', branch: '', upiId: '' },
        },
      ],
      orders: [],
      quotations: [
        {
          id: 'q1',
          quotationNumber: 'KK/QT/1',
          createdAt: '2026-11-28',
          validUntil: '2026-12-28',
          customerName: 'C',
          companyName: 'C Co',
          email: 'c@c.com',
          phone: '8888888888',
          billingAddress: '',
          shippingAddress: '',
          placeOfSupply: 'Bihar',
          isInterState: false,
          items: [],
          subtotal: 50000,
          discountAmount: 0,
          taxableAmount: 50000,
          cgstAmount: 4500,
          sgstAmount: 4500,
          igstAmount: 0,
          freightInstallationCharges: 0,
          grandTotal: 59000,
          status: 'Sent',
          paymentTerms: '',
          deliveryTerms: '',
          warrantyTerms: '',
        },
      ],
      purchaseOrders: [
        {
          id: 'po1',
          poNumber: 'PO-1',
          date: '2026-11-20',
          supplierId: 'sup-1',
          supplierName: 'Steel Co',
          items: [],
          taxableAmount: 40000,
          gstAmount: 7200,
          totalAmount: 47200,
          paidAmount: 20000,
          paymentStatus: 'Partially Paid',
          status: 'Completed',
          expectedDelivery: '2026-11-25',
        },
      ],
      expenses: [
        {
          id: 'exp-1',
          date: '2026-11-25',
          category: 'Factory Electricity & Power',
          description: 'Nov bill',
          amount: 12000,
          paidTo: 'NBPDCL',
          paymentMode: 'Bank Transfer',
        },
      ],
    });

    assert.equal(summary.todaySales, 118000);
    assert.equal(summary.monthlySales, 118000);
    assert.equal(summary.totalReceivables, 68000);
    assert.equal(summary.pendingInvoicesCount, 1);
    assert.equal(summary.totalPurchases, 47200);
    assert.equal(summary.totalPayables, 27200);
    assert.equal(summary.totalExpenses, 12000);
    assert.equal(summary.pendingQuotationsCount, 1);
    assert.equal(summary.netGstPayable, 10800);
  });
});
