import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultCentralPaymentSettings,
  buildTransactionsCsv,
  computeInvoicePayableSummary,
  computeOrderPayableSummary,
  computePaymentDashboardMetrics,
  computeQuotationPayableSummary,
  detectDuplicatePaymentReference,
  getActivePublicPaymentMethods,
  validateBankAccountInput,
  validatePartialPaymentAmount,
  validateQrUploadFile,
  validateRazorpayKeyModeMatch,
} from './centralPayment.ts';
import {
  computeRazorpayPaymentSignature,
  computeRazorpayWebhookSignature,
  decryptPaymentSecret,
  encryptPaymentSecret,
  maskCredentialKey,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../server/paymentCrypto.ts';
import { CentralPaymentService, type CentralPaymentDbBridge } from '../server/centralPaymentService.ts';
import { canEmployeeAccessModule, hasEmployeePermission } from './erpRbac.ts';
import type { CentralPaymentTransaction, Invoice, Quotation } from '../types/index.ts';
import { initialSettings } from '../data/initialData.ts';

test('Bank account validation enforces confirm account match, RBI IFSC format, and UPI format', () => {
  const mismatch = validateBankAccountInput({
    accountHolderName: 'KitchKraft Industries Pvt. Ltd.',
    bankName: 'ICICI Bank',
    branchName: 'Patna Main',
    accountNumber: '123456789012',
    confirmAccountNumber: '123456789099',
    ifscCode: 'ICIC0001234',
    upiId: 'kitchkraft@icici',
  });
  assert.equal(mismatch.valid, false);
  assert.ok(mismatch.errors.some((e) => e.includes('do not match')));

  const badIfsc = validateBankAccountInput({
    accountHolderName: 'KitchKraft Industries Pvt. Ltd.',
    bankName: 'ICICI Bank',
    branchName: 'Patna Main',
    accountNumber: '123456789012',
    confirmAccountNumber: '123456789012',
    ifscCode: 'INVALID123',
    upiId: 'not-a-upi',
  });
  assert.equal(badIfsc.valid, false);
  assert.ok(badIfsc.errors.some((e) => e.includes('IFSC')));
  assert.ok(badIfsc.errors.some((e) => e.includes('UPI')));

  const valid = validateBankAccountInput({
    accountHolderName: 'KitchKraft Industries Pvt. Ltd.',
    bankName: 'ICICI Bank',
    branchName: 'Patna Main',
    accountNumber: '123456789012',
    confirmAccountNumber: '123456789012',
    ifscCode: 'icic0001234',
    upiId: 'kitchkraft@icici',
    accountType: 'Current',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);
});

test('Company Payment QR upload validation accepts PNG/JPG/JPEG/WEBP and rejects unsupported/oversized files', () => {
  assert.equal(
    validateQrUploadFile({ fileName: 'company-qr.png', mimeType: 'image/png', sizeBytes: 42000 }).valid,
    true
  );
  assert.equal(
    validateQrUploadFile({ fileName: 'company-qr.webp', mimeType: 'image/webp', sizeBytes: 120000 }).valid,
    true
  );
  assert.equal(
    validateQrUploadFile({ fileName: 'script.svg', mimeType: 'image/svg+xml', sizeBytes: 1000 }).valid,
    false
  );
  assert.equal(
    validateQrUploadFile({ fileName: 'huge.png', mimeType: 'image/png', sizeBytes: 9 * 1024 * 1024 }).valid,
    false
  );
});

test('Razorpay credential encryption, masking, Test/Live mode enforcement, and HMAC-SHA256 verification', () => {
  // Default config has strictly empty credentials
  const defaults = buildDefaultCentralPaymentSettings();
  assert.equal(defaults.razorpay.keyIdEncrypted, '');
  assert.equal(defaults.razorpay.keySecretEncrypted, '');
  assert.equal(defaults.razorpay.webhookSecretEncrypted, '');
  assert.equal(defaults.razorpay.enabled, false);

  // AES-256-GCM round-trip
  const cipher = encryptPaymentSecret('secret_value_for_unit_test_123');
  assert.ok(cipher.startsWith('enc:v1:'));
  assert.notEqual(cipher, 'secret_value_for_unit_test_123');
  assert.equal(decryptPaymentSecret(cipher), 'secret_value_for_unit_test_123');

  // Masking hides middle characters
  assert.equal(maskCredentialKey('rzp_test_1234567890abcd'), 'rzp_test_••••abcd');

  // Test vs Live prefix enforcement
  assert.equal(validateRazorpayKeyModeMatch('rzp_test_abc123', 'live').valid, false);
  assert.equal(validateRazorpayKeyModeMatch('rzp_live_abc123', 'live').valid, true);
  assert.equal(validateRazorpayKeyModeMatch('rzp_live_abc123', 'test').valid, false);
  assert.equal(validateRazorpayKeyModeMatch('rzp_test_abc123', 'test').valid, true);

  // Payment signature verification
  const orderId = 'order_TestOrder001';
  const paymentId = 'pay_TestPayment001';
  const secret = 'unit_test_razorpay_secret';
  const validSig = computeRazorpayPaymentSignature(orderId, paymentId, secret);
  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret: secret,
    }),
    true
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: '0'.repeat(64),
      keySecret: secret,
    }),
    false
  );

  // Webhook signature verification against raw body
  const rawPayload = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId } } } });
  const webhookSecret = 'whsec_unit_test_secret';
  const whSig = computeRazorpayWebhookSignature(rawPayload, webhookSecret);
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: rawPayload,
      receivedSignature: whSig,
      webhookSecret,
    }),
    true
  );
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: rawPayload + ' ',
      receivedSignature: whSig,
      webhookSecret,
    }),
    false
  );
});

