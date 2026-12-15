import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInvoiceDeliverySummary,
  createDocumentSnapshot,
  formatCompanyAddressForHeader,
  formatSeriesDocumentNumber,
  getDefaultBankAccounts,
  getDefaultDocumentNumbering,
  getDefaultDocumentTemplates,
  getDefaultTermsTemplates,
  isSafeDocumentImageUrl,
  pickApprovedSignature,
  resolveTaxTreatment,
} from './documentEngine';
import { calculateDocumentLinesAndTotals } from './erpRbac';
import { initialSettings } from '../data/initialData';
import type {
  DeliveryChallan,
  DocumentSignatureAsset,
  DocumentStudioConfig,
  Invoice,
} from '../types';

describe('Document Studio Engine — Numbering, Tax, Partial Challans, Snapshots & Security', () => {
  it('formats Invoice, Quotation, and Delivery Challan series with FY and padding', () => {
    const refDate = new Date('2026-06-15T10:00:00.000Z'); // FY 2026-27
    const defaults = getDefaultDocumentNumbering();

    const invNo = formatSeriesDocumentNumber(
      { ...defaults.invoice, prefix: 'KK', separator: '/', financialYearFormat: 'YYYY-YY', paddingDigits: 4, nextSequence: 42 },
      undefined,
      refDate
    );
    assert.equal(invNo, 'KK/2026-27/0042');

    const qtNo = formatSeriesDocumentNumber(
      { ...defaults.quotation, prefix: 'KK-QT', separator: '-', financialYearFormat: 'YY-YY', paddingDigits: 3, nextSequence: 7 },
      undefined,
      refDate
    );
    assert.equal(qtNo, 'KK-QT-26-27-007');

    const dcNo = formatSeriesDocumentNumber(
      { prefix: 'KK/DC', separator: '/', includeFinancialYear: false, financialYearFormat: 'YYYY-YY', paddingDigits: 5, nextSequence: 12 },
      undefined,
      refDate
    );
    assert.equal(dcNo, 'KK/DC/00012');
  });

  it('resolves intra-state CGST+SGST, inter-state IGST, and exempt 0% tax modes accurately', () => {
    // Auto intra-state (Bihar -> Bihar)
    const intra = resolveTaxTreatment('auto', '10', '10');
    assert.equal(intra.isInterState, false);
    assert.equal(intra.isExempt, false);

    // Auto inter-state (Bihar -> Maharashtra)
    const inter = resolveTaxTreatment('auto', '10', '27');
    assert.equal(inter.isInterState, true);
    assert.equal(inter.isExempt, false);

    // Explicit IGST override
    const forcedIgst = resolveTaxTreatment('igst', '10', '10');
    assert.equal(forcedIgst.isInterState, true);
    assert.equal(forcedIgst.isExempt, false);

    // Exempt mode forces 0% GST even with 18% line items and preserves otherCharges
    const exempt = resolveTaxTreatment('exempt', '10', '10');
    assert.equal(exempt.isExempt, true);
    const totals = calculateDocumentLinesAndTotals(
      [
        {
          description: 'SS Work Table',
          hsnCode: '94032090',
          unit: 'Nos',
          quantity: 2,
          rate: 10000,
          gstRate: 18,
          discountPercent: 0,
        },
      ],
      {
        isInterState: exempt.isInterState,
        isExempt: exempt.isExempt,
        freightCharges: 1500,
        otherCharges: 500,
      }
    );
    assert.equal(totals.subtotal, 20000);
    assert.equal(totals.taxableTotal, 21500); // 20000 items + 1500 freight
    assert.equal(totals.totalGst, 0);
    assert.equal(totals.cgstTotal, 0);
    assert.equal(totals.sgstTotal, 0);
    assert.equal(totals.igstTotal, 0);
    assert.equal(totals.grandTotal, 22000); // 21500 + 500 otherCharges
  });

  it('computes partial and multi-challan delivery balances accurately while ignoring cancelled challans', () => {
    const invoice: Invoice = {
      id: 'inv-100',
      invoiceNumber: 'KK/2026-27/0100',
      invoiceDate: '2026-06-15',
      dueDate: '2026-06-30',
      customerName: 'Rahul Gupta',
      companyName: 'Royal Kitchen',
      email: 'rahul@example.com',
      phone: '9876543210',
      billingAddress: 'Gaya, Bihar',
      shippingAddress: 'Gaya, Bihar',
      placeOfSupply: 'Bihar',
      isInterState: false,
      items: [
        {
          sNo: 1,
          productId: 'p-range',
          description: '3 Burner Cooking Range',
          hsnCode: '84198190',
          quantity: 5,
          unit: 'Nos',
          rate: 30000,
          taxableValue: 150000,
          gstRate: 18,
          totalAmount: 177000,
        },
        {
          sNo: 2,
          productId: 'p-chiller',
          description: 'Vertical Deep Chiller',
          hsnCode: '84185000',
          quantity: 2,
          unit: 'Nos',
          rate: 50000,
          taxableValue: 100000,
          gstRate: 18,
          totalAmount: 118000,
        },
      ],
      taxableTotal: 250000,
      cgstTotal: 22500,
      sgstTotal: 22500,
      igstTotal: 0,
      totalGst: 45000,
      freightCharges: 0,
      roundOff: 0,
      grandTotal: 295000,
      amountInWords: 'Two Lakh Ninety Five Thousand Rupees Only',
      status: 'Unpaid',
      paidAmount: 0,
      bankDetails: {
        bankName: 'HDFC Bank',
        accountHolder: 'KitchKraft Industries Pvt. Ltd.',
        accountNumber: '1234567890',
        ifscCode: 'HDFC0001234',
        branch: 'Patna',
        upiId: 'kitchkraft@hdfc',
      },
    };

    // 0 challans -> Not Dispatched
    const emptySummary = computeInvoiceDeliverySummary(invoice, []);
    assert.equal(emptySummary.deliveryProgressStatus, 'Not Dispatched');
    assert.equal(emptySummary.totalInvoicedQty, 7);
    assert.equal(emptySummary.totalDeliveredQty, 0);
    assert.equal(emptySummary.totalRemainingQty, 7);

    // Partial challan 1 + 1 cancelled challan (must be ignored)
    const ch1: DeliveryChallan = {
      id: 'dc-1',
      challanNumber: 'KK/DC/2026-27/0001',
      invoiceId: 'inv-100',
      referenceInvoiceNo: 'KK/2026-27/0100',
      customerName: 'Rahul Gupta',
      billingAddress: 'Gaya',
      items: [
        { sNo: 1, productId: 'p-range', description: '3 Burner Cooking Range', hsnCode: '84198190', quantity: 3, unit: 'Nos' },
      ],
      totalQuantity: 3,
      status: 'Dispatched',
    };
    const chCancelled: DeliveryChallan = {
      ...ch1,
      id: 'dc-cancelled',
      challanNumber: 'KK/DC/2026-27/0002',
      status: 'Cancelled',
    };

    const partial = computeInvoiceDeliverySummary(invoice, [ch1, chCancelled]);
    assert.equal(partial.linkedChallans.length, 1);
    assert.equal(partial.deliveryProgressStatus, 'Partially Dispatched');
    assert.equal(partial.totalDeliveredQty, 3);
    assert.equal(partial.totalRemainingQty, 4);
    assert.equal(partial.items[0].remainingQuantity, 2);
    assert.equal(partial.items[1].remainingQuantity, 2);

    // Partial challan 2 completes remaining quantities
    const ch2: DeliveryChallan = {
      id: 'dc-3',
      challanNumber: 'KK/DC/2026-27/0003',
      invoiceId: 'inv-100',
      referenceInvoiceNo: 'KK/2026-27/0100',
      customerName: 'Rahul Gupta',
      billingAddress: 'Gaya',
      items: [
        { sNo: 1, productId: 'p-range', description: '3 Burner Cooking Range', hsnCode: '84198190', quantity: 2, unit: 'Nos' },
        { sNo: 2, productId: 'p-chiller', description: 'Vertical Deep Chiller', hsnCode: '84185000', quantity: 2, unit: 'Nos' },
      ],
      totalQuantity: 4,
      status: 'Delivered',
    };

    const full = computeInvoiceDeliverySummary(invoice, [ch1, chCancelled, ch2]);
    assert.equal(full.linkedChallans.length, 2);
    assert.equal(full.deliveryProgressStatus, 'Fully Dispatched');
    assert.equal(full.totalDeliveredQty, 7);
    assert.equal(full.totalRemainingQty, 0);
  });

  it('freezes historical document snapshots so later settings/template/bank mutations do not alter issued documents', () => {
    const liveSettings = { ...initialSettings, gstin: '10AAJCK7521N1ZF' };
    const safePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const studioConfig: DocumentStudioConfig = {
      templates: getDefaultDocumentTemplates(),
      signatures: [
        {
          id: 'sig-md',
          label: 'Managing Director',
          role: 'Managing Director',
          signerName: 'A. K. Singh',
          imageUrl: safePng,
          isStamp: false,
          isEnabled: true,
          isApproved: true,
          isDefaultFor: { invoice: true },
          position: 'right',
          widthPx: 140,
          heightPx: 54,
          uploadedBy: 'Super Admin',
          uploadedAt: '2026-06-01T00:00:00.000Z',
          updatedAt: '2026-06-01T00:00:00.000Z',
        },
      ],
      termsTemplates: getDefaultTermsTemplates(),
      bankAccounts: getDefaultBankAccounts(liveSettings),
      numbering: getDefaultDocumentNumbering(),
    };

    const snapshot = createDocumentSnapshot({
      documentType: 'invoice',
      documentNumber: 'KK/2026-27/0100',
      actorName: 'Accountant',
      settings: liveSettings,
      studioConfig,
    });

    // Mutate live settings, template colors, bank details, and signatures afterward
    liveSettings.gstin = '99MUTATED0000Z1';
    liveSettings.companyName = 'Changed Corp';
    studioConfig.templates[0].titleBarColor = '#000000';
    studioConfig.bankAccounts[0].accountNumber = '999999999999';
    studioConfig.signatures[0].isApproved = false;

    // Historical snapshot remains completely immutable
    assert.equal(snapshot.companyProfile.gstin, '10AAJCK7521N1ZF');
    assert.equal(snapshot.companyProfile.companyName, initialSettings.companyName);
    assert.equal(snapshot.template.titleBarColor, '#5B2C83');
    assert.notEqual(snapshot.bankAccount?.accountNumber, '999999999999');
    assert.equal(snapshot.signature?.id, 'sig-md');
    assert.equal(snapshot.pdfReference, 'KK_2026-27_0100.pdf');
  });

  it('blocks unapproved, disabled, and unsafe (XSS/SVG) signature URLs', () => {
    assert.equal(isSafeDocumentImageUrl('javascript:alert(1)'), false);
    assert.equal(isSafeDocumentImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
    assert.equal(isSafeDocumentImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
    assert.equal(isSafeDocumentImageUrl('https://cdn.kitchkraft.in/sig.png'), true);

    const assets: DocumentSignatureAsset[] = [
      {
        id: 'sig-unapproved',
        label: 'Unapproved Sig',
        role: 'Accountant',
        imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
        isEnabled: true,
        isApproved: false,
        isDefaultFor: { invoice: true },
        position: 'right',
        widthPx: 140,
        heightPx: 54,
        uploadedBy: 'Admin',
        uploadedAt: '',
        updatedAt: '',
      },
      {
        id: 'sig-disabled',
        label: 'Disabled Sig',
        role: 'Authorized Signatory',
        imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
        isEnabled: false,
        isApproved: true,
        isDefaultFor: { invoice: true },
        position: 'right',
        widthPx: 140,
        heightPx: 54,
        uploadedBy: 'Admin',
        uploadedAt: '',
        updatedAt: '',
      },
      {
        id: 'sig-xss',
        label: 'Unsafe SVG Sig',
        role: 'Authorized Signatory',
        imageUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
        isEnabled: true,
        isApproved: true,
        isDefaultFor: { invoice: true },
        position: 'right',
        widthPx: 140,
        heightPx: 54,
        uploadedBy: 'Admin',
        uploadedAt: '',
        updatedAt: '',
      },
    ];

    assert.equal(pickApprovedSignature(assets, 'invoice'), undefined);
    assert.equal(pickApprovedSignature(assets, 'invoice', 'sig-unapproved'), undefined);
    assert.equal(pickApprovedSignature(assets, 'invoice', 'sig-xss'), undefined);
  });

  it('formats company address cleanly without Mfg Unit label and uses updated corporate Tax Invoice palette defaults', () => {
    assert.equal(
      formatCompanyAddressForHeader(
        'Mfg. Unit: KitchKraft Industries Pvt. Ltd., Harprasad, Jandaha, Vaishali, Bihar-844505',
        'KitchKraft Industries Pvt. Ltd.'
      ),
      'Harprasad, Jandaha, Vaishali, Bihar - 844505'
    );
    assert.equal(
      formatCompanyAddressForHeader('Harprasad, Jandaha, Vaishali, Bihar-844505'),
      'Harprasad, Jandaha, Vaishali, Bihar - 844505'
    );

    const invoiceTpl = getDefaultDocumentTemplates().find((t) => t.documentType === 'invoice');
    assert.ok(invoiceTpl);
    assert.equal(invoiceTpl.titleBarColor, '#5B2C83');
    assert.equal(invoiceTpl.sectionHeaderColor, '#0F294D');
    assert.equal(invoiceTpl.tableHeaderColor, '#EEF3F9');
    assert.equal(invoiceTpl.tableHeaderTextColor, '#0F294D');
    assert.equal(invoiceTpl.totalHighlightColor, '#FEF3C7');
    assert.equal(invoiceTpl.fields.showPoNumber, false);
    assert.equal(invoiceTpl.fields.showTime, true);
    assert.equal(invoiceTpl.fields.showVehicleNumber, true);
  });

  it('freezes permanent verification QR code payload inside document snapshots', () => {
    const studioConfig: DocumentStudioConfig = {
      templates: getDefaultDocumentTemplates(),
      signatures: [],
      termsTemplates: getDefaultTermsTemplates(),
      bankAccounts: getDefaultBankAccounts(initialSettings),
      numbering: getDefaultDocumentNumbering(),
    };
    const qr = {
      verificationToken: 'test_token_1234567890abcdef',
      verificationUrl: 'https://www.kitchkraft.in/verify-invoice/test_token_1234567890abcdef',
      qrCodeDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      generatedAt: '2026-12-04T00:00:00.000Z',
    };
    const snap = createDocumentSnapshot({
      documentType: 'invoice',
      documentNumber: 'KK/INV/2026-27/0099',
      actorName: 'Accountant',
      settings: initialSettings,
      studioConfig,
      qrCode: qr,
    });
    assert.equal(snap.qrCode?.verificationToken, qr.verificationToken);
    assert.equal(snap.qrCode?.qrCodeDataUrl, qr.qrCodeDataUrl);
  });
});
