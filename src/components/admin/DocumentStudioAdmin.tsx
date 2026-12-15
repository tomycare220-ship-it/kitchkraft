import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Hash,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Save,
  ScrollText,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import {
  BankAccountProfile,
  DeliveryChallan,
  DocumentKind,
  DocumentNumberingConfig,
  DocumentNumberingSeries,
  DocumentSignatureAsset,
  DocumentStudioConfig,
  DocumentTemplateConfig,
  DocumentTemplateFieldVisibility,
  DocumentTermsClause,
  DocumentTermsTemplate,
  Invoice,
  Quotation,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import {
  formatSeriesDocumentNumber,
  getDefaultDocumentNumbering,
  getDefaultDocumentTemplates,
  isSafeDocumentImageUrl,
} from '../../utils/documentEngine';
import { DocumentSheetRenderer } from './DocumentSheetRenderer';
import { SignatureUploaderWidget } from './SignatureUploaderWidget';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface DocumentStudioAdminProps {
  settings: WebsiteSettings;
  studioConfig: DocumentStudioConfig;
  canManageSignatures: boolean;
  onStudioConfigChange: (config: DocumentStudioConfig) => void;
}

type StudioTab = 'templates' | 'signatures' | 'terms' | 'banks' | 'numbering';

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

const FONT_OPTIONS = [
  'Plus Jakarta Sans',
  'Inter',
  'Arial',
  'Helvetica',
  'Roboto',
  'Georgia',
];

const TERMS_CATEGORIES: DocumentTermsTemplate['category'][] = [
  'Standard Invoice',
  'Standard Quotation',
  'Delivery Challan',
  'Project-Based',
  'Machinery Supply',
  'Installation',
  'Custom',
];

const SIGNATURE_ROLES: DocumentSignatureAsset['role'][] = [
  'Authorized Signatory',
  'Managing Director',
  'Accountant',
  'Company Stamp / Seal',
  'Additional Approved',
];

const FIELD_TOGGLE_ITEMS: Array<{ key: keyof DocumentTemplateFieldVisibility; label: string }> = [
  { key: 'showLogo', label: 'Company Logo' },
  { key: 'showGstin', label: 'GSTIN' },
  { key: 'showManufacturingAddress', label: 'Manufacturing Unit Address' },
  { key: 'showAllOffices', label: 'All Office Branches' },
  { key: 'showWebsite', label: 'Website URL' },
  { key: 'showEmail', label: 'Company Email' },
  { key: 'showPhone', label: 'Contact Numbers' },
  { key: 'showTime', label: 'Document Time' },
  { key: 'showPoNumber', label: 'PO / Customer Order No.' },
  { key: 'showReferenceNumber', label: 'Reference No.' },
  { key: 'showVehicleNumber', label: 'Vehicle / Dispatch Info' },
  { key: 'showStateCode', label: 'State & State Code' },
  { key: 'showDeliveryAddress', label: 'Delivery / Ship-To Address' },
  { key: 'showSalesperson', label: 'Assigned Salesperson' },
  { key: 'showSizeColumn', label: 'Size / Dimension Column' },
  { key: 'showHsnColumn', label: 'HSN / SAC Column' },
  { key: 'showUnitColumn', label: 'Unit Column' },
  { key: 'showDiscountColumn', label: 'Discount Column' },
  { key: 'showTaxRateColumn', label: 'GST % Column' },
  { key: 'showTaxBreakdown', label: 'GST Tax Breakdown' },
  { key: 'showOtherCharges', label: 'Freight / Other Charges' },
  { key: 'showRoundOff', label: 'Round Off Row' },
  { key: 'showAmountInWords', label: 'Amount in Words' },
  { key: 'showTerms', label: 'Terms & Conditions' },
  { key: 'showExtraNote', label: 'Extra Note (when filled)' },
  { key: 'showBankDetails', label: 'Bank Details Block' },
  { key: 'showUpiQr', label: 'UPI / Payment QR' },
  { key: 'showSignature', label: 'Authorised Signature' },
  { key: 'showStamp', label: 'Company Seal / Stamp' },
];

function buildSampleInvoice(settings: WebsiteSettings): Invoice {
  const today = new Date().toISOString().split('T')[0];
  return {
    id: 'sample-inv-preview',
    invoiceNumber: 'KK/2026-27/0142',
    invoiceDate: today,
    invoiceTime: '11:30 AM',
    dueDate: today,
    poNumber: 'PO-RG-2026-88',
    customerName: 'Rahul Kumar Gupta',
    companyName: 'Royal Spice Kitchen & Banquet, Gaya',
    email: 'accounts@royalspicegaya.in',
    phone: '+91 98350 11223',
    billingAddress: 'Station Road, Near Tower Chowk, Gaya, Bihar - 823001',
    shippingAddress: 'Bypass Banquet Hall, Bodhgaya Road, Gaya, Bihar - 823001',
    gstin: '10AABCR9821F1Z4',
    placeOfSupply: 'Bihar (10)',
    stateName: 'Bihar',
    stateCode: '10',
    vehicleNumber: 'BR-01-GD-4421',
    isInterState: false,
    taxMode: 'cgst_sgst',
    items: [
      {
        sNo: 1,
        description: 'Heavy Duty 3 Burner Indian Cooking Range (SS 304)',
        size: '60" x 28" x 34"',
        hsnCode: '84198190',
        quantity: 2,
        unit: 'Nos',
        rate: 38500,
        taxableValue: 77000,
        gstRate: 18,
        cgstAmount: 6930,
        sgstAmount: 6930,
        igstAmount: 0,
        totalAmount: 90860,
      },
      {
        sNo: 2,
        description: '4 Door Vertical Commercial Deep Chiller (SS 304)',
        size: '48" x 30" x 84"',
        hsnCode: '84185000',
        quantity: 1,
        unit: 'Nos',
        rate: 64000,
        taxableValue: 64000,
        gstRate: 18,
        cgstAmount: 5760,
        sgstAmount: 5760,
        igstAmount: 0,
        totalAmount: 75520,
      },
    ],
    subtotal: 141000,
    discountTotal: 0,
    taxableTotal: 141000,
    cgstTotal: 12690,
    sgstTotal: 12690,
    igstTotal: 0,
    totalGst: 25380,
    freightCharges: 2500,
    otherCharges: 0,
    roundOff: 0,
    grandTotal: 168880,
    amountInWords: 'One Lakh Sixty Eight Thousand Eight Hundred Eighty Rupees Only',
    status: 'Unpaid',
    paidAmount: 0,
    extraNote: 'Delivery scheduled with commissioning engineer. Please ensure 3-phase power point before unloading.',
    bankDetails: {
      bankName: settings.bankName || 'HDFC Bank',
      accountHolder: settings.companyName || 'KitchKraft Industries Pvt. Ltd.',
      accountNumber: settings.accountNumber || '50200078912345',
      ifscCode: settings.ifscCode || 'HDFC0001234',
      branch: settings.branch || 'Patna Main Branch',
      upiId: settings.upiId || 'kitchkraft@hdfcbank',
    },
  };
}

function buildSampleQuotation(): Quotation {
  const today = new Date().toISOString().split('T')[0];
  return {
    id: 'sample-qt-preview',
    quotationNumber: 'KK/QT/2026-27/0058',
    createdAt: today,
    quotationDate: today,
    validUntil: today,
    referenceNumber: 'ENQ-PAT-409',
    customerName: 'Anurag Sinha',
    companyName: 'Grand Maurya Hotel & Cloud Kitchen',
    email: 'procurement@grandmaurya.in',
    phone: '+91 94310 55412',
    billingAddress: 'Fraser Road, Patna, Bihar - 800001',
    shippingAddress: 'Bailey Road Kitchen Hub, Patna, Bihar - 800014',
    gstin: '10AAACG5512D1Z9',
    placeOfSupply: 'Bihar (10)',
    stateName: 'Bihar',
    stateCode: '10',
    isInterState: false,
    taxMode: 'cgst_sgst',
    items: [
      {
        productId: 'sample-1',
        description: 'Commercial Planetary Dough Mixer 40L (SS 304)',
        sku: 'KK-BK-40L',
        size: '24" x 28" x 48"',
        hsnCode: '84381010',
        quantity: 1,
        unit: 'Nos',
        unitPrice: 58000,
        discountPercent: 5,
        gstRate: 18,
        taxableAmount: 55100,
        totalAmount: 65018,
      },
      {
        productId: 'sample-2',
        description: 'SS Exhaust Canopy Hood with Baffle Filters',
        sku: 'KK-EX-72',
        size: '72" x 36" x 24"',
        hsnCode: '84146000',
        quantity: 1,
        unit: 'Nos',
        unitPrice: 32000,
        discountPercent: 0,
        gstRate: 18,
        taxableAmount: 32000,
        totalAmount: 37760,
      },
    ],
    subtotal: 90000,
    discountAmount: 2900,
    taxableAmount: 87100,
    cgstAmount: 7839,
    sgstAmount: 7839,
    igstAmount: 0,
    freightInstallationCharges: 3500,
    otherCharges: 0,
    roundOff: 0,
    grandTotal: 106278,
    status: 'Sent',
    paymentTerms: '50% advance with confirmed PO, balance 50% prior to dispatch.',
    deliveryTerms: '12-15 working days from advance confirmation.',
    warrantyTerms: '12 months manufacturing warranty on SS fabrication & major components.',
    assignedSalesperson: 'Vikash Verma (Sales Manager)',
    extraNote: 'Prices include heavy-duty bubble & wooden crate packing for safe transit.',
  };
}

function buildSampleChallan(): DeliveryChallan {
  const today = new Date().toISOString().split('T')[0];
  return {
    id: 'sample-dc-preview',
    challanNumber: 'KK/DC/2026-27/0031',
    date: today,
    time: '02:15 PM',
    referenceInvoiceNo: 'KK/2026-27/0142',
    invoiceDate: today,
    customerOrderNumber: 'PO-RG-2026-88',
    deliveryDate: today,
    customerName: 'Rahul Kumar Gupta',
    companyName: 'Royal Spice Kitchen & Banquet, Gaya',
    billingAddress: 'Station Road, Near Tower Chowk, Gaya, Bihar - 823001',
    deliveryAddress: 'Bypass Banquet Hall, Bodhgaya Road, Gaya, Bihar - 823001',
    gstin: '10AABCR9821F1Z4',
    mobileNumber: '+91 98350 11223',
    vehicleNumber: 'BR-01-GD-4421',
    transporterName: 'Vaishali Cargo Movers',
    transporterId: '10AABCV1234K1Z1',
    transportDetails: 'LR #VCM-7782',
    dispatchFrom: 'KitchKraft Works, Harprasad, Jandaha, Vaishali',
    deliveryTo: 'Bypass Banquet Hall, Gaya, Bihar',
    reasonForTransportation: 'Partial Delivery',
    stateName: 'Bihar',
    stateCode: '10',
    items: [
      {
        sNo: 1,
        description: 'Heavy Duty 3 Burner Indian Cooking Range (SS 304)',
        size: '60" x 28" x 34"',
        hsnCode: '84198190',
        quantity: 2,
        invoicedQuantity: 2,
        unit: 'Nos',
        remarks: 'Checked & packed in wooden crate',
      },
      {
        sNo: 2,
        description: '4 Door Vertical Commercial Deep Chiller (SS 304)',
        size: '48" x 30" x 84"',
        hsnCode: '84185000',
        quantity: 1,
        invoicedQuantity: 1,
        unit: 'Nos',
        remarks: 'Handle upright during unloading',
      },
    ],
    totalQuantity: 3,
    dispatchDetails: 'Dispatched from Jandaha Factory Gate #2',
    specialInstructions: 'Verify stainless steel protective film and accessories pouch upon receipt.',
    extraNote: 'Partial Consignment #1 of 1 — Complete lot dispatched.',
    terms: [
      'Goods dispatched under this Delivery Challan are NOT a Tax Invoice.',
      'Please inspect consignment quantity and outer packing before signing acknowledgement.',
    ],
    status: 'Dispatched',
  };
}

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      reject(new Error('Only PNG, JPG, and WebP images are supported.'));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      reject(new Error('Image size must be 2 MB or smaller.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!isSafeDocumentImageUrl(result)) {
        reject(new Error('Image failed security validation.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const DocumentStudioAdmin: React.FC<DocumentStudioAdminProps> = ({
  settings,
  studioConfig,
  canManageSignatures,
  onStudioConfigChange,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('templates');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // --- Tab 1: Templates state ---
  const [docTypeFilter, setDocTypeFilter] = useState<DocumentKind>('invoice');
  const templatesForType = useMemo(
    () => (studioConfig.templates || []).filter((t) => t.documentType === docTypeFilter),
    [studioConfig.templates, docTypeFilter]
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [editingTemplate, setEditingTemplate] = useState<DocumentTemplateConfig | null>(null);

  useEffect(() => {
    const match =
      templatesForType.find((t) => t.id === selectedTemplateId) ||
      templatesForType.find((t) => t.isDefault) ||
      templatesForType[0] ||
      getDefaultDocumentTemplates().find((t) => t.documentType === docTypeFilter)!;
    setSelectedTemplateId(match.id);
    setEditingTemplate({
      ...match,
      fields: { ...match.fields },
      columnWidths: { ...match.columnWidths },
    });
  }, [docTypeFilter, studioConfig.templates, selectedTemplateId]);

  const sampleInvoice = useMemo(() => buildSampleInvoice(settings), [settings]);
  const sampleQuotation = useMemo(() => buildSampleQuotation(), []);
  const sampleChallan = useMemo(() => buildSampleChallan(), []);

  // --- Tab 2: Signatures state ---
  const [sigDraft, setSigDraft] = useState<Partial<DocumentSignatureAsset>>({
    label: '',
    role: 'Authorized Signatory',
    signerName: '',
    imageUrl: '',
    isStamp: false,
    isEnabled: true,
    isApproved: true,
    isDefaultFor: { invoice: false, quotation: false, challan: false },
    position: 'right',
    widthPx: 140,
    heightPx: 54,
  });

  // --- Tab 3: Terms state ---
  const [selectedTermsId, setSelectedTermsId] = useState<string>('');
  const [termsDraft, setTermsDraft] = useState<Partial<DocumentTermsTemplate>>({
    name: '',
    category: 'Custom',
    appliesTo: ['invoice'],
    isDefaultFor: { invoice: false, quotation: false, challan: false },
    items: [{ id: `clause-${Date.now()}`, text: '', enabled: true, order: 1 }],
    archived: false,
  });

  useEffect(() => {
    const list = studioConfig.termsTemplates || [];
    if (!selectedTermsId && list.length > 0) {
      const first = list[0];
      setSelectedTermsId(first.id);
      setTermsDraft({
        ...first,
        appliesTo: [...first.appliesTo],
        isDefaultFor: { ...(first.isDefaultFor || {}) },
        items: first.items.map((c) => ({ ...c })),
      });
    }
  }, [studioConfig.termsTemplates, selectedTermsId]);

  // --- Tab 4: Banks state ---
  const [bankDraft, setBankDraft] = useState<Partial<BankAccountProfile>>({
    label: '',
    bankName: '',
    branch: '',
    accountHolder: settings.companyName || 'KitchKraft Industries Pvt. Ltd.',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
    qrCodeUrl: '',
    isDefaultForInvoice: false,
    isDefaultForQuotation: false,
    showOnChallanByDefault: false,
    isActive: true,
  });

  // --- Tab 5: Numbering state ---
  const [numberingDraft, setNumberingDraft] = useState<DocumentNumberingConfig>(
    studioConfig.numbering || getDefaultDocumentNumbering()
  );

  useEffect(() => {
    if (studioConfig.numbering) {
      setNumberingDraft({
        invoice: { ...studioConfig.numbering.invoice },
        quotation: { ...studioConfig.numbering.quotation },
        challan: { ...studioConfig.numbering.challan },
      });
    }
  }, [studioConfig.numbering]);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setNotice({ type, message });
  };

  // --- Template Handlers ---
  const handleSelectTemplate = (tpl: DocumentTemplateConfig) => {
    setSelectedTemplateId(tpl.id);
    setEditingTemplate({
      ...tpl,
      fields: { ...tpl.fields },
      columnWidths: { ...tpl.columnWidths },
    });
  };

  const handleSaveTemplate = async (publish?: boolean) => {
    if (!editingTemplate || busyAction) return;
    setBusyAction(publish ? 'publish-template' : 'save-template');
    setNotice(null);
    try {
      const payload: Partial<DocumentTemplateConfig> & { documentType: DocumentKind } = {
        ...editingTemplate,
        isPublished: publish !== undefined ? publish : editingTemplate.isPublished,
      };
      const res = await api.saveDocumentTemplate(payload);
      onStudioConfigChange(res.config);
      setSelectedTemplateId(res.template.id);
      showNotice(
        'success',
        publish
          ? `Template "${res.template.name}" saved and published (v${res.template.version}).`
          : `Template "${res.template.name}" saved (v${res.template.version}).`
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save document template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicateTemplate = async () => {
    if (!editingTemplate || busyAction) return;
    setBusyAction('dup-template');
    setNotice(null);
    try {
      const res = await api.duplicateDocumentTemplate(editingTemplate.id);
      onStudioConfigChange(res.config);
      setSelectedTemplateId(res.template.id);
      showNotice('success', `Duplicated template as "${res.template.name}".`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to duplicate template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetDefaultTemplate = async () => {
    if (!editingTemplate || busyAction) return;
    setBusyAction('default-template');
    setNotice(null);
    try {
      const res = await api.setDefaultDocumentTemplate(editingTemplate.id);
      onStudioConfigChange(res.config);
      showNotice('success', `"${res.template.name}" is now the active default for ${docTypeFilter}s.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to set default template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreFactoryTemplate = async () => {
    if (busyAction) return;
    setBusyAction('restore-template');
    setNotice(null);
    try {
      const res = await api.restoreDefaultDocumentTemplate(docTypeFilter);
      onStudioConfigChange(res.config);
      setSelectedTemplateId(res.template.id);
      showNotice('success', `Factory reference layout restored for ${docTypeFilter}.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to restore factory template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (busyAction) return;
    setBusyAction(`del-tpl-${templateId}`);
    setNotice(null);
    try {
      const res = await api.deleteDocumentTemplate(templateId);
      onStudioConfigChange(res.config);
      setSelectedTemplateId('');
      showNotice('success', 'Template deleted.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Cannot delete this template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSignature = async (e?: React.FormEvent): Promise<boolean> => {
    if (e) e.preventDefault();
    if (!canManageSignatures || busyAction) return false;
    if (!sigDraft.label?.trim()) {
      showNotice('error', 'Signature label is required.');
      return false;
    }
    if (!sigDraft.imageUrl || !isSafeDocumentImageUrl(sigDraft.imageUrl)) {
      showNotice('error', 'Please upload a valid 600 × 600 px PNG, JPG, or JPEG signature/seal image (max 600 KB).');
      return false;
    }
    setBusyAction('save-sig');
    setNotice(null);
    try {
      const res = await api.saveDocumentSignature({
        ...sigDraft,
        isStamp: sigDraft.isStamp || sigDraft.role === 'Company Stamp / Seal',
      });
      onStudioConfigChange(res.config);
      setSigDraft({
        label: '',
        role: 'Authorized Signatory',
        signerName: '',
        imageUrl: '',
        isStamp: false,
        isEnabled: true,
        isApproved: true,
        isDefaultFor: { invoice: false, quotation: false, challan: false },
        position: 'right',
        widthPx: 140,
        heightPx: 54,
      });
      showNotice('success', `Saved Successfully — "${res.signature.label}" is now ready for documents.`);
      return true;
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save signature asset.');
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSignatureFlag = async (
    asset: DocumentSignatureAsset,
    patch: Partial<DocumentSignatureAsset>
  ) => {
    if (!canManageSignatures || busyAction) return;
    setBusyAction(`sig-${asset.id}`);
    setNotice(null);
    try {
      const res = await api.saveDocumentSignature({ ...asset, ...patch });
      onStudioConfigChange(res.config);
      showNotice('success', `Updated "${asset.label}".`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update signature.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteSignature = async (id: string) => {
    if (!canManageSignatures || busyAction) return;
    setBusyAction(`del-sig-${id}`);
    setNotice(null);
    try {
      const res = await api.deleteDocumentSignature(id);
      onStudioConfigChange(res.config);
      if (sigDraft.id === id) {
        setSigDraft({
          label: '',
          role: 'Authorized Signatory',
          signerName: '',
          imageUrl: '',
          isStamp: false,
          isEnabled: true,
          isApproved: true,
          isDefaultFor: { invoice: false, quotation: false, challan: false },
          position: 'right',
          widthPx: 140,
          heightPx: 54,
        });
      }
      showNotice('success', 'Signature / seal removed.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to remove signature.');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Terms Handlers ---
  const handleSelectTerms = (tpl: DocumentTermsTemplate) => {
    setSelectedTermsId(tpl.id);
    setTermsDraft({
      ...tpl,
      appliesTo: [...tpl.appliesTo],
      isDefaultFor: { ...(tpl.isDefaultFor || {}) },
      items: tpl.items.map((c) => ({ ...c })),
    });
  };

  const handleNewTerms = () => {
    setSelectedTermsId('__new__');
    setTermsDraft({
      name: '',
      category: 'Custom',
      appliesTo: ['invoice', 'quotation'],
      isDefaultFor: { invoice: false, quotation: false, challan: false },
      items: [{ id: `clause-${Date.now()}`, text: '', enabled: true, order: 1 }],
      archived: false,
    });
  };

  const handleMoveClause = (index: number, direction: -1 | 1) => {
    const items = [...(termsDraft.items || [])];
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const temp = items[index];
    items[index] = items[target];
    items[target] = temp;
    setTermsDraft({
      ...termsDraft,
      items: items.map((c, idx) => ({ ...c, order: idx + 1 })),
    });
  };

  const handleSaveTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    if (!termsDraft.name?.trim()) {
      showNotice('error', 'Terms template name is required.');
      return;
    }
    const cleanedItems = (termsDraft.items || [])
      .filter((c) => c.text.trim().length > 0)
      .map((c, idx) => ({ ...c, text: c.text.trim(), order: idx + 1 }));
    if (cleanedItems.length === 0) {
      showNotice('error', 'Add at least one non-empty clause.');
      return;
    }
    setBusyAction('save-terms');
    setNotice(null);
    try {
      const res = await api.saveTermsTemplate({
        ...termsDraft,
        items: cleanedItems,
      });
      onStudioConfigChange(res.config);
      setSelectedTermsId(res.terms.id);
      setTermsDraft({
        ...res.terms,
        appliesTo: [...res.terms.appliesTo],
        isDefaultFor: { ...(res.terms.isDefaultFor || {}) },
        items: res.terms.items.map((c) => ({ ...c })),
      });
      showNotice('success', `Saved Terms template "${res.terms.name}".`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save Terms template.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteTerms = async (id: string) => {
    if (busyAction) return;
    setBusyAction(`del-terms-${id}`);
    setNotice(null);
    try {
      const res = await api.deleteTermsTemplate(id);
      onStudioConfigChange(res.config);
      setSelectedTermsId('');
      showNotice('success', 'Terms template deleted.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete Terms template.');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Bank Handlers ---
  const handleBankQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setBankDraft((prev) => ({ ...prev, qrCodeUrl: dataUrl }));
      setNotice(null);
    } catch (err: any) {
      showNotice('error', err?.message || 'Invalid QR image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    if (
      !bankDraft.bankName?.trim() ||
      !bankDraft.accountHolder?.trim() ||
      !bankDraft.accountNumber?.trim() ||
      !bankDraft.ifscCode?.trim()
    ) {
      showNotice('error', 'Bank Name, Account Holder, Account Number, and IFSC Code are required.');
      return;
    }
    setBusyAction('save-bank');
    setNotice(null);
    try {
      const res = await api.saveBankAccount({
        ...bankDraft,
        label: bankDraft.label?.trim() || `${bankDraft.bankName} — ${bankDraft.branch || 'Main'}`,
      });
      onStudioConfigChange(res.config);
      setBankDraft({
        label: '',
        bankName: '',
        branch: '',
        accountHolder: settings.companyName || 'KitchKraft Industries Pvt. Ltd.',
        accountNumber: '',
        ifscCode: '',
        upiId: '',
        qrCodeUrl: '',
        isDefaultForInvoice: false,
        isDefaultForQuotation: false,
        showOnChallanByDefault: false,
        isActive: true,
      });
      showNotice('success', `Saved bank profile "${res.bank.label}".`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save bank account.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteBank = async (id: string) => {
    if (busyAction) return;
    setBusyAction(`del-bank-${id}`);
    setNotice(null);
    try {
      const res = await api.deleteBankAccount(id);
      onStudioConfigChange(res.config);
      showNotice('success', 'Bank profile deleted.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete bank profile.');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Numbering Handler ---
  const handleSaveNumbering = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction('save-numbering');
    setNotice(null);
    try {
      const res = await api.updateDocumentNumbering(numberingDraft);
      onStudioConfigChange(res.config);
      showNotice('success', 'Document numbering series updated.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update document numbering.');
    } finally {
      setBusyAction(null);
    }
  };

  const updateSeries = (kind: DocumentKind, patch: Partial<DocumentNumberingSeries>) => {
    setNumberingDraft((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], ...patch },
    }));
  };

  const isActiveTabDirty = useMemo(() => {
    if (activeTab === 'templates' && editingTemplate) {
      const saved = (studioConfig.templates || []).find((t) => t.id === editingTemplate.id);
      if (!saved) return false;
      return JSON.stringify(editingTemplate) !== JSON.stringify(saved);
    }
    if (activeTab === 'signatures') {
      return Boolean(sigDraft.label?.trim() || sigDraft.imageUrl || sigDraft.id);
    }
    if (activeTab === 'terms') {
      const saved = (studioConfig.termsTemplates || []).find((t) => t.id === termsDraft.id);
      if (!saved) return Boolean(termsDraft.name?.trim());
      return JSON.stringify(termsDraft) !== JSON.stringify(saved);
    }
    if (activeTab === 'banks') {
      return Boolean(bankDraft.bankName?.trim() || bankDraft.accountNumber?.trim() || bankDraft.id);
    }
    if (activeTab === 'numbering') {
      const saved = studioConfig.numbering || getDefaultDocumentNumbering();
      return JSON.stringify(numberingDraft) !== JSON.stringify(saved);
    }
    return false;
  }, [activeTab, editingTemplate, studioConfig, sigDraft, termsDraft, bankDraft, numberingDraft]);

  const handleSaveCurrentTab = async (): Promise<boolean> => {
    if (activeTab === 'templates') {
      await handleSaveTemplate(undefined);
      return true;
    }
    if (activeTab === 'signatures') {
      return handleSaveSignature();
    }
    if (activeTab === 'numbering') {
      if (busyAction) return false;
      setBusyAction('save-numbering');
      try {
        const res = await api.updateDocumentNumbering(numberingDraft);
        onStudioConfigChange(res.config);
        showNotice('success', 'Saved Successfully — Document numbering series updated.');
        return true;
      } catch (err: any) {
        showNotice('error', err?.message || 'Failed to update document numbering.');
        return false;
      } finally {
        setBusyAction(null);
      }
    }
    return false;
  };

  const unsaved = useUnsavedChanges(
    isActiveTabDirty,
    activeTab === 'templates' || activeTab === 'signatures' || activeTab === 'numbering'
      ? handleSaveCurrentTab
      : undefined
  );

  const tabs: Array<{ id: StudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'templates', label: 'Design & Templates', icon: <Palette className="h-4 w-4" /> },
    { id: 'signatures', label: 'Signatures & Seal', icon: <PenTool className="h-4 w-4" /> },
    { id: 'terms', label: 'Terms & Conditions', icon: <ScrollText className="h-4 w-4" /> },
    { id: 'banks', label: 'Bank Accounts', icon: <Building2 className="h-4 w-4" /> },
    { id: 'numbering', label: 'Numbering Series', icon: <Hash className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Document Studio &amp; Template Engine</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Customize Tax Invoice, Quotation, and Delivery Challan layouts, authorised signatures, terms presets, bank accounts, and numbering series. Finalized documents preserve frozen historical snapshots.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-medium">
              <Layers className="h-3.5 w-3.5 text-slate-500" />
              {studioConfig.templates?.length || 0} Templates
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {(studioConfig.signatures || []).filter((s) => s.isEnabled && s.isApproved).length} Approved Signatories
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-medium">
              <ScrollText className="h-3.5 w-3.5 text-slate-500" />
              {studioConfig.termsTemplates?.length || 0} Terms Presets
            </span>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === activeTab) return;
                  unsaved.requestLeave(() => {
                    setActiveTab(tab.id);
                    setNotice(null);
                  });
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback notice */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm font-medium ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: DESIGN & TEMPLATE EDITOR                                       */}
      {/* ===================================================================== */}
      {activeTab === 'templates' && editingTemplate && (
        <div className="space-y-4">
          {/* Document type switcher & template bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'invoice', label: 'Tax Invoice', icon: <FileText className="h-4 w-4" /> },
                  { id: 'quotation', label: 'Quotation', icon: <FileSpreadsheet className="h-4 w-4" /> },
                  { id: 'challan', label: 'Delivery Challan', icon: <Truck className="h-4 w-4" /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDocTypeFilter(item.id);
                    setSelectedTemplateId('');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    docTypeFilter === item.id
                      ? 'bg-[#5B2C83] text-white border-[#5B2C83]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={editingTemplate.id}
                onChange={(e) => {
                  const found = templatesForType.find((t) => t.id === e.target.value);
                  if (found) handleSelectTemplate(found);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 bg-white"
              >
                {templatesForType.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.isDefault ? '(Default)' : ''} — v{t.version}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleDuplicateTemplate}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicate
              </button>

              {!editingTemplate.isDefault && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleSetDefaultTemplate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  <Star className="h-3.5 w-3.5" /> Set Default
                </button>
              )}

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleRestoreFactoryTemplate}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restore Default
              </button>

              {!editingTemplate.isDefault && templatesForType.length > 1 && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleDeleteTemplate(editingTemplate.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Split Editor + Live Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left Controls */}
            <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* General Info */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Identity &amp; Headings
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Template Name</label>
                  <input
                    type="text"
                    value={editingTemplate.name}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Document Title</label>
                    <input
                      type="text"
                      value={editingTemplate.title}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, title: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle / Copy Label</label>
                    <input
                      type="text"
                      value={editingTemplate.subtitle || ''}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, subtitle: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Color Palette */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Brand &amp; Section Colors
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['titleBarColor', 'Title Bar BG'],
                      ['titleBarTextColor', 'Title Text'],
                      ['sectionHeaderColor', 'Section Header'],
                      ['sectionHeaderTextColor', 'Section Text'],
                      ['tableHeaderColor', 'Table Header'],
                      ['tableHeaderTextColor', 'Table Text'],
                      ['totalHighlightColor', 'Total Highlight'],
                      ['totalHighlightTextColor', 'Total Text'],
                      ['borderColor', 'Border Color'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="color"
                        value={editingTemplate[field]}
                        onChange={(e) => setEditingTemplate({ ...editingTemplate, [field]: e.target.value })}
                        className="h-6 w-7 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-800 truncate">{label}</div>
                        <div className="text-[10px] font-mono text-slate-500 uppercase">{editingTemplate[field]}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Typography & Layout */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Typography, Borders &amp; Spacing
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Font Family</label>
                    <select
                      value={editingTemplate.fontFamily}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, fontFamily: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Base Font Size ({editingTemplate.fontSizePx}px)
                    </label>
                    <input
                      type="range"
                      min={9}
                      max={14}
                      value={editingTemplate.fontSizePx}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, fontSizePx: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Header Alignment</label>
                    <select
                      value={editingTemplate.headerAlignment}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          headerAlignment: e.target.value as DocumentTemplateConfig['headerAlignment'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="split">Split (Logo Left, Details Right)</option>
                      <option value="left">Left Aligned</option>
                      <option value="center">Centered</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Border Thickness ({editingTemplate.borderWidthPx}px)
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.5}
                      value={editingTemplate.borderWidthPx}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, borderWidthPx: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Page Margin ({editingTemplate.pageMarginMm}mm)
                    </label>
                    <input
                      type="range"
                      min={6}
                      max={20}
                      value={editingTemplate.pageMarginMm}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, pageMarginMm: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Section Spacing ({editingTemplate.sectionSpacingPx}px)
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={18}
                      value={editingTemplate.sectionSpacingPx}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, sectionSpacingPx: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Placement & Sizing */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Block Placement &amp; Signature Sizing
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Signature Position</label>
                    <select
                      value={editingTemplate.signaturePosition}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          signaturePosition: e.target.value as DocumentTemplateConfig['signaturePosition'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="right">Right</option>
                      <option value="center">Center</option>
                      <option value="left">Left</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Details Placement</label>
                    <select
                      value={editingTemplate.bankDetailsPosition}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          bankDetailsPosition: e.target.value as DocumentTemplateConfig['bankDetailsPosition'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="bottom">Bottom Full Width</option>
                      <option value="left-of-totals">Beside Totals</option>
                      <option value="hidden">Hidden (Default for Challan)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Signature Width ({editingTemplate.signatureWidthPx}px)
                    </label>
                    <input
                      type="range"
                      min={80}
                      max={220}
                      value={editingTemplate.signatureWidthPx}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, signatureWidthPx: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Stamp / Seal Width ({editingTemplate.stampWidthPx}px)
                    </label>
                    <input
                      type="range"
                      min={56}
                      max={140}
                      value={editingTemplate.stampWidthPx}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, stampWidthPx: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Column Widths */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Table Column Widths (%)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['sNo', 'S.No'],
                      ['description', 'Description'],
                      ['size', 'Size'],
                      ['hsn', 'HSN'],
                      ['qty', 'Qty'],
                      ['price', 'Price/Unit'],
                      ['amount', 'Amount/Rem'],
                    ] as const
                  ).map(([colKey, label]) => (
                    <div key={colKey}>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">{label}</label>
                      <input
                        type="number"
                        min={4}
                        max={60}
                        value={editingTemplate.columnWidths[colKey]}
                        onChange={(e) =>
                          setEditingTemplate({
                            ...editingTemplate,
                            columnWidths: {
                              ...editingTemplate.columnWidths,
                              [colKey]: Math.max(4, Math.min(60, Number(e.target.value) || 4)),
                            },
                          })
                        }
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Field Visibility */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Show / Hide Document Fields
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {FIELD_TOGGLE_ITEMS.map(({ key, label }) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs text-slate-700 py-1 px-2 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editingTemplate.fields[key])}
                        onChange={(e) =>
                          setEditingTemplate({
                            ...editingTemplate,
                            fields: { ...editingTemplate.fields, [key]: e.target.checked },
                          })
                        }
                        className="rounded border-slate-300 text-slate-900"
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Save Action Bar */}
              <div className="sticky bottom-0 bg-white pt-3 pb-1 border-t border-slate-200 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleSaveTemplate()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {busyAction === 'save-template' ? 'Saving...' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleSaveTemplate(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  {busyAction === 'publish-template' ? 'Publishing...' : 'Save & Publish'}
                </button>
              </div>
            </div>

            {/* Right Live Preview */}
            <div className="xl:col-span-7 bg-slate-100 rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Eye className="h-4 w-4 text-slate-500" />
                  Live A4 Document Preview ({docTypeFilter.toUpperCase()})
                </div>
                <span className="text-[11px] text-slate-500">
                  Updates in real time as you adjust layout, colors, and fields
                </span>
              </div>
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-x-auto p-3 max-h-[78vh] overflow-y-auto">
                <DocumentSheetRenderer
                  kind={docTypeFilter}
                  invoice={docTypeFilter === 'invoice' ? sampleInvoice : null}
                  quotation={docTypeFilter === 'quotation' ? sampleQuotation : null}
                  challan={docTypeFilter === 'challan' ? sampleChallan : null}
                  settings={settings}
                  studioConfig={studioConfig}
                  previewTemplateOverride={editingTemplate}
                  printRootId="kk-studio-live-preview"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SIGNATURES & COMPANY SEAL                                      */}
      {/* ===================================================================== */}
      {activeTab === 'signatures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Upload / Edit Form */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                {sigDraft.id ? 'Edit Signature / Seal' : 'Upload Authorised Signature or Seal'}
              </h3>
              {!canManageSignatures && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
                  <Lock className="h-3.5 w-3.5" /> Authorized Staff Only
                </span>
              )}
            </div>

            {!canManageSignatures ? (
              <p className="text-sm text-slate-600 leading-relaxed">
                Only authorized staff (Super Admin, Accountant, or Sales Manager) can upload, approve, enable, or remove authorised signatures and company seals. Approved signatures appear automatically on generated Invoices, Quotations, and Delivery Challans.
              </p>
            ) : (
              <form onSubmit={handleSaveSignature} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Label *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Managing Director Signature / KitchKraft Round Seal"
                    value={sigDraft.label || ''}
                    onChange={(e) => setSigDraft({ ...sigDraft, label: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role / Type</label>
                    <select
                      value={sigDraft.role || 'Authorized Signatory'}
                      onChange={(e) => {
                        const role = e.target.value as DocumentSignatureAsset['role'];
                        setSigDraft({
                          ...sigDraft,
                          role,
                          isStamp: role === 'Company Stamp / Seal' ? true : sigDraft.isStamp,
                        });
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      {SIGNATURE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Signer Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g., R. K. Sharma"
                      value={sigDraft.signerName || ''}
                      onChange={(e) => setSigDraft({ ...sigDraft, signerName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                {/* Strict 600x600 Signature Uploader with Crop / Resize / Compress */}
                <SignatureUploaderWidget
                  mode="studio"
                  value={sigDraft.imageUrl || ''}
                  onChange={(url) => setSigDraft((prev) => ({ ...prev, imageUrl: url }))}
                  disabled={!canManageSignatures}
                />

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Position</label>
                    <select
                      value={sigDraft.position || 'right'}
                      onChange={(e) =>
                        setSigDraft({
                          ...sigDraft,
                          position: e.target.value as DocumentSignatureAsset['position'],
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Width ({sigDraft.widthPx || 140}px)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={260}
                      value={sigDraft.widthPx || 140}
                      onChange={(e) => setSigDraft({ ...sigDraft, widthPx: Number(e.target.value) || 140 })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Height ({sigDraft.heightPx || 54}px)
                    </label>
                    <input
                      type="number"
                      min={28}
                      max={140}
                      value={sigDraft.heightPx || 54}
                      onChange={(e) => setSigDraft({ ...sigDraft, heightPx: Number(e.target.value) || 54 })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(sigDraft.isStamp)}
                      onChange={(e) => setSigDraft({ ...sigDraft, isStamp: e.target.checked })}
                    />
                    Treat as Company Seal / Stamp
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sigDraft.isEnabled !== false}
                      onChange={(e) => setSigDraft({ ...sigDraft, isEnabled: e.target.checked })}
                    />
                    Enabled for Documents
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-emerald-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sigDraft.isApproved !== false}
                      onChange={(e) => setSigDraft({ ...sigDraft, isApproved: e.target.checked })}
                    />
                    Approved by Super Admin
                  </label>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-700 mb-1.5">Set as Default For:</div>
                  <div className="flex flex-wrap gap-4">
                    {(['invoice', 'quotation', 'challan'] as const).map((kind) => (
                      <label key={kind} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(sigDraft.isDefaultFor?.[kind])}
                          onChange={(e) =>
                            setSigDraft({
                              ...sigDraft,
                              isDefaultFor: { ...(sigDraft.isDefaultFor || {}), [kind]: e.target.checked },
                            })
                          }
                        />
                        <span className="capitalize">{kind}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={Boolean(busyAction)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {busyAction === 'save-sig' ? 'Saving...' : sigDraft.id ? 'Update Asset' : 'Save Signature / Seal'}
                  </button>
                  {sigDraft.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setSigDraft({
                          label: '',
                          role: 'Authorized Signatory',
                          signerName: '',
                          imageUrl: '',
                          isStamp: false,
                          isEnabled: true,
                          isApproved: true,
                          isDefaultFor: { invoice: false, quotation: false, challan: false },
                          position: 'right',
                          widthPx: 140,
                          heightPx: 54,
                        })
                      }
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          {/* Saved Signatures List */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-3">
              Saved Signatures &amp; Company Seals ({studioConfig.signatures?.length || 0})
            </h3>
            {(!studioConfig.signatures || studioConfig.signatures.length === 0) ? (
              <div className="text-center py-10 border border-dashed border-slate-200 rounded-lg text-sm text-slate-500">
                No signature or company seal uploaded yet. Documents will display a clean blank signature line until an approved signature is uploaded and enabled.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {studioConfig.signatures.map((asset) => (
                  <div
                    key={asset.id}
                    className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-3 bg-slate-50/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{asset.label}</div>
                        <div className="text-xs text-slate-600">
                          {asset.role} {asset.signerName ? `• ${asset.signerName}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                          asset.isEnabled && asset.isApproved
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {asset.isEnabled && asset.isApproved ? 'Active & Approved' : 'Inactive / Unapproved'}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-md p-3 flex items-center justify-center min-h-[76px]">
                      {isSafeDocumentImageUrl(asset.imageUrl) ? (
                        <img
                          src={asset.imageUrl}
                          alt={asset.label}
                          style={{ maxHeight: 62, maxWidth: '100%' }}
                          className="object-contain"
                        />
                      ) : (
                        <span className="text-xs text-rose-600">Blocked image URL</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        {asset.isStamp ? 'Company Seal' : 'Signature'} • {asset.widthPx}×{asset.heightPx}px • {asset.position}
                      </span>
                      <div className="flex items-center gap-1">
                        {asset.isDefaultFor?.invoice && <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">INV</span>}
                        {asset.isDefaultFor?.quotation && <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">QT</span>}
                        {asset.isDefaultFor?.challan && <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold">DC</span>}
                      </div>
                    </div>

                    {canManageSignatures && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200">
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => setSigDraft({ ...asset, isDefaultFor: { ...(asset.isDefaultFor || {}) } })}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Edit / Replace
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleToggleSignatureFlag(asset, { isEnabled: !asset.isEnabled })}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {asset.isEnabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleToggleSignatureFlag(asset, { isApproved: !asset.isApproved })}
                          className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          {asset.isApproved ? 'Revoke Approval' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleDeleteSignature(asset.id)}
                          className="ml-auto px-2 py-1 rounded border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: TERMS & CONDITIONS MANAGER                                     */}
      {/* ===================================================================== */}
      {activeTab === 'terms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Preset List */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Terms Templates</h3>
              <button
                type="button"
                onClick={handleNewTerms}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" /> New Template
              </button>
            </div>
            <div className="space-y-2 max-h-[68vh] overflow-y-auto">
              {(studioConfig.termsTemplates || []).map((tpl) => {
                const selected = selectedTermsId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTerms(tpl)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{tpl.name}</span>
                      {tpl.archived && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                          Archived
                        </span>
                      )}
                    </div>
                    <div className={`text-[11px] mt-1 ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {tpl.category} • {tpl.items.filter((i) => i.enabled).length}/{tpl.items.length} active clauses
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editor */}
          <form onSubmit={handleSaveTerms} className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {termsDraft.id ? 'Edit Terms & Conditions Preset' : 'Create Terms & Conditions Preset'}
              </h3>
              {termsDraft.id && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleDeleteTerms(termsDraft.id!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Preset
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Preset Name *</label>
                <input
                  type="text"
                  required
                  value={termsDraft.name || ''}
                  onChange={(e) => setTermsDraft({ ...termsDraft, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={termsDraft.category || 'Custom'}
                  onChange={(e) =>
                    setTermsDraft({
                      ...termsDraft,
                      category: e.target.value as DocumentTermsTemplate['category'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {TERMS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Applies To:</div>
                <div className="flex flex-wrap gap-3">
                  {(['invoice', 'quotation', 'challan'] as const).map((kind) => {
                    const checked = (termsDraft.appliesTo || []).includes(kind);
                    return (
                      <label key={kind} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const prev = termsDraft.appliesTo || [];
                            const next = e.target.checked
                              ? Array.from(new Set([...prev, kind]))
                              : prev.filter((k) => k !== kind);
                            setTermsDraft({ ...termsDraft, appliesTo: next });
                          }}
                        />
                        <span className="capitalize">{kind}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Set as Default For:</div>
                <div className="flex flex-wrap gap-3">
                  {(['invoice', 'quotation', 'challan'] as const).map((kind) => (
                    <label key={kind} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(termsDraft.isDefaultFor?.[kind])}
                        onChange={(e) =>
                          setTermsDraft({
                            ...termsDraft,
                            isDefaultFor: { ...(termsDraft.isDefaultFor || {}), [kind]: e.target.checked },
                          })
                        }
                      />
                      <span className="capitalize">{kind}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Clauses */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Clauses ({(termsDraft.items || []).length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const items = termsDraft.items || [];
                    const newClause: DocumentTermsClause = {
                      id: `clause-${Date.now()}-${items.length + 1}`,
                      text: '',
                      enabled: true,
                      order: items.length + 1,
                    };
                    setTermsDraft({ ...termsDraft, items: [...items, newClause] });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Clause
                </button>
              </div>

              <div className="space-y-2">
                {(termsDraft.items || []).map((clause, idx) => (
                  <div key={clause.id} className="flex items-start gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
                    <input
                      type="checkbox"
                      checked={clause.enabled}
                      onChange={(e) => {
                        const next = [...(termsDraft.items || [])];
                        next[idx] = { ...clause, enabled: e.target.checked };
                        setTermsDraft({ ...termsDraft, items: next });
                      }}
                      className="mt-2"
                      title="Enable or disable clause"
                    />
                    <span className="mt-1.5 text-xs font-mono text-slate-500 w-5">{idx + 1}.</span>
                    <textarea
                      rows={2}
                      value={clause.text}
                      onChange={(e) => {
                        const next = [...(termsDraft.items || [])];
                        next[idx] = { ...clause, text: e.target.value };
                        setTermsDraft({ ...termsDraft, items: next });
                      }}
                      placeholder="Enter terms & conditions clause..."
                      className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                    />
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveClause(idx, -1)}
                        className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        title="Move Up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === (termsDraft.items || []).length - 1}
                        onClick={() => handleMoveClause(idx, 1)}
                        className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        title="Move Down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (termsDraft.items || [])
                            .filter((_, i) => i !== idx)
                            .map((c, i) => ({ ...c, order: i + 1 }));
                          setTermsDraft({ ...termsDraft, items: next });
                        }}
                        className="p-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                        title="Remove Clause"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(termsDraft.archived)}
                  onChange={(e) => setTermsDraft({ ...termsDraft, archived: e.target.checked })}
                />
                Archive this preset (hide from quick pickers)
              </label>

              <button
                type="submit"
                disabled={Boolean(busyAction)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {busyAction === 'save-terms' ? 'Saving...' : 'Save Terms Template'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: BANK ACCOUNTS MANAGER                                          */}
      {/* ===================================================================== */}
      {activeTab === 'banks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSaveBank} className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3.5">
            <h3 className="text-base font-bold text-slate-900">
              {bankDraft.id ? 'Edit Bank Profile' : 'Add Bank Account Profile'}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Profile Label</label>
              <input
                type="text"
                placeholder="e.g., Primary Current Account (HDFC Patna)"
                value={bankDraft.label || ''}
                onChange={(e) => setBankDraft({ ...bankDraft, label: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name *</label>
                <input
                  type="text"
                  required
                  value={bankDraft.bankName || ''}
                  onChange={(e) => setBankDraft({ ...bankDraft, bankName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
                <input
                  type="text"
                  value={bankDraft.branch || ''}
                  onChange={(e) => setBankDraft({ ...bankDraft, branch: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Account Holder Name *</label>
              <input
                type="text"
                required
                value={bankDraft.accountHolder || ''}
                onChange={(e) => setBankDraft({ ...bankDraft, accountHolder: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number *</label>
                <input
                  type="text"
                  required
                  value={bankDraft.accountNumber || ''}
                  onChange={(e) => setBankDraft({ ...bankDraft, accountNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code *</label>
                <input
                  type="text"
                  required
                  value={bankDraft.ifscCode || ''}
                  onChange={(e) => setBankDraft({ ...bankDraft, ifscCode: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono uppercase"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">UPI ID (Optional)</label>
              <input
                type="text"
                placeholder="kitchkraft@bank"
                value={bankDraft.upiId || ''}
                onChange={(e) => setBankDraft({ ...bankDraft, upiId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment QR Image (Optional)</label>
              <div className="border border-dashed border-slate-300 rounded-lg p-3 bg-slate-50 flex items-center justify-between gap-3">
                {bankDraft.qrCodeUrl && isSafeDocumentImageUrl(bankDraft.qrCodeUrl) ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={bankDraft.qrCodeUrl}
                      alt="UPI QR"
                      className="h-14 w-14 object-contain bg-white border border-slate-200 rounded p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setBankDraft({ ...bankDraft, qrCodeUrl: '' })}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">No QR uploaded</span>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" /> Upload QR
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleBankQrUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(bankDraft.isDefaultForInvoice)}
                  onChange={(e) => setBankDraft({ ...bankDraft, isDefaultForInvoice: e.target.checked })}
                />
                Default Bank Account for Tax Invoices
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(bankDraft.isDefaultForQuotation)}
                  onChange={(e) => setBankDraft({ ...bankDraft, isDefaultForQuotation: e.target.checked })}
                />
                Default Bank Account for Quotations
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(bankDraft.showOnChallanByDefault)}
                  onChange={(e) => setBankDraft({ ...bankDraft, showOnChallanByDefault: e.target.checked })}
                />
                Allow on Delivery Challan (when template enables Bank Block)
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankDraft.isActive !== false}
                  onChange={(e) => setBankDraft({ ...bankDraft, isActive: e.target.checked })}
                />
                Active Profile
              </label>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={Boolean(busyAction)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {busyAction === 'save-bank' ? 'Saving...' : bankDraft.id ? 'Update Bank Profile' : 'Save Bank Profile'}
              </button>
              {bankDraft.id && (
                <button
                  type="button"
                  onClick={() =>
                    setBankDraft({
                      label: '',
                      bankName: '',
                      branch: '',
                      accountHolder: settings.companyName || 'KitchKraft Industries Pvt. Ltd.',
                      accountNumber: '',
                      ifscCode: '',
                      upiId: '',
                      qrCodeUrl: '',
                      isDefaultForInvoice: false,
                      isDefaultForQuotation: false,
                      showOnChallanByDefault: false,
                      isActive: true,
                    })
                  }
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-3">
              Configured Bank Accounts ({studioConfig.bankAccounts?.length || 0})
            </h3>
            <div className="space-y-3">
              {(studioConfig.bankAccounts || []).map((bank) => (
                <div
                  key={bank.id}
                  className="border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{bank.label}</span>
                      {bank.isDefaultForInvoice && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800">
                          Invoice Default
                        </span>
                      )}
                      {bank.isDefaultForQuotation && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                          Quotation Default
                        </span>
                      )}
                      {!bank.isActive && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-600">
                          Inactive
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700">
                      <span className="font-semibold">{bank.bankName}</span> ({bank.branch}) • A/C:{' '}
                      <span className="font-mono font-semibold">{bank.accountNumber}</span> • IFSC:{' '}
                      <span className="font-mono font-semibold">{bank.ifscCode}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Holder: {bank.accountHolder} {bank.upiId ? `• UPI: ${bank.upiId}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {bank.qrCodeUrl && isSafeDocumentImageUrl(bank.qrCodeUrl) && (
                      <img
                        src={bank.qrCodeUrl}
                        alt="QR"
                        className="h-12 w-12 object-contain border border-slate-200 rounded bg-white p-0.5"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setBankDraft({ ...bank })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    {(studioConfig.bankAccounts || []).length > 1 && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleDeleteBank(bank.id)}
                        className="px-2 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: DOCUMENT NUMBERING SERIES                                      */}
      {/* ===================================================================== */}
      {activeTab === 'numbering' && (
        <form onSubmit={handleSaveNumbering} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(
              [
                { kind: 'invoice' as const, title: 'Tax Invoice Series', icon: <FileText className="h-4 w-4 text-[#5B2C83]" /> },
                { kind: 'quotation' as const, title: 'Quotation Series', icon: <FileSpreadsheet className="h-4 w-4 text-[#1D4E89]" /> },
                { kind: 'challan' as const, title: 'Delivery Challan Series', icon: <Truck className="h-4 w-4 text-slate-800" /> },
              ]
            ).map(({ kind, title, icon }) => {
              const s = numberingDraft[kind];
              const preview = formatSeriesDocumentNumber(s);
              return (
                <div key={kind} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {icon}
                      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-900 text-white">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Next Generated Number</div>
                    <div className="text-base font-mono font-bold mt-0.5 tabular-nums">{preview}</div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Prefix</label>
                      <input
                        type="text"
                        required
                        value={s.prefix}
                        onChange={(e) => updateSeries(kind, { prefix: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Separator</label>
                      <select
                        value={s.separator}
                        onChange={(e) => updateSeries(kind, { separator: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                      >
                        <option value="/">Slash ( / )</option>
                        <option value="-">Hyphen ( - )</option>
                        <option value="">None</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Padding Digits</label>
                      <input
                        type="number"
                        min={2}
                        max={8}
                        value={s.paddingDigits}
                        onChange={(e) => updateSeries(kind, { paddingDigits: Math.max(2, Math.min(8, Number(e.target.value) || 4)) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Next Sequence</label>
                      <input
                        type="number"
                        min={1}
                        value={s.nextSequence}
                        onChange={(e) => updateSeries(kind, { nextSequence: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.includeFinancialYear}
                        onChange={(e) => updateSeries(kind, { includeFinancialYear: e.target.checked })}
                      />
                      Include Financial Year Segment
                    </label>
                    {s.includeFinancialYear && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">FY Format</label>
                        <select
                          value={s.financialYearFormat}
                          onChange={(e) =>
                            updateSeries(kind, {
                              financialYearFormat: e.target.value as 'YYYY-YY' | 'YY-YY',
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="YYYY-YY">YYYY-YY (e.g., 2026-27)</option>
                          <option value="YY-YY">YY-YY (e.g., 26-27)</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-600">
              Duplicate numbers are automatically prevented on the server even if a sequence is manually adjusted.
            </p>
            <button
              type="submit"
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {busyAction === 'save-numbering' ? 'Saving...' : 'Save Numbering Settings'}
            </button>
          </div>
        </form>
      )}

      <UnsavedChangesDialog
        isOpen={unsaved.promptOpen}
        saving={unsaved.savingBeforeLeave}
        onSaveAndLeave={unsaved.confirmSaveAndLeave}
        onDiscard={unsaved.confirmDiscard}
        onContinueEditing={unsaved.cancelLeave}
      />
    </div>
  );
};