test('Razorpay checkout verification is bound to the authenticated order or document', async () => {
  const tx: CentralPaymentTransaction = {
    id: 'tx-bound',
    transactionId: 'KK-PAY-2026-00012',
    entityType: 'order',
    orderId: 'order-owned',
    customerName: 'Test Customer',
    customerEmail: 'customer@example.com',
    customerMobile: '9999999999',
    paymentMethodKey: 'razorpay_checkout',
    paymentMethodLabel: 'Razorpay Online Checkout',
    gateway: 'Razorpay',
    mode: 'test',
    razorpayOrderId: 'order_Razorpay123',
    amount: 100,
    currency: 'INR',
    paymentDate: '2026-12-10',
    submittedAt: '2026-12-10T00:00:00.000Z',
    paymentStatus: 'Unpaid',
    verificationStatus: 'Pending Verification',
    refundStatus: 'None',
    refundedAmount: 0,
    auditTrail: [],
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };
  const centralPaymentSettings = buildDefaultCentralPaymentSettings();
  centralPaymentSettings.razorpay.enabled = true;
  centralPaymentSettings.razorpay.keyIdEncrypted = encryptPaymentSecret('rzp_test_unit_key');
  centralPaymentSettings.razorpay.keySecretEncrypted = encryptPaymentSecret('unit_test_secret');
  centralPaymentSettings.methods.find((method) => method.key === 'razorpay_checkout')!.enabled = true;

  const data = {
    settings: initialSettings,
    orders: [],
    invoices: [],
    quotations: [],
    bankAccounts: [],
    centralPaymentSettings,
    centralPaymentTransactions: [tx],
  };
  const bridge: CentralPaymentDbBridge = {
    getData: () => data,
    persist: async () => {},
    addAuditLog: async () => undefined,
    recordAccountingReceipt: async () => undefined,
  };
  const payments = new CentralPaymentService(bridge);

  await assert.rejects(
    payments.verifyRazorpayCheckoutPayment({
      entityType: 'order',
      entityId: 'order-not-owned',
      razorpayOrderId: 'order_Razorpay123',
      razorpayPaymentId: 'pay_Razorpay123',
      razorpaySignature: 'unused',
    }),
    /does not belong to the requested order or document/
  );
});

