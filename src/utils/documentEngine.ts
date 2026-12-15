import {
  BankAccountProfile,
  DeliveryChallan,
  DocumentKind,
  DocumentNumberingConfig,
  DocumentNumberingSeries,
  DocumentRenderSnapshot,
  DocumentSignatureAsset,
  DocumentStudioConfig,
  DocumentTaxMode,
  DocumentTemplateConfig,
  DocumentTemplateFieldVisibility,
  DocumentTermsTemplate,
  Invoice,
  WebsiteSettings,
} from '../types';
import { OFFICIAL_COMPANY_PROFILE, resolveLogoUrl } from './companyProfile';
import { getCurrentFinancialYear } from './numbering';

export const DEFAULT_INVOICE_FIELD_VISIBILITY: DocumentTemplateFieldVisibility = {
  showLogo: true,
  showGstin: true,
  showManufacturingAddress: true,
  showAllOffices: false,
  showWebsite: true,
  showEmail: true,
  showPhone: true,
  showTime: true,
  showPoNumber: false,
  showVehicleNumber: true,
  showStateCode: true,
  showDeliveryAddress: true,
  showSizeColumn: true,
  showHsnColumn: true,
  showUnitColumn: false,
  showDiscountColumn: false,
  showTaxRateColumn: false,
  showTaxBreakdown: true,
  showOtherCharges: true,
  showRoundOff: true,
  showAmountInWords: true,
  showTerms: true,
  showExtraNote: true,
  showBankDetails: true,
  showUpiQr: true,
  showSignature: true,
  showStamp: true,
  showSalesperson: false,
  showReferenceNumber: false,
};

export const DEFAULT_QUOTATION_FIELD_VISIBILITY: DocumentTemplateFieldVisibility = {
  ...DEFAULT_INVOICE_FIELD_VISIBILITY,
  showTime: false,
  showVehicleNumber: false,
  showSalesperson: true,
  showReferenceNumber: true,
};

export const DEFAULT_CHALLAN_FIELD_VISIBILITY: DocumentTemplateFieldVisibility = {
  ...DEFAULT_INVOICE_FIELD_VISIBILITY,
  showTime: true,
  showPoNumber: true,
  showVehicleNumber: true,
  showUnitColumn: true,
  showDiscountColumn: false,
  showTaxRateColumn: false,
  showTaxBreakdown: false,
  showOtherCharges: false,
  showRoundOff: false,
  showAmountInWords: false,
  showBankDetails: false,
  showUpiQr: false,
  showSalesperson: false,
  showReferenceNumber: true,
};

/**
 * Default templates matching KitchKraft's reference Tax Invoice & Quotation PDF design
 * (Purple title bar, Blue section & table headers, Yellow-highlighted total summary,
 * structured bordered table, Terms & Conditions, Authorised Signature, bottom Bank Details)
 * and a distinct Indian Commercial Delivery Challan format.
 */
