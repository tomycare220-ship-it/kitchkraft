import {
  CentralDocumentPaymentStatus,
  CentralPaymentGatewayName,
  CentralPaymentMethodKey,
  CentralPaymentMode,
  CentralPaymentSettings,
  CentralPaymentTransaction,
  CompanyBankAccount,
  CompanyBankAccountType,
  CompanyPaymentQr,
  DocumentPaymentDisplaySettings,
  Invoice,
  Order,
  PaymentDashboardMetrics,
  PaymentMethodControl,
  PaymentRefundRecord,
  Quotation,
  QuotationPaymentConfig,
  RazorpayGatewayStoredConfig,
  WebsiteSettings,
} from '../types';
import { resolveInvoiceDepositFields } from './invoiceDeposit';

export const ALLOWED_QR_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
export const ALLOWED_QR_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
export const MAX_QR_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export const VALID_ACCOUNT_TYPES: CompanyBankAccountType[] = [
  'Current',
  'Savings',
  'OD / CC',
  'Merchant Settlement',
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodControl[] = [
  {
    key: 'company_bank_qr',
    label: 'Company Bank / UPI QR',
    description: 'Scan KitchKraft verified company UPI/Bank QR code and submit UTR reference for accounts verification.',
    enabled: true,
    displayOrder: 1,
    requiresRazorpay: false,
  },
  {
    key: 'razorpay_checkout',
    label: 'Razorpay Online Checkout',
    description: 'Instant verified online payment via UPI, Credit/Debit Cards, NetBanking & Wallets (Razorpay).',
    enabled: false,
    displayOrder: 2,
    requiresRazorpay: true,
  },
  {
    key: 'razorpay_dynamic_qr',
    label: 'Razorpay Dynamic Payment QR',
    description: 'Single-use dynamic QR code pre-locked to the exact payable amount via Razorpay.',
    enabled: false,
    displayOrder: 3,
    requiresRazorpay: true,
  },
  {
    key: 'razorpay_payment_link',
    label: 'Razorpay Payment Link',
    description: 'Shareable Razorpay hosted payment link for orders, invoices, or quotation advances.',
    enabled: false,
    displayOrder: 4,
    requiresRazorpay: true,
  },
  {
    key: 'bank_transfer',
    label: 'Bank Transfer / NEFT / IMPS / RTGS',
    description: 'Direct NEFT, RTGS or IMPS settlement to the active KitchKraft corporate bank account.',
    enabled: true,
    displayOrder: 5,
    requiresRazorpay: false,
  },
  {
    key: 'manual_submission',
    label: 'Manual Payment Submission (UTR / Ref)',
    description: 'Submit UTR, cheque/DD reference, or bank transfer receipt for Accounts verification.',
    enabled: true,
    displayOrder: 6,
    requiresRazorpay: false,
  },
];

export const DEFAULT_DOCUMENT_PAYMENT_DISPLAY: DocumentPaymentDisplaySettings = {
  showQrInInvoicePdf: true,
  showQrInQuotationPdf: true,
  showBankDetails: true,
  showUpiId: true,
  showPaymentInstructions: true,
  showPaymentLink: true,
  showRemainingBalance: true,
  showPaymentStatus: true,
  invoicePaymentNotice:
    'Scan the official Company Payment QR or pay via NEFT/RTGS/IMPS for the exact Remaining Balance. Share UTR reference for prompt verification.',
  quotationPaymentNotice:
    'Any advance paid against this quotation is recorded strictly as a Quotation Advance Receipt and does not convert into a Tax Invoice until confirmed.',
  updatedAt: new Date().toISOString(),
  updatedBy: 'System',
};

export function buildDefaultRazorpayStoredConfig(): RazorpayGatewayStoredConfig {
  return {
    mode: 'test',
    enabled: false,
    keyIdEncrypted: '',
    keySecretEncrypted: '',
    webhookSecretEncrypted: '',
    accountReference: '',
    supportedMethods: ['upi', 'card', 'netbanking', 'wallet'],
    defaultCurrency: 'INR',
    displayName: 'KitchKraft Industries Online Payments',
    successUrl: '/portal?section=payments&status=success',
    failureUrl: '/portal?section=payments&status=failed',
    lastConnectionStatus: 'not_configured',
    lastConnectionMessage: 'Razorpay credentials not configured yet.',
    liveVerified: false,
    testVerified: false,
    webhookEndpointStatus: 'not_configured',
    updatedAt: new Date().toISOString(),
    updatedBy: 'System',
  };
}

export function buildDefaultCentralPaymentSettings(
  websiteSettings?: Partial<WebsiteSettings>
): CentralPaymentSettings {
  const now = new Date().toISOString();
  const initialBanks: CompanyBankAccount[] = [];

  if (websiteSettings?.bankName && websiteSettings?.accountNumber && websiteSettings?.ifscCode) {
    initialBanks.push({
      id: 'bank-primary-kitchkraft',
      accountHolderName: websiteSettings.accountHolder || websiteSettings.companyName || 'KitchKraft Industries Pvt. Ltd.',
      bankName: websiteSettings.bankName,
      branchName: websiteSettings.branch || 'Main Branch',
      accountNumber: websiteSettings.accountNumber,
      ifscCode: websiteSettings.ifscCode.toUpperCase(),
      accountType: 'Current',
      branchAddress: websiteSettings.city
        ? `${websiteSettings.branch || ''}, ${websiteSettings.city}, ${websiteSettings.state || ''}`.replace(/^,\s*/, '')
        : websiteSettings.branch || '',
      upiId: websiteSettings.upiId || '',
      displayName: `${websiteSettings.bankName} — Primary Corporate Account`,
      paymentInstructions:
        'Mention your Order No. / Invoice No. / Quotation No. in the payment remarks and submit the bank or UPI reference (8-30 letters or numbers) for verification.',
      isActive: true,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
      updatedBy: 'System',
    });
  }

  return {
    bankAccounts: initialBanks,
    paymentQrs: [],
    razorpay: buildDefaultRazorpayStoredConfig(),
    methods: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m })),
    documentDisplay: { ...DEFAULT_DOCUMENT_PAYMENT_DISPLAY, updatedAt: now },
    updatedAt: now,
    updatedBy: 'System',
  };
}

