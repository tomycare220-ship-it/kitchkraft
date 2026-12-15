import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Search,
  FileText,
  CheckCircle2,
  Eye,
  AlertCircle,
  Save,
  Package,
  Edit3,
  ArrowUp,
  ArrowDown,
  Clock,
  Printer,
  Download,
  Loader2,
  PenTool,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  DocumentStudioConfig,
  DocumentTaxMode,
  Invoice,
  Product,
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
import {
  calculateDepositSummary,
  formatINRCurrency,
  validateDepositAmount,
} from '../../utils/invoiceDeposit';
import { downloadInvoicePdf } from '../../utils/invoicePdfExport';
import { DocumentSheetRenderer } from './DocumentSheetRenderer';
import { SignatureUploaderWidget } from './SignatureUploaderWidget';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface InvoiceBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  settings: WebsiteSettings | null;
  studioConfig?: DocumentStudioConfig | null;
  onStudioConfigChange?: (config: DocumentStudioConfig) => void;
  initialInvoice?: Invoice | null;
  onSaved: (invoice: Invoice, openPreview?: boolean, keepOpen?: boolean) => void;
}

interface DraftRow {
  productId?: string;
  description: string;
  size: string;
  sku: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  rate: number;
  discountAmount: number;
  gstRate: number;
}

function normalizeTermsToText(raw?: string[] | string): string {
  if (Array.isArray(raw)) return raw.filter(Boolean).join('\n');
  if (typeof raw === 'string') return raw;
  return '';
}