export function getDefaultDocumentTemplates(): DocumentTemplateConfig[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl-invoice-default',
      name: 'KitchKraft Corporate Tax Invoice',
      documentType: 'invoice',
      isDefault: true,
      isPublished: true,
      version: 2,
      title: 'TAX INVOICE',
      subtitle: 'Original for Recipient',
      titleBarColor: '#5B2C83',
      titleBarTextColor: '#FFFFFF',
      sectionHeaderColor: '#0F294D',
      sectionHeaderTextColor: '#FFFFFF',
      tableHeaderColor: '#EEF3F9',
      tableHeaderTextColor: '#0F294D',
      totalHighlightColor: '#FEF3C7',
      totalHighlightTextColor: '#0F172A',
      borderColor: '#CBD5E1',
      fontFamily: 'Plus Jakarta Sans',
      fontSizePx: 11,
      headerHeightPx: 92,
      headerAlignment: 'split',
      textAlignment: 'left',
      borderWidthPx: 1,
      pageSize: 'A4',
      pageMarginMm: 10,
      sectionSpacingPx: 8,
      columnWidths: {
        sNo: 6,
        description: 36,
        size: 14,
        hsn: 11,
        qty: 8,
        price: 12,
        amount: 13,
      },
      signaturePosition: 'right',
      signatureWidthPx: 140,
      signatureHeightPx: 54,
      stampWidthPx: 84,
      termsPosition: 'above-bank',
      extraNotePosition: 'below-terms',
      bankDetailsPosition: 'bottom',
      fields: { ...DEFAULT_INVOICE_FIELD_VISIBILITY },
      defaultTermsTemplateId: 'terms-invoice-standard',
      defaultBankAccountId: 'bank-primary',
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'tpl-quotation-default',
      name: 'KitchKraft Standard Quotation (Reference PDF)',
      documentType: 'quotation',
      isDefault: true,
      isPublished: true,
      version: 1,
      title: 'QUOTATION',
      subtitle: 'Commercial Equipment Proposal',
      titleBarColor: '#5B2C83',
      titleBarTextColor: '#FFFFFF',
      sectionHeaderColor: '#1D4E89',
      sectionHeaderTextColor: '#FFFFFF',
      tableHeaderColor: '#1D4E89',
      tableHeaderTextColor: '#FFFFFF',
      totalHighlightColor: '#FEF08A',
      totalHighlightTextColor: '#0F172A',
      borderColor: '#334155',
      fontFamily: 'Plus Jakarta Sans',
      fontSizePx: 11,
      headerHeightPx: 92,
      headerAlignment: 'split',
      textAlignment: 'left',
      borderWidthPx: 1,
      pageSize: 'A4',
      pageMarginMm: 10,
      sectionSpacingPx: 8,
      columnWidths: {
        sNo: 6,
        description: 36,
        size: 14,
        hsn: 11,
        qty: 8,
        price: 12,
        amount: 13,
      },
      signaturePosition: 'right',
      signatureWidthPx: 140,
      signatureHeightPx: 54,
      stampWidthPx: 84,
      termsPosition: 'above-bank',
      extraNotePosition: 'below-terms',
      bankDetailsPosition: 'bottom',
      fields: { ...DEFAULT_QUOTATION_FIELD_VISIBILITY },
      defaultTermsTemplateId: 'terms-quotation-standard',
      defaultBankAccountId: 'bank-primary',
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'tpl-challan-default',
      name: 'Indian Commercial Delivery Challan',
      documentType: 'challan',
      isDefault: true,
      isPublished: true,
      version: 1,
      title: 'DELIVERY CHALLAN',
      subtitle: 'NOT A TAX INVOICE — Consignment & Goods Movement Record',
      titleBarColor: '#0F172A',
      titleBarTextColor: '#FFFFFF',
      sectionHeaderColor: '#1E3A8A',
      sectionHeaderTextColor: '#FFFFFF',
      tableHeaderColor: '#1E293B',
      tableHeaderTextColor: '#FFFFFF',
      totalHighlightColor: '#F1F5F9',
      totalHighlightTextColor: '#0F172A',
      borderColor: '#334155',
      fontFamily: 'Plus Jakarta Sans',
      fontSizePx: 11,
      headerHeightPx: 88,
      headerAlignment: 'split',
      textAlignment: 'left',
      borderWidthPx: 1,
      pageSize: 'A4',
      pageMarginMm: 10,
      sectionSpacingPx: 8,
      columnWidths: {
        sNo: 6,
        description: 38,
        size: 16,
        hsn: 12,
        qty: 10,
        price: 8,
        amount: 10,
      },
      signaturePosition: 'right',
      signatureWidthPx: 140,
      signatureHeightPx: 54,
      stampWidthPx: 84,
      termsPosition: 'above-bank',
      extraNotePosition: 'below-terms',
      bankDetailsPosition: 'hidden',
      fields: { ...DEFAULT_CHALLAN_FIELD_VISIBILITY },
      defaultTermsTemplateId: 'terms-challan-standard',
      updatedAt: now,
      updatedBy: 'System',
    },
  ];
}

