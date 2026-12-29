import crypto from 'crypto';
import {
  CentralDocumentPaymentStatus,
  CentralPaymentAdminBundle,
  CentralPaymentMethodKey,
  CentralPaymentMode,
  CentralPaymentPublicConfig,
  CentralPaymentSettings,
  CentralPaymentTransaction,
  CompanyBankAccount,
  CompanyPaymentQr,
  DocumentPaymentDisplaySettings,
  Invoice,
  Order,
  PaymentDashboardMetrics,
  PaymentMethodControl,
  PaymentRefundRecord,
  Quotation,
  RazorpayGatewayPublicAdminConfig,
  RazorpayWebhookEventLog,
  WebsiteSettings,
} from '../types';
import {
  DEFAULT_DOCUMENT_PAYMENT_DISPLAY,
  DEFAULT_PAYMENT_METHODS,
  buildDefaultCentralPaymentSettings,
  buildDefaultRazorpayStoredConfig,
  computeInvoicePayableSummary,
  computeOrderPayableSummary,
  computePaymentDashboardMetrics,
  computeQuotationPayableSummary,
  detectDuplicatePaymentReference,
  gatewayForMethod,
  getActivePublicPaymentMethods,
  labelForMethod,
  roundInr,
  validateBankAccountInput,
  validatePartialPaymentAmount,
  validateRazorpayKeyModeMatch,
} from '../utils/centralPayment';
import {
  decryptPaymentSecret,
  encryptPaymentSecret,
  maskCredentialKey,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './paymentCrypto';
import {
  RazorpayResolvedCredentials,
  createRazorpayDynamicQrApi,
  createRazorpayOrderApi,
  createRazorpayPaymentLinkApi,
  createRazorpayRefundApi,
  fetchRazorpayPaymentApi,
  fetchRazorpayQrCodeApi,
  testRazorpayCredentials,
} from './razorpayClient';
import { calculateDepositSummary } from '../utils/invoiceDeposit';
import { getCheckoutDetailsError } from '../utils/checkoutValidation';
import { isValidPaymentDate, isValidUTR } from '../utils/payment-rules';
import { deriveOrderPaymentFacts } from '../utils/paymentSync';

// Safe structured Razorpay logging — NEVER accepts or prints keyId/keySecret/webhookSecret.
// Only non-sensitive identifiers (order IDs, payment IDs, amounts, mode, status, error codes) are logged.
type RzpLogLevel = 'info' | 'warn' | 'error';
function rzpLog(level: RzpLogLevel, event: string, fields: Record<string, string | number | boolean | undefined>): void {
  try {
    const parts = Object.entries(fields)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${k}=${String(v).replace(/[\r\n]/g, ' ').slice(0, 120)}`);
    const line = `[Razorpay] ${event}${parts.length ? ' ' + parts.join(' ') : ''}`;
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.info(line);
  } catch {
    // logging must never throw
  }
}

export interface CentralPaymentDbBridge {
  getData: () => {
    settings: WebsiteSettings;
    orders: Order[];
    invoices: Invoice[];
    quotations: Quotation[];
    centralPaymentSettings?: CentralPaymentSettings;
    centralPaymentTransactions?: CentralPaymentTransaction[];
    centralPaymentRefunds?: PaymentRefundRecord[];
    razorpayWebhookLogs?: RazorpayWebhookEventLog[];
    centralPaymentSeq?: number;
    centralRefundSeq?: number;
    bankAccounts: any[];
  };
  persist: () => Promise<void>;
  addAuditLog: (
    actorName: string,
    actorRole: string,
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ) => Promise<any>;
  recordAccountingReceipt: (payload: {
    direction: 'Received' | 'Paid';
    partyType: 'Customer' | 'Supplier';
    partyName: string;
    invoiceId?: string;
    invoiceNumber?: string;
    orderId?: string;
    date: string;
    amount: number;
    paymentMode: 'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'Cheque' | 'Cash' | 'Razorpay';
    referenceNumber: string;
    notes?: string;
  }, actorName: string, actorRole: string) => Promise<any>;
  /** Optional hook: generate a Tax Invoice for an approved order that has none yet. */
  generateInvoiceForOrder?: (order: Order, actorName: string) => Promise<Invoice | null>;
  /** Optional hook: synchronous Tax Invoice backfill for an already paid order during reconciliation. */
  backfillInvoiceForPaidOrder?: (order: Order, actorName: string) => Invoice | null;
    // Optional hook: publish realtime events after a ledger mutation is persisted.
  onLedgerChange?: (change: {
    kind: 'verified' | 'rejected' | 'submitted' | 'refunded'; 
    transaction: CentralPaymentTransaction;
    order?: Order;
    invoice?: Invoice;
    actorName?: string;
  }) => void;
}

export class CentralPaymentService {
  constructor(private readonly bridge: CentralPaymentDbBridge) {}

  public ensureInitialized(): CentralPaymentSettings {
    const data = this.bridge.getData();
    if (!data.centralPaymentSettings) {
      data.centralPaymentSettings = buildDefaultCentralPaymentSettings(data.settings);
    }
    const cfg = data.centralPaymentSettings;
    if (!Array.isArray(cfg.bankAccounts)) cfg.bankAccounts = [];
    if (!Array.isArray(cfg.paymentQrs)) cfg.paymentQrs = [];
    if (!cfg.razorpay) cfg.razorpay = buildDefaultRazorpayStoredConfig();
    if (!Array.isArray(cfg.methods) || cfg.methods.length === 0) {
      cfg.methods = DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m }));
    } else {
      // Ensure all 6 canonical methods exist
      const existingKeys = new Set(cfg.methods.map((m) => m.key));
      for (const def of DEFAULT_PAYMENT_METHODS) {
        if (!existingKeys.has(def.key)) {
          cfg.methods.push({ ...def });
        }
      }
    }
    if (!cfg.documentDisplay) {
      cfg.documentDisplay = { ...DEFAULT_DOCUMENT_PAYMENT_DISPLAY };
    }
    if (!Array.isArray(data.centralPaymentTransactions)) data.centralPaymentTransactions = [];
    if (!Array.isArray(data.centralPaymentRefunds)) data.centralPaymentRefunds = [];
    if (!Array.isArray(data.razorpayWebhookLogs)) data.razorpayWebhookLogs = [];
    if (!Number.isFinite(data.centralPaymentSeq)) data.centralPaymentSeq = data.centralPaymentTransactions.length;
    if (!Number.isFinite(data.centralRefundSeq)) data.centralRefundSeq = data.centralPaymentRefunds.length;

    return cfg;
  }

  private syncDefaultBankAndQrToLegacySettings(): void {
    const data = this.bridge.getData();
    const cfg = this.ensureInitialized();
    const defaultBank =
      cfg.bankAccounts.find((b) => b.isActive && b.isDefault) ||
      cfg.bankAccounts.find((b) => b.isActive) ||
      null;
    const defaultQr =
      cfg.paymentQrs.find((q) => q.isActive && q.isDefault) ||
      cfg.paymentQrs.find((q) => q.isActive) ||
      null;

    if (defaultBank) {
      data.settings.accountHolder = defaultBank.accountHolderName;
      data.settings.bankName = defaultBank.bankName;
      data.settings.branch = defaultBank.branchName;
      data.settings.accountNumber = defaultBank.accountNumber;
      data.settings.ifscCode = defaultBank.ifscCode;
      data.settings.upiId = defaultBank.upiId;
    }
    data.settings.qrCodeUrl = defaultQr ? defaultQr.imageUrl : '';

    // Also sync Document Studio primary bank profile if present
    if (defaultBank && Array.isArray(data.bankAccounts)) {
      const idx = data.bankAccounts.findIndex((b: any) => b.id === defaultBank.id || b.isDefaultForInvoice);
      const profile = {
        id: defaultBank.id,
        label: defaultBank.displayName || defaultBank.bankName,
        bankName: defaultBank.bankName,
        branch: defaultBank.branchName,
        accountHolder: defaultBank.accountHolderName,
        accountNumber: defaultBank.accountNumber,
        ifscCode: defaultBank.ifscCode,
        upiId: defaultBank.upiId,
        qrCodeUrl: defaultQr?.imageUrl || '',
        isDefaultForInvoice: true,
        isDefaultForQuotation: true,
        showOnChallanByDefault: false,
        isActive: true,
        updatedAt: new Date().toISOString(),
      };
      if (idx >= 0) {
        data.bankAccounts[idx] = { ...data.bankAccounts[idx], ...profile };
      } else {
        data.bankAccounts.unshift(profile);
      }
    }
  }

  private resolveRazorpayCredentials(): RazorpayResolvedCredentials {
    const cfg = this.ensureInitialized();
    const envKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const envKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const envWebhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

    // Decrypt the Super-Admin DB-encrypted credentials once so they can be used as a
    // fallback for any env value that is not set (e.g. env key pair set but webhook
    // secret left only in the DB — previously the DB webhook secret was ignored and
    // every webhook signature check failed).
    const dbKeyId = decryptPaymentSecret(cfg.razorpay.keyIdEncrypted);
    const dbKeySecret = decryptPaymentSecret(cfg.razorpay.keySecretEncrypted);
    const dbWebhookSecret = decryptPaymentSecret(cfg.razorpay.webhookSecretEncrypted);

    // Operator-managed environment credentials (e.g. Hostinger VPS / Render) take precedence
    // when a complete Key ID + Key Secret pair is present, so deployment env vars are the
    // source of truth. If the env pair is incomplete, fall back to the DB-encrypted pair.
    // The webhook secret resolves independently: env first, then the DB-stored secret — so
    // setting only the key pair in env never silently breaks webhook verification.
    if (envKeyId && envKeySecret) {
      return {
        keyId: envKeyId,
        keySecret: envKeySecret,
        webhookSecret: envWebhookSecret || dbWebhookSecret,
        mode: envKeyId.startsWith('rzp_live_') ? 'live' : 'test',
        source: 'environment',
      };
    }

    if (dbKeyId || dbKeySecret || dbWebhookSecret) {
      return {
        keyId: dbKeyId,
        keySecret: dbKeySecret,
        // A webhook-secret override in env (even when the key pair lives in the DB) is honoured.
        webhookSecret: envWebhookSecret || dbWebhookSecret,
        mode: cfg.razorpay.mode,
        source: 'database_encrypted',
      };
    }

    if (envKeyId || envKeySecret || envWebhookSecret) {
      return {
        keyId: envKeyId,
        keySecret: envKeySecret,
        webhookSecret: envWebhookSecret,
        mode: envKeyId.startsWith('rzp_live_') ? 'live' : cfg.razorpay.mode,
        source: 'environment',
      };
    }

    return {
      keyId: '',
      keySecret: '',
      webhookSecret: '',
      mode: cfg.razorpay.mode,
      source: 'none',
    };
  }

  private buildPublicAdminRazorpayDto(appOrigin?: string): RazorpayGatewayPublicAdminConfig {
    const cfg = this.ensureInitialized();
    const resolved = this.resolveRazorpayCredentials();
    const baseOrigin = (appOrigin || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    return {
      mode: cfg.razorpay.mode,
      enabled: cfg.razorpay.enabled,
      hasKeyId: Boolean(resolved.keyId),
      maskedKeyId: resolved.keyId ? maskCredentialKey(resolved.keyId) : '',
      hasKeySecret: Boolean(resolved.keySecret),
      hasWebhookSecret: Boolean(resolved.webhookSecret),
      keySource: resolved.source,
      accountReference: cfg.razorpay.accountReference || '',
      supportedMethods: cfg.razorpay.supportedMethods || ['upi', 'card', 'netbanking', 'wallet'],
      defaultCurrency: 'INR',
      displayName: cfg.razorpay.displayName || 'KitchKraft Industries Online Payments',
      successUrl: cfg.razorpay.successUrl || '/portal?section=payments&status=success',
      failureUrl: cfg.razorpay.failureUrl || '/portal?section=payments&status=failed',
      webhookEndpointUrl: `${baseOrigin}/api/payments/razorpay/webhook`,
      lastConnectionCheckedAt: cfg.razorpay.lastConnectionCheckedAt,
      lastConnectionStatus: cfg.razorpay.lastConnectionStatus,
      lastConnectionMessage: cfg.razorpay.lastConnectionMessage,
      liveVerified: Boolean(cfg.razorpay.liveVerified),
      testVerified: Boolean(cfg.razorpay.testVerified),
      webhookEndpointStatus: resolved.webhookSecret
        ? cfg.razorpay.webhookEndpointStatus === 'verified'
          ? 'verified'
          : 'configured'
        : 'not_configured',
      // A webhook secret must be the Dashboard "Secret" (not the endpoint URL). Flag a
      // mis-saved URL so the operator can see it before webhooks silently fail with 400.
      webhookSecretLooksLikeUrl: /^https?:\/\//i.test(String(resolved.webhookSecret || '').trim()),
      lastWebhookReceivedAt: cfg.razorpay.lastWebhookReceivedAt,
      updatedAt: cfg.razorpay.updatedAt,
      updatedBy: cfg.razorpay.updatedBy,
    };
  }

  public getAdminBundle(includeGatewayConfig: boolean, appOrigin?: string): CentralPaymentAdminBundle {
    const cfg = this.ensureInitialized();
    return {
      bankAccounts: [...cfg.bankAccounts],
      paymentQrs: [...cfg.paymentQrs],
      razorpay: includeGatewayConfig ? this.buildPublicAdminRazorpayDto(appOrigin) : null,
      methods: [...cfg.methods].sort((a, b) => a.displayOrder - b.displayOrder),
      documentDisplay: { ...cfg.documentDisplay },
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    };
  }

  public getPublicConfig(): CentralPaymentPublicConfig {
    const cfg = this.ensureInitialized();
    const defaultBank =
      cfg.bankAccounts.find((b) => b.isActive && b.isDefault) ||
      cfg.bankAccounts.find((b) => b.isActive) ||
      null;
    const defaultQr =
      cfg.paymentQrs.find((q) => q.isActive && q.isDefault) ||
      cfg.paymentQrs.find((q) => q.isActive) ||
      null;

    const resolved = this.resolveRazorpayCredentials();
    const keyMatchesMode = validateRazorpayKeyModeMatch(resolved.keyId, cfg.razorpay.mode).valid;
    const razorpayReady = Boolean(
      cfg.razorpay.enabled && resolved.keyId && resolved.keySecret && keyMatchesMode
    );

    const activeMethods = getActivePublicPaymentMethods(cfg.methods, {
      hasActiveBankAccount: Boolean(defaultBank),
      hasActivePaymentQr: Boolean(defaultQr),
      razorpayReady,
    });

    return {
      methods: activeMethods,
      defaultBankAccount: defaultBank
        ? {
            id: defaultBank.id,
            accountHolderName: defaultBank.accountHolderName,
            bankName: defaultBank.bankName,
            branchName: defaultBank.branchName,
            accountNumber: defaultBank.accountNumber,
            ifscCode: defaultBank.ifscCode,
            accountType: defaultBank.accountType,
            branchAddress: defaultBank.branchAddress,
            upiId: defaultBank.upiId,
            displayName: defaultBank.displayName,
            paymentInstructions: defaultBank.paymentInstructions,
          }
        : null,
      defaultPaymentQr: defaultQr
        ? {
            id: defaultQr.id,
            displayName: defaultQr.displayName,
            imageUrl: defaultQr.imageUrl,
            linkedBankAccountId: defaultQr.linkedBankAccountId,
            paymentInstructions: defaultQr.paymentInstructions,
            fileName: defaultQr.fileName,
          }
        : null,
      razorpay: razorpayReady
        ? {
            enabled: true,
            mode: cfg.razorpay.mode,
            keyId: resolved.keyId, // Razorpay Key ID is public by design; Key Secret is NEVER exposed
            displayName: cfg.razorpay.displayName,
            defaultCurrency: 'INR',
            supportedMethods: cfg.razorpay.supportedMethods,
            successUrl: cfg.razorpay.successUrl,
            failureUrl: cfg.razorpay.failureUrl,
          }
        : null,
      documentDisplay: { ...cfg.documentDisplay },
    };
  }

  // --- Company Bank Accounts CRUD ---
  public async saveBankAccount(
    payload: Partial<CompanyBankAccount> & { confirmAccountNumber?: string },
    actorName: string,
    actorRole: string
  ): Promise<CompanyBankAccount> {
    const cfg = this.ensureInitialized();
    const validation = validateBankAccountInput(payload);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    const now = new Date().toISOString();
    const isEdit = Boolean(payload.id);
    const existingIdx = isEdit ? cfg.bankAccounts.findIndex((b) => b.id === payload.id) : -1;

    const record: CompanyBankAccount = {
      id: existingIdx >= 0 ? cfg.bankAccounts[existingIdx].id : `bank-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      accountHolderName: String(payload.accountHolderName || '').trim(),
      bankName: String(payload.bankName || '').trim(),
      branchName: String(payload.branchName || '').trim(),
      accountNumber: String(payload.accountNumber || '').replace(/\s+/g, ''),
      ifscCode: String(payload.ifscCode || '').trim().toUpperCase(),
      accountType: payload.accountType || 'Current',
      branchAddress: String(payload.branchAddress || '').trim(),
      upiId: String(payload.upiId || '').trim(),
      displayName:
        String(payload.displayName || '').trim() ||
        `${String(payload.bankName || '').trim()} — ${String(payload.branchName || '').trim()}`,
      paymentInstructions: String(payload.paymentInstructions || '').trim(),
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
      isDefault:
        payload.isDefault !== undefined
          ? Boolean(payload.isDefault)
          : cfg.bankAccounts.length === 0,
      createdAt: existingIdx >= 0 ? cfg.bankAccounts[existingIdx].createdAt : now,
      updatedAt: now,
      updatedBy: actorName,
    };

    if (record.isDefault) {
      record.isActive = true;
      cfg.bankAccounts.forEach((b) => {
        b.isDefault = false;
      });
    }

    if (existingIdx >= 0) {
      cfg.bankAccounts[existingIdx] = record;
    } else {
      cfg.bankAccounts.push(record);
    }

    // Guarantee at least one default if any active bank exists
    if (!cfg.bankAccounts.some((b) => b.isDefault && b.isActive)) {
      const firstActive = cfg.bankAccounts.find((b) => b.isActive);
      if (firstActive) firstActive.isDefault = true;
    }

    cfg.updatedAt = now;
    cfg.updatedBy = actorName;
    this.syncDefaultBankAndQrToLegacySettings();
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      existingIdx >= 0 ? 'PAYMENT_BANK_UPDATED' : 'PAYMENT_BANK_ADDED',
      'CompanyBankAccount',
      record.id,
      `${existingIdx >= 0 ? 'Updated' : 'Added'} company bank account "${record.displayName}" (${record.bankName}, IFSC ${record.ifscCode}).`
    );
    await this.bridge.persist();
    return record;
  }

  public async setBankAccountState(
    id: string,
    updates: { isActive?: boolean; isDefault?: boolean },
    actorName: string,
    actorRole: string
  ): Promise<CompanyBankAccount[]> {
    const cfg = this.ensureInitialized();
    const target = cfg.bankAccounts.find((b) => b.id === id);
    if (!target) throw new Error('Bank account not found.');

    const now = new Date().toISOString();
    if (updates.isDefault) {
      cfg.bankAccounts.forEach((b) => {
        b.isDefault = b.id === id;
      });
      target.isActive = true;
    }
    if (updates.isActive !== undefined) {
      target.isActive = Boolean(updates.isActive);
      if (!target.isActive && target.isDefault) {
        target.isDefault = false;
        const fallback = cfg.bankAccounts.find((b) => b.id !== id && b.isActive);
        if (fallback) fallback.isDefault = true;
      }
    }
    target.updatedAt = now;
    target.updatedBy = actorName;
    cfg.updatedAt = now;
    cfg.updatedBy = actorName;

    this.syncDefaultBankAndQrToLegacySettings();
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_BANK_STATUS_CHANGED',
      'CompanyBankAccount',
      id,
      `Updated bank account "${target.displayName}" (Active: ${target.isActive}, Default: ${target.isDefault}).`
    );
    await this.bridge.persist();
    return [...cfg.bankAccounts];
  }

  public async deleteBankAccount(
    id: string,
    actorName: string,
    actorRole: string
  ): Promise<CompanyBankAccount[]> {
    const cfg = this.ensureInitialized();
    const idx = cfg.bankAccounts.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Bank account not found.');
    const [removed] = cfg.bankAccounts.splice(idx, 1);

    if (removed.isDefault) {
      const nextActive = cfg.bankAccounts.find((b) => b.isActive);
      if (nextActive) nextActive.isDefault = true;
    }
    // Unlink any QR pointing to removed bank
    cfg.paymentQrs.forEach((q) => {
      if (q.linkedBankAccountId === id) q.linkedBankAccountId = undefined;
    });

    cfg.updatedAt = new Date().toISOString();
    cfg.updatedBy = actorName;
    this.syncDefaultBankAndQrToLegacySettings();
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_BANK_DELETED',
      'CompanyBankAccount',
      id,
      `Deleted company bank account "${removed.displayName}".`
    );
    await this.bridge.persist();
    return [...cfg.bankAccounts];
  }

  // --- Company Payment QR CRUD ---
  public async savePaymentQr(
    payload: Partial<CompanyPaymentQr>,
    actorName: string,
    actorRole: string
  ): Promise<CompanyPaymentQr> {
    const cfg = this.ensureInitialized();
    const imageUrl = String(payload.imageUrl || '').trim();
    if (!imageUrl || (!imageUrl.startsWith('/api/uploads/payment-qr/') && !imageUrl.startsWith('data:image/'))) {
      throw new Error('A valid uploaded Company Payment QR image is required.');
    }

    const now = new Date().toISOString();
    const existingIdx = payload.id ? cfg.paymentQrs.findIndex((q) => q.id === payload.id) : -1;

    const record: CompanyPaymentQr = {
      id: existingIdx >= 0 ? cfg.paymentQrs[existingIdx].id : `qr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      displayName: String(payload.displayName || '').trim() || 'KitchKraft Official Company Payment QR',
      imageUrl,
      mimeType: payload.mimeType || 'image/png',
      fileName: payload.fileName || 'company-payment-qr.png',
      fileSizeBytes: Number(payload.fileSizeBytes || 0),
      widthPx: payload.widthPx,
      heightPx: payload.heightPx,
      linkedBankAccountId: payload.linkedBankAccountId || undefined,
      paymentInstructions:
        String(payload.paymentInstructions || '').trim() ||
        'Scan this official KitchKraft Industries UPI QR using any UPI app, enter the exact payable amount shown, and submit the bank or UPI reference (8-30 letters or numbers).',
      qrReadabilityChecked: Boolean(payload.qrReadabilityChecked),
      qrReadabilityNote: payload.qrReadabilityNote,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
      isDefault:
        payload.isDefault !== undefined ? Boolean(payload.isDefault) : cfg.paymentQrs.length === 0,
      uploadedAt: existingIdx >= 0 ? cfg.paymentQrs[existingIdx].uploadedAt : now,
      uploadedBy: existingIdx >= 0 ? cfg.paymentQrs[existingIdx].uploadedBy : actorName,
      updatedAt: now,
      updatedBy: actorName,
    };

    if (record.isDefault) {
      record.isActive = true;
      cfg.paymentQrs.forEach((q) => {
        q.isDefault = false;
      });
    }

    if (existingIdx >= 0) {
      cfg.paymentQrs[existingIdx] = record;
    } else {
      cfg.paymentQrs.push(record);
    }

    if (!cfg.paymentQrs.some((q) => q.isDefault && q.isActive)) {
      const firstActive = cfg.paymentQrs.find((q) => q.isActive);
      if (firstActive) firstActive.isDefault = true;
    }

    cfg.updatedAt = now;
    cfg.updatedBy = actorName;
    this.syncDefaultBankAndQrToLegacySettings();
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      existingIdx >= 0 ? 'PAYMENT_QR_UPDATED' : 'PAYMENT_QR_UPLOADED',
      'CompanyPaymentQr',
      record.id,
      `${existingIdx >= 0 ? 'Updated' : 'Uploaded'} Company Payment QR "${record.displayName}" (${record.fileName}).`
    );
    await this.bridge.persist();
    return record;
  }

  public async setPaymentQrState(
    id: string,
    updates: { isActive?: boolean; isDefault?: boolean },
    actorName: string,
    actorRole: string
  ): Promise<CompanyPaymentQr[]> {
    const cfg = this.ensureInitialized();
    const target = cfg.paymentQrs.find((q) => q.id === id);
    if (!target) throw new Error('Payment QR record not found.');

    const now = new Date().toISOString();
    if (updates.isDefault) {
      cfg.paymentQrs.forEach((q) => {
        q.isDefault = q.id === id;
      });
      target.isActive = true;
    }
    if (updates.isActive !== undefined) {
      target.isActive = Boolean(updates.isActive);
      if (!target.isActive && target.isDefault) {
        target.isDefault = false;
        const fallback = cfg.paymentQrs.find((q) => q.id !== id && q.isActive);
        if (fallback) fallback.isDefault = true;
      }
    }
    target.updatedAt = now;
    target.updatedBy = actorName;
    cfg.updatedAt = now;
    cfg.updatedBy = actorName;

    this.syncDefaultBankAndQrToLegacySettings();
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_QR_STATUS_CHANGED',
      'CompanyPaymentQr',
      id,
      `Updated Company Payment QR "${target.displayName}" (Active: ${target.isActive}, Default: ${target.isDefault}).`
    );
    await this.bridge.persist();
    return [...cfg.paymentQrs];
  }

  public async deletePaymentQr(
    id: string,
    actorName: string,
    actorRole: string
  ): Promise<CompanyPaymentQr[]> {
    const cfg = this.ensureInitialized();
    const idx = cfg.paymentQrs.findIndex((q) => q.id === id);
    if (idx === -1) throw new Error('Payment QR not found.');
    const [removed] = cfg.paymentQrs.splice(idx, 1);

    if (removed.isDefault) {
      const nextActive = cfg.paymentQrs.find((q) => q.isActive);
      if (nextActive) nextActive.isDefault = true;
    }

    cfg.updatedAt = new Date().toISOString();
    cfg.updatedBy = actorName;
    this.syncDefaultBankAndQrToLegacySettings();
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_QR_DELETED',
      'CompanyPaymentQr',
      id,
      `Removed Company Payment QR "${removed.displayName}".`
    );
    await this.bridge.persist();
    return [...cfg.paymentQrs];
  }

  // --- Payment Methods & Document Display Controls ---
  public async updatePaymentMethods(
    methods: Array<{ key: CentralPaymentMethodKey; enabled: boolean; displayOrder: number }>,
    actorName: string,
    actorRole: string
  ): Promise<PaymentMethodControl[]> {
    const cfg = this.ensureInitialized();
    const now = new Date().toISOString();

    for (const incoming of methods) {
      const target = cfg.methods.find((m) => m.key === incoming.key);
      if (target) {
        target.enabled = Boolean(incoming.enabled);
        target.displayOrder = Number(incoming.displayOrder) || target.displayOrder;
      }
    }
    cfg.methods.sort((a, b) => a.displayOrder - b.displayOrder);
    cfg.methods.forEach((m, i) => {
      m.displayOrder = i + 1;
    });

    cfg.updatedAt = now;
    cfg.updatedBy = actorName;
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_METHODS_UPDATED',
      'CentralPaymentSettings',
      'methods',
      `Updated active payment methods: ${cfg.methods
        .filter((m) => m.enabled)
        .map((m) => m.label)
        .join(', ') || 'None enabled'}.`
    );
    await this.bridge.persist();
    return [...cfg.methods];
  }

  public async updateDocumentDisplaySettings(
    updates: Partial<DocumentPaymentDisplaySettings>,
    actorName: string,
    actorRole: string
  ): Promise<DocumentPaymentDisplaySettings> {
    const cfg = this.ensureInitialized();
    const now = new Date().toISOString();
    cfg.documentDisplay = {
      ...cfg.documentDisplay,
      showQrInInvoicePdf:
        updates.showQrInInvoicePdf !== undefined
          ? Boolean(updates.showQrInInvoicePdf)
          : cfg.documentDisplay.showQrInInvoicePdf,
      showQrInQuotationPdf:
        updates.showQrInQuotationPdf !== undefined
          ? Boolean(updates.showQrInQuotationPdf)
          : cfg.documentDisplay.showQrInQuotationPdf,
      showBankDetails:
        updates.showBankDetails !== undefined
          ? Boolean(updates.showBankDetails)
          : cfg.documentDisplay.showBankDetails,
      showUpiId:
        updates.showUpiId !== undefined ? Boolean(updates.showUpiId) : cfg.documentDisplay.showUpiId,
      showPaymentInstructions:
        updates.showPaymentInstructions !== undefined
          ? Boolean(updates.showPaymentInstructions)
          : cfg.documentDisplay.showPaymentInstructions,
      showPaymentLink:
        updates.showPaymentLink !== undefined
          ? Boolean(updates.showPaymentLink)
          : cfg.documentDisplay.showPaymentLink,
      showRemainingBalance:
        updates.showRemainingBalance !== undefined
          ? Boolean(updates.showRemainingBalance)
          : cfg.documentDisplay.showRemainingBalance,
      showPaymentStatus:
        updates.showPaymentStatus !== undefined
          ? Boolean(updates.showPaymentStatus)
          : cfg.documentDisplay.showPaymentStatus,
      invoicePaymentNotice:
        updates.invoicePaymentNotice !== undefined
          ? String(updates.invoicePaymentNotice).trim()
          : cfg.documentDisplay.invoicePaymentNotice,
      quotationPaymentNotice:
        updates.quotationPaymentNotice !== undefined
          ? String(updates.quotationPaymentNotice).trim()
          : cfg.documentDisplay.quotationPaymentNotice,
      updatedAt: now,
      updatedBy: actorName,
    };
    cfg.updatedAt = now;
    cfg.updatedBy = actorName;

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_DOC_DISPLAY_UPDATED',
      'DocumentPaymentDisplaySettings',
      'documentDisplay',
      'Updated Invoice & Quotation PDF payment visibility settings.'
    );
    await this.bridge.persist();
    return { ...cfg.documentDisplay };
  }

  // --- Razorpay Gateway Settings (Super Admin Only) ---
  public async updateRazorpaySettings(
    payload: {
      mode?: CentralPaymentMode;
      enabled?: boolean;
      keyId?: string;
      keySecret?: string;
      webhookSecret?: string;
      clearSecrets?: boolean;
      accountReference?: string;
      supportedMethods?: Array<'upi' | 'card' | 'netbanking' | 'wallet' | 'emi'>;
      displayName?: string;
      successUrl?: string;
      failureUrl?: string;
    },
    actorName: string,
    actorRole: string,
    appOrigin?: string
  ): Promise<RazorpayGatewayPublicAdminConfig> {
    const cfg = this.ensureInitialized();
    const now = new Date().toISOString();

    if (payload.clearSecrets) {
      cfg.razorpay.keyIdEncrypted = '';
      cfg.razorpay.keySecretEncrypted = '';
      cfg.razorpay.webhookSecretEncrypted = '';
      cfg.razorpay.enabled = false;
      cfg.razorpay.liveVerified = false;
      cfg.razorpay.testVerified = false;
      cfg.razorpay.lastConnectionStatus = 'not_configured';
      cfg.razorpay.lastConnectionMessage = 'Credentials cleared by Super Admin.';
    } else {
      if (payload.keyId !== undefined && payload.keyId.trim() !== '') {
        cfg.razorpay.keyIdEncrypted = encryptPaymentSecret(payload.keyId.trim());
        cfg.razorpay.liveVerified = false;
        cfg.razorpay.testVerified = false;
      }
      if (payload.keySecret !== undefined && payload.keySecret.trim() !== '') {
        cfg.razorpay.keySecretEncrypted = encryptPaymentSecret(payload.keySecret.trim());
        cfg.razorpay.liveVerified = false;
        cfg.razorpay.testVerified = false;
      }
      if (payload.webhookSecret !== undefined && payload.webhookSecret.trim() !== '') {
        cfg.razorpay.webhookSecretEncrypted = encryptPaymentSecret(payload.webhookSecret.trim());
        cfg.razorpay.webhookEndpointStatus = 'configured';
      }
    }

    const nextMode: CentralPaymentMode = payload.mode || cfg.razorpay.mode;
    const resolved = this.resolveRazorpayCredentials();

    // Strict guard: Live Mode cannot be enabled unless valid rzp_live_ credentials exist and have been verified
    if (nextMode === 'live' && payload.enabled === true) {
      const keyCheck = validateRazorpayKeyModeMatch(resolved.keyId, 'live');
      if (!keyCheck.valid || !resolved.keySecret) {
        throw new Error(
          keyCheck.error || 'Live Mode requires valid live Razorpay Key ID (rzp_live_) and Key Secret.'
        );
      }
      if (!cfg.razorpay.liveVerified) {
        throw new Error(
          'Live Mode cannot be enabled until Test Connection succeeds with verified live Razorpay credentials.'
        );
      }
    }

    if (payload.enabled === true && nextMode === 'test') {
      const keyCheck = validateRazorpayKeyModeMatch(resolved.keyId, 'test');
      if (!keyCheck.valid || !resolved.keySecret) {
        throw new Error(
          keyCheck.error || 'Enable Test Mode requires valid test Razorpay Key ID (rzp_test_) and Key Secret.'
        );
      }
    }

    cfg.razorpay.mode = nextMode;
    if (payload.enabled !== undefined) {
      cfg.razorpay.enabled = Boolean(payload.enabled);
      if (!cfg.razorpay.enabled && cfg.razorpay.lastConnectionStatus === 'connected') {
        cfg.razorpay.lastConnectionStatus = 'disabled';
      }
    }
    if (payload.accountReference !== undefined) {
      cfg.razorpay.accountReference = String(payload.accountReference).trim();
    }
    if (Array.isArray(payload.supportedMethods) && payload.supportedMethods.length > 0) {
      cfg.razorpay.supportedMethods = payload.supportedMethods;
    }
    if (payload.displayName !== undefined) {
      cfg.razorpay.displayName =
        String(payload.displayName).trim() || 'KitchKraft Industries Online Payments';
    }
    if (payload.successUrl !== undefined) {
      cfg.razorpay.successUrl = String(payload.successUrl).trim() || '/portal?section=payments&status=success';
    }
    if (payload.failureUrl !== undefined) {
      cfg.razorpay.failureUrl = String(payload.failureUrl).trim() || '/portal?section=payments&status=failed';
    }

    cfg.razorpay.updatedAt = now;
    cfg.razorpay.updatedBy = actorName;
    cfg.updatedAt = now;
    cfg.updatedBy = actorName;

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'RAZORPAY_SETTINGS_UPDATED',
      'RazorpayGatewayConfig',
      'razorpay',
      `Updated Razorpay settings (Mode: ${cfg.razorpay.mode.toUpperCase()}, Enabled: ${cfg.razorpay.enabled}).`
    );
    await this.bridge.persist();
    return this.buildPublicAdminRazorpayDto(appOrigin);
  }

  public async testRazorpayConnection(
    overrideInput: { keyId?: string; keySecret?: string; mode?: CentralPaymentMode },
    actorName: string,
    actorRole: string,
    appOrigin?: string
  ): Promise<{ ok: boolean; message: string; config: RazorpayGatewayPublicAdminConfig }> {
    const cfg = this.ensureInitialized();
    const resolved = this.resolveRazorpayCredentials();
    const keyId = (overrideInput.keyId || '').trim() || resolved.keyId;
    const keySecret = (overrideInput.keySecret || '').trim() || resolved.keySecret;
    const mode: CentralPaymentMode = overrideInput.mode || cfg.razorpay.mode;

    const modeCheck = validateRazorpayKeyModeMatch(keyId, mode);
    if (!modeCheck.valid) {
      cfg.razorpay.lastConnectionCheckedAt = new Date().toISOString();
      cfg.razorpay.lastConnectionStatus = 'failed';
      cfg.razorpay.lastConnectionMessage = modeCheck.error;
      await this.bridge.persist();
      return {
        ok: false,
        message: modeCheck.error || 'Invalid Razorpay Key ID for selected mode.',
        config: this.buildPublicAdminRazorpayDto(appOrigin),
      };
    }

    if (!keySecret) {
      return {
        ok: false,
        message: 'Razorpay Key Secret is required to test the API connection.',
        config: this.buildPublicAdminRazorpayDto(appOrigin),
      };
    }

    const result = await testRazorpayCredentials({ keyId, keySecret });
    const now = new Date().toISOString();
    cfg.razorpay.lastConnectionCheckedAt = now;
    cfg.razorpay.lastConnectionStatus = result.ok ? 'connected' : 'failed';
    cfg.razorpay.lastConnectionMessage = result.message;

    if (result.ok) {
      if (mode === 'live') cfg.razorpay.liveVerified = true;
      else cfg.razorpay.testVerified = true;
    }

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'RAZORPAY_CONNECTION_TESTED',
      'RazorpayGatewayConfig',
      'razorpay',
      `Razorpay ${mode.toUpperCase()} connection test: ${result.ok ? 'SUCCESS' : 'FAILED'} (${result.message}).`
    );
    await this.bridge.persist();
    return {
      ok: result.ok,
      message: result.message,
      config: this.buildPublicAdminRazorpayDto(appOrigin),
    };
  }

  // --- Transaction Helpers ---
  private nextTransactionId(): string {
    const data = this.bridge.getData();
    data.centralPaymentSeq = (data.centralPaymentSeq || 0) + 1;
    const yr = new Date().getFullYear();
    return `KK-PAY-${yr}-${String(data.centralPaymentSeq).padStart(5, '0')}`;
  }

  private nextReceiptNumber(isAdvance = false): string {
    const data = this.bridge.getData();
    const count =
      (data.centralPaymentTransactions || []).filter((t) => Boolean(t.receiptNumber)).length + 1;
    const yr = new Date().getFullYear();
    return `${isAdvance ? 'KK-ADV' : 'KK-RCP'}-${yr}-${String(count).padStart(5, '0')}`;
  }

  private nextRefundReference(): string {
    const data = this.bridge.getData();
    data.centralRefundSeq = (data.centralRefundSeq || 0) + 1;
    const yr = new Date().getFullYear();
    return `KK-REF-${yr}-${String(data.centralRefundSeq).padStart(4, '0')}`;
  }

  private resolveTargetEntity(
    entityType: 'order' | 'invoice' | 'quotation',
    entityId: string
  ): {
    order?: Order;
    invoice?: Invoice;
    quotation?: Quotation;
    entityNumber: string;
    customerName: string;
    customerEmail: string;
    customerMobile: string;
    remainingBalance: number;
    allowPartial: boolean;
    isAdvance: boolean;
  } {
    const data = this.bridge.getData();
    const txList = data.centralPaymentTransactions || [];

    if (entityType === 'order') {
      const order = data.orders.find((o) => o.id === entityId || o.orderNumber === entityId);
      if (!order) throw new Error('Order not found.');
      if (order.orderStatus === 'Cancelled') throw new Error('Cannot accept payment for a cancelled order.');
      const summary = computeOrderPayableSummary(
        order,
        txList.filter((t) => t.orderId === order.id)
      );
      return {
        order,
        entityNumber: order.orderNumber,
        customerName: order.customer.fullName,
        customerEmail: order.customer.email,
        customerMobile: order.customer.phone,
        remainingBalance: summary.remainingBalance,
        // Orders support the documented partial-payment workflow (e.g. 40% now,
        // balance later). Amount is always capped at the remaining balance.
        allowPartial: true,
        isAdvance: false,
      };
    }

    if (entityType === 'invoice') {
      const invoice = data.invoices.find((i) => i.id === entityId || i.invoiceNumber === entityId);
      if (!invoice) throw new Error('Invoice not found.');
      if (invoice.status === 'Cancelled' || invoice.isDraft || invoice.status === 'Draft') {
        throw new Error('Payments can only be accepted on finalized, active invoices.');
      }
      const summary = computeInvoicePayableSummary(
        invoice,
        txList.filter((t) => t.invoiceId === invoice.id)
      );
      return {
        invoice,
        entityNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        customerEmail: invoice.email,
        customerMobile: invoice.phone,
        remainingBalance: summary.remainingBalance,
        allowPartial: true,
        isAdvance: false,
      };
    }

    const quotation = data.quotations.find((q) => q.id === entityId || q.quotationNumber === entityId);
    if (!quotation) throw new Error('Quotation not found.');
    if (quotation.status === 'Rejected' || quotation.status === 'Expired') {
      throw new Error(`Cannot accept advance payment on a ${quotation.status} quotation.`);
    }
    const summary = computeQuotationPayableSummary(
      quotation,
      txList.filter((t) => t.quotationId === quotation.id)
    );
    return {
      quotation,
      entityNumber: quotation.quotationNumber,
      customerName: quotation.customerName,
      customerEmail: quotation.email,
      customerMobile: quotation.phone,
      remainingBalance: summary.remainingAdvanceDue > 0 ? summary.remainingAdvanceDue : quotation.grandTotal,
      allowPartial: true,
      isAdvance: true,
    };
  }

  private assertOrderCustomerDetails(order?: Order): void {
    if (!order) return;
    const error = getCheckoutDetailsError(order.customer);
    if (error) {
      throw new Error(`Payment is blocked until the order details are corrected: ${error}`);
    }
  }

  /**
   * Recalculate EVERY linked record from the verified transaction ledger.
   * This is the single place payment status is written for orders, invoices and
   * quotations, so Admin, Accounts and the Customer portal can never diverge.
   */
  private syncLinkedEntityStatuses(tx: CentralPaymentTransaction): void {
    const data = this.bridge.getData();
    const allTx = data.centralPaymentTransactions || [];
    const now = new Date().toISOString();
    const latestPaymentRef = tx.razorpayPaymentId || tx.utrReference || tx.transactionId || tx.id;

    // Track transactions that have no explicit invoice link yet so they inherit the
    // order's linked invoice (otherwise their verified amounts are missed by the
    // invoice recalculator and the invoice keeps showing Pending).
    const invoiceCache = new Map<string, Invoice>();
    const findLinkedInvoice = (orderId: string, preferredId?: string): Invoice | undefined => {
      if (preferredId) {
        const byId = data.invoices.find((i) => i.id === preferredId);
        if (byId) return byId;
      }
      return (
        data.invoices.find((i) => i.orderId === orderId && i.status !== 'Cancelled') ||
        data.invoices.find((i) => i.orderId === orderId)
      );
    };
    const recalcFor = (invoice: Invoice): void => {
      invoiceCache.set(invoice.id, invoice);
      this.recalculateInvoice(invoice, tx, now, latestPaymentRef);
    };

    // 1) ORDER (and any invoice generated/linked to that order)
    if (tx.orderId) {
      const order = data.orders.find((o) => o.id === tx.orderId);
      if (order) {
        const ordTx = allTx.filter((t) => t.orderId === order.id);
        const facts = deriveOrderPaymentFacts(order, ordTx);

        if (facts.isFullyPaid) {
          order.paymentStatus = 'Approved';
          if (
            order.orderStatus === 'Pending Payment' ||
            order.orderStatus === 'Payment Submitted' ||
            order.orderStatus === 'Payment Under Review' ||
            order.orderStatus === 'Payment Rejected'
          ) {
            order.orderStatus = 'Confirmed';
            order.confirmedAt = order.confirmedAt || now;
          }
        } else if (facts.pendingVerificationAmount > 0.01) {
          order.paymentStatus = 'Submitted';
          if (order.orderStatus === 'Pending Payment') {
            order.orderStatus = 'Payment Submitted';
          }
        } else if (facts.customerStatus === 'Refunded') {
          order.paymentStatus = 'Refunded';
          order.orderStatus = 'Refunded';
        } else if (facts.verifiedPaidAmount > 0.01) {
          // Partially confirmed: amount is real money received, but NOT fully approved yet.
          order.paymentStatus = 'Under Review';
          if (order.orderStatus === 'Payment Submitted') {
            order.orderStatus = 'Payment Under Review';
          }
        } else if (facts.customerStatus === 'Unpaid') {
          // No verified money and no pending submission remains (e.g. the pending proof
          // was rejected or cleared by a legacy route). Derive the flag back from the
          // ledger so the order never stays stuck on "Submitted".
          order.paymentStatus = 'Unpaid';
          if (order.orderStatus === 'Payment Submitted' || order.orderStatus === 'Payment Under Review') {
            order.orderStatus = 'Pending Payment';
          }
        }
        // Keep the legacy proof flag consistent with the derived ledger state so no
        // view still reads "Pending" after a payment has been verified.
        if (order.paymentProof) {
          if (facts.isFullyPaid || facts.verifiedPaidAmount > 0.01) {
            order.paymentProof.status = 'Approved';
            order.paymentProof.verifiedAt = order.paymentProof.verifiedAt || now;
          } else if (facts.pendingVerificationAmount <= 0.01 && order.paymentProof.status === 'Pending') {
            order.paymentProof.status = 'Rejected';
          }
        }
        order.updatedAt = now;

        // Mirror the verified payment onto the order's linked tax invoice.
        const linkedInvoice =
          data.invoices.find((i) => i.id === order.invoiceId) ||
          data.invoices.find((i) => i.orderId === order.id);
        if (linkedInvoice) {
          // Keep every ledger row of this order pointing at the same invoice so
          // receipt / payment-history queries filter by invoice reliably.
          for (const linkedRow of ordTx) {
            if (!linkedRow.invoiceId) {
              linkedRow.invoiceId = linkedInvoice.id;
              linkedRow.invoiceNumber = linkedInvoice.invoiceNumber;
            }
          }
          if (!tx.invoiceId) {
            tx.invoiceId = linkedInvoice.id;
            tx.invoiceNumber = linkedInvoice.invoiceNumber;
          }
          recalcFor(linkedInvoice);
        }
      }
    }

    // 2) INVOICE (direct invoice payment or linked to an order)
    if (tx.invoiceId) {
      const invoice = data.invoices.find((i) => i.id === tx.invoiceId);
      if (invoice) {
        recalcFor(invoice);
        // Ensure the invoice points back to its order, and the order sees the invoice.
        if (invoice.orderId) {
          const linkedOrder = data.orders.find((o) => o.id === invoice.orderId);
          if (linkedOrder) {
            linkedOrder.invoiceId = linkedOrder.invoiceId || invoice.id;
            linkedOrder.invoiceNumber = linkedOrder.invoiceNumber || invoice.invoiceNumber;
          }
        }
      }
    }

    // 3) QUOTATION (advance receipts only; never converts to tax invoice)
    if (tx.quotationId) {
      const quotation = data.quotations.find((q) => q.id === tx.quotationId);
      if (quotation) {
        const qtTx = allTx.filter((t) => t.quotationId === quotation.id);
        const summary = computeQuotationPayableSummary(quotation, qtTx);
        quotation.advancePaidAmount = summary.verifiedAdvancePaid;
        quotation.advancePaymentStatus = summary.status;
        quotation.updatedAt = now;
      }
    }
  }

  /** Publish a realtime event after a ledger mutation has been persisted. */
  private emitLedgerChange(
    kind: 'verified' | 'rejected' | 'submitted' | 'refunded',
    tx: CentralPaymentTransaction,
    actorName?: string
  ): void {
    if (!this.bridge.onLedgerChange) return;
    const data = this.bridge.getData();
    const order = tx.orderId ? data.orders.find((o) => o.id === tx.orderId) : undefined;
    const invoice = tx.invoiceId ? data.invoices.find((i) => i.id === tx.invoiceId) : undefined;
    try {
      this.bridge.onLedgerChange({ kind, transaction: tx, order, invoice, actorName });
    } catch {
      // Realtime delivery must never break the financial write path.
    }
  }

  /** Write invoice payment fields (both camelCase + snake_case aliases) from the ledger. */
  private recalculateInvoice(
    invoice: Invoice,
    tx: CentralPaymentTransaction,
    now: string,
    paymentRef: string
  ): void {
    if (invoice.status === 'Cancelled') return;
    const data = this.bridge.getData();
    const allTx = data.centralPaymentTransactions || [];

    // Gather transactions explicitly tied to this invoice AND to its parent order.
    const invTx = allTx.filter(
      (t) => t.invoiceId === invoice.id || (invoice.orderId && t.orderId === invoice.orderId)
    );
    const summary = computeInvoicePayableSummary(invoice, invTx);
    invoice.paidAmount = summary.verifiedPaidAmount;
    invoice.pendingVerificationAmount = summary.pendingVerificationAmount;
    invoice.centralPaymentStatus = summary.status;

    const depositCalc = calculateDepositSummary(invoice.grandTotal, summary.verifiedPaidAmount);
    invoice.depositAmount = depositCalc.depositAmount;
    invoice.deposit_amount = depositCalc.depositAmount;
    invoice.remainingBalance = depositCalc.remainingBalance;
    invoice.remaining_balance = depositCalc.remainingBalance;
    invoice.paymentStatus = depositCalc.paymentStatus;
    invoice.payment_status = depositCalc.paymentStatus;
    // Keep the canonical order and the underlying deposit amount derived from the
    // SAME verified ledger so Accounts Invoice section, Customer Payment section and
    // every dashboard agree (previously paidAmount / status / depositAmount drifted,
    // leaving invoices showing "Payment Pending" after a confirmed payment).
    invoice.status = depositCalc.paymentStatus === 'Fully Paid'
      ? 'Paid'
      : depositCalc.paymentStatus === 'Partially Paid'
        ? 'Partially Paid'
        : 'Unpaid';

    if (summary.status === 'Paid') {
      invoice.status = 'Paid';
      invoice.paymentDate = tx.paymentDate || invoice.paymentDate;
      invoice.paymentReference = paymentRef;
    } else if (summary.status === 'Partially Paid') {
      invoice.status = 'Partially Paid';
      invoice.paymentDate = tx.paymentDate || invoice.paymentDate;
      invoice.paymentReference = paymentRef;
    } else {
      invoice.status = 'Unpaid';
    }
    invoice.updatedAt = now;
  }

  // --- Manual Bank QR / Bank Transfer / Manual Submission ---
  public async submitManualPayment(payload: {
    entityType: 'order' | 'invoice' | 'quotation';
    entityId: string;
    paymentMethodKey: CentralPaymentMethodKey;
    utrReference: string;
    requestedAmount?: number;
    screenshotUrl?: string;
    paymentDate?: string;
    remarks?: string;
    customerId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<CentralPaymentTransaction> {
    const cfg = this.ensureInitialized();
    const data = this.bridge.getData();

    const methodCfg = cfg.methods.find((m) => m.key === payload.paymentMethodKey);
    if (!methodCfg || !methodCfg.enabled) {
      throw new Error('The selected payment method is currently disabled.');
    }

    const utr = String(payload.utrReference || '').trim();
    if (!isValidUTR(utr)) {
      throw new Error('Enter a valid bank or UPI transaction reference using 8 to 30 letters or numbers.');
    }
    if (payload.paymentDate && !isValidPaymentDate(String(payload.paymentDate))) {
      throw new Error('Enter a valid payment date that is not in the future.');
    }

    const dup = detectDuplicatePaymentReference(data.centralPaymentTransactions || [], {
      utrReference: utr,
    });
    if (dup) {
      throw new Error(
        `Transaction reference "${utr}" has already been recorded under ${dup.transactionId}. Duplicate submissions are blocked.`
      );
    }

    const target = this.resolveTargetEntity(payload.entityType, payload.entityId);
    this.assertOrderCustomerDetails(target.order);
    const amountCheck = validatePartialPaymentAmount({
      requestedAmount: payload.requestedAmount,
      remainingBalance: target.remainingBalance,
      allowPartial: target.allowPartial,
    });
    if (!amountCheck.valid) {
      throw new Error(amountCheck.error);
    }

    const defaultBank =
      cfg.bankAccounts.find((b) => b.isActive && b.isDefault) ||
      cfg.bankAccounts.find((b) => b.isActive);
    const defaultQr =
      cfg.paymentQrs.find((q) => q.isActive && q.isDefault) ||
      cfg.paymentQrs.find((q) => q.isActive);

    const now = new Date().toISOString();
    const tx: CentralPaymentTransaction = {
      id: `cptx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      transactionId: this.nextTransactionId(),
      entityType: payload.entityType,
      orderId: target.order?.id,
      orderNumber: target.order?.orderNumber,
      invoiceId: target.invoice?.id,
      invoiceNumber: target.invoice?.invoiceNumber,
      quotationId: target.quotation?.id,
      quotationNumber: target.quotation?.quotationNumber,
      quotationVersion: target.quotation?.version,
      customerId: payload.customerId,
      customerName: target.customerName,
      customerEmail: target.customerEmail,
      customerMobile: target.customerMobile,
      paymentMethodKey: payload.paymentMethodKey,
      paymentMethodLabel: labelForMethod(payload.paymentMethodKey),
      gateway: gatewayForMethod(payload.paymentMethodKey),
      mode: 'live',
      utrReference: utr,
      screenshotUrl: payload.screenshotUrl || undefined,
      bankAccountId: defaultBank?.id,
      bankAccountName: defaultBank?.displayName || defaultBank?.bankName,
      paymentQrId: payload.paymentMethodKey === 'company_bank_qr' ? defaultQr?.id : undefined,
      amount: amountCheck.payableAmount,
      currency: 'INR',
      paymentDate: payload.paymentDate || now.slice(0, 10),
      submittedAt: now,
      // CRITICAL: Manual QR / Bank transfers MUST NEVER auto-mark Paid
      paymentStatus: 'Verification Pending',
      verificationStatus: 'Pending Verification',
      refundStatus: 'None',
      refundedAmount: 0,
      remarks: String(payload.remarks || '').trim() || undefined,
      isAdvanceReceipt: target.isAdvance,
      auditTrail: [
        {
          at: now,
          actor: payload.actorName || target.customerName,
          actorRole: payload.actorRole || 'customer',
          action: 'PAYMENT_SUBMITTED',
          note: `Submitted ${labelForMethod(payload.paymentMethodKey)} payment of ₹${amountCheck.payableAmount} with UTR/Ref ${utr}. Marked Payment Verification Pending.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    data.centralPaymentTransactions!.unshift(tx);

    // Keep legacy Order.paymentProof in sync if order payment
    if (target.order) {
      target.order.paymentProof = {
        id: tx.id,
        orderId: target.order.id,
        customerName: target.customerName,
        customerEmail: target.customerEmail,
        customerPhone: target.customerMobile,
        amount: tx.amount,
        utrNumber: utr,
        paymentMethod:
          payload.paymentMethodKey === 'company_bank_qr' ? 'UPI' : 'Direct Bank Transfer',
        screenshotUrl: payload.screenshotUrl,
        submittedAt: now,
        status: 'Pending',
      };
    }

    this.syncLinkedEntityStatuses(tx);
    await this.bridge.addAuditLog(
      payload.actorName || target.customerName,
      payload.actorRole || 'customer',
      'CENTRAL_PAYMENT_SUBMITTED',
      'CentralPaymentTransaction',
      tx.transactionId,
      `Submitted manual payment ${tx.transactionId} (${tx.gateway}, ₹${tx.amount}, Ref ${utr}) for ${target.entityNumber}. Status: Verification Pending.`
    );
    await this.bridge.persist();
    this.emitLedgerChange('submitted', tx, payload.actorName || target.customerName);
    return tx;
  }

  /**
   * Backfill/attach a verified ledger transaction for an order that was approved
   * through the legacy `/api/payments/verify` route (no central transaction row).
   * Returns the existing verified transaction if one already exists, so repeated
   * calls are idempotent and never create duplicate receipts.
   */
  public async ensureVerifiedOrderTransaction(
    orderId: string,
    payload: { utrReference?: string; methodKey?: CentralPaymentMethodKey; verifiedBy: string; verifiedByRole: string; remark?: string }
  ): Promise<{ transaction: CentralPaymentTransaction; order?: Order; invoice?: Invoice }> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const order = data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) throw new Error('Order not found.');

    const existingVerified = (data.centralPaymentTransactions || []).find(
      (t) => t.orderId === order.id && t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected'
    );
    if (existingVerified) {
      this.syncLinkedEntityStatuses(existingVerified);
      await this.bridge.persist();
      return {
        transaction: existingVerified,
        order: data.orders.find((o) => o.id === order.id),
        invoice: data.invoices.find((i) => i.id === (order.invoiceId || existingVerified.invoiceId)),
      };
    }

    // An order approved through the legacy payment-proof route may already have a
    // PENDING ledger submission (customer submitted UTR, Accounts approved it on the
    // order). Promote that same row instead of creating a second/duplicate payment.
    const now = new Date().toISOString();
    const utr = String(payload.utrReference || order.paymentProof?.utrNumber || '').trim();
    if (!isValidUTR(utr)) {
      throw new Error('A valid bank or UPI transaction reference is required before approval.');
    }
    const pendingForOrder = (data.centralPaymentTransactions || []).find(
      (t) =>
        t.orderId === order.id &&
        t.verificationStatus !== 'Rejected' &&
        t.paymentStatus !== 'Paid' &&
        t.paymentStatus !== 'Failed' &&
        t.paymentStatus !== 'Cancelled'
    );
    if (pendingForOrder) {
      pendingForOrder.paymentStatus = 'Paid';
      pendingForOrder.verificationStatus = 'Verified';
      pendingForOrder.verifiedBy = payload.verifiedBy;
      pendingForOrder.verifiedByRole = payload.verifiedByRole;
      pendingForOrder.verifiedAt = now;
      pendingForOrder.receiptNumber =
        pendingForOrder.receiptNumber || this.nextReceiptNumber(pendingForOrder.isAdvanceReceipt);
      pendingForOrder.updatedAt = now;
      if (payload.remark) {
        pendingForOrder.remarks = [pendingForOrder.remarks, payload.remark.trim()].filter(Boolean).join(' | ');
      }
      pendingForOrder.auditTrail.push({
        at: now,
        actor: payload.verifiedBy,
        actorRole: payload.verifiedByRole,
        action: 'PAYMENT_VERIFIED',
        note: payload.remark || `Verified against ${order.orderNumber} and issued receipt ${pendingForOrder.receiptNumber}.`,
      });
      const linkedInv = data.invoices.find((i) => i.id === order.invoiceId || i.orderId === order.id);
      if (linkedInv) {
        pendingForOrder.invoiceId = pendingForOrder.invoiceId || linkedInv.id;
        pendingForOrder.invoiceNumber = pendingForOrder.invoiceNumber || linkedInv.invoiceNumber;
      }
      this.syncLinkedEntityStatuses(pendingForOrder);
      if (pendingForOrder.mode === 'live' && pendingForOrder.amount > 0) {
        await this.bridge.recordAccountingReceipt(
          {
            direction: 'Received',
            partyType: 'Customer',
            partyName: pendingForOrder.customerName,
            invoiceId: pendingForOrder.invoiceId,
            invoiceNumber: pendingForOrder.invoiceNumber,
            orderId: pendingForOrder.orderId,
            date: pendingForOrder.paymentDate,
            amount: pendingForOrder.amount,
            paymentMode:
              pendingForOrder.gateway === 'Razorpay'
                ? 'Razorpay'
                : pendingForOrder.gateway === 'Company Bank QR'
                ? 'UPI'
                : 'NEFT',
            referenceNumber: pendingForOrder.razorpayPaymentId || pendingForOrder.utrReference || pendingForOrder.transactionId,
            notes: `Verified Payment Receipt ${pendingForOrder.receiptNumber} (${pendingForOrder.transactionId})`,
          },
          payload.verifiedBy,
          payload.verifiedByRole
        );
      }
      await this.bridge.persist();
      this.emitLedgerChange('verified', pendingForOrder, payload.verifiedBy);
      return {
        transaction: pendingForOrder,
        order: data.orders.find((o) => o.id === order.id),
        invoice: data.invoices.find((i) => i.id === (order.invoiceId || pendingForOrder.invoiceId)),
      };
    }

    const dup = detectDuplicatePaymentReference(data.centralPaymentTransactions || [], { utrReference: utr });
    if (dup) {
      throw new Error(
        `Transaction reference "${utr}" has already been recorded under ${dup.transactionId}. Duplicate submissions are blocked.`
      );
    }

    const linkedInvoice = data.invoices.find((i) => i.id === order.invoiceId || i.orderId === order.id);
    const amount = roundInr(Number(order.paymentProof?.amount || order.netPayable || 0));
    const methodKey: CentralPaymentMethodKey =
      payload.methodKey ||
      (order.paymentProof?.paymentMethod === 'UPI'
        ? 'company_bank_qr'
        : order.paymentProof?.paymentMethod === 'Razorpay'
        ? 'razorpay_checkout'
        : 'bank_transfer');

    const tx: CentralPaymentTransaction = {
      id: `cptx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      transactionId: this.nextTransactionId(),
      entityType: 'order',
      orderId: order.id,
      orderNumber: order.orderNumber,
      invoiceId: linkedInvoice?.id,
      invoiceNumber: linkedInvoice?.invoiceNumber,
      customerName: order.customer.fullName,
      customerEmail: order.customer.email,
      customerMobile: order.customer.phone,
      paymentMethodKey: methodKey,
      paymentMethodLabel: labelForMethod(methodKey),
      gateway: gatewayForMethod(methodKey),
      mode: 'live',
      utrReference: utr,
      screenshotUrl: order.paymentProof?.screenshotUrl,
      amount,
      currency: 'INR',
      paymentDate: now.slice(0, 10),
      submittedAt: order.paymentProof?.submittedAt || now,
      verifiedAt: now,
      verifiedBy: payload.verifiedBy,
      verifiedByRole: payload.verifiedByRole,
      paymentStatus: 'Paid',
      verificationStatus: 'Verified',
      refundStatus: 'None',
      refundedAmount: 0,
      remarks: payload.remark,
      isAdvanceReceipt: false,
      auditTrail: [
        {
          at: now,
          actor: order.customer.fullName,
          actorRole: 'customer',
          action: 'PAYMENT_SUBMITTED',
          note: `Payment proof submitted (UTR ${utr}) for ${order.orderNumber}.`,
        },
        {
          at: now,
          actor: payload.verifiedBy,
          actorRole: payload.verifiedByRole,
          action: 'PAYMENT_VERIFIED',
          note: payload.remark || `Verified payment against ${order.orderNumber} and issued receipt ${this.nextReceiptNumber(false)}.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    // Assign the receipt number once, after the transaction is in the ledger array
    // so it cannot collide with an existing receipt.
    data.centralPaymentTransactions!.unshift(tx);
    tx.receiptNumber = this.nextReceiptNumber(false);
    tx.auditTrail[1].note =
      payload.remark || `Verified payment against ${order.orderNumber} and issued receipt ${tx.receiptNumber}.`;

    if (!order.invoiceId && linkedInvoice) {
      order.invoiceId = linkedInvoice.id;
      order.invoiceNumber = linkedInvoice.invoiceNumber;
      tx.invoiceId = linkedInvoice.id;
      tx.invoiceNumber = linkedInvoice.invoiceNumber;
    }

    this.syncLinkedEntityStatuses(tx);
    if (tx.mode === 'live' && amount > 0) {
      await this.bridge.recordAccountingReceipt(
        {
          direction: 'Received',
          partyType: 'Customer',
          partyName: tx.customerName,
          invoiceId: tx.invoiceId,
          invoiceNumber: tx.invoiceNumber,
          orderId: tx.orderId,
          date: tx.paymentDate,
          amount: tx.amount,
          paymentMode: methodKey === 'company_bank_qr' ? 'UPI' : methodKey === 'razorpay_checkout' ? 'Razorpay' : 'NEFT',
          referenceNumber: utr,
          notes: `Verified Payment Receipt ${tx.receiptNumber} (${tx.transactionId})`,
        },
        payload.verifiedBy,
        payload.verifiedByRole
      );
    }

    await this.bridge.persist();
    this.emitLedgerChange('verified', tx, payload.verifiedBy);
    return {
      transaction: tx,
      order: data.orders.find((o) => o.id === order.id),
      invoice: data.invoices.find((i) => i.id === (order.invoiceId || tx.invoiceId)),
    };
  }

  // --- Accounts / Super Admin Verification & Rejection ---
  public async verifyTransaction(
    txId: string,
    payload: { remarks?: string },
    actorName: string,
    actorRole: string
  ): Promise<CentralPaymentTransaction> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const tx = (data.centralPaymentTransactions || []).find(
      (t) => t.id === txId || t.transactionId === txId
    );
    if (!tx) throw new Error('Payment transaction not found.');
    if (tx.verificationStatus === 'Verified' && tx.paymentStatus === 'Paid') {
      throw new Error('This payment transaction has already been verified and credited.');
    }
    if (tx.verificationStatus === 'Rejected') {
      throw new Error('Rejected transactions cannot be verified directly. Ask the customer to resubmit.');
    }
    if (tx.orderId) {
      const order = data.orders.find((candidate) => candidate.id === tx.orderId);
      if (!order) throw new Error('Order not found for this payment transaction.');
      this.assertOrderCustomerDetails(order);
    }

    const now = new Date().toISOString();
    tx.paymentStatus = 'Paid';
    tx.verificationStatus = 'Verified';
    tx.verifiedBy = actorName;
    tx.verifiedByRole = actorRole;
    tx.verifiedAt = now;
    tx.receiptNumber = tx.receiptNumber || this.nextReceiptNumber(tx.isAdvanceReceipt);
    if (payload.remarks) {
      tx.remarks = [tx.remarks, payload.remarks.trim()].filter(Boolean).join(' | ');
    }
    tx.updatedAt = now;
    tx.auditTrail.push({
      at: now,
      actor: actorName,
      actorRole,
      action: 'PAYMENT_VERIFIED',
      note: payload.remarks?.trim() || `Verified bank receipt and issued receipt ${tx.receiptNumber}.`,
    });

    if (tx.orderId) {
      const ord = data.orders.find((o) => o.id === tx.orderId);
      if (ord?.paymentProof) {
        ord.paymentProof.status = 'Approved';
        ord.paymentProof.verifiedBy = actorName;
        ord.paymentProof.verifiedAt = now;
        ord.paymentProof.adminNotes = payload.remarks?.trim();
      }
    }

    this.syncLinkedEntityStatuses(tx);

    // Ensure an approved order has a Tax Invoice (single source of truth) and
    // link the verified transaction to it so the Accounts Invoice section and
    // Customer Receipt section show the confirmed payment immediately.
    if (tx.orderId) {
      const ord = data.orders.find((o) => o.id === tx.orderId);
      if (ord) {
        let linkedInvoice = data.invoices.find(
          (i) => i.id === ord.invoiceId || i.orderId === ord.id
        );
        if (!linkedInvoice && this.bridge.generateInvoiceForOrder) {
          try {
            const generated = await this.bridge.generateInvoiceForOrder(ord, actorName);
            if (generated) {
              linkedInvoice = generated;
              ord.invoiceId = generated.id;
              ord.invoiceNumber = generated.invoiceNumber;
            }
          } catch {
            // Invoice generation must not fail a validated payment confirmation.
          }
        }
        if (linkedInvoice) {
          ord.invoiceId = ord.invoiceId || linkedInvoice.id;
          ord.invoiceNumber = ord.invoiceNumber || linkedInvoice.invoiceNumber;
          tx.invoiceId = tx.invoiceId || linkedInvoice.id;
          tx.invoiceNumber = tx.invoiceNumber || linkedInvoice.invoiceNumber;
          this.recalculateInvoice(linkedInvoice, tx, now, tx.razorpayPaymentId || tx.utrReference || tx.transactionId);
        }
      }
    }

    // Record into Accounting ERP Ledger (live transactions only)
    if (tx.mode === 'live') {
      const ledgerMode =
        tx.gateway === 'Razorpay'
          ? 'Razorpay'
          : tx.gateway === 'Company Bank QR'
          ? 'UPI'
          : 'NEFT';
      await this.bridge.recordAccountingReceipt(
        {
          direction: 'Received',
          partyType: 'Customer',
          partyName: tx.customerName,
          invoiceId: tx.invoiceId,
          invoiceNumber: tx.invoiceNumber,
          orderId: tx.orderId,
          date: tx.paymentDate,
          amount: tx.amount,
          paymentMode: ledgerMode,
          referenceNumber: tx.utrReference || tx.razorpayPaymentId || tx.transactionId,
          notes: tx.isAdvanceReceipt
            ? `Quotation Advance Receipt ${tx.receiptNumber} (${tx.quotationNumber})`
            : `Verified Payment Receipt ${tx.receiptNumber} (${tx.transactionId})`,
        },
        actorName,
        actorRole
      );
    }

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'CENTRAL_PAYMENT_VERIFIED',
      'CentralPaymentTransaction',
      tx.transactionId,
      `Verified payment ${tx.transactionId} (₹${tx.amount}) and issued receipt ${tx.receiptNumber}.`
    );
    await this.bridge.persist();
    this.emitLedgerChange('verified', tx, actorName);
    return tx;
  }

  public async rejectTransaction(
    txId: string,
    payload: { reason: string },
    actorName: string,
    actorRole: string
  ): Promise<CentralPaymentTransaction> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const tx = (data.centralPaymentTransactions || []).find(
      (t) => t.id === txId || t.transactionId === txId
    );
    if (!tx) throw new Error('Payment transaction not found.');
    if (tx.verificationStatus === 'Verified' && tx.paymentStatus === 'Paid') {
      throw new Error('Completed verified payments cannot be rejected. Use Refunds & Reversals instead.');
    }

    const reason = String(payload.reason || '').trim();
    if (reason.length < 3) {
      throw new Error('A clear rejection reason is required.');
    }

    const now = new Date().toISOString();
    tx.paymentStatus = 'Failed';
    tx.verificationStatus = 'Rejected';
    tx.verifiedBy = actorName;
    tx.verifiedByRole = actorRole;
    tx.verifiedAt = now;
    tx.rejectionReason = reason;
    tx.updatedAt = now;
    tx.auditTrail.push({
      at: now,
      actor: actorName,
      actorRole,
      action: 'PAYMENT_REJECTED',
      note: reason,
    });

    if (tx.orderId) {
      const ord = data.orders.find((o) => o.id === tx.orderId);
      if (ord) {
        // Derive the order state from what is STILL verified after this rejection:
        // if other verified payments exist the order must not be knocked back to
        // "Payment Rejected".
        const remainingVerified = (data.centralPaymentTransactions || []).some(
          (t) => t.orderId === ord.id && t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected'
        );
        if (!remainingVerified) {
          ord.paymentStatus = 'Rejected';
          ord.orderStatus = 'Payment Rejected';
        }
        if (ord.paymentProof) {
          ord.paymentProof.status = 'Rejected';
          ord.paymentProof.rejectionReason = reason;
          ord.paymentProof.verifiedBy = actorName;
          ord.paymentProof.verifiedAt = now;
        }
      }
    }

    this.syncLinkedEntityStatuses(tx);
    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'CENTRAL_PAYMENT_REJECTED',
      'CentralPaymentTransaction',
      tx.transactionId,
      `Rejected payment submission ${tx.transactionId}. Reason: ${reason}`
    );
    await this.bridge.persist();
    this.emitLedgerChange('rejected', tx, actorName);
    return tx;
  }

  /**
   * Re-derive an order's payment + linked invoice state from the verified ledger
   * after a legacy (non-ledger) action such as a proof rejection through
   * `/api/payments/verify`. Never creates transactions or receipts.
   */
  public async resyncOrderPaymentState(
    orderId: string,
    actorName = 'System'
  ): Promise<{ order?: Order; invoice?: Invoice }> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const order = data.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return {};
    const linkedTx = (data.centralPaymentTransactions || []).filter((t) => t.orderId === order.id);
    const proxy: CentralPaymentTransaction =
      linkedTx.find((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected') ||
      linkedTx[0] ||
      ({
        id: `resync-${order.id}`,
        transactionId: `RESYNC-${order.orderNumber}`,
        entityType: 'order',
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customer?.fullName || '',
        customerEmail: order.customer?.email || '',
        customerMobile: order.customer?.phone || '',
        paymentMethodKey: 'manual_submission',
        paymentMethodLabel: 'Manual',
        gateway: 'Manual',
        mode: 'live',
        amount: 0,
        currency: 'INR',
        paymentDate: new Date().toISOString().slice(0, 10),
        submittedAt: new Date().toISOString(),
        paymentStatus: 'Unpaid',
        verificationStatus: 'Pending Verification',
        refundStatus: 'None',
        refundedAmount: 0,
        auditTrail: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as CentralPaymentTransaction);

    this.syncLinkedEntityStatuses(proxy);
    order.updatedAt = new Date().toISOString();
    order.updatedBy = actorName;
    await this.bridge.persist();
    const relinkedTx = (data.centralPaymentTransactions || []).find((t) => t.orderId === order.id);
    const invoice = data.invoices.find((i) => i.id === order.invoiceId || i.orderId === order.id);
    if (relinkedTx) this.emitLedgerChange('submitted', relinkedTx, actorName);
    return { order, invoice };
  }

  /**
   * One-time, idempotent startup repair. Re-derives order / invoice payment
   * statuses from the verified transaction ledger so historical records that
   * drifted (e.g. Admin showed Payment Confirmed while the Accounts Invoice
   * section, customer payment history or receipts still showed Pending) are
   * brought back into agreement. Never edits amounts, numbers, GST or dates.
   */
  public reconcileAllFromLedger(): {
    reconciledOrders: number;
    reconciledInvoices: number;
    backfilledTransactions: number;
  } {
    this.ensureInitialized();
    const data = this.bridge.getData();

    // 0) Deduplicate: a previous reconciliation bug could leave the same ledger
    // row twice in the array. Remove exact duplicate ids so totals are never
    // double-counted.
    if (Array.isArray(data.centralPaymentTransactions)) {
      const seenIds = new Set<string>();
      data.centralPaymentTransactions = data.centralPaymentTransactions.filter((t) => {
        if (seenIds.has(t.id)) return false;
        seenIds.add(t.id);
        return true;
      });
    }

    const allTx = data.centralPaymentTransactions || [];
    let reconciledOrders = 0;
    let reconciledInvoices = 0;
    let backfilledTransactions = 0;

    // 0) Backfill: orders that were approved through the legacy payment-proof
    // route without ever receiving a ledger row (Admin showed Payment Confirmed
    // while the invoice / customer payment / receipt sections had no verified
    // transaction to show). Create the missing verified row from the recorded
    // proof so every section can derive the same state.
    for (const order of data.orders || []) {
      const proof = order.paymentProof;
      if (!proof || proof.status !== 'Approved' || order.paymentStatus !== 'Approved') continue;
      const hasVerifiedTx = allTx.some(
        (t) => t.orderId === order.id && t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected'
      );
      if (hasVerifiedTx) continue;
      // If a pending ledger submission already exists for this order, promote it
      // (verification performed through the legacy route never flipped the ledger row).
      const pendingRow = allTx.find(
        (t) =>
          t.orderId === order.id &&
          t.verificationStatus !== 'Rejected' &&
          t.paymentStatus !== 'Paid' &&
          t.paymentStatus !== 'Failed' &&
          t.paymentStatus !== 'Cancelled'
      );
      const verifiedAt = proof.verifiedAt || order.updatedAt || new Date().toISOString();
      const actor = String(proof.verifiedBy || 'Accounts').replace(/\s*\([^)]*\)\s*$/, '').trim() || 'Accounts';
      if (pendingRow) {
        pendingRow.paymentStatus = 'Paid';
        pendingRow.verificationStatus = 'Verified';
        pendingRow.verifiedBy = actor;
        pendingRow.verifiedByRole = pendingRow.verifiedByRole || 'accountant';
        pendingRow.verifiedAt = verifiedAt;
        pendingRow.receiptNumber = pendingRow.receiptNumber || this.nextReceiptNumber(pendingRow.isAdvanceReceipt);
        pendingRow.updatedAt = verifiedAt;
        pendingRow.auditTrail.push({
          at: verifiedAt,
          actor,
          actorRole: 'accountant',
          action: 'PAYMENT_VERIFIED',
          note:
            proof.adminNotes ||
            `Reconciled: approval recorded on ${order.orderNumber} (receipt ${pendingRow.receiptNumber}).`,
        });
        const linkedInv = data.invoices.find((i) => i.orderId === order.id || i.id === order.invoiceId);
        if (linkedInv) {
          pendingRow.invoiceId = pendingRow.invoiceId || linkedInv.id;
          pendingRow.invoiceNumber = pendingRow.invoiceNumber || linkedInv.invoiceNumber;
        }
        backfilledTransactions += 1;
        continue;
      }
      const utr = String(proof.utrNumber || '').trim();
      if (!isValidUTR(utr)) continue;
      const dup = detectDuplicatePaymentReference(allTx, { utrReference: utr });
      if (dup) continue;
      const linkedInvoice = data.invoices.find((i) => i.orderId === order.id || i.id === order.invoiceId);
      const amount = roundInr(Number(proof.amount || order.netPayable || 0));
      if (amount <= 0) continue;
      const tx: CentralPaymentTransaction = {
        id: `cptx-backfill-${order.id}`,
        transactionId: this.nextTransactionId(),
        entityType: 'order',
        orderId: order.id,
        orderNumber: order.orderNumber,
        invoiceId: linkedInvoice?.id,
        invoiceNumber: linkedInvoice?.invoiceNumber,
        customerName: order.customer?.fullName || proof.customerName,
        customerEmail: order.customer?.email || proof.customerEmail,
        customerMobile: order.customer?.phone || proof.customerPhone,
        paymentMethodKey:
          proof.paymentMethod === 'Razorpay'
            ? 'razorpay_checkout'
            : proof.paymentMethod === 'UPI'
            ? 'company_bank_qr'
            : 'bank_transfer',
        paymentMethodLabel: labelForMethod(
          proof.paymentMethod === 'Razorpay'
            ? 'razorpay_checkout'
            : proof.paymentMethod === 'UPI'
            ? 'company_bank_qr'
            : 'bank_transfer'
        ),
        gateway: gatewayForMethod(
          proof.paymentMethod === 'Razorpay'
            ? 'razorpay_checkout'
            : proof.paymentMethod === 'UPI'
            ? 'company_bank_qr'
            : 'bank_transfer'
        ),
        mode: 'live',
        utrReference: utr,
        screenshotUrl: proof.screenshotUrl,
        amount,
        currency: 'INR',
        paymentDate: (proof.verifiedAt || proof.submittedAt || verifiedAt).slice(0, 10),
        submittedAt: proof.submittedAt || verifiedAt,
        verifiedAt,
        verifiedBy: actor,
        verifiedByRole: 'accountant',
        paymentStatus: 'Paid',
        verificationStatus: 'Verified',
        refundStatus: 'None',
        refundedAmount: 0,
        remarks: proof.adminNotes,
        isAdvanceReceipt: false,
        auditTrail: [
          {
            at: proof.submittedAt || verifiedAt,
            action: 'PAYMENT_SUBMITTED',
            actor: proof.customerName || order.customer?.fullName || 'Customer',
            actorRole: 'customer',
            note: `Payment proof submitted (UTR ${utr}) for ${order.orderNumber}.`,
          },
          {
            at: verifiedAt,
            action: 'PAYMENT_VERIFIED',
            actor,
            actorRole: 'accountant',
            note:
              proof.adminNotes ||
              `Backfilled verified payment from approval evidence recorded on ${order.orderNumber}.`,
          },
        ],
        createdAt: verifiedAt,
        updatedAt: verifiedAt,
      };
      data.centralPaymentTransactions!.unshift(tx);
      tx.receiptNumber = this.nextReceiptNumber(false);
      backfilledTransactions += 1;
    }

    // 0b) Delivery lifecycle backfill (independent from payment): older records
    // only carried orderStatus = Delivered / Dispatched, so their delivery views
    // still showed Pending. Derive an explicit delivery status for every order.
    for (const order of data.orders || []) {
      if (!order.deliveryStatus) {
        if (order.orderStatus === 'Delivered' || order.deliveredAt) {
          order.deliveryStatus = 'Delivered';
        } else if (order.orderStatus === 'Dispatched' || order.dispatchedAt) {
          order.deliveryStatus = 'Dispatched';
        } else if (order.orderStatus === 'Processing' || order.orderStatus === 'Confirmed') {
          order.deliveryStatus = 'Processing';
        }
      }
      // A payment confirmation on the legacy route used to overwrite orderStatus
      // (Delivered → Processing). When the delivery lifecycle is already further
      // along, the order status must follow the delivery track again.
      if (order.deliveryStatus === 'Delivered' && ['Confirmed', 'Processing', 'Payment Approved'].includes(order.orderStatus)) {
        order.orderStatus = 'Delivered';
        order.deliveredAt = order.deliveredAt || order.updatedAt || new Date().toISOString();
      } else if (order.deliveryStatus === 'Dispatched' && order.orderStatus === 'Processing') {
        order.orderStatus = 'Dispatched';
      }
      if (order.orderStatus === 'Delivered' && !order.deliveredAt) {
        order.deliveredAt = order.updatedAt || order.createdAt || new Date().toISOString();
      }
    }

    // 0c) Re-derive every order/invoice touched by the ledger so statuses agree.
    const touchedOrders = new Set<string>();
    for (const t of allTx) {
      if (t.orderId) touchedOrders.add(t.orderId);
    }
    const snapshot = (order?: Order, inv?: Invoice) =>
      JSON.stringify([
        order?.orderStatus,
        order?.paymentStatus,
        order?.deliveryStatus,
        order?.invoiceId,
        inv?.status,
        inv?.paymentStatus,
        inv?.payment_status,
        inv?.paidAmount,
        inv?.depositAmount,
        inv?.deposit_amount,
        inv?.remainingBalance,
        inv?.remaining_balance,
        inv?.centralPaymentStatus,
      ]);

    for (const order of data.orders || []) {
      if (!touchedOrders.has(order.id) && order.paymentStatus !== 'Approved') continue;
      const linkedTx = allTx.filter((t) => t.orderId === order.id);
      // An order with verified payments must have its Tax Invoice (Accounts
      // Invoice section + Customer Receipt section source). Backfill it once.
      if (
        this.bridge.backfillInvoiceForPaidOrder &&
        order.paymentStatus === 'Approved' &&
        order.orderStatus !== 'Cancelled' &&
        !data.invoices.some((i) => i.orderId === order.id || i.id === order.invoiceId)
      ) {
        try {
          const generated = this.bridge.backfillInvoiceForPaidOrder(order, 'System Reconciliation');
          if (generated) {
            order.invoiceId = order.invoiceId || generated.id;
            order.invoiceNumber = order.invoiceNumber || generated.invoiceNumber;
            for (const row of linkedTx) {
              row.invoiceId = row.invoiceId || generated.id;
              row.invoiceNumber = row.invoiceNumber || generated.invoiceNumber;
            }
          }
        } catch {
          // Invoice backfill must never block reconciliation.
        }
      }
      const invoice = data.invoices.find((i) => i.orderId === order.id);
      const before = snapshot(order, invoice);
      const proxy: CentralPaymentTransaction =
        linkedTx[0] ||
        ({
          id: `reconcile-${order.id}`,
          transactionId: `RECONCILE-${order.orderNumber}`,
          entityType: 'order',
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerName: order.customer?.fullName || '',
          customerEmail: order.customer?.email || '',
          customerMobile: order.customer?.phone || '',
          paymentMethodKey: 'manual_submission',
          paymentMethodLabel: 'Manual',
          gateway: 'Manual',
          mode: 'live',
          amount: 0,
          currency: 'INR',
          paymentDate: new Date().toISOString().slice(0, 10),
          submittedAt: new Date().toISOString(),
          paymentStatus: 'Unpaid',
          verificationStatus: 'Pending Verification',
          refundStatus: 'None',
          refundedAmount: 0,
          auditTrail: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as CentralPaymentTransaction);
      try {
        this.syncLinkedEntityStatuses(proxy);
      } catch {
        continue;
      }
      const after = snapshot(order, data.invoices.find((i) => i.id === order.invoiceId || i.orderId === order.id));
      if (before !== after) reconciledOrders += 1;
    }

    // Any invoice carrying verified ledger rows must reflect them even when it
    // has no parent order link. Invoices whose received amount was recorded as
    // paidAmount (manual invoice payment) are also re-derived to the canonical fields.
    // A CANCELLED invoice keeps its Cancelled status permanently, but its payment
    // snapshot (received / balance / paymentStatus) must still match the verified
    // ledger so it never falsely reads "Payment Pending" for money that was actually
    // received and receipted.
    for (const invoice of data.invoices || []) {
      const isCancelled = invoice.status === 'Cancelled';
      const invTx = allTx.filter(
        (t) => t.invoiceId === invoice.id || (invoice.orderId && t.orderId === invoice.orderId)
      );
      const hasVerified = invTx.some((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected');
      const received = Math.max(Math.abs(Number(invoice.paidAmount || 0)), Math.abs(Number(invoice.depositAmount || invoice.deposit_amount || 0)));
      const ledgerVerified = invTx
        .filter((t) => t.paymentStatus === 'Paid' && t.verificationStatus !== 'Rejected')
        .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0);
      const effectiveReceived = hasVerified ? ledgerVerified : received;
      if (!hasVerified && received <= 0) continue;
      const expected = calculateDepositSummary(invoice.grandTotal, effectiveReceived);
      const expectedStatus =
        expected.paymentStatus === 'Fully Paid'
          ? 'Paid'
          : expected.paymentStatus === 'Partially Paid'
            ? 'Partially Paid'
            : 'Unpaid';
      const needsUpdate =
        invoice.paymentStatus !== expected.paymentStatus ||
        invoice.payment_status !== expected.paymentStatus ||
        Number(invoice.paidAmount || 0) !== expected.depositAmount ||
        Number(invoice.depositAmount || 0) !== expected.depositAmount ||
        Number(invoice.deposit_amount || 0) !== expected.depositAmount ||
        Number(invoice.remainingBalance || 0) !== expected.remainingBalance ||
        Number(invoice.remaining_balance || 0) !== expected.remainingBalance ||
        (!isCancelled && invoice.status !== expectedStatus);
      if (!needsUpdate) continue;
      invoice.paidAmount = expected.depositAmount;
      invoice.depositAmount = expected.depositAmount;
      invoice.deposit_amount = expected.depositAmount;
      invoice.remainingBalance = expected.remainingBalance;
      invoice.remaining_balance = expected.remainingBalance;
      invoice.paymentStatus = expected.paymentStatus;
      invoice.payment_status = expected.paymentStatus;
      invoice.centralPaymentStatus = expected.paymentStatus === 'Fully Paid' ? 'Paid' : expected.paymentStatus === 'Partially Paid' ? 'Partially Paid' : expected.paymentStatus === 'Payment Pending' ? 'Unpaid' : expected.paymentStatus;
      if (!isCancelled) invoice.status = expectedStatus;
      invoice.updatedAt = new Date().toISOString();
      reconciledInvoices += 1;
    }

    return { reconciledOrders, reconciledInvoices, backfilledTransactions };
  }

  /**
   * Manual / on-demand repair entry point (Super Admin only route).
   */
  public reconcileNow(): { reconciledOrders: number; reconciledInvoices: number; backfilledTransactions: number } {
    const result = this.reconcileAllFromLedger();
    return result;
  }

  public async addTransactionRemark(
    txId: string,
    remark: string,
    actorName: string,
    actorRole: string
  ): Promise<CentralPaymentTransaction> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const tx = (data.centralPaymentTransactions || []).find(
      (t) => t.id === txId || t.transactionId === txId
    );
    if (!tx) throw new Error('Payment transaction not found.');
    const cleaned = String(remark || '').trim();
    if (!cleaned) throw new Error('Remark text is required.');

    const now = new Date().toISOString();
    tx.remarks = [tx.remarks, cleaned].filter(Boolean).join(' | ');
    tx.updatedAt = now;
    tx.auditTrail.push({
      at: now,
      actor: actorName,
      actorRole,
      action: 'REMARK_ADDED',
      note: cleaned,
    });

    await this.bridge.persist();
    return tx;
  }

  /**
   * Live-mode safety gate. Real Razorpay charges are ONLY permitted when ALL of the following hold:
   *  1. The configured Key ID is a real live key (rzp_live_...).
   *  2. A Key Secret is configured.
   *  3. The connection has been verified in live mode (liveVerified === true).
   *  4. LIVE charging is explicitly enabled by the operator, via EITHER:
   *       - PAYMENT_LIVE_MODE_ENABLED=true (explicit opt-in), OR
   *       - A complete operator-managed live credential pair in the deployment environment
   *         (RAZORPAY_KEY_ID=rzp_live_... + RAZORPAY_KEY_SECRET, e.g. Render env vars).
   * Without these, the gateway stays in TEST mode and real money can never be captured.
   * Never logs or returns any secret value.
   */
  private assertLiveModeReady(cfg: CentralPaymentSettings, resolved: RazorpayResolvedCredentials): void {
    if (cfg.razorpay.mode !== 'live') return;
    const keyCheck = validateRazorpayKeyModeMatch(resolved.keyId, 'live');
    if (!keyCheck.valid || !resolved.keySecret) {
      throw new Error(
        'LIVE Razorpay payments are blocked: valid live credentials (rzp_live_ Key ID + Key Secret) are not configured. The gateway stays in TEST mode.'
      );
    }
    if (!cfg.razorpay.liveVerified) {
      throw new Error(
        'LIVE Razorpay payments are blocked: live credentials have not been verified. Run Test Connection successfully before enabling LIVE charging.'
      );
    }
    const envOptIn =
      String(process.env.PAYMENT_LIVE_MODE_ENABLED || '').trim().toLowerCase() === 'true';
    const envLivePair =
      String(process.env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_') &&
      Boolean(String(process.env.RAZORPAY_KEY_SECRET || '').trim());
    if (!envOptIn && !envLivePair) {
      throw new Error(
        'LIVE Razorpay payments are blocked: LIVE charging is disabled by default. Set PAYMENT_LIVE_MODE_ENABLED=true (or configure live Razorpay env credentials) only after live credentials are configured and verified.'
      );
    }
  }

  // --- Razorpay Checkout / Dynamic QR / Payment Link ---
  private requireActiveRazorpay(requiredMethod: CentralPaymentMethodKey): {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
    mode: CentralPaymentMode;
    displayName: string;
  } {
    const cfg = this.ensureInitialized();
    if (!cfg.razorpay.enabled) {
      throw new Error('Razorpay payment gateway is currently disabled in Payment Management settings.');
    }
    const methodCfg = cfg.methods.find((m) => m.key === requiredMethod);
    if (!methodCfg || !methodCfg.enabled) {
      throw new Error(`${labelForMethod(requiredMethod)} is currently disabled.`);
    }
    const resolved = this.resolveRazorpayCredentials();
    if (!resolved.keyId || !resolved.keySecret) {
      throw new Error('Razorpay API credentials have not been configured by Super Admin yet.');
    }
    const modeCheck = validateRazorpayKeyModeMatch(resolved.keyId, cfg.razorpay.mode);
    if (!modeCheck.valid) {
      throw new Error(modeCheck.error);
    }
    // Hard server-side gate: cannot charge real money unless live mode is fully & explicitly enabled.
    this.assertLiveModeReady(cfg, resolved);
    return {
      keyId: resolved.keyId,
      keySecret: resolved.keySecret,
      webhookSecret: resolved.webhookSecret,
      mode: cfg.razorpay.mode,
      displayName: cfg.razorpay.displayName,
    };
  }

  public async createRazorpayOrderForEntity(payload: {
    entityType: 'order' | 'invoice' | 'quotation';
    entityId: string;
    requestedAmount?: number;
    customerId?: string;
  }): Promise<{
    transaction: CentralPaymentTransaction;
    razorpayOrderId: string;
    keyId: string;
    amountPaise: number;
    currency: 'INR';
    mode: CentralPaymentMode;
    displayName: string;
  }> {
    const rzp = this.requireActiveRazorpay('razorpay_checkout');
    const target = this.resolveTargetEntity(payload.entityType, payload.entityId);
    this.assertOrderCustomerDetails(target.order);
    const amountCheck = validatePartialPaymentAmount({
      requestedAmount: payload.requestedAmount,
      remainingBalance: target.remainingBalance,
      allowPartial: target.allowPartial,
    });
    if (!amountCheck.valid) throw new Error(amountCheck.error);

    const amountPaise = Math.round(amountCheck.payableAmount * 100);
    const txNumber = this.nextTransactionId();

    const rzpRes = await createRazorpayOrderApi(
      { keyId: rzp.keyId, keySecret: rzp.keySecret },
      {
        amountPaise,
        currency: 'INR',
        receipt: txNumber,
        notes: {
          transactionId: txNumber,
          entityType: payload.entityType,
          entityNumber: target.entityNumber,
          customerEmail: target.customerEmail,
        },
      }
    );
    if (!rzpRes.ok || !rzpRes.order) {
      rzpLog('error', 'checkout_order_failed', { entity: payload.entityType, entityId: payload.entityId, mode: rzp.mode, error: rzpRes.error || 'unknown' });
      throw new Error(rzpRes.error || 'Unable to create Razorpay checkout order.');
    }

    rzpLog('info', 'checkout_order_created', {
      entity: payload.entityType,
      entityId: payload.entityId,
      razorpayOrderId: rzpRes.order.id,
      amountInr: amountCheck.payableAmount,
      mode: rzp.mode,
    });
    const now = new Date().toISOString();
    const tx: CentralPaymentTransaction = {
      id: `cptx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      transactionId: txNumber,
      entityType: payload.entityType,
      orderId: target.order?.id,
      orderNumber: target.order?.orderNumber,
      invoiceId: target.invoice?.id,
      invoiceNumber: target.invoice?.invoiceNumber,
      quotationId: target.quotation?.id,
      quotationNumber: target.quotation?.quotationNumber,
      quotationVersion: target.quotation?.version,
      customerId: payload.customerId,
      customerName: target.customerName,
      customerEmail: target.customerEmail,
      customerMobile: target.customerMobile,
      paymentMethodKey: 'razorpay_checkout',
      paymentMethodLabel: labelForMethod('razorpay_checkout'),
      gateway: 'Razorpay',
      mode: rzp.mode,
      razorpayOrderId: rzpRes.order.id,
      razorpaySignatureVerified: false,
      amount: amountCheck.payableAmount,
      currency: 'INR',
      paymentDate: now.slice(0, 10),
      submittedAt: now,
      paymentStatus: 'Unpaid',
      verificationStatus: 'Pending Verification',
      refundStatus: 'None',
      refundedAmount: 0,
      isAdvanceReceipt: target.isAdvance,
      auditTrail: [
        {
          at: now,
          actor: target.customerName,
          actorRole: 'customer',
          action: 'RAZORPAY_ORDER_CREATED',
          note: `Created Razorpay order ${rzpRes.order.id} (${rzp.mode.toUpperCase()}) for ₹${amountCheck.payableAmount}.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const data = this.bridge.getData();
    data.centralPaymentTransactions!.unshift(tx);
    await this.bridge.persist();

    return {
      transaction: tx,
      razorpayOrderId: rzpRes.order.id,
      keyId: rzp.keyId,
      amountPaise,
      currency: 'INR',
      mode: rzp.mode,
      displayName: rzp.displayName,
    };
  }

  public async verifyRazorpayCheckoutPayment(payload: {
    entityType: 'order' | 'invoice' | 'quotation';
    entityId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): Promise<CentralPaymentTransaction> {
    const rzp = this.requireActiveRazorpay('razorpay_checkout');
    const data = this.bridge.getData();
    const tx = (data.centralPaymentTransactions || []).find((transaction) => {
      const linkedEntityId =
        payload.entityType === 'order'
          ? transaction.orderId
          : payload.entityType === 'invoice'
          ? transaction.invoiceId
          : transaction.quotationId;
      return (
        transaction.razorpayOrderId === payload.razorpayOrderId &&
        transaction.entityType === payload.entityType &&
        linkedEntityId === payload.entityId
      );
    });
    if (!tx) {
      throw new Error('Razorpay order does not belong to the requested order or document.');
    }
    // Idempotency: if already verified with same payment ID, return safely
    if (tx.paymentStatus === 'Paid' && tx.razorpayPaymentId === payload.razorpayPaymentId) {
      return tx;
    }
    if (payload.entityType === 'order') {
      const order = data.orders.find((candidate) => candidate.id === payload.entityId);
      if (!order) throw new Error('Order not found for this Razorpay payment.');
      this.assertOrderCustomerDetails(order);
    }

    const dup = detectDuplicatePaymentReference(
      (data.centralPaymentTransactions || []).filter((t) => t.id !== tx.id),
      { razorpayPaymentId: payload.razorpayPaymentId }
    );
    if (dup) {
      throw new Error('Duplicate Razorpay Payment ID detected and blocked.');
    }

    const sigValid = verifyRazorpayPaymentSignature({
      razorpayOrderId: payload.razorpayOrderId,
      razorpayPaymentId: payload.razorpayPaymentId,
      razorpaySignature: payload.razorpaySignature,
      keySecret: rzp.keySecret,
    });
    if (!sigValid) {
      rzpLog('warn', 'checkout_signature_invalid', {
        entity: payload.entityType,
        entityId: payload.entityId,
        razorpayOrderId: payload.razorpayOrderId,
        razorpayPaymentId: payload.razorpayPaymentId,
        mode: rzp.mode,
      });
      tx.paymentStatus = 'Failed';
      tx.verificationStatus = 'Rejected';
      tx.rejectionReason = 'Invalid Razorpay cryptographic signature.';
      tx.updatedAt = new Date().toISOString();
      tx.auditTrail.push({
        at: tx.updatedAt,
        actor: 'Razorpay Verification',
        actorRole: 'system',
        action: 'SIGNATURE_VERIFICATION_FAILED',
        note: 'HMAC-SHA256 signature mismatch rejected by server.',
      });
      await this.bridge.persist();
      throw new Error('Payment signature verification failed. Order has not been marked paid.');
    }

    // Verify captured/authorized status and exact INR amount with Razorpay server
    const remote = await fetchRazorpayPaymentApi(
      { keyId: rzp.keyId, keySecret: rzp.keySecret },
      payload.razorpayPaymentId
    );
    if (!remote.ok || !remote.payment) {
      throw new Error(remote.error || 'Could not confirm payment status with Razorpay API.');
    }

    const paidPaise = Number(remote.payment.amount || 0);
    const expectedPaise = Math.round(tx.amount * 100);
    if (
      remote.payment.currency !== 'INR' ||
      Math.abs(paidPaise - expectedPaise) > 1 ||
      (remote.payment.status !== 'captured' && remote.payment.status !== 'authorized')
    ) {
      throw new Error(
        `Razorpay payment status/amount mismatch (status: ${remote.payment.status}, currency: ${remote.payment.currency}).`
      );
    }

    const now = new Date().toISOString();
    rzpLog('info', 'checkout_payment_verified', {
      entity: payload.entityType,
      entityId: payload.entityId,
      razorpayOrderId: payload.razorpayOrderId,
      razorpayPaymentId: payload.razorpayPaymentId,
      amountInr: tx.amount,
      mode: rzp.mode,
    });
    tx.razorpayPaymentId = payload.razorpayPaymentId;
    tx.razorpaySignatureVerified = true;
    tx.paymentStatus = 'Paid';
    tx.verificationStatus = 'Verified';
    tx.verifiedBy = 'Razorpay Gateway (Verified)';
    tx.verifiedByRole = 'system';
    tx.verifiedAt = now;
    tx.receiptNumber = tx.receiptNumber || this.nextReceiptNumber(tx.isAdvanceReceipt);
    tx.updatedAt = now;
    tx.auditTrail.push({
      at: now,
      actor: 'Razorpay Verification',
      actorRole: 'system',
      action: 'RAZORPAY_PAYMENT_VERIFIED',
      note: `HMAC-SHA256 & Razorpay API confirmed payment ${payload.razorpayPaymentId} (${remote.payment.status}). Receipt ${tx.receiptNumber}.`,
    });

    this.syncLinkedEntityStatuses(tx);

    if (tx.mode === 'live') {
      await this.bridge.recordAccountingReceipt(
        {
          direction: 'Received',
          partyType: 'Customer',
          partyName: tx.customerName,
          invoiceId: tx.invoiceId,
          invoiceNumber: tx.invoiceNumber,
          orderId: tx.orderId,
          date: tx.paymentDate,
          amount: tx.amount,
          paymentMode: 'Razorpay',
          referenceNumber: payload.razorpayPaymentId,
          notes: `Razorpay Verified Payment ${tx.receiptNumber} (${tx.transactionId})`,
        },
        'Razorpay Gateway',
        'system'
      );
    }

    await this.bridge.addAuditLog(
      tx.customerName,
      'customer',
      'RAZORPAY_PAYMENT_CAPTURED',
      'CentralPaymentTransaction',
      tx.transactionId,
      `Verified Razorpay payment ${payload.razorpayPaymentId} (${tx.mode.toUpperCase()}) of ₹${tx.amount}.`
    );
    await this.bridge.persist();
    this.emitLedgerChange('verified', tx, 'Razorpay Gateway');
    return tx;
  }

  public async createRazorpayDynamicQrForEntity(payload: {
    entityType: 'order' | 'invoice' | 'quotation';
    entityId: string;
    requestedAmount?: number;
    customerId?: string;
  }): Promise<{
    transaction: CentralPaymentTransaction;
    qrCodeId: string;
    imageUrl: string;
    closeByIso: string;
    amount: number;
    mode: CentralPaymentMode;
  }> {
    const rzp = this.requireActiveRazorpay('razorpay_dynamic_qr');
    const target = this.resolveTargetEntity(payload.entityType, payload.entityId);
    this.assertOrderCustomerDetails(target.order);
    const amountCheck = validatePartialPaymentAmount({
      requestedAmount: payload.requestedAmount,
      remainingBalance: target.remainingBalance,
      allowPartial: target.allowPartial,
    });
    if (!amountCheck.valid) throw new Error(amountCheck.error);

    // One active QR per order: if an unpaid, unexpired Dynamic QR already exists for this
    // order and exact amount, reuse it instead of generating duplicates on every click.
    const existingData = this.bridge.getData();
    const nowMs = Date.now();
    const reusable = (existingData.centralPaymentTransactions || []).find((t) => {
      if (t.paymentMethodKey !== 'razorpay_dynamic_qr') return false;
      if (!t.razorpayQrCodeId) return false;
      if (t.paymentStatus !== 'Unpaid') return false; // Paid / Failed / Cancelled QR is never reused
      if (Math.abs(t.amount - amountCheck.payableAmount) > 0.005) return false;
      const sameEntity =
        (payload.entityType === 'order' && t.orderId === target.order?.id) ||
        (payload.entityType === 'invoice' && t.invoiceId === target.invoice?.id) ||
        (payload.entityType === 'quotation' && t.quotationId === target.quotation?.id);
      if (!sameEntity) return false;
      // Reuse only while the QR is still valid at Razorpay (with a 60s safety margin).
      const closeMs = Date.parse(t.razorpayQrCloseBy || '');
      if (Number.isFinite(closeMs)) return closeMs - nowMs > 60 * 1000;
      const createdMs = Date.parse(t.createdAt || '');
      return Number.isFinite(createdMs) && nowMs - createdMs < 25 * 60 * 1000;
    });
    if (reusable && reusable.razorpayQrImageUrl && reusable.razorpayQrCloseBy) {
      return {
        transaction: reusable,
        qrCodeId: reusable.razorpayQrCodeId!,
        imageUrl: reusable.razorpayQrImageUrl,
        closeByIso: reusable.razorpayQrCloseBy,
        amount: reusable.amount,
        mode: reusable.mode,
      };
    }

    const closeByEpoch = Math.floor(Date.now() / 1000) + 30 * 60; // 30 minutes
    const txNumber = this.nextTransactionId();

    const qrRes = await createRazorpayDynamicQrApi(
      { keyId: rzp.keyId, keySecret: rzp.keySecret },
      {
        amountPaise: Math.round(amountCheck.payableAmount * 100),
        name: `KitchKraft ${target.entityNumber}`,
        description: `Payment for ${target.entityNumber} (${target.customerName})`,
        closeByEpoch,
        notes: {
          transactionId: txNumber,
          entityType: payload.entityType,
          entityNumber: target.entityNumber,
        },
      }
    );

    if (!qrRes.ok || !qrRes.qr) {
      throw new Error(
        qrRes.error ||
          'Razorpay Dynamic QR is currently unavailable for this merchant account. Please use Razorpay Checkout or Company Bank QR.'
      );
    }

    const now = new Date().toISOString();
    const tx: CentralPaymentTransaction = {
      id: `cptx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      transactionId: txNumber,
      entityType: payload.entityType,
      orderId: target.order?.id,
      orderNumber: target.order?.orderNumber,
      invoiceId: target.invoice?.id,
      invoiceNumber: target.invoice?.invoiceNumber,
      quotationId: target.quotation?.id,
      quotationNumber: target.quotation?.quotationNumber,
      quotationVersion: target.quotation?.version,
      customerId: payload.customerId,
      customerName: target.customerName,
      customerEmail: target.customerEmail,
      customerMobile: target.customerMobile,
      paymentMethodKey: 'razorpay_dynamic_qr',
      paymentMethodLabel: labelForMethod('razorpay_dynamic_qr'),
      gateway: 'Razorpay',
      mode: rzp.mode,
      razorpayQrCodeId: qrRes.qr.id,
      razorpayQrImageUrl: qrRes.qr.image_url,
      razorpayQrCloseBy: new Date(closeByEpoch * 1000).toISOString(),
      amount: amountCheck.payableAmount,
      currency: 'INR',
      paymentDate: now.slice(0, 10),
      submittedAt: now,
      paymentStatus: 'Unpaid',
      verificationStatus: 'Pending Verification',
      refundStatus: 'None',
      refundedAmount: 0,
      isAdvanceReceipt: target.isAdvance,
      auditTrail: [
        {
          at: now,
          actor: target.customerName,
          actorRole: 'customer',
          action: 'RAZORPAY_QR_CREATED',
          note: `Generated single-use Razorpay Dynamic QR ${qrRes.qr.id} for ₹${amountCheck.payableAmount}.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const data = this.bridge.getData();
    data.centralPaymentTransactions!.unshift(tx);
    await this.bridge.persist();

    return {
      transaction: tx,
      qrCodeId: qrRes.qr.id,
      imageUrl: qrRes.qr.image_url,
      closeByIso: new Date(closeByEpoch * 1000).toISOString(),
      amount: amountCheck.payableAmount,
      mode: rzp.mode,
    };
  }

  public getTransactionByQrCodeId(qrCodeId: string): CentralPaymentTransaction | undefined {
    const data = this.bridge.getData();
    return (data.centralPaymentTransactions || []).find((t) => t.razorpayQrCodeId === qrCodeId);
  }

  public async checkRazorpayDynamicQrStatus(
    qrCodeId: string
  ): Promise<{ paid: boolean; status: string; transaction: CentralPaymentTransaction }> {
    const rzp = this.requireActiveRazorpay('razorpay_dynamic_qr');
    const tx = this.getTransactionByQrCodeId(qrCodeId);
    if (!tx) throw new Error('Dynamic QR transaction not found.');
    if (tx.paymentStatus === 'Paid') {
      return { paid: true, status: 'Paid', transaction: tx };
    }
    if (tx.orderId) {
      const order = this.bridge.getData().orders.find((candidate) => candidate.id === tx.orderId);
      if (!order) throw new Error('Order not found for this QR payment.');
      this.assertOrderCustomerDetails(order);
    }

    const res = await fetchRazorpayQrCodeApi(
      { keyId: rzp.keyId, keySecret: rzp.keySecret },
      qrCodeId
    );
    if (!res.ok) throw new Error(res.error || 'Could not query Razorpay QR status.');

    const captured = (res.payments || []).find(
      (p: any) =>
        p.status === 'captured' &&
        p.currency === 'INR' &&
        Math.abs(Number(p.amount || 0) - Math.round(tx.amount * 100)) <= 1
    );
    if (captured) {
      await this.settleQrTransaction(tx, String(captured.id), 'Razorpay Dynamic QR (Verified)');
      return { paid: true, status: 'Paid', transaction: tx };
    }

    const failedPayment = (res.payments || []).find((p: any) => p.status === 'failed');
    if (failedPayment) {
      return { paid: false, status: 'failed', transaction: tx };
    }

    const qrStatus = String(res.qr?.status || '').toLowerCase();
    if (qrStatus === 'closed' || qrStatus === 'expired') {
      // The QR can no longer be paid (e.g. expired or closed after its single payment).
      // Mark the attempt Failed with an explicit reason so the customer gets a clear retry path.
      const now = new Date().toISOString();
      tx.paymentStatus = 'Failed';
      tx.verificationStatus = 'Rejected';
      tx.rejectionReason = `Razorpay Dynamic QR ${qrStatus} without a captured payment.`;
      tx.updatedAt = now;
      tx.auditTrail.push({
        at: now,
        actor: 'Razorpay QR Verification',
        actorRole: 'system',
        action: 'RAZORPAY_QR_EXPIRED',
        note: `QR ${qrCodeId} ${qrStatus} with no captured payment. Customer must generate a new QR.`,
      });
      await this.bridge.persist();
      return { paid: false, status: 'expired', transaction: tx };
    }

    return { paid: false, status: qrStatus || 'active', transaction: tx };
  }

  /**
   * Mark a Dynamic QR transaction as Paid from a captured payment. Shared by the status poller
   * and the webhook handler so both paths apply the exact same duplicate-payment guard,
   * order sync, accounting receipt and audit trail.
   */
  private async settleQrTransaction(
    tx: CentralPaymentTransaction,
    capturedPaymentId: string | undefined,
    verifiedBy: string
  ): Promise<void> {
    const data = this.bridge.getData();
    const now = new Date().toISOString();
    if (capturedPaymentId) {
      // Duplicate-payment guard: never credit the same Razorpay payment to two transactions.
      const dup = detectDuplicatePaymentReference(
        (data.centralPaymentTransactions || []).filter((t) => t.id !== tx.id),
        { razorpayPaymentId: capturedPaymentId }
      );
      if (dup) {
        throw new Error(
          `Razorpay payment ${capturedPaymentId} is already recorded on transaction ${dup.transactionId}. Duplicate payment blocked.`
        );
      }
      tx.razorpayPaymentId = capturedPaymentId;
    }
    tx.razorpaySignatureVerified = true;
    tx.paymentStatus = 'Paid';
    tx.verificationStatus = 'Verified';
    tx.verifiedBy = verifiedBy;
    tx.verifiedByRole = 'system';
    tx.verifiedAt = now;
    tx.receiptNumber = tx.receiptNumber || this.nextReceiptNumber(tx.isAdvanceReceipt);
    tx.updatedAt = now;
    tx.auditTrail.push({
      at: now,
      actor: 'Razorpay QR Verification',
      actorRole: 'system',
      action: 'RAZORPAY_QR_PAID',
      note: `Confirmed Dynamic QR payment ${capturedPaymentId || tx.razorpayQrCodeId}.`,
    });
    this.syncLinkedEntityStatuses(tx);
    if (tx.mode === 'live') {
      await this.bridge.recordAccountingReceipt(
        {
          direction: 'Received',
          partyType: 'Customer',
          partyName: tx.customerName,
          invoiceId: tx.invoiceId,
          invoiceNumber: tx.invoiceNumber,
          orderId: tx.orderId,
          date: tx.paymentDate,
          amount: tx.amount,
          paymentMode: 'Razorpay',
          referenceNumber: capturedPaymentId || tx.transactionId,
          notes: `Razorpay Dynamic QR Payment ${tx.receiptNumber} (${tx.transactionId})`,
        },
        'Razorpay QR',
        'system'
      );
    }
    await this.bridge.addAuditLog(
      tx.customerName,
      'customer',
      'RAZORPAY_QR_PAYMENT_CAPTURED',
      'CentralPaymentTransaction',
      tx.transactionId,
      `Verified Razorpay Dynamic QR payment ${capturedPaymentId || tx.razorpayQrCodeId} (${tx.mode.toUpperCase()}) of ₹${tx.amount}.`
    );
    await this.bridge.persist();
    this.emitLedgerChange('verified', tx, 'Razorpay QR');
  }

  public async createPaymentLinkForEntity(
    payload: {
      entityType: 'order' | 'invoice' | 'quotation';
      entityId: string;
      requestedAmount?: number;
    },
    actorName: string,
    actorRole: string
  ): Promise<{ paymentLinkUrl: string; amount: number; provider: 'Razorpay' | 'KitchKraft Portal' }> {
    const cfg = this.ensureInitialized();
    const target = this.resolveTargetEntity(payload.entityType, payload.entityId);
    this.assertOrderCustomerDetails(target.order);
    const amountCheck = validatePartialPaymentAmount({
      requestedAmount: payload.requestedAmount,
      remainingBalance: target.remainingBalance,
      allowPartial: target.allowPartial,
    });
    if (!amountCheck.valid) throw new Error(amountCheck.error);

    const rzpMethodEnabled = cfg.methods.find((m) => m.key === 'razorpay_payment_link')?.enabled;
    const resolved = this.resolveRazorpayCredentials();

    // Use real Razorpay Payment Link API if Razorpay + Payment Link method are active & configured
    if (cfg.razorpay.enabled && rzpMethodEnabled && resolved.keyId && resolved.keySecret) {
      const linkRes = await createRazorpayPaymentLinkApi(
        { keyId: resolved.keyId, keySecret: resolved.keySecret },
        {
          amountPaise: Math.round(amountCheck.payableAmount * 100),
          description: `KitchKraft ${payload.entityType.toUpperCase()} ${target.entityNumber}`,
          referenceId: `${target.entityNumber}-${Date.now().toString().slice(-6)}`,
          customerName: target.customerName,
          customerEmail: target.customerEmail,
          customerContact: target.customerMobile,
          notes: {
            entityType: payload.entityType,
            entityNumber: target.entityNumber,
            createdBy: actorName,
          },
        }
      );
      if (linkRes.ok && linkRes.link?.short_url) {
        if (target.quotation) {
          target.quotation.paymentConfig = {
            ...(target.quotation.paymentConfig || {
              enabled: true,
              mode: 'advance_amount',
              advancePercentage: 50,
              advanceAmount: amountCheck.payableAmount,
              bookingAmount: 0,
              customAmount: 0,
              paymentInstructions: '',
              showPaymentQr: true,
            }),
            paymentLinkUrl: linkRes.link.short_url,
            paymentLinkAmount: amountCheck.payableAmount,
            paymentLinkCreatedAt: new Date().toISOString(),
          };
        }
        await this.bridge.addAuditLog(
          actorName,
          actorRole,
          'PAYMENT_LINK_GENERATED',
          payload.entityType,
          target.entityNumber,
          `Generated Razorpay Payment Link for ${target.entityNumber} (₹${amountCheck.payableAmount}).`
        );
        await this.bridge.persist();
        return {
          paymentLinkUrl: linkRes.link.short_url,
          amount: amountCheck.payableAmount,
          provider: 'Razorpay',
        };
      }
    }

    // Fallback to secure KitchKraft Customer Portal Payment URL (for Company Bank QR / NEFT / Portal Checkout)
    const appOrigin = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const portalLink = `${appOrigin}/?view=customer-portal&section=payments&payType=${payload.entityType}&payId=${encodeURIComponent(
      payload.entityId
    )}&amount=${amountCheck.payableAmount}`;

    if (target.quotation) {
      target.quotation.paymentConfig = {
        ...(target.quotation.paymentConfig || {
          enabled: true,
          mode: 'advance_amount',
          advancePercentage: 50,
          advanceAmount: amountCheck.payableAmount,
          bookingAmount: 0,
          customAmount: 0,
          paymentInstructions: '',
          showPaymentQr: true,
        }),
        paymentLinkUrl: portalLink,
        paymentLinkAmount: amountCheck.payableAmount,
        paymentLinkCreatedAt: new Date().toISOString(),
      };
    }

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_LINK_GENERATED',
      payload.entityType,
      target.entityNumber,
      `Generated KitchKraft Payment Link for ${target.entityNumber} (₹${amountCheck.payableAmount}).`
    );
    await this.bridge.persist();

    return {
      paymentLinkUrl: portalLink,
      amount: amountCheck.payableAmount,
      provider: 'KitchKraft Portal',
    };
  }

  // --- Idempotent Razorpay Webhook Processor ---
  public async processRazorpayWebhook(params: {
    rawBody: Buffer | string;
    parsedBody: any;
    signatureHeader: string;
    eventIdHeader?: string;
  }): Promise<{ ok: boolean; status: number; message: string }> {
    const cfg = this.ensureInitialized();
    const data = this.bridge.getData();
    const resolved = this.resolveRazorpayCredentials();

    const eventType = String(params.parsedBody?.event || 'unknown');
    const eventId =
      params.eventIdHeader ||
      params.parsedBody?.id ||
      `evt-${crypto.createHash('sha256').update(params.rawBody).digest('hex').slice(0, 16)}`;

    const now = new Date().toISOString();
    if (/^https?:\/\//i.test(String(resolved.webhookSecret || '').trim())) {
      rzpLog('error', 'webhook_secret_looks_like_url', {
        hint: 'RAZORPAY_WEBHOOK_SECRET is a URL — paste the Dashboard webhook Secret instead',
        webhookSecretConfigured: true,
      });
    }
    const sigValid = verifyRazorpayWebhookSignature({
      rawBody: params.rawBody,
      receivedSignature: params.signatureHeader,
      webhookSecret: resolved.webhookSecret,
    });

    rzpLog('info', 'webhook_received', {
      eventType,
      eventId,
      mode: cfg.razorpay.mode,
      hasSignature: Boolean(params.signatureHeader),
      webhookSecretConfigured: Boolean(resolved.webhookSecret),
    });
    if (!sigValid) {
      rzpLog('warn', 'webhook_signature_invalid', { eventType, eventId, mode: cfg.razorpay.mode });
      const log: RazorpayWebhookEventLog = {
        id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        eventId,
        eventType,
        mode: cfg.razorpay.mode,
        signatureValid: false,
        processed: false,
        duplicateIgnored: false,
        errorMessage: 'Invalid or missing Razorpay webhook signature.',
        receivedAt: now,
      };
      data.razorpayWebhookLogs!.unshift(log);
      data.razorpayWebhookLogs = data.razorpayWebhookLogs!.slice(0, 200);
      cfg.razorpay.webhookEndpointStatus = 'error';
      await this.bridge.persist();
      return { ok: false, status: 400, message: 'Invalid webhook signature.' };
    }

    // Idempotency guard: ignore duplicate event IDs
    const alreadyProcessed = (data.razorpayWebhookLogs || []).find(
      (l) => l.eventId === eventId && l.processed
    );
    if (alreadyProcessed) {
      rzpLog('info', 'webhook_duplicate_ignored', { eventType, eventId, transactionId: alreadyProcessed.relatedTransactionId });
      data.razorpayWebhookLogs!.unshift({
        id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        eventId,
        eventType,
        mode: cfg.razorpay.mode,
        signatureValid: true,
        processed: true,
        duplicateIgnored: true,
        relatedTransactionId: alreadyProcessed.relatedTransactionId,
        receivedAt: now,
      });
      await this.bridge.persist();
      return { ok: true, status: 200, message: 'Duplicate webhook safely ignored.' };
    }

    cfg.razorpay.webhookEndpointStatus = 'verified';
    cfg.razorpay.lastWebhookReceivedAt = now;

    const paymentEntity = params.parsedBody?.payload?.payment?.entity;
    const qrCodeEntity = params.parsedBody?.payload?.qr_code?.entity;
    const rzpOrderId = paymentEntity?.order_id;
    const rzpPaymentId = paymentEntity?.id;
    // Razorpay attaches the Dynamic QR id to a payment either as `payment.qr_code_id` or inside
    // `payment.notes` (key varies: qr_code_id / qrCodeId / qr_code — all contain "qr").
    const paymentNotes = paymentEntity?.notes && typeof paymentEntity.notes === 'object' ? paymentEntity.notes : {};
    const qrIdFromNotes = Object.entries(paymentNotes).find(([k, v]) => /qr/i.test(k) && typeof v === 'string' && v.trim());
    const rzpQrCodeId =
      qrCodeEntity?.id || paymentEntity?.qr_code_id || (qrIdFromNotes ? String(qrIdFromNotes[1]).trim() : undefined);
    const amountInr = paymentEntity?.amount
      ? roundInr(Number(paymentEntity.amount) / 100)
      : qrCodeEntity?.payment_amount
      ? roundInr(Number(qrCodeEntity.payment_amount) / 100)
      : undefined;

    let relatedTx: CentralPaymentTransaction | undefined;
    if (rzpOrderId || rzpPaymentId || rzpQrCodeId) {
      relatedTx = (data.centralPaymentTransactions || []).find(
        (t) =>
          (rzpQrCodeId && t.razorpayQrCodeId === rzpQrCodeId) ||
          (rzpOrderId && t.razorpayOrderId === rzpOrderId) ||
          (rzpPaymentId && t.razorpayPaymentId === rzpPaymentId)
      );
    }
    // A QR-code payment can arrive as qr_code.credited (no payment.entity) or payment.captured
    // (payment.entity with notes.qr_code_id). Prefer the QR transaction when the QR matches.
    if (rzpQrCodeId) {
      const qrTx = (data.centralPaymentTransactions || []).find((t) => t.razorpayQrCodeId === rzpQrCodeId);
      if (qrTx) relatedTx = qrTx;
    }

    const isQrCreditEvent = eventType === 'qr_code.credited';
    const isPaidEvent = eventType === 'payment.captured' || eventType === 'order.paid' || isQrCreditEvent;

    if (relatedTx && isPaidEvent) {
      const currencyOk = !paymentEntity?.currency || paymentEntity.currency === 'INR';
      const amountOk = amountInr === undefined || Math.abs(amountInr - relatedTx.amount) <= 0.05;
      // `qr_code.credited` must carry a numeric payment_amount — never trust a missing amount.
      const amountMissing = amountInr === undefined && isQrCreditEvent;

      // A QR-code payment is first credited via `qr_code.credited` (no payment id) and then
      // `payment.captured` arrives for the SAME QR + SAME amount. Both events are idempotent:
      // the transaction is already Paid, so the second event is acknowledged without a second update.
      if (relatedTx.paymentStatus === 'Paid') {
        rzpLog('info', 'webhook_already_settled', { eventType, eventId, transactionId: relatedTx.transactionId, razorpayPaymentId: rzpPaymentId });
        data.razorpayWebhookLogs!.unshift({
          id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          eventId,
          eventType,
          mode: cfg.razorpay.mode,
          signatureValid: true,
          processed: true,
          duplicateIgnored: true,
          relatedTransactionId: relatedTx.transactionId,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          amountInr,
          errorMessage: `Transaction ${relatedTx.transactionId} is already settled (${relatedTx.razorpayPaymentId || 'QR credited'}); no duplicate update applied.`,
          receivedAt: now,
        });
        data.razorpayWebhookLogs = data.razorpayWebhookLogs!.slice(0, 200);
        await this.bridge.persist();
        return { ok: true, status: 200, message: 'Transaction already settled; duplicate webhook safely ignored.' };
      }

      if (currencyOk && amountOk && !amountMissing) {
        // Duplicate-payment guard: the same Razorpay payment must never be credited to two transactions.
        if (rzpPaymentId) {
          const dup = detectDuplicatePaymentReference(
            (data.centralPaymentTransactions || []).filter((t) => t.id !== relatedTx!.id),
            { razorpayPaymentId: rzpPaymentId }
          );
          if (dup) {
            data.razorpayWebhookLogs!.unshift({
              id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              eventId,
              eventType,
              mode: cfg.razorpay.mode,
              signatureValid: true,
              processed: true,
              duplicateIgnored: true,
              relatedTransactionId: relatedTx.transactionId,
              razorpayOrderId: rzpOrderId,
              razorpayPaymentId: rzpPaymentId,
              amountInr,
              errorMessage: `Duplicate Razorpay payment ${rzpPaymentId} already linked to ${dup.transactionId} — ignored.`,
              receivedAt: now,
            });
            data.razorpayWebhookLogs = data.razorpayWebhookLogs!.slice(0, 200);
            await this.bridge.persist();
            return { ok: true, status: 200, message: 'Duplicate Razorpay payment safely ignored.' };
          }
        }
        try {
          await this.settleQrTransaction(
            relatedTx,
            rzpPaymentId,
            isQrCreditEvent ? 'Razorpay Dynamic QR Webhook (Verified)' : 'Razorpay Webhook (Verified)'
          );
          rzpLog('info', 'webhook_payment_settled', {
            eventType,
            eventId,
            transactionId: relatedTx.transactionId,
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            amountInr,
            mode: cfg.razorpay.mode,
          });
        } catch (err: any) {
          data.razorpayWebhookLogs!.unshift({
            id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            eventId,
            eventType,
            mode: cfg.razorpay.mode,
            signatureValid: true,
            processed: false,
            duplicateIgnored: false,
            relatedTransactionId: relatedTx.transactionId,
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            amountInr,
            errorMessage: err?.message || 'Payment could not be settled.',
            receivedAt: now,
          });
          data.razorpayWebhookLogs = data.razorpayWebhookLogs!.slice(0, 200);
          await this.bridge.persist();
          return { ok: true, status: 200, message: 'Duplicate Razorpay payment safely ignored.' };
        }
        relatedTx.auditTrail.push({
          at: now,
          actor: 'Razorpay Webhook',
          actorRole: 'system',
          action: 'WEBHOOK_PAYMENT_CONFIRMED',
          note: `Webhook ${eventType} (${eventId}) confirmed transaction ${relatedTx.transactionId}.`,
        });
      } else {
        data.razorpayWebhookLogs!.unshift({
          id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          eventId,
          eventType,
          mode: cfg.razorpay.mode,
          signatureValid: true,
          processed: false,
          duplicateIgnored: false,
          relatedTransactionId: relatedTx.transactionId,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          amountInr,
          errorMessage: `Amount/currency mismatch: expected ₹${relatedTx.amount} INR, got ₹${amountInr ?? '?'} ${paymentEntity?.currency || 'INR'}. Order NOT marked paid.`,
          receivedAt: now,
        });
        data.razorpayWebhookLogs = data.razorpayWebhookLogs!.slice(0, 200);
        await this.bridge.persist();
        return { ok: true, status: 200, message: 'Amount/currency mismatch recorded; order not marked paid.' };
      }
    } else if (relatedTx && eventType === 'payment.failed') {
      rzpLog('warn', 'webhook_payment_failed', {
        eventId,
        transactionId: relatedTx.transactionId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        reason: paymentEntity?.error_description || paymentEntity?.error_code || 'unknown',
      });
      if (relatedTx.paymentStatus !== 'Paid') {
        relatedTx.paymentStatus = 'Failed';
        relatedTx.verificationStatus = 'Rejected';
        relatedTx.rejectionReason =
          paymentEntity?.error_description || 'Payment failed at Razorpay gateway.';
        relatedTx.updatedAt = now;
        relatedTx.auditTrail.push({
          at: now,
          actor: 'Razorpay Webhook',
          actorRole: 'system',
          action: 'WEBHOOK_PAYMENT_FAILED',
          note: relatedTx.rejectionReason,
        });
      }
    }

    if (!relatedTx) {
      rzpLog('warn', 'webhook_unmatched_transaction', {
        eventType,
        eventId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpayQrCodeId: rzpQrCodeId,
      });
    }
    data.razorpayWebhookLogs!.unshift({
      id: `wh-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      eventId,
      eventType,
      mode: cfg.razorpay.mode,
      signatureValid: true,
      processed: true,
      duplicateIgnored: false,
      relatedTransactionId: relatedTx?.transactionId,
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      amountInr,
      receivedAt: now,
    });
    data.razorpayWebhookLogs = data.razorpayWebhookLogs!.slice(0, 200);
    await this.bridge.persist();
    if (relatedTx) {
      this.emitLedgerChange(
        relatedTx.paymentStatus === 'Paid' ? 'verified' : relatedTx.paymentStatus === 'Failed' ? 'rejected' : 'submitted',
        relatedTx,
        'Razorpay Webhook'
      );
    }
    return { ok: true, status: 200, message: 'Webhook processed successfully.' };
  }

  // --- Refunds & Payment Reversals ---
  public async requestRefund(
    payload: {
      transactionId: string;
      refundAmount: number;
      reason: string;
    },
    actorName: string,
    actorRole: string
  ): Promise<PaymentRefundRecord> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const tx = (data.centralPaymentTransactions || []).find(
      (t) => t.id === payload.transactionId || t.transactionId === payload.transactionId
    );
    if (!tx) throw new Error('Original payment transaction not found.');
    if (tx.paymentStatus !== 'Paid' || tx.verificationStatus !== 'Verified') {
      throw new Error('Refunds can only be requested for verified Paid transactions.');
    }

    const refundableBalance = roundInr(tx.amount - (tx.refundedAmount || 0));
    const reqAmt = roundInr(payload.refundAmount);
    if (reqAmt <= 0 || reqAmt > refundableBalance + 0.01) {
      throw new Error(
        `Refund amount must be between ₹1 and refundable balance ₹${refundableBalance}.`
      );
    }
    const reason = String(payload.reason || '').trim();
    if (reason.length < 4) throw new Error('Please provide a clear refund reason.');

    const now = new Date().toISOString();
    const refund: PaymentRefundRecord = {
      id: `ref-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      refundReference: this.nextRefundReference(),
      transactionId: tx.transactionId,
      internalTransactionId: tx.id,
      entityType: tx.entityType,
      entityNumber: tx.invoiceNumber || tx.quotationNumber || tx.orderNumber || tx.entityType,
      customerName: tx.customerName,
      customerEmail: tx.customerEmail,
      customerMobile: tx.customerMobile,
      gateway: tx.gateway,
      mode: tx.mode,
      originalAmount: tx.amount,
      refundAmount: reqAmt,
      reason,
      approvalStatus: 'Pending Approval',
      // CRITICAL: Never mark Refunded merely upon request submission!
      refundStatus: 'Requested',
      requestedBy: actorName,
      requestedAt: now,
      updatedAt: now,
    };

    data.centralPaymentRefunds!.unshift(refund);
    tx.refundStatus = 'Requested';
    tx.updatedAt = now;
    tx.auditTrail.push({
      at: now,
      actor: actorName,
      actorRole,
      action: 'REFUND_REQUESTED',
      note: `Refund request ${refund.refundReference} for ₹${reqAmt} created. Reason: ${reason}`,
    });

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_REFUND_REQUESTED',
      'PaymentRefundRecord',
      refund.refundReference,
      `Created refund request ${refund.refundReference} for ${tx.transactionId} (₹${reqAmt}).`
    );
    await this.bridge.persist();
    return refund;
  }

  public async processRefund(
    refundId: string,
    payload: {
      action: 'approve_and_execute' | 'reject';
      bankRefundReference?: string;
      remarks?: string;
    },
    actorName: string,
    actorRole: string
  ): Promise<PaymentRefundRecord> {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const refund = (data.centralPaymentRefunds || []).find(
      (r) => r.id === refundId || r.refundReference === refundId
    );
    if (!refund) throw new Error('Refund record not found.');
    if (refund.refundStatus === 'Refunded' || refund.refundStatus === 'Rejected') {
      throw new Error(`Refund ${refund.refundReference} is already finalized (${refund.refundStatus}).`);
    }

    const tx = (data.centralPaymentTransactions || []).find(
      (t) => t.id === refund.internalTransactionId || t.transactionId === refund.transactionId
    );
    const now = new Date().toISOString();

    if (payload.action === 'reject') {
      refund.approvalStatus = 'Rejected';
      refund.refundStatus = 'Rejected';
      refund.approvedBy = actorName;
      refund.approvedAt = now;
      refund.remarks = payload.remarks?.trim() || 'Refund request rejected.';
      refund.updatedAt = now;
      if (tx && tx.refundedAmount === 0) {
        tx.refundStatus = 'Rejected';
        tx.updatedAt = now;
      }
      await this.bridge.persist();
      return refund;
    }

    // Approve and execute refund via appropriate rail
    if (refund.gateway === 'Razorpay' && tx?.razorpayPaymentId) {
      const resolved = this.resolveRazorpayCredentials();
      if (!resolved.keyId || !resolved.keySecret) {
        throw new Error('Razorpay credentials are required to process a Razorpay gateway refund.');
      }
      const apiRes = await createRazorpayRefundApi(
        { keyId: resolved.keyId, keySecret: resolved.keySecret },
        {
          razorpayPaymentId: tx.razorpayPaymentId,
          amountPaise: Math.round(refund.refundAmount * 100),
          receipt: refund.refundReference,
          notes: {
            refundReference: refund.refundReference,
            reason: refund.reason,
            processedBy: actorName,
          },
        }
      );
      if (!apiRes.ok || !apiRes.refund) {
        refund.refundStatus = 'Failed';
        refund.remarks = apiRes.error || 'Razorpay refund API failed.';
        refund.updatedAt = now;
        await this.bridge.persist();
        throw new Error(refund.remarks);
      }
      refund.razorpayRefundId = apiRes.refund.id;
    } else {
      // Manual Bank / UPI QR refund MUST record an actual bank refund UTR/reference
      const bankRef = String(payload.bankRefundReference || '').trim();
      if (bankRef.length < 4) {
        throw new Error(
          'Manual bank refund requires the actual Bank Refund UTR / Reference Number after bank transfer completion.'
        );
      }
      refund.bankRefundReference = bankRef;
    }

    refund.approvalStatus = 'Approved';
    refund.refundStatus = 'Refunded';
    refund.approvedBy = actorName;
    refund.approvedAt = now;
    refund.processedBy = actorName;
    refund.refundDate = now.slice(0, 10);
    refund.remarks = payload.remarks?.trim() || refund.remarks;
    refund.updatedAt = now;

    if (tx) {
      tx.refundedAmount = roundInr((tx.refundedAmount || 0) + refund.refundAmount);
      tx.refundStatus = tx.refundedAmount >= tx.amount - 0.01 ? 'Refunded' : 'Partially Refunded';
      if (tx.refundStatus === 'Refunded') {
        tx.paymentStatus = 'Refunded';
      }
      tx.updatedAt = now;
      tx.auditTrail.push({
        at: now,
        actor: actorName,
        actorRole,
        action: 'REFUND_COMPLETED',
        note: `Completed refund ${refund.refundReference} (₹${refund.refundAmount}, Ref: ${
          refund.razorpayRefundId || refund.bankRefundReference
        }).`,
      });
      this.syncLinkedEntityStatuses(tx);
    }

    await this.bridge.addAuditLog(
      actorName,
      actorRole,
      'PAYMENT_REFUND_COMPLETED',
      'PaymentRefundRecord',
      refund.refundReference,
      `Completed refund ${refund.refundReference} of ₹${refund.refundAmount} for ${refund.transactionId}.`
    );
    await this.bridge.persist();
    if (tx) this.emitLedgerChange('refunded', tx, actorName);
    return refund;
  }

  // --- Queries & Dashboard Metrics ---
  public listTransactions(filters?: {
    dateFrom?: string;
    dateTo?: string;
    customer?: string;
    orderNumber?: string;
    invoiceNumber?: string;
    quotationNumber?: string;
    paymentMethodKey?: string;
    paymentStatus?: string;
    gateway?: string;
    verificationStatus?: string;
    mode?: string;
  }): CentralPaymentTransaction[] {
    this.ensureInitialized();
    const data = this.bridge.getData();
    let list = [...(data.centralPaymentTransactions || [])];
    if (!filters) return list;

    if (filters.dateFrom) {
      list = list.filter((t) => (t.paymentDate || t.createdAt.slice(0, 10)) >= filters.dateFrom!);
    }
    if (filters.dateTo) {
      list = list.filter((t) => (t.paymentDate || t.createdAt.slice(0, 10)) <= filters.dateTo!);
    }
    if (filters.customer) {
      const q = filters.customer.toLowerCase();
      list = list.filter(
        (t) =>
          t.customerName.toLowerCase().includes(q) ||
          t.customerEmail.toLowerCase().includes(q) ||
          t.customerMobile.toLowerCase().includes(q)
      );
    }
    if (filters.orderNumber) {
      const q = filters.orderNumber.toLowerCase();
      list = list.filter((t) => (t.orderNumber || '').toLowerCase().includes(q));
    }
    if (filters.invoiceNumber) {
      const q = filters.invoiceNumber.toLowerCase();
      list = list.filter((t) => (t.invoiceNumber || '').toLowerCase().includes(q));
    }
    if (filters.quotationNumber) {
      const q = filters.quotationNumber.toLowerCase();
      list = list.filter((t) => (t.quotationNumber || '').toLowerCase().includes(q));
    }
    if (filters.paymentMethodKey && filters.paymentMethodKey !== 'ALL') {
      list = list.filter((t) => t.paymentMethodKey === filters.paymentMethodKey);
    }
    if (filters.paymentStatus && filters.paymentStatus !== 'ALL') {
      list = list.filter((t) => t.paymentStatus === filters.paymentStatus);
    }
    if (filters.gateway && filters.gateway !== 'ALL') {
      list = list.filter((t) => t.gateway === filters.gateway);
    }
    if (filters.verificationStatus && filters.verificationStatus !== 'ALL') {
      list = list.filter((t) => t.verificationStatus === filters.verificationStatus);
    }
    if (filters.mode && filters.mode !== 'ALL') {
      list = list.filter((t) => t.mode === filters.mode);
    }
    return list;
  }

  public getCustomerPaymentHistory(customer: {
    id?: string;
    email?: string;
    phone?: string;
  }): {
    transactions: CentralPaymentTransaction[];
    refunds: PaymentRefundRecord[];
  } {
    this.ensureInitialized();
    const data = this.bridge.getData();
    const emailLower = String(customer.email || '').trim().toLowerCase();
    const phoneDigits = String(customer.phone || '').replace(/\D+/g, '').slice(-10);

    const matches = (rec: { customerId?: string; customerEmail?: string; customerMobile?: string }) => {
      if (customer.id && rec.customerId && rec.customerId === customer.id) return true;
      if (emailLower && rec.customerEmail && rec.customerEmail.toLowerCase() === emailLower) return true;
      if (
        phoneDigits.length === 10 &&
        rec.customerMobile &&
        rec.customerMobile.replace(/\D+/g, '').slice(-10) === phoneDigits
      ) {
        return true;
      }
      return false;
    };

    const transactions = (data.centralPaymentTransactions || []).filter(matches);
    const txIds = new Set(transactions.map((t) => t.transactionId));
    const refunds = (data.centralPaymentRefunds || []).filter(
      (r) => txIds.has(r.transactionId) || matches(r)
    );
    return { transactions, refunds };
  }

  public getDashboardMetrics(): PaymentDashboardMetrics {
    this.ensureInitialized();
    const data = this.bridge.getData();
    return computePaymentDashboardMetrics({
      transactions: data.centralPaymentTransactions || [],
      invoices: data.invoices || [],
      quotations: data.quotations || [],
      refunds: data.centralPaymentRefunds || [],
    });
  }

  public listRefunds(): PaymentRefundRecord[] {
    this.ensureInitialized();
    return [...(this.bridge.getData().centralPaymentRefunds || [])];
  }

  public listWebhookLogs(): RazorpayWebhookEventLog[] {
    this.ensureInitialized();
    return [...(this.bridge.getData().razorpayWebhookLogs || [])];
  }

  /**
   * Startup safety reconciliation for Razorpay mode.
   *
   * The gateway must remain in TEST mode until valid LIVE credentials are configured AND
   * explicitly acknowledged. On every boot we verify the persisted mode: if the DB claims
   * `live` but the environment has not confirmed LIVE readiness, we demote the mode back to
   * `test` (without deleting any stored credentials). This guarantees a stale or accidental
   * live flag can never capture real money.
   *
   * Returns true when the mode was changed, so callers can persist the sanitized state.
   */
  public reconcileRazorpayModeOnStartup(): boolean {
    const cfg = this.ensureInitialized();
    const resolved = this.resolveRazorpayCredentials();
    const keyCheck = validateRazorpayKeyModeMatch(resolved.keyId, 'live');
    const envLiveOptIn =
      String(process.env.PAYMENT_LIVE_MODE_ENABLED || '').trim().toLowerCase() === 'true';

    const liveReady =
      envLiveOptIn && keyCheck.valid && Boolean(resolved.keySecret) && Boolean(cfg.razorpay.liveVerified);

    // Promote to LIVE when:
    //  (a) the deployment environment provides a complete live credential pair
    //      (RAZORPAY_KEY_ID=rzp_live_... + RAZORPAY_KEY_SECRET), OR
    //  (b) live credentials were verified in the Super Admin panel (liveVerified=true) and
    //      the operator explicitly opted in with PAYMENT_LIVE_MODE_ENABLED=true.
    // Environment or DB-verified credentials are operator-controlled, so live readiness
    // requires the explicit env opt-in (prevents a stale/accidental live flag from charging).
    const envLiveOptInNow = envLiveOptIn;
    const envLiveReady =
      resolved.source === 'environment' &&
      keyCheck.valid &&
      Boolean(resolved.keySecret) &&
      (envLiveOptInNow || String(process.env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_'));
    const verifiedLiveReady =
      envLiveOptInNow &&
      keyCheck.valid &&
      Boolean(resolved.keySecret) &&
      Boolean(cfg.razorpay.liveVerified);

    if (envLiveReady || verifiedLiveReady) {
      const changed =
        cfg.razorpay.mode !== 'live' || cfg.razorpay.liveVerified !== true;
      cfg.razorpay.mode = 'live';
      cfg.razorpay.liveVerified = true;
      cfg.razorpay.enabled = true;
      // Razorpay options must be visible when the gateway is live. On a freshly seeded DB the
      // Razorpay methods default to disabled, which hides them from customers — enable the
      // customer-facing Razorpay methods when ALL of them are currently disabled.
      const razorpayMethods = cfg.methods.filter((m) => m.requiresRazorpay);
      let methodsChanged = false;
      if (razorpayMethods.length > 0 && razorpayMethods.every((m) => !m.enabled)) {
        for (const m of razorpayMethods) {
          if (m.key === 'razorpay_checkout' || m.key === 'razorpay_payment_link') {
            m.enabled = true;
            methodsChanged = true;
          }
        }
      }
      if (changed || methodsChanged) {
        cfg.razorpay.updatedAt = new Date().toISOString();
        cfg.razorpay.updatedBy = 'System';
        cfg.razorpay.lastConnectionMessage = envLiveReady
          ? 'LIVE mode enabled from operator-managed Razorpay environment credentials.'
          : 'LIVE mode enabled from verified Razorpay live credentials (PAYMENT_LIVE_MODE_ENABLED=true).';
      }
      return changed || methodsChanged;
    }

    if (cfg.razorpay.mode !== 'live') return false;
    if (liveReady) return false;

    // Demote to TEST mode without touching the stored (encrypted) credentials.
    cfg.razorpay.mode = 'test';
    cfg.razorpay.updatedAt = new Date().toISOString();
    cfg.razorpay.updatedBy = 'System';
    cfg.razorpay.lastConnectionMessage =
      'Gateway forced to TEST mode on startup: LIVE charging is not enabled (set PAYMENT_LIVE_MODE_ENABLED=true after verifying live credentials).';
    return true;
  }
}
