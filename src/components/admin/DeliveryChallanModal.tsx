import React, { useMemo, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Search,
  Truck,
  CheckCircle2,
  Eye,
  AlertCircle,
  Save,
  Printer,
  Download,
  Package,
  Edit3,
  ClipboardCheck,
  Lock,
  Loader2,
} from 'lucide-react';
import {
  ChallanTransportationReason,
  DeliveryChallan,
  DeliveryChallanItem,
  DocumentStudioConfig,
  Invoice,
  Product,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import { INDIAN_STATES, resolveStateCode } from '../../utils/erpRbac';
import {
  computeInvoiceDeliverySummary,
  getActiveTermsLines,
  getDefaultDocumentTemplates,
  getDefaultTermsTemplates,
} from '../../utils/documentEngine';
import { DocumentSheetRenderer, downloadRenderedDocumentHtml } from './DocumentSheetRenderer';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface DeliveryChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  settings: WebsiteSettings | null;
  studioConfig?: DocumentStudioConfig | null;
  allChallans: DeliveryChallan[];
  /** If opening to create a Delivery Challan directly from a finalized Invoice */
  sourceInvoice?: Invoice | null;
  /** If opening an existing Delivery Challan to preview, edit, dispatch, or record receiver details */
  initialChallan?: DeliveryChallan | null;
  /** Initial view mode */
  initialMode?: 'form' | 'preview';
  onSaved: (challan: DeliveryChallan) => void;
}

const TRANSPORTATION_REASONS: ChallanTransportationReason[] = [
  'Supply of Goods',
  'Job Work',
  'Stock Transfer',
  'Exhibition / Demo',
  'Replacement / Warranty',
  'Sales Return',
  'Other',
];