export function getDefaultTermsTemplates(): DocumentTermsTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'terms-invoice-standard',
      name: 'Standard Invoice Terms (Reference PDF)',
      category: 'Standard Invoice',
      appliesTo: ['invoice'],
      isDefaultFor: { invoice: true },
      items: [
        {
          id: 'tc-inv-1',
          text: 'Goods once sold will not be taken back or exchanged.',
          enabled: true,
          order: 1,
        },
        {
          id: 'tc-inv-2',
          text: 'All disputes are subject to Patna / Vaishali (Bihar) jurisdiction only.',
          enabled: true,
          order: 2,
        },
        {
          id: 'tc-inv-3',
          text: '12 Months warranty against manufacturing defects only; electrical / glass / gas burner wear parts excluded.',
          enabled: true,
          order: 3,
        },
        {
          id: 'tc-inv-4',
          text: 'Interest @ 18% p.a. will be charged on delayed payments beyond due date. E. & O. E.',
          enabled: true,
          order: 4,
        },
      ],
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'terms-quotation-standard',
      name: 'Standard Quotation Terms',
      category: 'Standard Quotation',
      appliesTo: ['quotation'],
      isDefaultFor: { quotation: true },
      items: [
        {
          id: 'tc-qt-1',
          text: 'Payment Terms: 50% advance along with confirmed Purchase Order, balance 50% prior to dispatch.',
          enabled: true,
          order: 1,
        },
        {
          id: 'tc-qt-2',
          text: 'Delivery: Ex-Works Harprasad, Jandaha, Vaishali, Bihar within 10–14 working days from PO & advance receipt.',
          enabled: true,
          order: 2,
        },
        {
          id: 'tc-qt-3',
          text: 'GST @ applicable statutory rates extra. Freight, transit insurance, and unloading at client site extra at actuals unless specified.',
          enabled: true,
          order: 3,
        },
        {
          id: 'tc-qt-4',
          text: 'Warranty: 12 Months manufacturer warranty against fabrication defects. Quotation valid up to the Valid Until date mentioned above.',
          enabled: true,
          order: 4,
        },
      ],
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'terms-challan-standard',
      name: 'Standard Delivery Challan Terms',
      category: 'Delivery Challan',
      appliesTo: ['challan'],
      isDefaultFor: { challan: true },
      items: [
        {
          id: 'tc-dc-1',
          text: 'This Delivery Challan is issued solely for physical movement/delivery of goods and is NOT a Tax Invoice.',
          enabled: true,
          order: 1,
        },
        {
          id: 'tc-dc-2',
          text: 'Please inspect all equipment packages and quantities upon arrival and report any transit discrepancy immediately on this challan.',
          enabled: true,
          order: 2,
        },
        {
          id: 'tc-dc-3',
          text: 'Signed receiver acknowledgement confirms safe receipt of the listed quantities in good physical condition.',
          enabled: true,
          order: 3,
        },
      ],
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'terms-project-turnkey',
      name: 'Project-Based Turnkey Kitchen Terms',
      category: 'Project-Based',
      appliesTo: ['quotation', 'invoice'],
      items: [
        {
          id: 'tc-prj-1',
          text: 'Milestone Billing: 40% advance with approved layout drawing, 40% prior to dispatch, 20% upon site commissioning.',
          enabled: true,
          order: 1,
        },
        {
          id: 'tc-prj-2',
          text: 'Civil, plumbing, electrical 3-phase power points, and gas line readiness at site to be arranged by client prior to installation.',
          enabled: true,
          order: 2,
        },
        {
          id: 'tc-prj-3',
          text: 'Any scope revision after drawing sign-off will be billed separately via revised quotation or supplementary invoice.',
          enabled: true,
          order: 3,
        },
      ],
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'terms-machinery-supply',
      name: 'Industrial Machinery Supply Terms',
      category: 'Machinery Supply',
      appliesTo: ['quotation', 'invoice'],
      items: [
        {
          id: 'tc-mac-1',
          text: 'All machinery is factory-tested before wooden crate packing and insured surface transport dispatch.',
          enabled: true,
          order: 1,
        },
        {
          id: 'tc-mac-2',
          text: 'Motor, compressor, and VFD warranties are governed by respective OEM terms along with 12-month KitchKraft mechanical warranty.',
          enabled: true,
          order: 2,
        },
        {
          id: 'tc-mac-3',
          text: 'Operator training and commissioning support provided as per agreed installation schedule.',
          enabled: true,
          order: 3,
        },
      ],
      updatedAt: now,
      updatedBy: 'System',
    },
    {
      id: 'terms-installation',
      name: 'Site Installation & Commissioning Terms',
      category: 'Installation',
      appliesTo: ['quotation', 'invoice', 'challan'],
      items: [
        {
          id: 'tc-ins-1',
          text: 'On-site technician travel, boarding, and lodging for outstation installations are chargeable at actuals unless included.',
          enabled: true,
          order: 1,
        },
        {
          id: 'tc-ins-2',
          text: 'Client must provide crane/forklift or manpower for heavy machinery shifting from unloading point to kitchen floor.',
          enabled: true,
          order: 2,
        },
      ],
      updatedAt: now,
      updatedBy: 'System',
    },
  ];
}