export const InvoiceBuilderModal: React.FC<InvoiceBuilderModalProps> = ({
  isOpen,
  onClose,
  products,
  settings,
  studioConfig,
  onStudioConfigChange,
  initialInvoice,
  onSaved,
}) => {
  const companyState = settings?.state || 'Bihar';
  const companyStateCode = resolveStateCode(companyState);
  const [savedInvoiceRecord, setSavedInvoiceRecord] = useState<Invoice | null>(initialInvoice || null);
  const activeInvoice = savedInvoiceRecord || initialInvoice || null;

  const invoiceTemplates = useMemo(
    () =>
      (studioConfig?.templates || getDefaultDocumentTemplates()).filter(
        (t) => t.documentType === 'invoice'
      ),
    [studioConfig]
  );
  const invoiceTermsList = useMemo(
    () =>
      (studioConfig?.termsTemplates || getDefaultTermsTemplates()).filter(
        (t) => !t.isArchived && t.appliesTo.includes('invoice')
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

  const defaultTermsTpl = invoiceTermsList.find((t) => t.isDefaultFor?.invoice) || invoiceTermsList[0];
  const defaultTemplate = invoiceTemplates.find((t) => t.isDefault) || invoiceTemplates[0];
  const defaultBank = bankAccounts.find((b) => b.isDefaultForInvoice) || bankAccounts[0];
  const defaultSig = approvedSignatures.find((s) => s.isDefaultFor?.invoice);
  const defaultStamp = approvedStamps.find((s) => s.isDefaultFor?.invoice);

  const [activeTab, setActiveTab] = useState<'form' | 'preview'>('form');
  const [invoiceDate, setInvoiceDate] = useState(
    initialInvoice?.invoiceDate || new Date().toISOString().split('T')[0]
  );
  const [invoiceTime, setInvoiceTime] = useState(
    initialInvoice?.invoiceTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  );
  const [dueDate, setDueDate] = useState(
    initialInvoice?.dueDate || new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0]
  );
  const [poNumber, setPoNumber] = useState(initialInvoice?.poNumber || '');
  const [referenceNumber, setReferenceNumber] = useState(initialInvoice?.referenceNumber || '');
  const [customPrefix, setCustomPrefix] = useState(studioConfig?.numbering?.invoice?.prefix || 'KK/INV');
  const [customerName, setCustomerName] = useState(initialInvoice?.customerName || '');
  const [companyName, setCompanyName] = useState(initialInvoice?.companyName || '');
  const [phone, setPhone] = useState(initialInvoice?.phone || '');
  const [email, setEmail] = useState(initialInvoice?.email || '');
  const [gstin, setGstin] = useState(initialInvoice?.gstin || '');
  const [billingAddress, setBillingAddress] = useState(initialInvoice?.billingAddress || '');
  const [shippingAddress, setShippingAddress] = useState(initialInvoice?.shippingAddress || '');
  const [placeOfSupply, setPlaceOfSupply] = useState(initialInvoice?.placeOfSupply || companyState);
  const [vehicleNumber, setVehicleNumber] = useState(initialInvoice?.vehicleNumber || '');
  const [taxMode, setTaxMode] = useState<DocumentTaxMode>(initialInvoice?.taxMode || 'auto');
  const [freightCharges, setFreightCharges] = useState<number>(Number(initialInvoice?.freightCharges) || 0);
  const [otherCharges, setOtherCharges] = useState<number>(Number(initialInvoice?.otherCharges) || 0);
  const [otherChargesLabel, setOtherChargesLabel] = useState(
    initialInvoice?.otherChargesLabel || 'Other Charges'
  );
  const [overallDiscountAmount, setOverallDiscountAmount] = useState<number>(0);
  const [depositAmountInput, setDepositAmountInput] = useState<string>(() => {
    const initialDeposit = initialInvoice?.depositAmount ?? initialInvoice?.deposit_amount ?? 0;
    return String(Number.isFinite(Number(initialDeposit)) ? Number(initialDeposit) : 0);
  });
  const [notes, setNotes] = useState(initialInvoice?.notes || '');
  const [extraNote, setExtraNote] = useState(initialInvoice?.extraNote || '');
  const [termsTemplateId, setTermsTemplateId] = useState(
    initialInvoice?.termsTemplateId || defaultTermsTpl?.id || ''
  );
  const [termsText, setTermsText] = useState<string>(() => {
    const existing = normalizeTermsToText(initialInvoice?.termsAndConditions);
    if (existing) return existing;
    const defaultLines = getActiveTermsLines(defaultTermsTpl);
    if (defaultLines.length > 0) return defaultLines.join('\n');
    return normalizeTermsToText(settings?.defaultTerms);
  });
  const [templateId, setTemplateId] = useState(initialInvoice?.templateId || defaultTemplate?.id || '');
  const [selectedBankId, setSelectedBankId] = useState(initialInvoice?.selectedBankId || defaultBank?.id || '');
  const [selectedSignatureId, setSelectedSignatureId] = useState(
    initialInvoice?.selectedSignatureId ?? defaultSig?.id ?? ''
  );
  const [selectedStampId, setSelectedStampId] = useState(
    initialInvoice?.selectedStampId ?? defaultStamp?.id ?? ''
  );
  const [deductStockOnFinalize, setDeductStockOnFinalize] = useState(false);
  const [revisionReason, setRevisionReason] = useState('');

  const [rows, setRows] = useState<DraftRow[]>(() => {
    if (initialInvoice && initialInvoice.items.length > 0) {
      return initialInvoice.items.map((it) => ({
        productId: it.productId,
        description: it.description,
        size: it.size || '',
        sku: it.sku || '',
        hsnCode: it.hsnCode || '84198120',
        quantity: Number(it.quantity) || 1,
        unit: it.unit || 'Nos',
        rate: Number(it.rate) || 0,
        discountAmount: Number(it.discountAmount) || 0,
        gstRate: Number(it.gstRate) || 18,
      }));
    }
    return [
      {
        description: '',
        size: '',
        sku: '',
        hsnCode: '84198120',
        quantity: 1,
        unit: 'Nos',
        rate: 0,
        discountAmount: 0,
        gstRate: 18,
      },
    ];
  });

  const [productSearch, setProductSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showSignatureUpload, setShowSignatureUpload] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState<string>('');

  const formFingerprint = useMemo(
    () =>
      JSON.stringify({
        invoiceDate,
        invoiceTime,
        dueDate,
        poNumber,
        referenceNumber,
        customPrefix,
        customerName,
        companyName,
        phone,
        email,
        gstin,
        billingAddress,
        shippingAddress,
        placeOfSupply,
        vehicleNumber,
        taxMode,
        freightCharges,
        otherCharges,
        otherChargesLabel,
        overallDiscountAmount,
        depositAmountInput,
        notes,
        extraNote,
        termsTemplateId,
        termsText,
        templateId,
        selectedBankId,
        selectedSignatureId,
        selectedStampId,
        rows,
      }),
    [
      invoiceDate,
      invoiceTime,
      dueDate,
      poNumber,
      referenceNumber,
      customPrefix,
      customerName,
      companyName,
      phone,
      email,
      gstin,
      billingAddress,
      shippingAddress,
      placeOfSupply,
      vehicleNumber,
      taxMode,
      freightCharges,
      otherCharges,
      otherChargesLabel,
      overallDiscountAmount,
      depositAmountInput,
      notes,
      extraNote,
      termsTemplateId,
      termsText,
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
          rate: Number(r.rate) || 0,
          discountAmount: Number(r.discountAmount) || 0,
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

  const depositValidation = useMemo(
    () => validateDepositAmount(depositAmountInput, computed.grandTotal),
    [depositAmountInput, computed.grandTotal]
  );

  const depositSummary = useMemo(
    () =>
      calculateDepositSummary(
        computed.grandTotal,
        depositValidation.valid ? depositValidation.value : 0
      ),
    [computed.grandTotal, depositValidation]
  );

  const previewInvoiceObj: Invoice = useMemo(() => {
    const chosenBank = bankAccounts.find((b) => b.id === selectedBankId) || defaultBank;
    return {
      id: activeInvoice?.id || 'preview-inv',
      invoiceNumber: activeInvoice?.invoiceNumber || `${customPrefix}/PREVIEW`,
      invoiceDate,
      invoiceTime,
      dueDate,
      poNumber: poNumber.trim() || undefined,
      referenceNumber: referenceNumber.trim() || undefined,
      customerName: customerName.trim() || 'Customer Name',
      companyName: companyName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      gstin: gstin.trim().toUpperCase() || undefined,
      billingAddress: billingAddress.trim(),
      shippingAddress: (shippingAddress || billingAddress).trim(),
      placeOfSupply,
      stateName: placeOfSupply,
      stateCode: customerStateCode,
      vehicleNumber: vehicleNumber.trim().toUpperCase() || undefined,
      isInterState: taxTreatment.isInterState,
      taxMode,
      items: computed.lines.map((l) => ({
        sNo: l.sNo,
        productId: l.productId,
        description: l.description,
        size: l.size,
        sku: l.sku,
        hsnCode: l.hsnCode,
        quantity: l.quantity,
        unit: l.unit,
        rate: l.rate,
        discountAmount: l.discountAmount,
        taxableValue: l.taxableValue,
        gstRate: l.gstRate,
        cgstAmount: l.cgstAmount,
        sgstAmount: l.sgstAmount,
        igstAmount: l.igstAmount,
        totalAmount: l.totalAmount,
      })),
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxableTotal: computed.taxableTotal,
      cgstTotal: computed.cgstTotal,
      sgstTotal: computed.sgstTotal,
      igstTotal: computed.igstTotal,
      totalGst: computed.totalGst,
      freightCharges: computed.freightCharges,
      otherCharges: computed.otherCharges,
      otherChargesLabel,
      roundOff: computed.roundOff,
      grandTotal: computed.grandTotal,
      depositAmount: depositSummary.depositAmount,
      remainingBalance: depositSummary.remainingBalance,
      paymentStatus: depositSummary.paymentStatus,
      deposit_amount: depositSummary.depositAmount,
      remaining_balance: depositSummary.remainingBalance,
      payment_status: depositSummary.paymentStatus,
      amountInWords: computed.amountInWords,
      status: activeInvoice?.status || 'Draft',
      isDraft: activeInvoice ? Boolean(activeInvoice.isDraft) : true,
      paidAmount: activeInvoice?.paidAmount || 0,
      version: activeInvoice?.version,
      notes: notes.trim() || undefined,
      extraNote,
      termsTemplateId: termsTemplateId || undefined,
      termsAndConditions: termsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      selectedBankId: chosenBank?.id,
      selectedSignatureId: selectedSignatureId || undefined,
      selectedStampId: selectedStampId || undefined,
      templateId: templateId || undefined,
      verificationToken: activeInvoice?.verificationToken,
      verificationUrl: activeInvoice?.verificationUrl,
      qrCodeDataUrl: activeInvoice?.qrCodeDataUrl,
      qrGeneratedAt: activeInvoice?.qrGeneratedAt,
      bankDetails: {
        bankName: chosenBank?.bankName || settings?.bankName || '',
        branch: chosenBank?.branch || settings?.branch || '',
        accountHolder: chosenBank?.accountHolder || settings?.accountHolder || '',
        accountNumber: chosenBank?.accountNumber || settings?.accountNumber || '',
        ifscCode: chosenBank?.ifscCode || settings?.ifscCode || '',
        upiId: chosenBank?.upiId || settings?.upiId || '',
        qrCodeUrl: chosenBank?.qrCodeUrl || settings?.qrCodeUrl || '',
      },
    };
  }, [
    activeInvoice,
    customPrefix,
    invoiceDate,
    invoiceTime,
    dueDate,
    poNumber,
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
    vehicleNumber,
    taxTreatment,
    taxMode,
    computed,
    depositSummary,
    otherChargesLabel,
    notes,
    extraNote,
    termsTemplateId,
    termsText,
    bankAccounts,
    selectedBankId,
    defaultBank,
    selectedSignatureId,
    selectedStampId,
    templateId,
    settings,
  ]);

  if (!isOpen) return null;

  const addProductFromCatalog = (p: Product) => {
    const unitRate = p.discountPrice && p.discountPrice > 0 ? p.discountPrice : p.price || 0;
    const newRow: DraftRow = {
      productId: p.id,
      description: p.name,
      size: p.dimensions || '',
      sku: p.sku,
      hsnCode: p.hsnCode || '84198120',
      quantity: 1,
      unit: p.unit || 'Nos',
      rate: unitRate,
      discountAmount: 0,
      gstRate: Number(p.gstRate) || 18,
    };
    setRows((prev) => {
      if (prev.length === 1 && !prev[0].description.trim() && prev[0].rate === 0) {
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
        rate: 0,
        discountAmount: 0,
        gstRate: 18,
      },
    ]);
  };

  const updateRow = (idx: number, patch: Partial<DraftRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const moveRow = (idx: number, direction: -1 | 1) => {
    setRows((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleTermsTemplateChange = (tplId: string) => {
    setTermsTemplateId(tplId);
    const tpl = invoiceTermsList.find((t) => t.id === tplId);
    if (tpl) {
      setTermsText(getActiveTermsLines(tpl).join('\n'));
    }
  };

  const isRevisingFinalized = Boolean(
    activeInvoice && !activeInvoice.isDraft && activeInvoice.status !== 'Draft'
  );

  const handleSave = async (
    finalize: boolean,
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
      setError('Add at least one valid product row with description and quantity.');
      return false;
    }
    if (!depositValidation.valid) {
      setError(depositValidation.error || 'Please enter a valid Deposit Amount.');
      return false;
    }

    setSaving(true);
    try {
      const parsedTerms = termsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const effectiveRevisionReason = isRevisingFinalized
        ? revisionReason.trim() || 'Invoice details updated by authorized staff'
        : revisionReason.trim() || undefined;

      const saved = await api.saveInvoice({
        id: activeInvoice?.id,
        customPrefix: !activeInvoice ? customPrefix : undefined,
        invoiceDate,
        invoiceTime,
        dueDate,
        poNumber: poNumber.trim() || undefined,
        referenceNumber: referenceNumber.trim() || undefined,
        customerName: customerName.trim() || companyName.trim(),
        companyName: companyName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        gstin: gstin.trim().toUpperCase() || undefined,
        billingAddress: billingAddress.trim(),
        shippingAddress: (shippingAddress || billingAddress).trim(),
        placeOfSupply,
        stateName: placeOfSupply,
        stateCode: customerStateCode,
        vehicleNumber: vehicleNumber.trim().toUpperCase() || undefined,
        isInterState: taxTreatment.isInterState,
        taxMode,
        freightCharges: Number(freightCharges) || 0,
        otherCharges: Number(otherCharges) || 0,
        otherChargesLabel: otherChargesLabel.trim() || 'Other Charges',
        overallDiscountAmount: Number(overallDiscountAmount) || 0,
        depositAmount: depositValidation.value,
        deposit_amount: depositValidation.value,
        notes: notes.trim() || undefined,
        extraNote,
        termsTemplateId: termsTemplateId || undefined,
        termsAndConditions: parsedTerms,
        templateId: templateId || undefined,
        selectedBankId: selectedBankId || undefined,
        selectedSignatureId: selectedSignatureId || undefined,
        selectedStampId: selectedStampId || undefined,
        finalize: isRevisingFinalized ? true : finalize,
        allowRevision: isRevisingFinalized,
        deductStockOnFinalize: finalize && !isRevisingFinalized ? deductStockOnFinalize : false,
        revisionReason: effectiveRevisionReason,
        items: validRows.map((r, idx) => ({
          sNo: idx + 1,
          productId: r.productId,
          description: r.description.trim(),
          size: r.size.trim() || undefined,
          sku: r.sku.trim() || undefined,
          hsnCode: r.hsnCode.trim() || '84198120',
          quantity: Number(r.quantity),
          unit: r.unit || 'Nos',
          rate: Number(r.rate) || 0,
          discountAmount: Number(r.discountAmount) || 0,
          taxableValue: 0,
          gstRate: Number(r.gstRate) || 18,
          totalAmount: 0,
        })),
      });

      setSavedInvoiceRecord(saved);
      baselineFingerprintRef.current = formFingerprint;
      const timeStr = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setLastSavedAt(timeStr);
      setSuccessMessage(
        `Saved Successfully — Invoice ${saved.invoiceNumber} (${saved.status}) updated at ${timeStr}.`
      );
      onSaved(saved, openPreview, keepOpen);
      if (!keepOpen) {
        onClose();
      }
      return true;
    } catch (err: any) {
      setError(err.message || 'Could not save invoice.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!settings) return;
    setError('');
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf({
        invoice: previewInvoiceObj,
        settings,
        studioConfig,
      });
    } catch (err: any) {
      setError(err?.message || 'Could not generate PDF. Try Print to save as PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintInvoice = () => {
    if (activeTab !== 'preview') {
      setActiveTab('preview');
      setTimeout(() => window.print(), 180);
    } else {
      window.print();
    }
  };

  const unsavedGuard = useUnsavedChanges(isDirty, () =>
    handleSave(isRevisingFinalized, false, true)
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto flex items-start justify-center p-3 sm:p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-2xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden my-3 print:border-none print:shadow-none print:my-0 print:max-w-none">
        {/* Header */}
        <div className="bg-slate-950 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#5B2C83] flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold flex flex-wrap items-center gap-2">
                <span>
                  {activeInvoice
                    ? `Edit Tax Invoice ${activeInvoice.invoiceNumber}`
                    : 'Create GST Tax Invoice'}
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
                {settings?.companyName || 'KitchKraft Industries Pvt. Ltd.'} &bull; GSTIN:{' '}
                <span className="font-mono text-slate-200">{settings?.gstin || '10AAJCK7521N1ZF'}</span> &bull; State:{' '}
                {companyState} ({companyStateCode})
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
              aria-label="Close invoice modal"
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
                kind="invoice"
                invoice={previewInvoiceObj}
                settings={settings}
                studioConfig={studioConfig}
                printRootId="kk-invoice-builder-preview"
              />
            </div>
          ) : (
            <>
              {/* Invoice Metadata + Customer Details */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Customer &amp; Billing / Delivery Party
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Client / Contact Name *</label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Rahul Kumar"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Company / Firm Name</label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="e.g. Royal Spice Hotels Pvt. Ltd."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Mobile / Phone</label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Email Address</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="accounts@client.com"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Customer GSTIN (15-char)</label>
                      <input
                        type="text"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value.toUpperCase())}
                        placeholder="10AAAAA0000A1Z5 (blank for B2C)"
                        maxLength={15}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">State Name &amp; State Code</label>
                      <select
                        value={placeOfSupply}
                        onChange={(e) => setPlaceOfSupply(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.name} (Code: {st.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Billing Address</label>
                      <textarea
                        rows={2}
                        value={billingAddress}
                        onChange={(e) => setBillingAddress(e.target.value)}
                        placeholder="Full billing street, city, PIN code"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Delivery / Consignee Address</label>
                      <textarea
                        rows={2}
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Leave blank if same as billing"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Invoice Metadata &amp; Tax Regime
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Invoice Date</label>
                      <input
                        type="date"
                        value={invoiceDate}
                        onChange={(e) => setInvoiceDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-600">Invoice Time</label>
                        <button
                          type="button"
                          onClick={() =>
                            setInvoiceTime(
                              new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                            )
                          }
                          className="text-[10px] font-bold text-[#0F294D] hover:underline flex items-center gap-0.5 cursor-pointer"
                          title="Set current local time"
                        >
                          <Clock className="w-2.5 h-2.5" />
                          Now
                        </button>
                      </div>
                      <input
                        type="text"
                        value={invoiceTime}
                        onChange={(e) => setInvoiceTime(e.target.value)}
                        placeholder="11:30 AM"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Vehicle No.</label>
                      <input
                        type="text"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                        placeholder="BR01GA4521"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Due Date</label>
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    {!initialInvoice ? (
                      <div className="col-span-2">
                        <label className="block font-semibold text-slate-600 mb-1">Invoice Series Prefix</label>
                        <input
                          type="text"
                          value={customPrefix}
                          onChange={(e) => setCustomPrefix(e.target.value.toUpperCase())}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                        />
                      </div>
                    ) : (
                      <div className="col-span-2">
                        <label className="block font-semibold text-slate-600 mb-1">Internal Reference #</label>
                        <input
                          type="text"
                          value={referenceNumber}
                          onChange={(e) => setReferenceNumber(e.target.value)}
                          placeholder="Optional internal reference"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">GST Tax Treatment</label>
                    <select
                      value={taxMode}
                      onChange={(e) => setTaxMode(e.target.value as DocumentTaxMode)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="auto">Auto (By State Code: {companyStateCode} → {customerStateCode})</option>
                      <option value="cgst_sgst">Intra-State (CGST + SGST)</option>
                      <option value="igst">Inter-State (IGST)</option>
                      <option value="exempt">GST Exempt / Zero-Rated (0%)</option>
                    </select>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-500">Active Tax:</span>
                    <span className="font-bold text-slate-900">{taxTreatment.label}</span>
                  </div>

                  {!initialInvoice && (
                    <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={deductStockOnFinalize}
                        onChange={(e) => setDeductStockOnFinalize(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span className="text-slate-700 font-medium">Deduct product inventory stock on finalize</span>
                    </label>
                  )}

                  {isRevisingFinalized && (
                    <div>
                      <label className="block font-semibold text-amber-800 mb-1">Revision Audit Note (Optional)</label>
                      <input
                        type="text"
                        value={revisionReason}
                        onChange={(e) => setRevisionReason(e.target.value)}
                        placeholder="e.g. Updated GSTIN, vehicle number, or line item rate"
                        className="w-full px-2.5 py-1.5 bg-amber-50 border border-amber-300 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Document Template, Bank Account, Signature & Stamp Bar */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Document Template</label>
                    <select
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      {invoiceTemplates.map((t) => (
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
                    documentKind="invoice"
                    defaultSignerName={settings?.companyName || 'Authorised Signatory'}
                    onSavedSignature={(sig, updatedConfig) => {
                      onStudioConfigChange?.(updatedConfig);
                      setSelectedSignatureId(sig.id);
                      setSuccessMessage(
                        `Signature "${sig.label}" uploaded (600 × 600 px) and selected for this invoice.`
                      );
                    }}
                  />
                )}
              </div>

              {/* Live Product Catalog Search Picker */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Package className="w-4 h-4 text-[#5B2C83]" />
                    <span>Add Products from KitchKraft Live Catalog ({products.length} items)</span>
                  </div>
                  <div className="relative w-full sm:w-96">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search equipment by name, SKU, category, or HSN..."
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
                      className="text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#5B2C83] hover:bg-purple-50/40 transition-colors flex flex-col justify-between cursor-pointer"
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

              {/* Line Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-[#1D4E89] text-white px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">Product Table (S.No. | Description | Size | HSN | Qty | Price | Amount)</span>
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
                        <th className="px-2.5 py-2 w-20">Disc (₹)</th>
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
                                placeholder="Equipment / Product description"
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
                                value={row.rate}
                                onChange={(e) => updateRow(idx, { rate: Math.max(0, Number(e.target.value) || 0) })}
                                className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono"
                              />
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="number"
                                min={0}
                                value={row.discountAmount}
                                onChange={(e) => updateRow(idx, { discountAmount: Math.max(0, Number(e.target.value) || 0) })}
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
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => moveRow(idx, -1)}
                                  disabled={idx === 0}
                                  className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                                  title="Move row up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveRow(idx, 1)}
                                  disabled={idx === rows.length - 1}
                                  className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-25 cursor-pointer"
                                  title="Move row down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeRow(idx)}
                                  disabled={rows.length <= 1}
                                  className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                                  title="Remove row"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Terms, Extra Note & Yellow Total Summary */}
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
                        {invoiceTermsList.map((tpl) => (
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
                      <label className="font-bold text-slate-900">
                        Extra Note / Special Instructions (Optional)
                      </label>
                      <span className="text-[10px] text-amber-800 font-medium">
                        Shown in PDF only when non-empty
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={extraNote}
                      onChange={(e) => setExtraNote(e.target.value)}
                      placeholder="Enter delivery timing, crane/unloading notes, custom fabrication instructions, payment milestones..."
                      className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg leading-relaxed"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Internal Accounting Memo (Not printed)</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Internal reference note..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="grid grid-cols-2 gap-2.5 pb-2 border-b border-slate-200">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Freight / Packing (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={freightCharges}
                        onChange={(e) => setFreightCharges(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Additional Discount (₹)</label>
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
                    <span className="text-slate-700 font-medium">Total Without Tax</span>
                    <span className="font-mono tabular-nums font-semibold">₹{formatINRCurrency(computed.subtotal)}</span>
                  </div>
                  {computed.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Less: Discount</span>
                      <span className="font-mono tabular-nums">- ₹{formatINRCurrency(computed.discountTotal)}</span>
                    </div>
                  )}
                  {taxTreatment.isExempt ? (
                    <div className="flex justify-between text-slate-500">
                      <span>GST (Exempt)</span>
                      <span className="font-mono tabular-nums">₹0.00</span>
                    </div>
                  ) : taxTreatment.isInterState ? (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Applicable GST (IGST)</span>
                      <span className="font-mono tabular-nums">₹{formatINRCurrency(computed.igstTotal)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Applicable GST — CGST</span>
                        <span className="font-mono tabular-nums">₹{formatINRCurrency(computed.cgstTotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Applicable GST — SGST</span>
                        <span className="font-mono tabular-nums">₹{formatINRCurrency(computed.sgstTotal)}</span>
                      </div>
                    </>
                  )}
                  {computed.freightCharges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Freight / Packing</span>
                      <span className="font-mono tabular-nums">₹{formatINRCurrency(computed.freightCharges)}</span>
                    </div>
                  )}
                  {otherCharges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">{otherChargesLabel}</span>
                      <span className="font-mono tabular-nums">₹{formatINRCurrency(otherCharges)}</span>
                    </div>
                  )}
                  {computed.roundOff !== 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Round Off</span>
                      <span className="font-mono tabular-nums">{computed.roundOff >= 0 ? '+' : ''}{computed.roundOff.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between p-2.5 rounded-lg bg-[#FEF3C7] border border-amber-300 text-sm font-black text-slate-950">
                    <span>Total With Tax</span>
                    <span className="font-mono tabular-nums">₹{formatINRCurrency(computed.grandTotal)}</span>
                  </div>

                  {/* Deposit Amount (Editable) & Rest / Balance Amount (Auto-Calculated Read-Only) */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden bg-white divide-y divide-slate-200">
                    <div className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor="invoice-deposit-amount-input"
                          className="font-bold text-slate-800 whitespace-nowrap"
                        >
                          Deposit Amount (₹)
                        </label>
                        <input
                          id="invoice-deposit-amount-input"
                          type="number"
                          min={0}
                          max={computed.grandTotal}
                          step="0.01"
                          value={depositAmountInput}
                          onChange={(e) => setDepositAmountInput(e.target.value)}
                          placeholder="0.00"
                          aria-invalid={!depositValidation.valid}
                          className={`w-40 px-2.5 py-1.5 text-right font-mono tabular-nums font-bold rounded-lg border focus:outline-none focus:ring-2 ${
                            depositValidation.valid
                              ? 'bg-white border-slate-300 text-slate-900 focus:ring-[#0F294D]/20 focus:border-[#0F294D]'
                              : 'bg-rose-50 border-rose-400 text-rose-800 focus:ring-rose-200'
                          }`}
                        />
                      </div>
                      {!depositValidation.valid ? (
                        <p className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{depositValidation.error}</span>
                        </p>
                      ) : (
                        <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                          <span>Enter 0 if no advance received</span>
                          <span className="font-mono tabular-nums text-slate-700">
                            ₹{formatINRCurrency(depositSummary.depositAmount)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between px-2.5 py-2.5 bg-[#EEF3F9] text-[#0F294D]">
                      <div>
                        <span className="font-extrabold uppercase tracking-wide text-[11px] block">
                          Rest / Balance Amount
                        </span>
                        <span className="text-[10px] text-slate-600">
                          Auto-calculated (Total With Tax − Deposit)
                        </span>
                      </div>
                      <span
                        data-testid="invoice-remaining-balance"
                        className="font-mono tabular-nums font-black text-sm text-[#0F294D]"
                      >
                        ₹{formatINRCurrency(depositSummary.remainingBalance)}
                      </span>
                    </div>

                    <div className="px-2.5 py-2 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 font-semibold">Invoice Payment Status</span>
                      <span
                        data-testid="invoice-payment-status"
                        className={`font-bold ${
                          depositSummary.paymentStatus === 'Fully Paid'
                            ? 'text-emerald-700'
                            : depositSummary.paymentStatus === 'Partially Paid'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {depositSummary.paymentStatus}
                      </span>
                    </div>
                  </div>

                  <p className="text-[10.5px] text-slate-500 leading-snug">
                    Note: Deposit Amount updates the invoice summary and PDF balance only. Confirmed customer receipts must still be recorded separately in the Payment Ledger.
                  </p>

                  {activeInvoice?.depositAuditHistory && activeInvoice.depositAuditHistory.length > 0 && (
                    <div className="text-[10.5px] text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-2 space-y-1">
                      <div className="font-bold text-slate-700">
                        Deposit Audit Trail ({activeInvoice.depositAuditHistory.length})
                      </div>
                      {activeInvoice.depositAuditHistory.slice(-2).reverse().map((entry, idx) => (
                        <div key={idx} className="font-mono text-[10px] text-slate-600">
                          ₹{formatINRCurrency(entry.previousDeposit, false)} → ₹{formatINRCurrency(entry.newDeposit, false)} ({entry.paymentStatus}) · {entry.changedBy}
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-[11px] text-slate-600 pt-0.5 italic">{computed.amountInWords}</p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions — Clearly Visible Save Changes, Preview, Print, Download PDF, Cancel */}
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
              onClick={handlePrintInvoice}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              disabled={downloadingPdf || !settings}
              onClick={handleDownloadPdf}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloadingPdf ? 'Generating...' : 'Download PDF'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeInvoice ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(isRevisingFinalized, false, true)}
                className="px-4 py-2 bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false, false, true)}
                className="px-4 py-2 bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saving ? 'Saving...' : 'Save Draft'}</span>
              </button>
            )}

            {(!activeInvoice || activeInvoice.isDraft || activeInvoice.status === 'Draft') && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true, true, false)}
                className="px-5 py-2 bg-[#5B2C83] hover:opacity-95 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{saving ? 'Processing...' : 'Finalize Tax Invoice & Issue QR'}</span>
              </button>
            )}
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
