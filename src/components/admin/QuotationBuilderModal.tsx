import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Search,
  FileSpreadsheet,
  CheckCircle2,
  Save,
  Eye,
  AlertCircle,
  Package,
  History,
  Edit3,
  Printer,
  Loader2,
  PenTool,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  CRMLead,
  DocumentStudioConfig,
  DocumentTaxMode,
  Product,
  Quotation,
  QuotationPaymentConfig,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import {
  INDIAN_STATES,
  calculateDocumentLinesAndTotals,
  extractStateCodeFromGstin,
  resolveStateCode,
} from '../../utils/erpRbac';
import {
  getActiveTermsLines,
  getDefaultBankAccounts,
  getDefaultDocumentTemplates,
  getDefaultTermsTemplates,
  resolveTaxTreatment,
} from '../../utils/documentEngine';
import { DocumentSheetRenderer } from './DocumentSheetRenderer';
import { SignatureUploaderWidget } from './SignatureUploaderWidget';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface QuotationBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  settings: WebsiteSettings | null;
  studioConfig?: DocumentStudioConfig | null;
  onStudioConfigChange?: (config: DocumentStudioConfig) => void;
  initialQuotation?: Quotation | null;
  prefillLead?: CRMLead | null;
  actorName: string;
  onSaved: (quotation: Quotation, openPreview?: boolean, keepOpen?: boolean) => void;
}

interface QuoteRow {
  productId?: string;
  description: string;
  size: string;
  sku: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
}