export function buildDefaultQuotationPaymentConfig(grandTotal = 0): QuotationPaymentConfig {
  const pct = 50;
  return {
    enabled: true,
    mode: 'advance_percent',
    advancePercentage: pct,
    advanceAmount: roundInr((grandTotal * pct) / 100),
    bookingAmount: 0,
    customAmount: 0,
    paymentInstructions:
      'Pay the configured booking/advance amount to initiate order confirmation. Payment is recorded strictly as a Quotation Advance Receipt.',
    showPaymentQr: true,
  };
}

export function roundInr(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatInrAmount(value: number): string {
  return roundInr(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function isValidIfscCode(ifsc: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(ifsc || '').trim().toUpperCase());
}

export function isValidUpiId(upi: string): boolean {
  const v = String(upi || '').trim();
  if (!v) return true; // optional field
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(v);
}

export function validateBankAccountInput(input: {
  accountHolderName?: string;
  bankName?: string;
  branchName?: string;
  accountNumber?: string;
  confirmAccountNumber?: string;
  ifscCode?: string;
  accountType?: string;
  branchAddress?: string;
  upiId?: string;
  displayName?: string;
  paymentInstructions?: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const holder = String(input.accountHolderName || '').trim();
  const bank = String(input.bankName || '').trim();
  const branch = String(input.branchName || '').trim();
  const acc = String(input.accountNumber || '').replace(/\s+/g, '');
  const confirmAcc =
    input.confirmAccountNumber !== undefined
      ? String(input.confirmAccountNumber || '').replace(/\s+/g, '')
      : acc;
  const ifsc = String(input.ifscCode || '').trim().toUpperCase();
  const upi = String(input.upiId || '').trim();

  if (holder.length < 2) errors.push('Account Holder / Company Name is required.');
  if (bank.length < 2) errors.push('Bank Name is required.');
  if (branch.length < 2) errors.push('Branch Name is required.');
  if (!/^[0-9A-Za-z]{6,32}$/.test(acc)) {
    errors.push('Account Number must be 6–32 alphanumeric/numeric characters.');
  }
  if (acc !== confirmAcc) {
    errors.push('Account Number and Confirm Account Number do not match.');
  }
  if (!isValidIfscCode(ifsc)) {
    errors.push('IFSC Code must follow the 11-character RBI format (e.g. ICIC0001234).');
  }
  if (upi && !isValidUpiId(upi)) {
    errors.push('UPI ID / VPA format is invalid (expected name@bankhandle).');
  }
  if (input.accountType && !VALID_ACCOUNT_TYPES.includes(input.accountType as CompanyBankAccountType)) {
    errors.push('Invalid Account Type selected.');
  }

  return { valid: errors.length === 0, errors };
}

export function validateQrUploadFile(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): { valid: boolean; error?: string; ext?: string } {
  const name = String(params.fileName || '').toLowerCase();
  const mime = String(params.mimeType || '').toLowerCase();
  const extMatch = ALLOWED_QR_EXTENSIONS.find((ext) => name.endsWith(ext));

  if (!extMatch && !ALLOWED_QR_MIME_TYPES.includes(mime)) {
    return { valid: false, error: 'Only PNG, JPG, JPEG, or WEBP QR image files are supported.' };
  }
  if (params.sizeBytes <= 0) {
    return { valid: false, error: 'Uploaded QR image file is empty.' };
  }
  if (params.sizeBytes > MAX_QR_FILE_BYTES) {
    return { valid: false, error: 'QR image exceeds maximum allowed size of 5 MB.' };
  }
  const resolvedExt =
    extMatch ||
    (mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg');
  return { valid: true, ext: resolvedExt };
}

export function validateRazorpayKeyModeMatch(keyId: string, mode: CentralPaymentMode): {
  valid: boolean;
  error?: string;
} {
  const trimmed = String(keyId || '').trim();
  if (!trimmed) return { valid: false, error: 'Razorpay Key ID is required.' };
  if (mode === 'live' && !trimmed.startsWith('rzp_live_')) {
    return {
      valid: false,
      error: 'Live Mode requires a valid live Razorpay Key ID starting with "rzp_live_".',
    };
  }
  if (mode === 'test' && !trimmed.startsWith('rzp_test_')) {
    return {
      valid: false,
      error: 'Test Mode requires a valid test Razorpay Key ID starting with "rzp_test_".',
    };
  }
  return { valid: true };
}

export function getActivePublicPaymentMethods(
  methods: PaymentMethodControl[],
  options: {
    hasActiveBankAccount: boolean;
    hasActivePaymentQr: boolean;
    razorpayReady: boolean;
  }
): PaymentMethodControl[] {
  return [...(methods || [])]
    .filter((m) => {
      if (!m.enabled) return false;
      if (m.requiresRazorpay && !options.razorpayReady) return false;
      if (m.key === 'company_bank_qr' && !options.hasActivePaymentQr) return false;
      if (m.key === 'bank_transfer' && !options.hasActiveBankAccount) return false;
      return true;
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function computeOrderPayableSummary(
  order: Pick<Order, 'netPayable'>,
  transactions: CentralPaymentTransaction[]
): {
  totalAmount: number;
  verifiedPaidAmount: number;
  pendingVerificationAmount: number;
  remainingBalance: number;
  status: CentralDocumentPaymentStatus;
} {
  const totalAmount = roundInr(order.netPayable || 0);
  const relevant = (transactions || []).filter((t) => t.mode !== 'test' || t.paymentStatus !== 'Failed');
  const verifiedPaidAmount = roundInr(
    relevant
      .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
      .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0)
  );
  const pendingVerificationAmount = roundInr(
    relevant
      .filter(
        (t) =>
          t.verificationStatus === 'Pending Verification' ||
          t.paymentStatus === 'Verification Pending' ||
          t.paymentStatus === 'Payment Submitted'
      )
      .reduce((sum, t) => sum + (t.amount || 0), 0)
  );
  const refundedTotal = roundInr(
    relevant.reduce((sum, t) => sum + (t.refundedAmount || 0), 0)
  );

  const remainingBalance = Math.max(0, roundInr(totalAmount - verifiedPaidAmount));
  let status: CentralDocumentPaymentStatus = 'Unpaid';
  if (refundedTotal > 0 && verifiedPaidAmount <= 0 && totalAmount > 0) {
    status = 'Refunded';
  } else if (totalAmount > 0 && remainingBalance <= 0.01) {
    status = 'Paid';
  } else if (verifiedPaidAmount > 0 && remainingBalance > 0.01) {
    status = 'Partially Paid';
  } else if (pendingVerificationAmount > 0) {
    status = 'Verification Pending';
  }

  return {
    totalAmount,
    verifiedPaidAmount,
    pendingVerificationAmount,
    remainingBalance,
    status,
  };
}

export function computeInvoicePayableSummary(
  invoice: Pick<Invoice, 'grandTotal' | 'paidAmount' | 'depositAmount' | 'deposit_amount' | 'status'>,
  transactions: CentralPaymentTransaction[] = []
): {
  grandTotal: number;
  depositAmount: number;
  verifiedPaidAmount: number;
  pendingVerificationAmount: number;
  remainingBalance: number;
  status: CentralDocumentPaymentStatus;
} {
  const depositFields = resolveInvoiceDepositFields(invoice);
  const grandTotal = roundInr(invoice.grandTotal || 0);
  const txVerified = roundInr(
    transactions
      .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
      .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0)
  );
  // When verified ledger rows exist they are the single source of truth.
  // Only fall back to the invoice's own legacy deposit/paid fields when the
  // ledger has no verified rows for this invoice (pre-ledger invoices).
  const hasVerifiedLedger = txVerified > 0;
  const verifiedPaidAmount = hasVerifiedLedger
    ? txVerified
    : roundInr(Math.max(depositFields.depositAmount, invoice.paidAmount || 0));
  const pendingVerificationAmount = roundInr(
    transactions
      .filter(
        (t) =>
          t.verificationStatus === 'Pending Verification' ||
          t.paymentStatus === 'Verification Pending' ||
          t.paymentStatus === 'Payment Submitted'
      )
      .reduce((sum, t) => sum + (t.amount || 0), 0)
  );
  const refundedTotal = roundInr(
    transactions.reduce((sum, t) => sum + (t.refundedAmount || 0), 0)
  );

  const remainingBalance = Math.max(0, roundInr(grandTotal - verifiedPaidAmount));

  let status: CentralDocumentPaymentStatus = 'Unpaid';
  if (invoice.status === 'Cancelled') {
    status = 'Cancelled';
  } else if (refundedTotal > 0 && verifiedPaidAmount <= 0) {
    status = 'Refunded';
  } else if (grandTotal > 0 && remainingBalance <= 0.01) {
    status = 'Paid';
  } else if (verifiedPaidAmount > 0) {
    status = 'Partially Paid';
  } else if (pendingVerificationAmount > 0) {
    status = 'Verification Pending';
  }

  return {
    grandTotal,
    depositAmount: depositFields.depositAmount,
    verifiedPaidAmount,
    pendingVerificationAmount,
    remainingBalance,
    status,
  };
}

export function computeQuotationPayableSummary(
  quotation: Pick<Quotation, 'grandTotal' | 'paymentConfig' | 'advancePaidAmount'>,
  transactions: CentralPaymentTransaction[] = []
): {
  grandTotal: number;
  configuredPayableAmount: number;
  verifiedAdvancePaid: number;
  pendingVerificationAmount: number;
  remainingAdvanceDue: number;
  status: CentralDocumentPaymentStatus;
} {
  const grandTotal = roundInr(quotation.grandTotal || 0);
  const cfg = quotation.paymentConfig || buildDefaultQuotationPaymentConfig(grandTotal);

  let configuredPayableAmount = 0;
  if (cfg.mode === 'advance_percent') {
    const pct = Math.max(0, Math.min(100, Number(cfg.advancePercentage || 0)));
    configuredPayableAmount = roundInr((grandTotal * pct) / 100);
  } else if (cfg.mode === 'advance_amount') {
    configuredPayableAmount = roundInr(Math.max(0, Number(cfg.advanceAmount || 0)));
  } else if (cfg.mode === 'booking_amount') {
    configuredPayableAmount = roundInr(Math.max(0, Number(cfg.bookingAmount || 0)));
  } else {
    configuredPayableAmount = roundInr(Math.max(0, Number(cfg.customAmount || 0)));
  }
  if (configuredPayableAmount <= 0 && grandTotal > 0) {
    configuredPayableAmount = grandTotal;
  }
  if (grandTotal > 0 && configuredPayableAmount > grandTotal) {
    configuredPayableAmount = grandTotal;
  }

  const txVerified = roundInr(
    transactions
      .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
      .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0)
  );
  const verifiedAdvancePaid = roundInr(Math.max(quotation.advancePaidAmount || 0, txVerified));
  const pendingVerificationAmount = roundInr(
    transactions
      .filter(
        (t) =>
          t.verificationStatus === 'Pending Verification' ||
          t.paymentStatus === 'Verification Pending' ||
          t.paymentStatus === 'Payment Submitted'
      )
      .reduce((sum, t) => sum + (t.amount || 0), 0)
  );
  const remainingAdvanceDue = Math.max(0, roundInr(configuredPayableAmount - verifiedAdvancePaid));

  let status: CentralDocumentPaymentStatus = 'Unpaid';
  if (configuredPayableAmount > 0 && remainingAdvanceDue <= 0.01) {
    status = 'Paid';
  } else if (verifiedAdvancePaid > 0) {
    status = 'Partially Paid';
  } else if (pendingVerificationAmount > 0) {
    status = 'Verification Pending';
  }

  return {
    grandTotal,
    configuredPayableAmount,
    verifiedAdvancePaid,
    pendingVerificationAmount,
    remainingAdvanceDue,
    status,
  };
}

export function validatePartialPaymentAmount(params: {
  requestedAmount?: number;
  remainingBalance: number;
  allowPartial: boolean;
}): { valid: boolean; payableAmount: number; error?: string } {
  const remaining = roundInr(params.remainingBalance);
  if (remaining <= 0) {
    return { valid: false, payableAmount: 0, error: 'Document has no remaining balance to pay.' };
  }
  if (params.requestedAmount === undefined || params.requestedAmount === null) {
    return { valid: true, payableAmount: remaining };
  }
  const req = roundInr(params.requestedAmount);
  if (!Number.isFinite(req) || req <= 0) {
    return { valid: false, payableAmount: 0, error: 'Payment amount must be greater than ₹0.' };
  }
  if (!params.allowPartial && Math.abs(req - remaining) > 0.01) {
    return {
      valid: false,
      payableAmount: 0,
      error: `Exact payable amount of ₹${formatInrAmount(remaining)} is required.`,
    };
  }
  if (req > remaining + 0.01) {
    return {
      valid: false,
      payableAmount: 0,
      error: `Payment amount (₹${formatInrAmount(req)}) cannot exceed remaining balance (₹${formatInrAmount(remaining)}).`,
    };
  }
  return { valid: true, payableAmount: req };
}

export function detectDuplicatePaymentReference(
  existingTransactions: CentralPaymentTransaction[],
  candidate: {
    utrReference?: string;
    razorpayPaymentId?: string;
  }
): CentralPaymentTransaction | null {
  const utr = String(candidate.utrReference || '').trim().toUpperCase();
  const rzpPayId = String(candidate.razorpayPaymentId || '').trim();

  for (const tx of existingTransactions || []) {
    if (tx.paymentStatus === 'Failed' || tx.paymentStatus === 'Cancelled' || tx.verificationStatus === 'Rejected') {
      continue;
    }
    if (rzpPayId && tx.razorpayPaymentId && tx.razorpayPaymentId === rzpPayId) {
      return tx;
    }
    if (utr && tx.utrReference && tx.utrReference.trim().toUpperCase() === utr) {
      return tx;
    }
  }
  return null;
}

export function gatewayForMethod(methodKey: CentralPaymentMethodKey): CentralPaymentGatewayName {
  switch (methodKey) {
    case 'company_bank_qr':
      return 'Company Bank QR';
    case 'razorpay_checkout':
    case 'razorpay_dynamic_qr':
    case 'razorpay_payment_link':
      return 'Razorpay';
    case 'bank_transfer':
      return 'Bank Transfer';
    default:
      return 'Manual';
  }
}

export function labelForMethod(methodKey: CentralPaymentMethodKey): string {
  const found = DEFAULT_PAYMENT_METHODS.find((m) => m.key === methodKey);
  return found ? found.label : methodKey;
}

export function computePaymentDashboardMetrics(params: {
  transactions: CentralPaymentTransaction[];
  invoices: Invoice[];
  quotations: Quotation[];
  refunds: PaymentRefundRecord[];
  now?: Date;
}): PaymentDashboardMetrics {
  const now = params.now || new Date();
  const todayPrefix = now.toISOString().slice(0, 10);
  const monthPrefix = now.toISOString().slice(0, 7);

  const allTx = params.transactions || [];
  const testModeTransactionsCount = allTx.filter((t) => t.mode === 'test').length;
  // Strictly segregate live financial KPIs from Test Mode transactions
  const liveTx = allTx.filter((t) => t.mode !== 'test');

  const verifiedPaidTx = liveTx.filter(
    (t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected'
  );
  const pendingTx = liveTx.filter(
    (t) =>
      t.verificationStatus === 'Pending Verification' ||
      t.paymentStatus === 'Verification Pending' ||
      t.paymentStatus === 'Payment Submitted'
  );
  const failedTx = liveTx.filter((t) => t.paymentStatus === 'Failed' || t.verificationStatus === 'Rejected');

  const netCollected = (t: CentralPaymentTransaction) =>
    Math.max(0, roundInr((t.amount || 0) - (t.refundedAmount || 0)));

  const totalPaymentsReceived = roundInr(
    verifiedPaidTx.reduce((sum, t) => sum + netCollected(t), 0)
  );
  const todayCollections = roundInr(
    verifiedPaidTx
      .filter((t) => (t.verifiedAt || t.paymentDate || '').slice(0, 10) === todayPrefix)
      .reduce((sum, t) => sum + netCollected(t), 0)
  );
  const monthlyCollections = roundInr(
    verifiedPaidTx
      .filter((t) => (t.verifiedAt || t.paymentDate || '').slice(0, 7) === monthPrefix)
      .reduce((sum, t) => sum + netCollected(t), 0)
  );
  const razorpayCollections = roundInr(
    verifiedPaidTx
      .filter((t) => t.gateway === 'Razorpay')
      .reduce((sum, t) => sum + netCollected(t), 0)
  );
  const companyBankQrCollections = roundInr(
    verifiedPaidTx
      .filter((t) => t.gateway === 'Company Bank QR')
      .reduce((sum, t) => sum + netCollected(t), 0)
  );
  const bankTransferCollections = roundInr(
    verifiedPaidTx
      .filter((t) => t.gateway === 'Bank Transfer' || t.gateway === 'Manual')
      .reduce((sum, t) => sum + netCollected(t), 0)
  );

  // Invoice metrics from real DB invoices
  const activeInvoices = (params.invoices || []).filter(
    (inv) => !inv.isDraft && inv.status !== 'Draft' && inv.status !== 'Cancelled'
  );
  let partiallyPaidInvoicesCount = 0;
  let partiallyPaidInvoicesBalance = 0;
  let unpaidInvoicesCount = 0;
  let unpaidInvoicesBalance = 0;

  for (const inv of activeInvoices) {
    const invTx = liveTx.filter((t) => t.invoiceId === inv.id);
    const summary = computeInvoicePayableSummary(inv, invTx);
    if (summary.status === 'Partially Paid') {
      partiallyPaidInvoicesCount += 1;
      partiallyPaidInvoicesBalance = roundInr(partiallyPaidInvoicesBalance + summary.remainingBalance);
    } else if (summary.status === 'Unpaid' || summary.status === 'Verification Pending') {
      unpaidInvoicesCount += 1;
      unpaidInvoicesBalance = roundInr(unpaidInvoicesBalance + summary.remainingBalance);
    }
  }

  // Quotation pending advances
  const activeQuotations = (params.quotations || []).filter(
    (q) => q.status !== 'Rejected' && q.status !== 'Expired' && q.status !== 'Converted'
  );
  let pendingQuotationAdvancesCount = 0;
  let pendingQuotationAdvancesAmount = 0;
  for (const qt of activeQuotations) {
    if (qt.paymentConfig && qt.paymentConfig.enabled === false) continue;
    const qtTx = liveTx.filter((t) => t.quotationId === qt.id);
    const summary = computeQuotationPayableSummary(qt, qtTx);
    if (summary.remainingAdvanceDue > 0.01) {
      pendingQuotationAdvancesCount += 1;
      pendingQuotationAdvancesAmount = roundInr(
        pendingQuotationAdvancesAmount + summary.remainingAdvanceDue
      );
    }
  }

  const completedRefunds = (params.refunds || []).filter(
    (r) => r.mode !== 'test' && r.refundStatus === 'Refunded'
  );
  const refundsCount = completedRefunds.length;
  const refundsAmount = roundInr(completedRefunds.reduce((sum, r) => sum + (r.refundAmount || 0), 0));

  const reconciledCount = verifiedPaidTx.length;
  const unreconciledCount = pendingTx.length;

  const methodBreakdown = DEFAULT_PAYMENT_METHODS.map((m) => {
    const mTx = liveTx.filter((t) => t.paymentMethodKey === m.key);
    const verifiedAmt = roundInr(
      mTx
        .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
        .reduce((sum, t) => sum + netCollected(t), 0)
    );
    const pendingAmt = roundInr(
      mTx
        .filter(
          (t) =>
            t.verificationStatus === 'Pending Verification' ||
            t.paymentStatus === 'Verification Pending' ||
            t.paymentStatus === 'Payment Submitted'
        )
        .reduce((sum, t) => sum + (t.amount || 0), 0)
    );
    return {
      methodKey: m.key,
      label: m.label,
      count: mTx.length,
      verifiedAmount: verifiedAmt,
      pendingAmount: pendingAmt,
    };
  });

  return {
    totalPaymentsReceived,
    todayCollections,
    monthlyCollections,
    razorpayCollections,
    companyBankQrCollections,
    bankTransferCollections,
    pendingVerificationCount: pendingTx.length,
    pendingVerificationAmount: roundInr(pendingTx.reduce((sum, t) => sum + (t.amount || 0), 0)),
    partiallyPaidInvoicesCount,
    partiallyPaidInvoicesBalance,
    unpaidInvoicesCount,
    unpaidInvoicesBalance,
    pendingQuotationAdvancesCount,
    pendingQuotationAdvancesAmount,
    failedTransactionsCount: failedTx.length,
    refundsCount,
    refundsAmount,
    reconciledCount,
    unreconciledCount,
    testModeTransactionsCount,
    methodBreakdown,
    generatedAt: now.toISOString(),
  };
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) before writing CSV cells.
 */
export function sanitizeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  const escaped = text.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildTransactionsCsv(transactions: CentralPaymentTransaction[]): string {
  const headers = [
    'Transaction ID',
    'Receipt No',
    'Mode',
    'Website Order ID',
    'Invoice No',
    'Quotation No',
    'Customer Name',
    'Customer Mobile',
    'Customer Email',
    'Payment Method',
    'Gateway',
    'Razorpay Order ID',
    'Razorpay Payment ID',
    'UTR / UPI Ref',
    'Amount (INR)',
    'Payment Date',
    'Payment Status',
    'Verification Status',
    'Refund Status',
    'Refunded Amount (INR)',
    'Verified By',
    'Remarks',
  ];

  const rows = (transactions || []).map((t) =>
    [
      t.transactionId,
      t.receiptNumber || '',
      t.mode.toUpperCase(),
      t.orderNumber || '',
      t.invoiceNumber || '',
      t.quotationNumber || '',
      t.customerName,
      t.customerMobile,
      t.customerEmail,
      t.paymentMethodLabel,
      t.gateway,
      t.razorpayOrderId || '',
      t.razorpayPaymentId || '',
      t.utrReference || '',
      roundInr(t.amount).toFixed(2),
      t.paymentDate,
      t.paymentStatus,
      t.verificationStatus,
      t.refundStatus,
      roundInr(t.refundedAmount || 0).toFixed(2),
      t.verifiedBy || '',
      t.remarks || '',
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n');
}