export function getDefaultBankAccounts(settings?: Partial<WebsiteSettings>): BankAccountProfile[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'bank-primary',
      label: 'Primary Current Account',
      bankName: settings?.bankName || 'ICICI Bank Ltd.',
      branch: settings?.branch || 'Patna Main Branch, Bihar',
      accountHolder: settings?.accountHolder || settings?.companyName || OFFICIAL_COMPANY_PROFILE.companyName,
      accountNumber: settings?.accountNumber || '002405018992',
      ifscCode: settings?.ifscCode || 'ICIC0000024',
      upiId: settings?.upiId || 'kitchkraft@icici',
      qrCodeUrl: settings?.qrCodeUrl || '',
      isDefaultForInvoice: true,
      isDefaultForQuotation: true,
      showOnChallanByDefault: false,
      isActive: true,
      updatedAt: now,
    },
  ];
}

export function getDefaultDocumentNumbering(sequences?: {
  invoiceSequence?: number;
  quotationSequence?: number;
  challanSequence?: number;
}): DocumentNumberingConfig {
  return {
    invoice: {
      prefix: 'KK/INV',
      separator: '/',
      includeFinancialYear: true,
      financialYearFormat: 'YYYY-YY',
      paddingDigits: 4,
      nextSequence: Math.max(1, (sequences?.invoiceSequence ?? 46) + 1),
    },
    quotation: {
      prefix: 'KK/QT',
      separator: '/',
      includeFinancialYear: true,
      financialYearFormat: 'YYYY-YY',
      paddingDigits: 4,
      nextSequence: Math.max(1, (sequences?.quotationSequence ?? 39) + 1),
    },
    challan: {
      prefix: 'KK/DC',
      separator: '/',
      includeFinancialYear: true,
      financialYearFormat: 'YYYY-YY',
      paddingDigits: 4,
      nextSequence: Math.max(1, (sequences?.challanSequence ?? 1)),
    },
  };
}

export function formatSeriesDocumentNumber(
  series: DocumentNumberingSeries,
  sequenceNumber?: number,
  date = new Date()
): string {
  const seq = sequenceNumber ?? series.nextSequence;
  const sep = series.separator || '/';
  const pad = Math.min(8, Math.max(2, Number(series.paddingDigits) || 4));
  const padded = String(Math.max(1, Math.floor(seq))).padStart(pad, '0');
  const cleanPrefix = (series.prefix || 'KK').trim().replace(/\/+$/, '');

  if (!series.includeFinancialYear) {
    return `${cleanPrefix}${sep}${padded}`;
  }

  const fullFy = getCurrentFinancialYear(date); // e.g. 2026-27
  const fyString =
    series.financialYearFormat === 'YY-YY'
      ? `${fullFy.slice(2, 4)}-${fullFy.slice(5, 7)}`
      : fullFy;

  return `${cleanPrefix}${sep}${fyString}${sep}${padded}`;
}

export function isSafeDocumentImageUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed.length <= 4 * 1024 * 1024;
  }
  return false;
}