export const QuotationBuilderModal: React.FC<QuotationBuilderModalProps> = ({
  isOpen,
  onClose,
  products,
  settings,
  studioConfig,
  onStudioConfigChange,
  initialQuotation,
  prefillLead,
  actorName,
  onSaved,
}) => {
  const companyState = settings?.state || 'Bihar';
  const companyStateCode = resolveStateCode(companyState);
  const [savedQuotationRecord, setSavedQuotationRecord] = useState<Quotation | null>(
    initialQuotation || null
  );
  const activeQuotation = savedQuotationRecord || initialQuotation || null;

  const quotationTemplates = useMemo(
    () =>
      (studioConfig?.templates || getDefaultDocumentTemplates()).filter(
        (t) => t.documentType === 'quotation'
      ),
    [studioConfig]
  );
  const quotationTermsList = useMemo(
    () =>
      (studioConfig?.termsTemplates || getDefaultTermsTemplates()).filter(
        (t) => !t.isArchived && t.appliesTo.includes('quotation')
      ),
    [studioConfig]
  );
  const bankAccounts = useMemo(
    () => (studioConfig?.bankAccounts || getDefaultBankAccounts(settings || undefined)).filter((b) => b.isActive),
    [studioConfig, settings]
  );
  const approvedSignatures = useMemo(
    () => (studioConfig?.signatures || []).filter((s) => !s.isStamp && s.isEnabled && s.isApproved),
    [studioConfig]
  );
  const approvedStamps = useMemo(
    () => (studioConfig?.signatures || []).filter((s) => s.isStamp && s.isEnabled && s.isApproved),
    [studioConfig]
  );

  const defaultTermsTpl =
    quotationTermsList.find((t) => t.isDefaultFor?.quotation) || quotationTermsList[0];
  const defaultTemplate = quotationTemplates.find((t) => t.isDefault) || quotationTemplates[0];
  const defaultBank = bankAccounts.find((b) => b.isDefaultForQuotation) || bankAccounts[0];
  const defaultSig = approvedSignatures.find((s) => s.isDefaultFor?.quotation);
  const defaultStamp = approvedStamps.find((s) => s.isDefaultFor?.quotation);

  const [activeTab, setActiveTab] = useState<'form' | 'preview'>('form');
  const [quotationDate, setQuotationDate] = useState(
    initialQuotation?.quotationDate ||
      (initialQuotation?.createdAt ? initialQuotation.createdAt.split('T')[0] : new Date().toISOString().split('T')[0])
  );
  const [validUntil, setValidUntil] = useState(
    initialQuotation?.validUntil || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );
  const [referenceNumber, setReferenceNumber] = useState(initialQuotation?.referenceNumber || '');
  const [assignedSalesperson, setAssignedSalesperson] = useState(
    initialQuotation?.assignedSalesperson || actorName
  );
  const [customerName, setCustomerName] = useState(
    initialQuotation?.customerName || prefillLead?.contactPerson || ''
  );
  const [companyName, setCompanyName] = useState(
    initialQuotation?.companyName || prefillLead?.companyName || ''
  );
  const [phone, setPhone] = useState(initialQuotation?.phone || prefillLead?.phone || '');
  const [email, setEmail] = useState(initialQuotation?.email || prefillLead?.email || '');
  const [gstin, setGstin] = useState(initialQuotation?.gstin || '');
  const [billingAddress, setBillingAddress] = useState(
    initialQuotation?.billingAddress || prefillLead?.companyAddress || prefillLead?.city || ''
  );
  const [shippingAddress, setShippingAddress] = useState(initialQuotation?.shippingAddress || '');
  const [placeOfSupply, setPlaceOfSupply] = useState(initialQuotation?.placeOfSupply || companyState);
  const [taxMode, setTaxMode] = useState<DocumentTaxMode>(initialQuotation?.taxMode || 'auto');
  const [freightCharges, setFreightCharges] = useState<number>(
    Number(initialQuotation?.freightInstallationCharges) || 0
  );
  const [otherCharges, setOtherCharges] = useState<number>(Number(initialQuotation?.otherCharges) || 0);
  const [otherChargesLabel, setOtherChargesLabel] = useState(
    initialQuotation?.otherChargesLabel || 'Other Charges'
  );
  const [overallDiscountAmount, setOverallDiscountAmount] = useState<number>(0);

  const [termsTemplateId, setTermsTemplateId] = useState(
    initialQuotation?.termsTemplateId || defaultTermsTpl?.id || ''
  );
  const [termsText, setTermsText] = useState<string>(() => {
    if (initialQuotation?.termsAndConditions?.length) {
      return initialQuotation.termsAndConditions.join('\n');
    }
    const lines = getActiveTermsLines(defaultTermsTpl);
    return lines.join('\n');
  });
  const [extraNote, setExtraNote] = useState(initialQuotation?.extraNote || '');
  const [notes, setNotes] = useState(initialQuotation?.notes || prefillLead?.requirements || '');
  const [authorizedSignatory, setAuthorizedSignatory] = useState(
    initialQuotation?.authorizedSignatory || actorName
  );
  const [templateId, setTemplateId] = useState(initialQuotation?.templateId || defaultTemplate?.id || '');
  const [selectedBankId, setSelectedBankId] = useState(
    initialQuotation?.selectedBankId || defaultBank?.id || ''
  );
  const [paymentConfig, setPaymentConfig] = useState<QuotationPaymentConfig>(() => ({
    enabled: initialQuotation?.paymentConfig?.enabled ?? true,
    mode: initialQuotation?.paymentConfig?.mode || 'advance_percent',
    advancePercentage: initialQuotation?.paymentConfig?.advancePercentage ?? 40,
    advanceAmount: initialQuotation?.paymentConfig?.advanceAmount ?? 0,
    bookingAmount: initialQuotation?.paymentConfig?.bookingAmount ?? 0,
    customAmount: initialQuotation?.paymentConfig?.customAmount ?? 0,
    paymentInstructions:
      initialQuotation?.paymentConfig?.paymentInstructions ||
      'Pay the quotation advance via Company Bank QR / NEFT / Razorpay and mention Quotation Number in remarks.',
    paymentValidUntil: initialQuotation?.paymentConfig?.paymentValidUntil || validUntil,
    showPaymentQr: initialQuotation?.paymentConfig?.showPaymentQr ?? true,
    paymentLinkId: initialQuotation?.paymentConfig?.paymentLinkId,
    paymentLinkUrl: initialQuotation?.paymentConfig?.paymentLinkUrl,
    paymentLinkAmount: initialQuotation?.paymentConfig?.paymentLinkAmount,
  }));
  const [selectedSignatureId, setSelectedSignatureId] = useState(
    initialQuotation?.selectedSignatureId ?? defaultSig?.id ?? ''
  );
  const [selectedStampId, setSelectedStampId] = useState(
    initialQuotation?.selectedStampId ?? defaultStamp?.id ?? ''
  );
  const [revisionReason, setRevisionReason] = useState('');

  const [rows, setRows] = useState<QuoteRow[]>(() => {
    if (initialQuotation && initialQuotation.items.length > 0) {
      return initialQuotation.items.map((it) => ({
        productId: it.productId,
        description: it.description,
        size: it.size || '',
        sku: it.sku || '',
        hsnCode: it.hsnCode || '84198120',
        quantity: Number(it.quantity) || 1,
        unit: it.unit || 'Nos',
        unitPrice: Number(it.unitPrice) || 0,
        discountPercent: Number(it.discountPercent) || 0,
        gstRate: Number(it.gstRate) || 18,
      }));
    }
    if (prefillLead?.productId) {
      const p = products.find((prod) => prod.id === prefillLead.productId);
      if (p) {
        return [
          {
            productId: p.id,
            description: p.name,
            size: p.dimensions || '',
            sku: p.sku,
            hsnCode: p.hsnCode || '84198120',
            quantity: 1,
            unit: p.unit || 'Nos',
            unitPrice: p.discountPrice || p.price || 0,
            discountPercent: 0,
            gstRate: Number(p.gstRate) || 18,
          },
        ];
      }
    }
    return [
      {
        description: '',
        size: '',
        sku: '',
        hsnCode: '84198120',
        quantity: 1,
        unit: 'Nos',
        unitPrice: 0,
        discountPercent: 0,
        gstRate: 18,
      },
    ];
  });

  const [productSearch, setProductSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [showSignatureUpload, setShowSignatureUpload] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState('');

  const formFingerprint = useMemo(
    () =>
      JSON.stringify({
        quotationDate,
        validUntil,
        referenceNumber,
        assignedSalesperson,
        customerName,
        companyName,
        phone,
        email,
        gstin,
        billingAddress,
        shippingAddress,
        placeOfSupply,
        taxMode,
        freightCharges,
        otherCharges,
        otherChargesLabel,
        overallDiscountAmount,
        termsTemplateId,
        termsText,
        extraNote,
        notes,
        authorizedSignatory,
        templateId,
        selectedBankId,
        selectedSignatureId,
        selectedStampId,
        rows,
      }),
    [
      quotationDate,
      validUntil,
      referenceNumber,
      assignedSalesperson,
      customerName,
      companyName,
      phone,
      email,
      gstin,
      billingAddress,
      shippingAddress,
      placeOfSupply,
      taxMode,
      freightCharges,
      otherCharges,
      otherChargesLabel,
      overallDiscountAmount,
      termsTemplateId,
      termsText,
      extraNote,
      notes,
      authorizedSignatory,
      templateId,
      selectedBankId,
      selectedSignatureId,
      selectedStampId,
      rows,
    ]
  );

  const baselineFingerprintRef = useRef<string>(formFingerprint);
  const isDirty = formFingerprint !== baselineFingerprintRef.current;

  const matchedProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = products.filter((p) => !p.archived);
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          (p.hsnCode || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [products, productSearch]);

  const customerStateCode = useMemo(() => {
    const fromGstin = extractStateCodeFromGstin(gstin);
    return fromGstin || resolveStateCode(placeOfSupply);
  }, [gstin, placeOfSupply]);

  const taxTreatment = useMemo(
    () => resolveTaxTreatment(taxMode, companyStateCode, customerStateCode),
    [taxMode, companyStateCode, customerStateCode]
  );

  const computed = useMemo(
    () =>
      calculateDocumentLinesAndTotals(
        rows.map((r) => ({
          productId: r.productId,
          description: r.description || 'Commercial Kitchen Equipment',
          size: r.size,
          sku: r.sku,
          hsnCode: r.hsnCode || '84198120',
          quantity: Number(r.quantity) || 0,
          unit: r.unit || 'Nos',
          rate: Number(r.unitPrice) || 0,
          discountPercent: Number(r.discountPercent) || 0,
          gstRate: Number(r.gstRate) || 0,
        })),
        {
          isInterState: taxTreatment.isInterState,
          isExempt: taxTreatment.isExempt,
          freightCharges: Number(freightCharges) || 0,
          otherCharges: Number(otherCharges) || 0,
          overallDiscountAmount: Number(overallDiscountAmount) || 0,
        }
      ),
    [rows, taxTreatment, freightCharges, otherCharges, overallDiscountAmount]
  );

  const previewQuotationObj: Quotation = useMemo(
    () => ({
      id: activeQuotation?.id || 'preview-qt',
      quotationNumber: activeQuotation?.quotationNumber || 'KK/QT/PREVIEW',
      quotationDate,
      createdAt: quotationDate,
      validUntil,
      referenceNumber: referenceNumber.trim() || undefined,
      customerName: customerName.trim() || 'Client Name',
      companyName: companyName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      gstin: gstin.trim().toUpperCase() || undefined,
      billingAddress: billingAddress.trim(),
      shippingAddress: (shippingAddress || billingAddress).trim(),
      placeOfSupply,
      stateCode: customerStateCode,
      isInterState: taxTreatment.isInterState,
      taxMode,
      items: computed.lines.map((l) => ({
        productId: l.productId,
        description: l.description,
        size: l.size,
        sku: l.sku,
        hsnCode: l.hsnCode,
        quantity: l.quantity,
        unit: l.unit,
        unitPrice: l.rate,
        discountPercent: l.discountPercent,
        gstRate: l.gstRate,
        taxableAmount: l.taxableValue,
        totalAmount: l.totalAmount,
      })),
      subtotal: computed.subtotal,
      discountAmount: computed.discountTotal,
      taxableAmount: computed.taxableTotal,
      cgstAmount: computed.cgstTotal,
      sgstAmount: computed.sgstTotal,
      igstAmount: computed.igstTotal,
      freightInstallationCharges: computed.freightCharges,
      otherCharges: computed.otherCharges,
      otherChargesLabel,
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      amountInWords: computed.amountInWords,
      status: activeQuotation?.status || 'Draft',
      paymentTerms: '',
      deliveryTerms: '',
      warrantyTerms: '',
      termsTemplateId: termsTemplateId || undefined,
      termsAndConditions: termsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      extraNote,
      selectedBankId: selectedBankId || undefined,
      selectedSignatureId: selectedSignatureId || undefined,
      selectedStampId: selectedStampId || undefined,
      templateId: templateId || undefined,
      authorizedSignatory,
      assignedSalesperson,
      notes: notes.trim() || undefined,
      paymentConfig,
      advancePaidAmount: activeQuotation?.advancePaidAmount || 0,
      advancePaymentStatus: activeQuotation?.advancePaymentStatus || 'Unpaid',
    }),
    [
      activeQuotation,
      quotationDate,
      validUntil,
      referenceNumber,
      customerName,
      companyName,
      phone,
      email,
      gstin,
      billingAddress,
      shippingAddress,
      placeOfSupply,
      customerStateCode,
      taxTreatment,
      taxMode,
      computed,
      otherChargesLabel,
      termsTemplateId,
      termsText,
      extraNote,
      selectedBankId,
      selectedSignatureId,
      selectedStampId,
      templateId,
      authorizedSignatory,
      assignedSalesperson,
      notes,
      paymentConfig,
    ]
  );

  if (!isOpen) return null;

  const addProductFromCatalog = (p: Product) => {
    const unitRate = p.discountPrice && p.discountPrice > 0 ? p.discountPrice : p.price || 0;
    const newRow: QuoteRow = {
      productId: p.id,
      description: p.name,
      size: p.dimensions || '',
      sku: p.sku,
      hsnCode: p.hsnCode || '84198120',
      quantity: 1,
      unit: p.unit || 'Nos',
      unitPrice: unitRate,
      discountPercent: 0,
      gstRate: Number(p.gstRate) || 18,
    };
    setRows((prev) => {
      if (prev.length === 1 && !prev[0].description.trim() && prev[0].unitPrice === 0) {
        return [newRow];
      }
      return [...prev, newRow];
    });
    setProductSearch('');
  };

  const addBlankRow = () => {
    setRows((prev) => [
      ...prev,
      {
        description: '',
        size: '',
        sku: '',
        hsnCode: '84198120',
        quantity: 1,
        unit: 'Nos',
        unitPrice: 0,
        discountPercent: 0,
        gstRate: 18,
      },
    ]);
  };

  const updateRow = (idx: number, patch: Partial<QuoteRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleTermsTemplateChange = (tplId: string) => {
    setTermsTemplateId(tplId);
    const tpl = quotationTermsList.find((t) => t.id === tplId);
    if (tpl) {
      setTermsText(getActiveTermsLines(tpl).join('\n'));
    }
  };

  const handleSave = async (
    status: Quotation['status'],
    openPreview = false,
    keepOpen = false
  ): Promise<boolean> => {
    setError('');
    setSuccessMessage('');
    if (!customerName.trim() && !companyName.trim()) {
      setError('Customer name or company name is required.');
      return false;
    }
    const validRows = rows.filter((r) => r.description.trim() && r.quantity > 0);
    if (validRows.length === 0) {
      setError('Add at least one equipment item row.');
      return false;
    }

    setSaving(true);
    try {
      const parsedTerms = termsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const saved = await api.saveQuotation(
        {
          id: activeQuotation?.id,
          quotationDate,
          validUntil,
          referenceNumber: referenceNumber.trim() || undefined,
          customerName: customerName.trim() || companyName.trim(),
          companyName: companyName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          gstin: gstin.trim().toUpperCase() || undefined,
          billingAddress: billingAddress.trim(),
          shippingAddress: (shippingAddress || billingAddress).trim(),
          placeOfSupply,
          stateCode: customerStateCode,
          isInterState: taxTreatment.isInterState,
          taxMode,
          freightInstallationCharges: Number(freightCharges) || 0,
          otherCharges: Number(otherCharges) || 0,
          otherChargesLabel: otherChargesLabel.trim() || 'Other Charges',
          discountAmount: Number(overallDiscountAmount) || 0,
          status,
          termsTemplateId: termsTemplateId || undefined,
          termsAndConditions: parsedTerms,
          extraNote,
          templateId: templateId || undefined,
          selectedBankId: selectedBankId || undefined,
          selectedSignatureId: selectedSignatureId || undefined,
          selectedStampId: selectedStampId || undefined,
          authorizedSignatory: authorizedSignatory.trim(),
          assignedSalesperson: assignedSalesperson.trim() || actorName,
          notes: notes.trim() || undefined,
          revisionReason: revisionReason.trim() || undefined,
          paymentConfig,
          items: validRows.map((r) => ({
            productId: r.productId,
            description: r.description.trim(),
            size: r.size.trim() || undefined,
            sku: r.sku.trim() || undefined,
            hsnCode: r.hsnCode.trim() || '84198120',
            quantity: Number(r.quantity),
            unit: r.unit || 'Nos',
            unitPrice: Number(r.unitPrice) || 0,
            discountPercent: Number(r.discountPercent) || 0,
            gstRate: Number(r.gstRate) || 18,
            taxableAmount: 0,
            totalAmount: 0,
          })),
        },
        actorName
      );
      setSavedQuotationRecord(saved);
      baselineFingerprintRef.current = formFingerprint;
      const timeStr = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setLastSavedAt(timeStr);
      setSuccessMessage(
        `Saved Successfully — Quotation ${saved.quotationNumber} (${saved.status}) saved at ${timeStr}.`
      );
      onSaved(saved, openPreview, keepOpen);
      if (!keepOpen) {
        onClose();
      }
      return true;
    } catch (err: any) {
      setError(err.message || 'Could not save quotation.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePrintQuotation = () => {
    if (activeTab !== 'preview') {
      setActiveTab('preview');
      setTimeout(() => window.print(), 180);
    } else {
      window.print();
    }
  };

  const unsavedGuard = useUnsavedChanges(isDirty, () =>
    handleSave(activeQuotation?.status || 'Draft', false, true)
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto flex items-start justify-center p-3 sm:p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-2xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden my-3 print:border-none print:shadow-none print:my-0 print:max-w-none">
        {/* Header */}
        <div className="bg-slate-950 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#5B2C83] flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold flex flex-wrap items-center gap-2">
                <span>
                  {activeQuotation
                    ? `Edit Commercial Quotation ${activeQuotation.quotationNumber} (v${activeQuotation.version || 1})`
                    : 'Create Commercial Quotation'}
                </span>
                {isDirty ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                    Unsaved Changes
                  </span>
                ) : lastSavedAt ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    Saved at {lastSavedAt}
                  </span>
                ) : null}
              </h2>
              <p className="text-xs text-slate-400">
                Matching KitchKraft Reference PDF Format &bull; Live Equipment Catalog &amp; Full GST Breakdown
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-slate-800 p-1 rounded-lg flex items-center text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('form')}
                className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'form' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editor
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'preview' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Live PDF Preview
              </button>
            </div>
            <button
              type="button"
              onClick={() => unsavedGuard.requestLeave(onClose)}
              aria-label="Close quotation modal"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto print:p-0 print:max-h-none print:overflow-visible">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2 print:hidden">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center justify-between gap-2 print:hidden">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>{successMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMessage('')}
                className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'preview' && settings ? (
            <div className="bg-slate-100 p-4 rounded-xl border border-slate-200 print:p-0 print:bg-white print:border-none">
              <DocumentSheetRenderer
                kind="quotation"
                quotation={previewQuotationObj}
                settings={settings}
                studioConfig={studioConfig}
                printRootId="kk-quotation-builder-preview"
              />
            </div>
          ) : (
            <>
              {/* Client & Metadata */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                  <div className="font-bold text-slate-800 uppercase tracking-wider">Client &amp; Delivery Details</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Client / Contact Person *</label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Rajesh Verma"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Hotel / Restaurant / Company</label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="e.g. Grand Patna Residency"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Contact Number</label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Email Address</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Client GSTIN (Optional)</label>
                      <input
                        type="text"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value.toUpperCase())}
                        maxLength={15}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Place of Supply (State)</label>
                      <select
                        value={placeOfSupply}
                        onChange={(e) => setPlaceOfSupply(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.name} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Billing / Office Address</label>
                      <textarea
                        rows={2}
                        value={billingAddress}
                        onChange={(e) => setBillingAddress(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Delivery / Site Address</label>
                      <textarea
                        rows={2}
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Same as billing if blank"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="font-bold text-slate-800 uppercase tracking-wider">Quotation Metadata</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Quotation Date</label>
                      <input
                        type="date"
                        value={quotationDate}
                        onChange={(e) => setQuotationDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Valid Until</label>
                      <input
                        type="date"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Reference No.</label>
                      <input
                        type="text"
                        value={referenceNumber}
                        onChange={(e) => setReferenceNumber(e.target.value)}
                        placeholder="Enquiry / Ref #"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Salesperson</label>
                      <input
                        type="text"
                        value={assignedSalesperson}
                        onChange={(e) => setAssignedSalesperson(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Tax Regime</label>
                    <select
                      value={taxMode}
                      onChange={(e) => setTaxMode(e.target.value as DocumentTaxMode)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="auto">Auto ({companyStateCode} → {customerStateCode})</option>
                      <option value="cgst_sgst">Intra-State (CGST + SGST)</option>
                      <option value="igst">Inter-State (IGST)</option>
                      <option value="exempt">GST Exempt (0%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Authorised Signatory Name</label>
                    <input
                      type="text"
                      value={authorizedSignatory}
                      onChange={(e) => setAuthorizedSignatory(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  {initialQuotation && initialQuotation.status !== 'Draft' && (
                    <div>
                      <label className="block font-semibold text-amber-800 mb-1">Revision Note</label>
                      <input
                        type="text"
                        value={revisionReason}
                        onChange={(e) => setRevisionReason(e.target.value)}
                        placeholder="e.g. Updated pricing after client discussion"
                        className="w-full px-2.5 py-1.5 bg-amber-50 border border-amber-300 rounded-lg"
                      />
                    </div>
                  )}
                  {initialQuotation?.versionHistory && initialQuotation.versionHistory.length > 0 && (
                    <div className="p-2 bg-white border border-slate-200 rounded-lg space-y-1">
                      <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <History className="w-3.5 h-3.5" />
                        Previous Versions ({initialQuotation.versionHistory.length})
                      </div>
                      {initialQuotation.versionHistory.slice(-2).map((v) => (
                        <div key={v.version} className="text-[10px] text-slate-500 flex justify-between">
                          <span>v{v.version} ({v.savedBy})</span>
                          <span className="font-mono">₹{v.grandTotal.toLocaleString('en-IN')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Template / Bank / Signature / Stamp Controls */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Quotation Template</label>
                    <select
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      {quotationTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.isDefault ? '(Default)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Bank Account Profile</label>
                    <select
                      value={selectedBankId}
                      onChange={(e) => setSelectedBankId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label} — {b.bankName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-600">Authorised Signature</label>
                      <button
                        type="button"
                        onClick={() => setShowSignatureUpload((prev) => !prev)}
                        className="text-[11px] font-bold text-[#5B2C83] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <PenTool className="w-3 h-3" />
                        <span>{showSignatureUpload ? 'Hide Upload' : 'Upload Signature'}</span>
                        {showSignatureUpload ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                    <select
                      value={selectedSignatureId}
                      onChange={(e) => setSelectedSignatureId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">None (Blank for manual sign)</option>
                      {approvedSignatures.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label} {s.signerName ? `(${s.signerName})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Company Seal / Stamp</label>
                    <select
                      value={selectedStampId}
                      onChange={(e) => setSelectedStampId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">None</option>
                      {approvedStamps.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Clearly Visible Signature Upload Panel */}
                {showSignatureUpload && (
                  <SignatureUploaderWidget
                    mode="inline-document"
                    documentKind="quotation"
                    defaultSignerName={authorizedSignatory || actorName}
                    onSavedSignature={(sig, updatedConfig) => {
                      onStudioConfigChange?.(updatedConfig);
                      setSelectedSignatureId(sig.id);
                      setSuccessMessage(
                        `Signature "${sig.label}" uploaded (600 × 600 px) and selected for this quotation.`
                      );
                    }}
                  />
                )}

                {/* Quotation Advance / Payment Configuration */}
                <div className="pt-3 mt-2 border-t border-slate-200 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-slate-900">
                      Quotation Advance &amp; Payment Configuration
                    </div>
                    <div className="flex items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paymentConfig.enabled}
                          onChange={(e) =>
                            setPaymentConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                          }
                        />
                        <span>Enable Quotation Advance Payment</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paymentConfig.showPaymentQr}
                          onChange={(e) =>
                            setPaymentConfig((prev) => ({ ...prev, showPaymentQr: e.target.checked }))
                          }
                        />
                        <span>Show Payment QR on PDF</span>
                      </label>
                    </div>
                  </div>
                  {paymentConfig.enabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Advance Mode</label>
                        <select
                          value={paymentConfig.mode}
                          onChange={(e) =>
                            setPaymentConfig((prev) => ({
                              ...prev,
                              mode: e.target.value as QuotationPaymentConfig['mode'],
                            }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="advance_percent">Advance Percentage (%)</option>
                          <option value="advance_amount">Fixed Advance Amount (₹)</option>
                          <option value="booking_amount">Booking Amount (₹)</option>
                          <option value="custom_amount">Customer Custom Amount</option>
                        </select>
                      </div>
                      {paymentConfig.mode === 'advance_percent' ? (
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Advance %</label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={paymentConfig.advancePercentage ?? 40}
                            onChange={(e) =>
                              setPaymentConfig((prev) => ({
                                ...prev,
                                advancePercentage: Math.min(100, Math.max(1, Number(e.target.value) || 1)),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      ) : paymentConfig.mode === 'booking_amount' ? (
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Booking Amount (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={paymentConfig.bookingAmount ?? 0}
                            onChange={(e) =>
                              setPaymentConfig((prev) => ({
                                ...prev,
                                bookingAmount: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      ) : paymentConfig.mode === 'advance_amount' ? (
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Advance Amount (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={paymentConfig.advanceAmount ?? 0}
                            onChange={(e) =>
                              setPaymentConfig((prev) => ({
                                ...prev,
                                advanceAmount: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Suggested Amount (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={paymentConfig.customAmount ?? 0}
                            onChange={(e) =>
                              setPaymentConfig((prev) => ({
                                ...prev,
                                customAmount: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">Payment Valid Until</label>
                        <input
                          type="date"
                          value={paymentConfig.paymentValidUntil || validUntil}
                          onChange={(e) =>
                            setPaymentConfig((prev) => ({ ...prev, paymentValidUntil: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 flex flex-col justify-center">
                        <span className="text-[10px] font-bold uppercase text-emerald-800">
                          Calculated Advance Due
                        </span>
                        <span className="font-mono font-black text-sm text-emerald-900">
                          ₹
                          {(paymentConfig.mode === 'advance_percent'
                            ? Math.round((computed.grandTotal * (paymentConfig.advancePercentage || 0)) / 100)
                            : paymentConfig.mode === 'booking_amount'
                            ? paymentConfig.bookingAmount || 0
                            : paymentConfig.mode === 'advance_amount'
                            ? paymentConfig.advanceAmount || 0
                            : paymentConfig.customAmount || 0
                          ).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block font-semibold text-slate-600 mb-1">
                          Quotation Payment Instructions
                        </label>
                        <input
                          type="text"
                          value={paymentConfig.paymentInstructions || ''}
                          onChange={(e) =>
                            setPaymentConfig((prev) => ({ ...prev, paymentInstructions: e.target.value }))
                          }
                          placeholder="Instructions shown on Quotation PDF & Customer Payment Modal"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Live Product Picker */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Package className="w-4 h-4 text-[#5B2C83]" />
                    <span>Select Equipment from KitchKraft Catalog ({products.length} items)</span>
                  </div>
                  <div className="relative w-full sm:w-96">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search commercial kitchen equipment, machinery..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-slate-900 focus:outline-hidden"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-36 overflow-y-auto pr-1">
                  {matchedProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductFromCatalog(p)}
                      className="text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#5B2C83] hover:bg-purple-50/40 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-900 line-clamp-1">{p.name}</div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                        <span className="font-mono">{p.sku}</span>
                        <span className="font-mono font-bold text-slate-800">
                          ₹{(p.discountPrice || p.price || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Line Items */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-[#1D4E89] text-white px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">Quoted Equipment Table</span>
                  <button
                    type="button"
                    onClick={addBlankRow}
                    className="px-3 py-1 bg-white text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Row
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-2 w-8">#</th>
                        <th className="px-2.5 py-2 min-w-[200px]">Description &amp; Size</th>
                        <th className="px-2.5 py-2 w-24">HSN</th>
                        <th className="px-2.5 py-2 w-16">Qty</th>
                        <th className="px-2.5 py-2 w-16">Unit</th>
                        <th className="px-2.5 py-2 w-24">Price (₹)</th>
                        <th className="px-2.5 py-2 w-16">Disc %</th>
                        <th className="px-2.5 py-2 w-20">GST %</th>
                        <th className="px-2.5 py-2 w-28 text-right">Amount (₹)</th>
                        <th className="px-2 py-2 w-9"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row, idx) => {
                        const line = computed.lines[idx];
                        return (
                          <tr key={idx} className="align-top">
                            <td className="px-2.5 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                            <td className="px-2.5 py-2">
                              <input
                                type="text"
                                value={row.description}
                                onChange={(e) => updateRow(idx, { description: e.target.value })}
                                placeholder="Equipment name"
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-medium"
                              />
                              <div className="flex gap-2 mt-1">
                                <input
                                  type="text"
                                  value={row.size}
                                  onChange={(e) => updateRow(idx, { size: e.target.value })}
                                  placeholder="Size / Dimensions"
                                  className="flex-1 px-2 py-1 text-[11px] border border-slate-200 rounded-md text-slate-600"
                                />
                                <input
                                  type="text"
                                  value={row.sku}
                                  onChange={(e) => updateRow(idx, { sku: e.target.value })}
                                  placeholder="SKU"
                                  className="w-24 px-2 py-1 text-[11px] border border-slate-200 rounded-md font-mono text-slate-600"
                                />
                              </div>
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="text"
                                value={row.hsnCode}
                                onChange={(e) => updateRow(idx, { hsnCode: e.target.value })}
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono"
                              />
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="number"
                                min={1}
                                value={row.quantity}
                                onChange={(e) => updateRow(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono"
                              />
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="text"
                                value={row.unit}
                                onChange={(e) => updateRow(idx, { unit: e.target.value })}
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md"
                              />
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="number"
                                min={0}
                                value={row.unitPrice}
                                onChange={(e) => updateRow(idx, { unitPrice: Math.max(0, Number(e.target.value) || 0) })}
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono"
                              />
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={row.discountPercent}
                                onChange={(e) =>
                                  updateRow(idx, { discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
                                }
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono"
                              />
                            </td>
                            <td className="px-2.5 py-2">
                              <select
                                value={row.gstRate}
                                disabled={taxTreatment.isExempt}
                                onChange={(e) => updateRow(idx, { gstRate: Number(e.target.value) })}
                                className="w-full px-1.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white disabled:bg-slate-100"
                              >
                                <option value={0}>0%</option>
                                <option value={5}>5%</option>
                                <option value={12}>12%</option>
                                <option value={18}>18%</option>
                                <option value={28}>28%</option>
                              </select>
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                              ₹{(line?.taxableValue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="px-2 py-2">
                              <button
                                type="button"
                                onClick={() => removeRow(idx)}
                                disabled={rows.length <= 1}
                                className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Terms, Extra Note & Totals */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                <div className="lg:col-span-7 space-y-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-bold text-slate-800">Terms &amp; Conditions (One clause per line)</label>
                      <select
                        value={termsTemplateId}
                        onChange={(e) => handleTermsTemplateChange(e.target.value)}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px]"
                      >
                        <option value="">Custom Terms</option>
                        {quotationTermsList.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      rows={4}
                      value={termsText}
                      onChange={(e) => setTermsText(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg leading-relaxed"
                    />
                  </div>

                  <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-slate-900">Extra Note / Special Instructions (Optional)</label>
                      <span className="text-[10px] text-amber-800 font-medium">Shown in PDF only when non-empty</span>
                    </div>
                    <textarea
                      rows={3}
                      value={extraNote}
                      onChange={(e) => setExtraNote(e.target.value)}
                      placeholder="Custom installation milestones, site readiness notes, or special delivery timelines..."
                      className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg leading-relaxed"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Internal Sales Notes</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="grid grid-cols-2 gap-2.5 pb-2 border-b border-slate-200">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Freight / Installation (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={freightCharges}
                        onChange={(e) => setFreightCharges(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Lump-sum Discount (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={overallDiscountAmount}
                        onChange={(e) => setOverallDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Other Charges Label</label>
                      <input
                        type="text"
                        value={otherChargesLabel}
                        onChange={(e) => setOtherChargesLabel(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Other Charges (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={otherCharges}
                        onChange={(e) => setOtherCharges(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Without Tax</span>
                    <span className="font-mono">₹{computed.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  {computed.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="font-mono">- ₹{computed.discountTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">Taxable Amount</span>
                    <span className="font-mono font-semibold">₹{computed.taxableTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  {taxTreatment.isExempt ? (
                    <div className="flex justify-between text-slate-500">
                      <span>GST (Exempt)</span>
                      <span className="font-mono">₹0.00</span>
                    </div>
                  ) : taxTreatment.isInterState ? (
                    <div className="flex justify-between">
                      <span className="text-slate-600">IGST</span>
                      <span className="font-mono">₹{computed.igstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-600">CGST</span>
                        <span className="font-mono">₹{computed.cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">SGST</span>
                        <span className="font-mono">₹{computed.sgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between p-2.5 rounded-lg bg-[#FEF08A] border border-amber-300 text-sm font-black text-slate-950">
                    <span>Total With Tax</span>
                    <span className="font-mono">₹{computed.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 italic">{computed.amountInWords}</p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => unsavedGuard.requestLeave(onClose)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'preview' ? 'form' : 'preview')}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{activeTab === 'preview' ? 'Back to Editor' : 'Preview'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintQuotation}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(activeQuotation?.status || 'Draft', false, true)}
              className="px-4 py-2 bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : activeQuotation ? 'Save Changes' : 'Save Draft'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('Sent', true, false)}
              className="px-5 py-2 bg-[#5B2C83] hover:opacity-95 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Issuing...' : 'Issue & Mark Sent'}</span>
            </button>
          </div>
        </div>
      </div>

      <UnsavedChangesDialog
        isOpen={unsavedGuard.promptOpen}
        saving={unsavedGuard.savingBeforeLeave}
        onSaveAndLeave={unsavedGuard.confirmSaveAndLeave}
        onDiscard={unsavedGuard.confirmDiscard}
        onContinueEditing={unsavedGuard.cancelLeave}
      />
    </div>
  );
};