export const DeliveryChallanModal: React.FC<DeliveryChallanModalProps> = ({
  isOpen,
  onClose,
  products,
  settings,
  studioConfig,
  allChallans,
  sourceInvoice,
  initialChallan,
  initialMode = 'form',
  onSaved,
}) => {
  const today = new Date().toISOString().split('T')[0];

  const challanTemplates = useMemo(
    () =>
      (studioConfig?.templates || getDefaultDocumentTemplates()).filter(
        (t) => t.documentType === 'challan'
      ),
    [studioConfig]
  );
  const challanTermsList = useMemo(
    () =>
      (studioConfig?.termsTemplates || getDefaultTermsTemplates()).filter(
        (t) => !t.isArchived && t.appliesTo.includes('challan')
      ),
    [studioConfig]
  );
  const approvedSignatures = useMemo(
    () => (studioConfig?.signatures || []).filter((s) => !s.isStamp && s.isEnabled && s.isApproved),
    [studioConfig]
  );
  const approvedStamps = useMemo(
    () => (studioConfig?.signatures || []).filter((s) => s.isStamp && s.isEnabled && s.isApproved),
    [studioConfig]
  );

  const defaultTemplate = challanTemplates.find((t) => t.isDefault) || challanTemplates[0];
  const defaultTerms = challanTermsList.find((t) => t.isDefaultFor?.challan) || challanTermsList[0];
  const defaultSig = approvedSignatures.find((s) => s.isDefaultFor?.challan);
  const defaultStamp = approvedStamps.find((s) => s.isDefaultFor?.challan);

  const deliveryBalance = useMemo(
    () => (sourceInvoice ? computeInvoiceDeliverySummary(sourceInvoice, allChallans) : null),
    [sourceInvoice, allChallans]
  );

  const [mode, setMode] = useState<'form' | 'preview'>(initialChallan ? initialMode : 'form');
  const [challanDate, setChallanDate] = useState(initialChallan?.challanDate || today);
  const [deliveryDate, setDeliveryDate] = useState(initialChallan?.deliveryDate || today);
  const [referenceInvoiceNo, setReferenceInvoiceNo] = useState(
    initialChallan?.referenceInvoiceNo || sourceInvoice?.invoiceNumber || ''
  );
  const [referenceInvoiceDate, setReferenceInvoiceDate] = useState(
    initialChallan?.referenceInvoiceDate || sourceInvoice?.invoiceDate || ''
  );
  const [customerOrderNumber, setCustomerOrderNumber] = useState(
    initialChallan?.customerOrderNumber || sourceInvoice?.poNumber || sourceInvoice?.orderId || ''
  );
  const [vehicleNumber, setVehicleNumber] = useState(
    initialChallan?.vehicleNumber || sourceInvoice?.vehicleNumber || ''
  );
  const [transporterName, setTransporterName] = useState(initialChallan?.transporterName || '');
  const [transporterId, setTransporterId] = useState(initialChallan?.transporterId || '');
  const [dispatchFrom, setDispatchFrom] = useState(
    initialChallan?.dispatchFrom ||
      settings?.manufacturingUnitAddress ||
      'Harprasad, Jandaha, Vaishali, Bihar-844505'
  );
  const [deliveryTo, setDeliveryTo] = useState(
    initialChallan?.deliveryTo ||
      sourceInvoice?.shippingAddress ||
      sourceInvoice?.billingAddress ||
      ''
  );
  const [reasonForTransportation, setReasonForTransportation] = useState<ChallanTransportationReason>(
    initialChallan?.reasonForTransportation || 'Supply of Goods'
  );
  const [customerName, setCustomerName] = useState(
    initialChallan?.customerName || sourceInvoice?.customerName || ''
  );
  const [companyName, setCompanyName] = useState(
    initialChallan?.companyName || sourceInvoice?.companyName || ''
  );
  const [phone, setPhone] = useState(initialChallan?.phone || sourceInvoice?.phone || '');
  const [email, setEmail] = useState(initialChallan?.email || sourceInvoice?.email || '');
  const [gstin, setGstin] = useState(initialChallan?.gstin || sourceInvoice?.gstin || '');
  const [billingAddress, setBillingAddress] = useState(
    initialChallan?.billingAddress || sourceInvoice?.billingAddress || ''
  );
  const [placeOfSupply, setPlaceOfSupply] = useState(
    initialChallan?.placeOfSupply || sourceInvoice?.placeOfSupply || settings?.state || 'Bihar'
  );
  const [termsTemplateId, setTermsTemplateId] = useState(
    initialChallan?.termsTemplateId || defaultTerms?.id || ''
  );
  const [termsText, setTermsText] = useState(
    initialChallan?.termsAndConditions?.length
      ? initialChallan.termsAndConditions.join('\n')
      : getActiveTermsLines(defaultTerms).join('\n')
  );
  const [extraNote, setExtraNote] = useState(initialChallan?.extraNote || '');
  const [templateId, setTemplateId] = useState(initialChallan?.templateId || defaultTemplate?.id || '');
  const [selectedSignatureId, setSelectedSignatureId] = useState(
    initialChallan?.selectedSignatureId ?? defaultSig?.id ?? ''
  );
  const [selectedStampId, setSelectedStampId] = useState(
    initialChallan?.selectedStampId ?? defaultStamp?.id ?? ''
  );

  // Receiver Acknowledgement details (editable both in form and in preview status panel)
  const [receiverName, setReceiverName] = useState(initialChallan?.receiverName || '');
  const [receiverMobile, setReceiverMobile] = useState(initialChallan?.receiverMobile || '');
  const [receiverSignature, setReceiverSignature] = useState<string>(
    typeof initialChallan?.receiverSignature === 'string' ? initialChallan.receiverSignature : ''
  );
  const [deliveryPlace, setDeliveryPlace] = useState(initialChallan?.deliveryPlace || '');

  const [rows, setRows] = useState<DeliveryChallanItem[]>(() => {
    if (initialChallan && initialChallan.items.length > 0) {
      return initialChallan.items;
    }
    if (deliveryBalance && deliveryBalance.items.length > 0) {
      const remainingOnly = deliveryBalance.items.filter((it) => it.remainingQuantity > 0);
      const source = remainingOnly.length > 0 ? remainingOnly : deliveryBalance.items;
      return source.map((it, idx) => ({
        sNo: idx + 1,
        productId: it.productId,
        description: it.description,
        size: it.size || '',
        sku: it.sku || '',
        hsnCode: it.hsnCode || '84198120',
        quantity: it.remainingQuantity > 0 ? it.remainingQuantity : it.invoicedQuantity,
        invoicedQuantity: it.invoicedQuantity,
        previouslyDeliveredQuantity: it.deliveredQuantity,
        remainingQuantity: it.remainingQuantity,
        unit: it.unit || 'Nos',
        remarks:
          it.deliveredQuantity > 0
            ? `Balance dispatch (${it.deliveredQuantity}/${it.invoicedQuantity} already dispatched)`
            : '',
      }));
    }
    return [
      {
        sNo: 1,
        description: '',
        size: '',
        sku: '',
        hsnCode: '84198120',
        quantity: 1,
        unit: 'Nos',
        remarks: '',
      },
    ];
  });

  const [productSearch, setProductSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedBanner, setSavedBanner] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const [liveChallan, setLiveChallan] = useState<DeliveryChallan | null>(initialChallan || null);

  const formFingerprint = useMemo(
    () =>
      JSON.stringify({
        challanDate,
        deliveryDate,
        referenceInvoiceNo,
        referenceInvoiceDate,
        customerOrderNumber,
        vehicleNumber,
        transporterName,
        transporterId,
        dispatchFrom,
        deliveryTo,
        reasonForTransportation,
        customerName,
        companyName,
        phone,
        email,
        gstin,
        billingAddress,
        placeOfSupply,
        termsTemplateId,
        termsText,
        extraNote,
        templateId,
        selectedSignatureId,
        selectedStampId,
        receiverName,
        receiverMobile,
        receiverSignature,
        deliveryPlace,
        rows,
      }),
    [
      challanDate,
      deliveryDate,
      referenceInvoiceNo,
      referenceInvoiceDate,
      customerOrderNumber,
      vehicleNumber,
      transporterName,
      transporterId,
      dispatchFrom,
      deliveryTo,
      reasonForTransportation,
      customerName,
      companyName,
      phone,
      email,
      gstin,
      billingAddress,
      placeOfSupply,
      termsTemplateId,
      termsText,
      extraNote,
      templateId,
      selectedSignatureId,
      selectedStampId,
      receiverName,
      receiverMobile,
      receiverSignature,
      deliveryPlace,
      rows,
    ]
  );

  const [savedFingerprint, setSavedFingerprint] = useState<string>(() => formFingerprint);
  const isDirty = isOpen && formFingerprint !== savedFingerprint;

  const matchedProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = products.filter((p) => !p.archived);
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [products, productSearch]);

  const totalQuantity = useMemo(
    () => rows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0),
    [rows]
  );

  const previewChallanObj: DeliveryChallan = useMemo(() => {
    if (liveChallan && mode === 'preview' && !liveChallan.isDraft) {
      return liveChallan;
    }
    return {
      id: liveChallan?.id || 'preview-dc',
      challanNumber: liveChallan?.challanNumber || 'KK/DC/PREVIEW',
      challanDate,
      deliveryDate,
      invoiceId: sourceInvoice?.id || liveChallan?.invoiceId,
      referenceInvoiceNo,
      referenceInvoiceDate,
      customerOrderNumber,
      vehicleNumber: vehicleNumber.toUpperCase(),
      transporterName,
      transporterId,
      dispatchFrom,
      deliveryTo: deliveryTo || billingAddress,
      reasonForTransportation,
      customerName: customerName || 'Customer Name',
      companyName,
      phone,
      email,
      gstin: gstin.toUpperCase() || undefined,
      billingAddress,
      shippingAddress: deliveryTo || billingAddress,
      placeOfSupply,
      stateCode: resolveStateCode(placeOfSupply),
      items: rows,
      totalQuantity,
      isPartialDelivery: Boolean(
        deliveryBalance &&
          rows.some((r) => r.invoicedQuantity && r.quantity < r.invoicedQuantity)
      ),
      status: liveChallan?.status || 'Draft',
      isDraft: liveChallan?.isDraft ?? true,
      receiverName,
      receiverMobile,
      receiverSignature,
      deliveryPlace,
      termsTemplateId: termsTemplateId || undefined,
      termsAndConditions: termsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      extraNote,
      selectedSignatureId: selectedSignatureId || undefined,
      selectedStampId: selectedStampId || undefined,
      templateId: templateId || undefined,
      createdBy: liveChallan?.createdBy || 'Accountant',
      createdAt: liveChallan?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [
    liveChallan,
    mode,
    challanDate,
    deliveryDate,
    sourceInvoice,
    referenceInvoiceNo,
    referenceInvoiceDate,
    customerOrderNumber,
    vehicleNumber,
    transporterName,
    transporterId,
    dispatchFrom,
    deliveryTo,
    billingAddress,
    reasonForTransportation,
    customerName,
    companyName,
    phone,
    email,
    gstin,
    placeOfSupply,
    rows,
    totalQuantity,
    deliveryBalance,
    receiverName,
    receiverMobile,
    receiverSignature,
    deliveryPlace,
    termsTemplateId,
    termsText,
    extraNote,
    selectedSignatureId,
    selectedStampId,
    templateId,
  ]);

  if (!isOpen) return null;

  const addProductFromCatalog = (p: Product) => {
    const newRow: DeliveryChallanItem = {
      sNo: rows.length + 1,
      productId: p.id,
      description: p.name,
      size: p.dimensions || '',
      sku: p.sku,
      hsnCode: p.hsnCode || '84198120',
      quantity: 1,
      unit: p.unit || 'Nos',
      remarks: '',
    };
    setRows((prev) => {
      if (prev.length === 1 && !prev[0].description.trim()) return [newRow];
      return [...prev, newRow];
    });
    setProductSearch('');
  };

  const updateRow = (idx: number, patch: Partial<DeliveryChallanItem>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSave = async (finalize: boolean, switchToPreview = true, closeAfter = false): Promise<boolean> => {
    setError('');
    setSavedBanner('');
    if (!customerName.trim() && !companyName.trim()) {
      setError('Customer name or company name is required.');
      return false;
    }
    const validRows = rows.filter((r) => r.description.trim() && Number(r.quantity) > 0);
    if (validRows.length === 0) {
      setError('Add at least one item row with quantity greater than 0.');
      return false;
    }

    setSaving(true);
    try {
      const saved = await api.saveDeliveryChallan({
        id: liveChallan?.id,
        challanDate,
        deliveryDate,
        invoiceId: sourceInvoice?.id || liveChallan?.invoiceId,
        referenceInvoiceNo: referenceInvoiceNo.trim() || undefined,
        referenceInvoiceDate: referenceInvoiceDate.trim() || undefined,
        customerOrderNumber: customerOrderNumber.trim() || undefined,
        vehicleNumber: vehicleNumber.trim().toUpperCase() || undefined,
        transporterName: transporterName.trim() || undefined,
        transporterId: transporterId.trim() || undefined,
        dispatchFrom: dispatchFrom.trim(),
        deliveryTo: (deliveryTo || billingAddress).trim(),
        reasonForTransportation,
        customerName: customerName.trim() || companyName.trim(),
        companyName: companyName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        gstin: gstin.trim().toUpperCase() || undefined,
        billingAddress: billingAddress.trim(),
        shippingAddress: (deliveryTo || billingAddress).trim(),
        placeOfSupply,
        stateCode: resolveStateCode(placeOfSupply),
        items: validRows,
        receiverName: receiverName.trim() || undefined,
        receiverMobile: receiverMobile.trim() || undefined,
        receiverSignature: receiverSignature.trim() || undefined,
        deliveryPlace: deliveryPlace.trim() || undefined,
        termsTemplateId: termsTemplateId || undefined,
        termsAndConditions: termsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        extraNote,
        templateId: templateId || undefined,
        selectedSignatureId: selectedSignatureId || undefined,
        selectedStampId: selectedStampId || undefined,
        finalize,
      });
      setLiveChallan(saved);
      setSavedFingerprint(formFingerprint);
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastSavedAt(nowTime);
      setSavedBanner(`Saved Successfully — Delivery Challan ${saved.challanNumber} updated at ${nowTime}.`);
      onSaved(saved);
      if (closeAfter) {
        onClose();
      } else if (switchToPreview) {
        setMode('preview');
      }
      return true;
    } catch (err: any) {
      setError(err.message || 'Could not save Delivery Challan.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const unsaved = useUnsavedChanges(
    isDirty,
    () => handleSave(Boolean(liveChallan && !liveChallan.isDraft), false, false)
  );

  const handleRequestClose = () => {
    unsaved.requestLeave(onClose);
  };

  const handleStatusUpdate = async (newStatus: DeliveryChallan['status']) => {
    if (!liveChallan?.id) return;
    setSaving(true);
    setError('');
    try {
      const updated = await api.updateDeliveryChallanStatus(liveChallan.id, {
        status: newStatus,
        vehicleNumber: vehicleNumber.trim() || undefined,
        transporterName: transporterName.trim() || undefined,
        transporterId: transporterId.trim() || undefined,
        receiverName: receiverName.trim() || undefined,
        receiverMobile: receiverMobile.trim() || undefined,
        receiverSignature: receiverSignature.trim() || undefined,
        deliveryPlace: deliveryPlace.trim() || undefined,
      });
      setLiveChallan(updated);
      onSaved(updated);
    } catch (err: any) {
      setError(err.message || 'Failed to update Delivery Challan status.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto flex items-start justify-center p-3 sm:p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-2xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden my-3 print:border-none print:shadow-none print:my-0 print:max-w-none">
        {/* Header (hidden on print) */}
        <div className="bg-slate-950 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center">
              <Truck className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <span>
                  {liveChallan
                    ? `Delivery Challan ${liveChallan.challanNumber}`
                    : sourceInvoice
                    ? `Generate Delivery Challan for ${sourceInvoice.invoiceNumber}`
                    : 'Create Standalone Delivery Challan'}
                </span>
                {liveChallan?.documentSnapshot && (
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded inline-flex items-center gap-1 font-medium">
                    <Lock className="w-3 h-3" />
                    Snapshot Locked
                  </span>
                )}
                {isDirty ? (
                  <span className="text-[10px] bg-amber-500/20 text-amber-200 border border-amber-400/30 px-2 py-0.5 rounded font-semibold">
                    Unsaved Changes
                  </span>
                ) : lastSavedAt ? (
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 px-2 py-0.5 rounded font-semibold">
                    Saved at {lastSavedAt}
                  </span>
                ) : null}
              </h2>
              <p className="text-xs text-slate-400">
                Indian Commercial Delivery Challan &bull; NOT A TAX INVOICE &bull; Supports Partial &amp; Multi-Trip Dispatch
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-slate-800 p-1 rounded-lg flex items-center text-xs">
              <button
                type="button"
                onClick={() => setMode('form')}
                className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'form' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Challan Form
              </button>
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'preview' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Preview &amp; Print
              </button>
            </div>
            <button
              type="button"
              aria-label="Close delivery challan modal"
              onClick={handleRequestClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto print:p-0 print:max-h-none print:overflow-visible">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2 print:hidden">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {savedBanner && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center gap-2 print:hidden">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{savedBanner}</span>
            </div>
          )}

          {mode === 'preview' && settings ? (
            <div className="space-y-4">
              {/* Preview Action + Dispatch / Receiver Bar (hidden on print) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 uppercase">Challan Status:</span>
                    <span className="px-2.5 py-0.5 rounded bg-slate-900 text-white text-xs font-bold">
                      {liveChallan?.status || 'Draft Preview'}
                    </span>
                    {liveChallan?.isPartialDelivery && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold">
                        Partial Delivery
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {liveChallan?.id && liveChallan.status !== 'Dispatched' && liveChallan.status !== 'Delivered' && liveChallan.status !== 'Cancelled' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleStatusUpdate('Dispatched')}
                        className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        Mark Dispatched
                      </button>
                    )}
                    {liveChallan?.id && liveChallan.status !== 'Delivered' && liveChallan.status !== 'Cancelled' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleStatusUpdate('Delivered')}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Mark Delivered &amp; Save Receiver
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        downloadRenderedDocumentHtml(
                          'kk-document-print-root',
                          `Delivery_Challan_${previewChallanObj.challanNumber}`
                        )
                      }
                      className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print / Save PDF
                    </button>
                  </div>
                </div>

                {/* Quick Receiver Acknowledgement Recorder */}
                {liveChallan?.id && liveChallan.status !== 'Cancelled' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200 text-xs">
                    <input
                      type="text"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder="Receiver Full Name"
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={receiverMobile}
                      onChange={(e) => setReceiverMobile(e.target.value)}
                      placeholder="Receiver Mobile"
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={deliveryPlace}
                      onChange={(e) => setDeliveryPlace(e.target.value)}
                      placeholder="Delivery Place / Site"
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleStatusUpdate(liveChallan.status)}
                      className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 rounded-lg font-semibold cursor-pointer"
                    >
                      Save Receiver Details
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-slate-100/70 p-4 rounded-xl print:p-0 print:bg-white">
                <DocumentSheetRenderer
                  kind="challan"
                  challan={previewChallanObj}
                  settings={settings}
                  studioConfig={studioConfig}
                />
              </div>
            </div>
          ) : (
            <>
              {/* Linked Invoice Partial Delivery Balance Banner */}
              {sourceInvoice && deliveryBalance && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-blue-950">
                      Linked Tax Invoice: <span className="font-mono">{sourceInvoice.invoiceNumber}</span> ({deliveryBalance.deliveryProgressStatus})
                    </div>
                    <div className="font-mono text-blue-900">
                      Invoiced: <strong>{deliveryBalance.totalInvoicedQty}</strong> | Already Dispatched:{' '}
                      <strong>{deliveryBalance.totalDeliveredQty}</strong> | Remaining:{' '}
                      <strong>{deliveryBalance.totalRemainingQty}</strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-blue-800">
                    Adjust quantities below to issue a partial delivery challan — remaining quantities are tracked automatically for subsequent challans.
                  </p>
                </div>
              )}

              {/* Challan & Transport Metadata */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="font-bold text-slate-800 uppercase tracking-wider">Consignee / Customer Details</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Customer / Contact Name *</label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Company / Firm Name</label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Mobile / Phone</label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">GSTIN (Optional)</label>
                      <input
                        type="text"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value.toUpperCase())}
                        maxLength={15}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block font-semibold text-slate-600 mb-1">Delivery To (Destination Address) *</label>
                      <textarea
                        rows={2}
                        value={deliveryTo}
                        onChange={(e) => setDeliveryTo(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Place of Supply</label>
                      <select
                        value={placeOfSupply}
                        onChange={(e) => setPlaceOfSupply(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.name} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Customer Order / PO #</label>
                      <input
                        type="text"
                        value={customerOrderNumber}
                        onChange={(e) => setCustomerOrderNumber(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="font-bold text-slate-800 uppercase tracking-wider">Challan &amp; Transport Details</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Challan Date</label>
                      <input
                        type="date"
                        value={challanDate}
                        onChange={(e) => setChallanDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Delivery Date</label>
                      <input
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Reference Invoice No.</label>
                      <input
                        type="text"
                        value={referenceInvoiceNo}
                        onChange={(e) => setReferenceInvoiceNo(e.target.value)}
                        placeholder="Optional / Standalone"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Invoice Date</label>
                      <input
                        type="date"
                        value={referenceInvoiceDate}
                        onChange={(e) => setReferenceInvoiceDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Vehicle Number</label>
                      <input
                        type="text"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                        placeholder="BR01GA4521"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Reason for Transportation</label>
                      <select
                        value={reasonForTransportation}
                        onChange={(e) => setReasonForTransportation(e.target.value as ChallanTransportationReason)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      >
                        {TRANSPORTATION_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Transporter Name</label>
                      <input
                        type="text"
                        value={transporterName}
                        onChange={(e) => setTransporterName(e.target.value)}
                        placeholder="e.g. VRL Logistics / Self"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Transporter ID / GSTIN</label>
                      <input
                        type="text"
                        value={transporterId}
                        onChange={(e) => setTransporterId(e.target.value.toUpperCase())}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block font-semibold text-slate-600 mb-1">Dispatch From</label>
                      <input
                        type="text"
                        value={dispatchFrom}
                        onChange={(e) => setDispatchFrom(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Template & Signature Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Challan Template</label>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  >
                    {challanTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Authorised Signature</label>
                  <select
                    value={selectedSignatureId}
                    onChange={(e) => setSelectedSignatureId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">None (Manual signature)</option>
                    {approvedSignatures.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Company Seal</label>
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

              {/* Quick Catalog Picker */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Package className="w-4 h-4 text-slate-700" />
                    <span>Quick Add Equipment to Consignment</span>
                  </div>
                  <div className="relative w-full sm:w-80">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product name or SKU..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-28 overflow-y-auto">
                  {matchedProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductFromCatalog(p)}
                      className="text-left p-2 rounded-lg border border-slate-200 hover:border-slate-800 hover:bg-slate-50 text-xs cursor-pointer"
                    >
                      <div className="font-semibold text-slate-900 line-clamp-1">{p.name}</div>
                      <div className="text-[10px] font-mono text-slate-500">{p.sku}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Challan Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Goods Consignment Schedule (Total Quantity: {totalQuantity})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) => [
                        ...prev,
                        { sNo: prev.length + 1, description: '', size: '', sku: '', hsnCode: '84198120', quantity: 1, unit: 'Nos', remarks: '' },
                      ])
                    }
                    className="px-3 py-1 bg-white text-slate-900 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Item
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-2 w-8">#</th>
                        <th className="px-2.5 py-2 min-w-[210px]">Product Description</th>
                        <th className="px-2.5 py-2 w-32">Size / Dimensions</th>
                        <th className="px-2.5 py-2 w-24">HSN Code</th>
                        <th className="px-2.5 py-2 w-20">Dispatch Qty</th>
                        <th className="px-2.5 py-2 w-16">Unit</th>
                        <th className="px-2.5 py-2 w-40">Remarks</th>
                        <th className="px-2 py-2 w-9"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-2.5 py-2 font-mono text-slate-500">{idx + 1}</td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={row.description}
                              onChange={(e) => updateRow(idx, { description: e.target.value })}
                              placeholder="Item description"
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-medium"
                            />
                            {row.invoicedQuantity !== undefined && (
                              <div className="text-[10px] text-blue-700 mt-0.5">
                                Invoiced: {row.invoicedQuantity} &bull; Previously Delivered:{' '}
                                {row.previouslyDeliveredQuantity || 0} &bull; Max Remaining:{' '}
                                {Math.max(0, row.invoicedQuantity - (row.previouslyDeliveredQuantity || 0))}
                              </div>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={row.size || ''}
                              onChange={(e) => updateRow(idx, { size: e.target.value })}
                              placeholder="Dimensions"
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md"
                            />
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
                              min={0}
                              value={row.quantity}
                              onChange={(e) => updateRow(idx, { quantity: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono font-bold"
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
                              type="text"
                              value={row.remarks || ''}
                              onChange={(e) => updateRow(idx, { remarks: e.target.value })}
                              placeholder="Crate / serial / notes"
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <button
                              type="button"
                              disabled={rows.length <= 1}
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Terms & Extra Note */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800">Challan Terms &amp; Declarations</label>
                    <select
                      value={termsTemplateId}
                      onChange={(e) => {
                        setTermsTemplateId(e.target.value);
                        const tpl = challanTermsList.find((t) => t.id === e.target.value);
                        if (tpl) setTermsText(getActiveTermsLines(tpl).join('\n'));
                      }}
                      className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                    >
                      <option value="">Custom</option>
                      {challanTermsList.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    value={termsText}
                    onChange={(e) => setTermsText(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
                  <label className="font-bold text-slate-900 block">
                    Special Instructions / Extra Note (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={extraNote}
                    onChange={(e) => setExtraNote(e.target.value)}
                    placeholder="Gate pass instructions, site supervisor contact, handling precautions..."
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer (hidden on print) */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={handleRequestClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {isDirty ? 'Cancel' : 'Close'}
          </button>
          {mode === 'form' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(Boolean(liveChallan && !liveChallan.isDraft), false, false)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {saving ? 'Saving...' : liveChallan ? 'Save Changes' : 'Save Draft'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true, true, false)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {saving ? 'Issuing Challan...' : 'Issue Delivery Challan & Preview'}
              </button>
            </div>
          )}
        </div>
      </div>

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