/**
 * Formats the company address from Company Profile Settings for display under the
 * "Address:" label in the document header without duplicating the company name or
 * printing legacy "Mfg Unit" labels.
 */
export function formatCompanyAddressForHeader(address?: string, companyName?: string): string {
  const raw = (address || OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress || '').trim();
  if (!raw) return 'Harprasad, Jandaha, Vaishali, Bihar - 844505';
  let cleaned = raw
    .replace(/^mfg\.?\s*unit\s*[:\-]?\s*/i, '')
    .replace(/^address\s*[:\-]?\s*/i, '')
    .trim();
  if (companyName) {
    const escaped = companyName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`^${escaped}\\s*[,\\-:]?\\s*`, 'i'), '').trim();
  }
  cleaned = cleaned.replace(/^KitchKraft\s+Industries\s+Pvt\.?\s*Ltd\.?\s*[,\-:]?\s*/i, '').trim();
  // Normalize "Bihar-844505" -> "Bihar - 844505" for crisp print typography
  cleaned = cleaned.replace(/([A-Za-z])-(\d{6})\b/g, '$1 - $2');
  return cleaned || 'Harprasad, Jandaha, Vaishali, Bihar - 844505';
}

export function resolveTaxTreatment(
  taxMode: DocumentTaxMode | undefined,
  companyStateCode: string,
  customerStateCode: string
): { isInterState: boolean; isExempt: boolean; label: string } {
  if (taxMode === 'exempt') {
    return { isInterState: false, isExempt: true, label: 'GST Exempt / Zero-Rated (0%)' };
  }
  if (taxMode === 'cgst_sgst') {
    return { isInterState: false, isExempt: false, label: 'Intra-State (CGST + SGST)' };
  }
  if (taxMode === 'igst') {
    return { isInterState: true, isExempt: false, label: 'Inter-State (IGST)' };
  }
  const inter = companyStateCode !== customerStateCode;
  return {
    isInterState: inter,
    isExempt: false,
    label: inter ? 'Auto — Inter-State (IGST)' : 'Auto — Intra-State (CGST + SGST)',
  };
}

export function getActiveTermsLines(template?: DocumentTermsTemplate): string[] {
  if (!template) return [];
  return [...(template.items || [])]
    .filter((item) => item.enabled && item.text.trim().length > 0)
    .sort((a, b) => a.order - b.order)
    .map((item) => item.text.trim());
}

export function pickDefaultTemplate(
  templates: DocumentTemplateConfig[],
  documentType: DocumentKind,
  preferredId?: string
): DocumentTemplateConfig {
  const defaults = getDefaultDocumentTemplates();
  const fallback = defaults.find((t) => t.documentType === documentType) || defaults[0];
  const ofType = (templates || []).filter((t) => t.documentType === documentType);
  if (preferredId) {
    const exact = ofType.find((t) => t.id === preferredId);
    if (exact) return exact;
  }
  return (
    ofType.find((t) => t.isDefault && t.isPublished) ||
    ofType.find((t) => t.isDefault) ||
    ofType[0] ||
    fallback
  );
}

export function pickApprovedSignature(
  signatures: DocumentSignatureAsset[],
  documentType: DocumentKind,
  preferredId?: string,
  isStamp = false
): DocumentSignatureAsset | undefined {
  const valid = (signatures || []).filter(
    (s) => Boolean(s.isStamp) === isStamp && s.isEnabled && s.isApproved && isSafeDocumentImageUrl(s.imageUrl)
  );
  if (preferredId) {
    const exact = valid.find((s) => s.id === preferredId);
    if (exact) return exact;
  }
  return valid.find((s) => s.isDefaultFor?.[documentType]);
}