test('Disabled or unconfigured payment methods are completely omitted from public checkout options', () => {
  const defaults = buildDefaultCentralPaymentSettings();
  const visibleWithoutQrOrRazorpay = getActivePublicPaymentMethods(defaults.methods, {
    hasActiveBankAccount: true,
    hasActivePaymentQr: false,
    razorpayReady: false,
  });
  assert.equal(visibleWithoutQrOrRazorpay.some((m) => m.key === 'company_bank_qr'), false);
  assert.equal(visibleWithoutQrOrRazorpay.some((m) => m.requiresRazorpay), false);
  assert.equal(visibleWithoutQrOrRazorpay.some((m) => m.key === 'bank_transfer'), true);

  const visibleWithQr = getActivePublicPaymentMethods(defaults.methods, {
    hasActiveBankAccount: true,
    hasActivePaymentQr: true,
    razorpayReady: false,
  });
  assert.equal(visibleWithQr[0].key, 'company_bank_qr');
});

test('Invoice partial payment always computes remaining balance and blocks overpayment', () => {
  const invoice = {
    grandTotal: 118000,
    paidAmount: 40000,
    depositAmount: 40000,
    status: 'Partially Paid' as const,
  } as Pick<Invoice, 'grandTotal' | 'paidAmount' | 'depositAmount' | 'deposit_amount' | 'status'>;

  const summary = computeInvoicePayableSummary(invoice, []);
  assert.equal(summary.verifiedPaidAmount, 40000);
  assert.equal(summary.remainingBalance, 78000);
  assert.equal(summary.status, 'Partially Paid');

  const overpay = validatePartialPaymentAmount({
    requestedAmount: 80000,
    remainingBalance: summary.remainingBalance,
    allowPartial: true,
  });
  assert.equal(overpay.valid, false);

  const validPartial = validatePartialPaymentAmount({
    requestedAmount: 30000,
    remainingBalance: summary.remainingBalance,
    allowPartial: true,
  });
  assert.equal(validPartial.valid, true);
  assert.equal(validPartial.payableAmount, 30000);
});

test('Quotation payment tracks advance receipts separately without converting quotation', () => {
  const quotation: Pick<Quotation, 'grandTotal' | 'paymentConfig' | 'advancePaidAmount'> = {
    grandTotal: 250000,
    advancePaidAmount: 0,
    paymentConfig: {
      enabled: true,
      mode: 'advance_percent',
      advancePercentage: 40,
      advanceAmount: 100000,
      bookingAmount: 0,
      customAmount: 0,
      paymentInstructions: '40% booking advance',
      showPaymentQr: true,
    },
  };

  const pendingTx: CentralPaymentTransaction = {
    id: 'tx-1',
    transactionId: 'KK-PAY-2026-00001',
    entityType: 'quotation',
    quotationId: 'qt-1',
    quotationNumber: 'KK/QT/2026-27/0001',
    customerName: 'Apex Foods',
    customerEmail: 'buyer@apex.in',
    customerMobile: '9876543210',
    paymentMethodKey: 'company_bank_qr',
    paymentMethodLabel: 'Company Bank / UPI QR',
    gateway: 'Company Bank QR',
    mode: 'live',
    utrReference: 'UTR123456789012',
    amount: 100000,
    currency: 'INR',
    paymentDate: '2026-12-06',
    submittedAt: '2026-12-06T08:00:00.000Z',
    paymentStatus: 'Verification Pending',
    verificationStatus: 'Pending Verification',
    refundStatus: 'None',
    refundedAmount: 0,
    isAdvanceReceipt: true,
    auditTrail: [],
    createdAt: '2026-12-06T08:00:00.000Z',
    updatedAt: '2026-12-06T08:00:00.000Z',
  };

  // Manual submission MUST stay Verification Pending (never auto-Paid)
  const beforeVerify = computeQuotationPayableSummary(quotation, [pendingTx]);
  assert.equal(beforeVerify.configuredPayableAmount, 100000);
  assert.equal(beforeVerify.verifiedAdvancePaid, 0);
  assert.equal(beforeVerify.pendingVerificationAmount, 100000);
  assert.equal(beforeVerify.status, 'Verification Pending');

  // After accounts verification
  const verifiedTx: CentralPaymentTransaction = {
    ...pendingTx,
    paymentStatus: 'Paid',
    verificationStatus: 'Verified',
    verifiedBy: 'Accounts',
  };
  const afterVerify = computeQuotationPayableSummary(quotation, [verifiedTx]);
  assert.equal(afterVerify.verifiedAdvancePaid, 100000);
  assert.equal(afterVerify.remainingAdvanceDue, 0);
  assert.equal(afterVerify.status, 'Paid');

  // Duplicate UTR check blocks reuse
  assert.ok(detectDuplicatePaymentReference([verifiedTx], { utrReference: 'utr123456789012' }));
});