export function pickBankAccount(
  banks: BankAccountProfile[],
  documentType: DocumentKind,
  preferredId?: string,
  settings?: WebsiteSettings
): BankAccountProfile | undefined {
  const active = (banks || []).filter((b) => b.isActive);
  if (preferredId) {
    const exact = active.find((b) => b.id === preferredId);
    if (exact) return exact;
  }
  if (documentType === 'invoice') {
    const found = active.find((b) => b.isDefaultForInvoice) || active[0];
    if (found) return found;
  } else if (documentType === 'quotation') {
    const found = active.find((b) => b.isDefaultForQuotation) || active[0];
    if (found) return found;
  } else if (documentType === 'challan') {
    const found = active.find((b) => b.showOnChallanByDefault);
    if (found) return found;
    return undefined;
  }
  if (settings) {
    return getDefaultBankAccounts(settings)[0];
  }
  return undefined;
}

export function createDocumentSnapshot(params: {
  documentType: DocumentKind;
  documentNumber: string;
  actorName: string;
  settings: WebsiteSettings;
  studioConfig: DocumentStudioConfig;
  templateId?: string;
  selectedSignatureId?: string;
  selectedStampId?: string;
  selectedBankId?: string;
  explicitBankDetails?: {
    bankName: string;
    branch: string;
    accountHolder: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
    qrCodeUrl?: string;
  };
  qrCode?: {
    verificationToken: string;
    verificationUrl: string;
    qrCodeDataUrl: string;
    generatedAt: string;
  };
}): DocumentRenderSnapshot {
  const {
    documentType,
    documentNumber,
    actorName,
    settings,
    studioConfig,
    templateId,
    selectedSignatureId,
    selectedStampId,
    selectedBankId,
    explicitBankDetails,
    qrCode,
  } = params;

  const template = pickDefaultTemplate(studioConfig.templates, documentType, templateId);
  const sig = pickApprovedSignature(
    studioConfig.signatures,
    documentType,
    selectedSignatureId || template.defaultSignatureId,
    false
  );
  const stamp = pickApprovedSignature(
    studioConfig.signatures,
    documentType,
    selectedStampId || template.defaultStampId,
    true
  );
  const bank =
    explicitBankDetails ||
    pickBankAccount(
      studioConfig.bankAccounts,
      documentType,
      selectedBankId || template.defaultBankAccountId,
      settings
    );

  const safeSlug = documentNumber.replace(/[^A-Za-z0-9_-]/g, '_');

  return {
    capturedAt: new Date().toISOString(),
    capturedBy: actorName,
    pdfReference: `${safeSlug}.pdf`,
    companyProfile: {
      companyName: settings.companyName || OFFICIAL_COMPANY_PROFILE.companyName,
      tagline: settings.tagline || OFFICIAL_COMPANY_PROFILE.tagline,
      logoUrl: resolveLogoUrl(settings.logoUrl),
      gstin: settings.gstin || '10AAJCK7521N1ZF',
      panNumber: settings.panNumber || 'AAJCK7521N',
      manufacturingUnitAddress:
        settings.manufacturingUnitAddress || OFFICIAL_COMPANY_PROFILE.manufacturingUnitAddress,
      corporateOfficeAddress:
        settings.corporateOfficeAddress || OFFICIAL_COMPANY_PROFILE.corporateOfficeAddress,
      branchOfficeAddress:
        settings.branchOfficeAddress || OFFICIAL_COMPANY_PROFILE.branchOfficeAddress,
      email: settings.email || OFFICIAL_COMPANY_PROFILE.email,
      phone: settings.phone || OFFICIAL_COMPANY_PROFILE.phone,
      altPhone: settings.altPhone || OFFICIAL_COMPANY_PROFILE.altPhone,
      website: settings.website || 'www.kitchkraft.in',
      state: settings.state || 'Bihar',
    },
    template: JSON.parse(JSON.stringify(template)),
    signature: sig
      ? {
          id: sig.id,
          label: sig.label,
          role: sig.role,
          signerName: sig.signerName,
          imageUrl: sig.imageUrl,
          position: sig.position,
          widthPx: sig.widthPx,
          heightPx: sig.heightPx,
        }
      : undefined,
    stamp: stamp
      ? {
          id: stamp.id,
          label: stamp.label,
          imageUrl: stamp.imageUrl,
          widthPx: stamp.widthPx,
          heightPx: stamp.heightPx,
        }
      : undefined,
    bankAccount: bank
      ? {
          id: 'id' in bank && typeof bank.id === 'string' ? bank.id : undefined,
          bankName: bank.bankName,
          branch: bank.branch,
          accountHolder: bank.accountHolder,
          accountNumber: bank.accountNumber,
          ifscCode: bank.ifscCode,
          upiId: bank.upiId,
          qrCodeUrl: bank.qrCodeUrl,
        }
      : undefined,
    qrCode: qrCode
      ? {
          verificationToken: qrCode.verificationToken,
          verificationUrl: qrCode.verificationUrl,
          qrCodeDataUrl: qrCode.qrCodeDataUrl,
          generatedAt: qrCode.generatedAt,
        }
      : undefined,
  };
}