test('Dashboard metrics segregate Test Mode from Live revenue and neutralize CSV formulas', () => {
  const now = new Date('2026-12-06T10:00:00.000Z');
  const livePaid: CentralPaymentTransaction = {
    id: 'tx-live',
    transactionId: 'KK-PAY-2026-00010',
    entityType: 'order',
    orderId: 'ord-1',
    orderNumber: 'KK-ORD-2026-010',
    customerName: '=HYPERLINK("http://evil")',
    customerEmail: 'cust@example.com',
    customerMobile: '9999999999',
    paymentMethodKey: 'company_bank_qr',
    paymentMethodLabel: 'Company Bank / UPI QR',
    gateway: 'Company Bank QR',
    mode: 'live',
    utrReference: 'UTR999888777666',
    amount: 50000,
    currency: 'INR',
    paymentDate: '2026-12-06',
    submittedAt: '2026-12-06T09:00:00.000Z',
    paymentStatus: 'Paid',
    verificationStatus: 'Verified',
    refundStatus: 'None',
    refundedAmount: 0,
    verifiedBy: 'Accounts',
    verifiedAt: '2026-12-06T09:30:00.000Z',
    auditTrail: [],
    createdAt: '2026-12-06T09:00:00.000Z',
    updatedAt: '2026-12-06T09:30:00.000Z',
  };
  const testModeTx: CentralPaymentTransaction = {
    ...livePaid,
    id: 'tx-test',
    transactionId: 'KK-PAY-2026-00011',
    gateway: 'Razorpay',
    paymentMethodKey: 'razorpay_checkout',
    mode: 'test',
    amount: 999999,
  };

  const orderSummary = computeOrderPayableSummary({ netPayable: 50000 }, [livePaid]);
  assert.equal(orderSummary.status, 'Paid');
  assert.equal(orderSummary.remainingBalance, 0);

  const metrics = computePaymentDashboardMetrics({
    transactions: [livePaid, testModeTx],
    invoices: [],
    quotations: [],
    refunds: [],
    now,
  });
  assert.equal(metrics.totalPaymentsReceived, 50000);
  assert.equal(metrics.companyBankQrCollections, 50000);
  assert.equal(metrics.razorpayCollections, 0);
  assert.equal(metrics.testModeTransactionsCount, 1);

  const csv = buildTransactionsCsv([livePaid]);
  assert.ok(csv.includes(`"'=HYPERLINK(`));
});

test('RBAC strictly restricts payment secrets/config to Super Admin, verification/refunds to Accounts/Super Admin, and view/links to Sales Manager', () => {
  const superAdmin = { role: 'super_admin' as const };
  const accounts = { role: 'accountant' as const };
  const salesManager = { role: 'sales_manager' as const };

  assert.equal(hasEmployeePermission(superAdmin, 'payments.config'), true);
  assert.equal(canEmployeeAccessModule(superAdmin, 'pay-razorpay-settings'), true);

  assert.equal(hasEmployeePermission(accounts, 'payments.config'), false);
  assert.equal(canEmployeeAccessModule(accounts, 'pay-razorpay-settings'), false);
  assert.equal(canEmployeeAccessModule(accounts, 'pay-bank-settings'), false);
  assert.equal(hasEmployeePermission(accounts, 'payments.verify'), true);
  assert.equal(hasEmployeePermission(accounts, 'payments.refund'), true);
  assert.equal(canEmployeeAccessModule(accounts, 'pay-transactions'), true);

  assert.equal(hasEmployeePermission(salesManager, 'payments.config'), false);
  assert.equal(hasEmployeePermission(salesManager, 'payments.verify'), false);
  assert.equal(hasEmployeePermission(salesManager, 'payments.refund'), false);
  assert.equal(hasEmployeePermission(salesManager, 'payments.view'), true);
  assert.equal(hasEmployeePermission(salesManager, 'payments.links'), true);
  assert.equal(canEmployeeAccessModule(salesManager, 'pay-refunds'), false);
  assert.equal(canEmployeeAccessModule(salesManager, 'pay-transactions'), true);
});