export interface InvoiceItemDeliveryBalance {
  sNo: number;
  productId?: string;
  description: string;
  size?: string;
  sku?: string;
  hsnCode: string;
  unit: string;
  invoicedQuantity: number;
  deliveredQuantity: number;
  remainingQuantity: number;
}

/**
 * Computes per-item delivered vs remaining quantities across all non-cancelled
 * Delivery Challans linked to an Invoice (supporting partial & multi-challan deliveries).
 */
export function computeInvoiceDeliverySummary(
  invoice: Invoice,
  allChallans: DeliveryChallan[]
): {
  linkedChallans: DeliveryChallan[];
  items: InvoiceItemDeliveryBalance[];
  totalInvoicedQty: number;
  totalDeliveredQty: number;
  totalRemainingQty: number;
  deliveryProgressStatus: 'Not Dispatched' | 'Partially Dispatched' | 'Fully Dispatched';
} {
  const linkedChallans = (allChallans || []).filter(
    (ch) =>
      ch.status !== 'Cancelled' &&
      (ch.invoiceId === invoice.id ||
        (ch.referenceInvoiceNo && ch.referenceInvoiceNo === invoice.invoiceNumber))
  );

  const items: InvoiceItemDeliveryBalance[] = (invoice.items || []).map((invItem, idx) => {
    const keyDesc = invItem.description.trim().toLowerCase();
    const deliveredQuantity = linkedChallans.reduce((sum, ch) => {
      const matched = (ch.items || []).reduce((itemSum, chItem) => {
        const matchByProd =
          invItem.productId && chItem.productId && invItem.productId === chItem.productId;
        const matchBySku = invItem.sku && chItem.sku && invItem.sku === chItem.sku;
        const matchByDesc = chItem.description.trim().toLowerCase() === keyDesc;
        if (matchByProd || matchBySku || matchByDesc) {
          return itemSum + (Number(chItem.quantity) || 0);
        }
        return itemSum;
      }, 0);
      return sum + matched;
    }, 0);

    const invoicedQuantity = Number(invItem.quantity) || 0;
    const remainingQuantity = Math.max(0, Number((invoicedQuantity - deliveredQuantity).toFixed(3)));

    return {
      sNo: invItem.sNo || idx + 1,
      productId: invItem.productId,
      description: invItem.description,
      size: invItem.size,
      sku: invItem.sku,
      hsnCode: invItem.hsnCode || '',
      unit: invItem.unit || 'Nos',
      invoicedQuantity,
      deliveredQuantity,
      remainingQuantity,
    };
  });

  const totalInvoicedQty = items.reduce((s, it) => s + it.invoicedQuantity, 0);
  const totalDeliveredQty = items.reduce((s, it) => s + it.deliveredQuantity, 0);
  const totalRemainingQty = Math.max(0, totalInvoicedQty - totalDeliveredQty);

  const deliveryProgressStatus: 'Not Dispatched' | 'Partially Dispatched' | 'Fully Dispatched' =
    totalDeliveredQty <= 0
      ? 'Not Dispatched'
      : totalRemainingQty > 0
      ? 'Partially Dispatched'
      : 'Fully Dispatched';

  return {
    linkedChallans,
    items,
    totalInvoicedQty,
    totalDeliveredQty,
    totalRemainingQty,
    deliveryProgressStatus,
  };
}
