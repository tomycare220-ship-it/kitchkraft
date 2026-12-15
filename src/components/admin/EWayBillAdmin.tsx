import React, { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Truck,
  ShieldCheck,
  AlertTriangle,
  FileCheck2,
  RefreshCw,
  Settings,
  XCircle,
  CheckCircle2,
  ClipboardCopy,
  Eye,
} from 'lucide-react';
import {
  EWayBillConfigStatus,
  EWayBillPayload,
  EWayBillRecord,
  Invoice,
  WebsiteSettings,
} from '../../types';
import { api } from '../../utils/api';
import { resolveStateCode } from '../../utils/erpRbac';

interface EWayBillAdminProps {
  invoices: Invoice[];
  settings: WebsiteSettings | null;
  canConfigureRules: boolean;
  preselectedInvoiceId?: string | null;
  onClearPreselected?: () => void;
}

export const EWayBillAdmin: React.FC<EWayBillAdminProps> = ({
  invoices,
  settings,
  canConfigureRules,
  preselectedInvoiceId,
  onClearPreselected,
}) => {
  const [config, setConfig] = useState<EWayBillConfigStatus | null>(null);
  const [records, setRecords] = useState<EWayBillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'info' | 'warning' | 'error' | 'success'; text: string } | null>(
    null
  );

  const finalizedInvoices = useMemo(
    () => invoices.filter((inv) => !inv.isDraft && inv.status !== 'Draft' && inv.status !== 'Cancelled'),
    [invoices]
  );

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(preselectedInvoiceId || '');
  const [formPayload, setFormPayload] = useState<EWayBillPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Configurable Rules state (Super Admin editable)
  const [showRulesPanel, setShowRulesPanel] = useState(false);
  const [thresholdInr, setThresholdInr] = useState<number>(50000);
  const [requireVehicleForRoad, setRequireVehicleForRoad] = useState(true);
  const [enforceSixDigitPin, setEnforceSixDigitPin] = useState(true);

  // View / Part-B / Cancel modals
  const [viewingRecord, setViewingRecord] = useState<EWayBillRecord | null>(null);
  const [cancellingRecord, setCancellingRecord] = useState<EWayBillRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [partBRecord, setPartBRecord] = useState<EWayBillRecord | null>(null);
  const [partBVehicle, setPartBVehicle] = useState('');
  const [partBMode, setPartBMode] = useState<EWayBillPayload['transportMode']>('Road');
  const [partBReason, setPartBReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [cfg, list] = await Promise.all([api.getEWayBillConfigStatus(), api.getEWayBills()]);
      setConfig(cfg);
      setRecords(list);
      setThresholdInr(cfg.rules.gstConsignmentThresholdInr);
      setRequireVehicleForRoad(cfg.rules.requireVehicleForRoad);
      setEnforceSixDigitPin(cfg.rules.enforceSixDigitPin);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load E-Way Bill module.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const populateFromInvoice = (inv: Invoice) => {
    const pinMatchFrom = (settings?.factoryAddress || settings?.address || '').match(/\b\d{6}\b/);
    const pinMatchTo = (inv.shippingAddress || inv.billingAddress || '').match(/\b\d{6}\b/);
    const fromState = settings?.state || 'Bihar';
    const toState = inv.placeOfSupply || inv.stateName || fromState;

    setFormPayload({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate,
      documentType: 'Tax Invoice',
      supplyType: 'Outward',
      subSupplyType: 'Supply',
      supplierGstin: settings?.gstin || '',
      supplierLegalName: settings?.companyName || 'KitchKraft Industries Pvt. Ltd.',
      recipientGstin: inv.gstin || 'URP',
      recipientName: inv.companyName || inv.customerName,
      fromAddress: settings?.factoryAddress || settings?.address || 'Hajipur Industrial Area, Bihar',
      fromState,
      fromStateCode: resolveStateCode(fromState),
      fromPinCode: pinMatchFrom ? pinMatchFrom[0] : '844101',
      toAddress: inv.shippingAddress || inv.billingAddress || '',
      toState,
      toStateCode: inv.stateCode || resolveStateCode(toState),
      toPinCode: pinMatchTo ? pinMatchTo[0] : '',
      approxDistanceKm: 120,
      transportMode: 'Road',
      transporterId: '',
      transporterName: '',
      transporterDocNumber: '',
      transporterDocDate: inv.invoiceDate,
      vehicleNumber: inv.vehicleNumber || '',
      vehicleType: 'Regular',
      taxableValue: inv.taxableTotal,
      cgstAmount: inv.cgstTotal,
      sgstAmount: inv.sgstTotal,
      igstAmount: inv.igstTotal,
      totalInvoiceValue: inv.grandTotal,
      items: inv.items.map((it) => ({
        productName: it.description,
        hsnCode: it.hsnCode || '84198120',
        quantity: it.quantity,
        unit: it.unit || 'NOS',
        taxableAmount: it.taxableValue,
        gstRate: it.gstRate,
      })),
    });
  };

  useEffect(() => {
    if (preselectedInvoiceId) {
      setSelectedInvoiceId(preselectedInvoiceId);
      const found = finalizedInvoices.find((i) => i.id === preselectedInvoiceId);
      if (found) populateFromInvoice(found);
      onClearPreselected?.();
    }
  }, [preselectedInvoiceId, finalizedInvoices]);

  const handleSelectInvoice = (id: string) => {
    setSelectedInvoiceId(id);
    setFeedback(null);
    const inv = finalizedInvoices.find((i) => i.id === id);
    if (inv) populateFromInvoice(inv);
    else setFormPayload(null);
  };

  const handleSubmitEWayBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPayload) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.generateEWayBill(formPayload, true);
      if (!res.configured) {
        setFeedback({
          type: 'warning',
          text: `${res.message} Your verified consignment review data has been saved as Pending so you can copy it directly into https://ewaybillgst.gov.in/.`,
        });
      } else if (res.generated) {
        setFeedback({
          type: 'success',
          text: `E-Way Bill ${res.record?.ewayBillNumber} generated and verified by official API.`,
        });
      } else {
        setFeedback({ type: 'error', text: res.message });
      }
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Validation failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRules = async () => {
    try {
      const updated = await api.updateEWayBillRules({
        gstConsignmentThresholdInr: Number(thresholdInr) || 0,
        requireVehicleForRoad,
        enforceSixDigitPin,
      });
      setConfig((prev) => (prev ? { ...prev, rules: updated } : prev));
      setFeedback({ type: 'success', text: 'E-Way Bill validation rules updated and logged.' });
      setShowRulesPanel(false);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleCancelRecord = async () => {
    if (!cancellingRecord) return;
    try {
      await api.cancelEWayBill(cancellingRecord.id, cancelReason);
      setCancellingRecord(null);
      setCancelReason('');
      setFeedback({ type: 'success', text: 'E-Way Bill record cancelled.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleUpdatePartB = async () => {
    if (!partBRecord) return;
    try {
      await api.updateEWayBillPartB(partBRecord.id, {
        vehicleNumber: partBVehicle,
        transportMode: partBMode,
        reason: partBReason,
      });
      setPartBRecord(null);
      setPartBVehicle('');
      setPartBReason('');
      setFeedback({ type: 'success', text: 'Part-B transport details updated.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const copyPayloadJsonForPortal = () => {
    if (!formPayload) return;
    navigator.clipboard?.writeText(JSON.stringify(formPayload, null, 2));
    setFeedback({
      type: 'info',
      text: 'Consignment data copied to clipboard. Use the Official E-Way Bill Portal button to sign in directly on ewaybillgst.gov.in.',
    });
  };

  const filteredRecords = useMemo(() => {
    if (statusFilter === 'ALL') return records;
    return records.filter((r) => r.status === statusFilter);
  }, [records, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Official Government Portal Links & API Status Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
              <Truck className="w-5 h-5 text-blue-700" />
              E-Way Bill &amp; GST Dispatch Compliance
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Prepare verified consignment data from finalized GST invoices, access official NIC GST portals directly, and manage E-Way Bill records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="https://ewaybillgst.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-2 shadow-sm transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>E-Way Bill Portal – Login</span>
            </a>
            <a
              href="https://einvoice1.gst.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-2 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Official E-Invoice Portal</span>
            </a>
            {canConfigureRules && (
              <button
                type="button"
                onClick={() => setShowRulesPanel((s) => !s)}
                className="px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
              >
                <Settings className="w-4 h-4" />
                <span>Validation Rules</span>
              </button>
            )}
          </div>
        </div>

        {/* Honest Server-Side API Integration Status Banner */}
        {config && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              config.configured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {config.configured ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold">{config.message}</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  {config.configured
                    ? `Active Environment: ${config.environment.toUpperCase()} (NIC/GSP credentials secured strictly on server).`
                    : 'Government credentials are never entered inside this ERP. Configure approved GSP/NIC API credentials on the server environment, or click "E-Way Bill Portal – Login" above to sign in directly on ewaybillgst.gov.in.'}
                </div>
              </div>
            </div>
            <div className="text-[11px] font-mono shrink-0 bg-white/80 px-2.5 py-1 rounded-lg border border-black/10">
              Threshold Rule: ₹{config.rules.gstConsignmentThresholdInr.toLocaleString('en-IN')}
            </div>
          </div>
        )}

        {/* Configurable Validation Rules Panel */}
        {showRulesPanel && canConfigureRules && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
            <div className="font-bold text-slate-900">Configurable E-Way Bill Validation Rules (No Hardcoded Legal Thresholds)</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Consignment Value Advisory Threshold (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={thresholdInr}
                  onChange={(e) => setThresholdInr(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <label className="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireVehicleForRoad}
                  onChange={(e) => setRequireVehicleForRoad(e.target.checked)}
                />
                <span className="font-medium text-slate-700">Require Vehicle No. or Transporter Doc for Road</span>
              </label>
              <label className="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforceSixDigitPin}
                  onChange={(e) => setEnforceSixDigitPin(e.target.checked)}
                />
                <span className="font-medium text-slate-700">Enforce 6-Digit From &amp; To PIN Codes</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRulesPanel(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRules}
                className="px-4 py-1.5 bg-slate-900 text-white font-bold rounded-lg"
              >
                Save Rules
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-700'
                : feedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Invoice-to-E-Way-Bill Preparation & Review Form */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Prepare E-Way Bill From Finalized Invoice</h3>
            <p className="text-xs text-slate-500">
              Select any finalized GST invoice to pre-fill supplier, recipient, HSN, taxable value, tax rates, and dispatch transport details.
            </p>
          </div>
          <select
            value={selectedInvoiceId}
            onChange={(e) => handleSelectInvoice(e.target.value)}
            className="px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl font-medium min-w-[280px]"
          >
            <option value="">-- Select Finalized GST Invoice --</option>
            {finalizedInvoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber} — {inv.companyName || inv.customerName} (₹{inv.grandTotal.toLocaleString('en-IN')})
              </option>
            ))}
          </select>
        </div>

        {formPayload ? (
          <form onSubmit={handleSubmitEWayBill} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">1. Supplier (From)</div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Supplier GSTIN *</label>
                  <input
                    type="text"
                    required
                    value={formPayload.supplierGstin}
                    onChange={(e) => setFormPayload({ ...formPayload, supplierGstin: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Dispatch Address *</label>
                  <input
                    type="text"
                    required
                    value={formPayload.fromAddress}
                    onChange={(e) => setFormPayload({ ...formPayload, fromAddress: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-500 mb-0.5">From State</label>
                    <input
                      type="text"
                      value={formPayload.fromState}
                      onChange={(e) => setFormPayload({ ...formPayload, fromState: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-0.5">From PIN (6 digits) *</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={formPayload.fromPinCode}
                      onChange={(e) => setFormPayload({ ...formPayload, fromPinCode: e.target.value.replace(/\D/g, '') })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">2. Recipient (To)</div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Recipient GSTIN (or URP) *</label>
                  <input
                    type="text"
                    required
                    value={formPayload.recipientGstin}
                    onChange={(e) => setFormPayload({ ...formPayload, recipientGstin: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Consignee Address *</label>
                  <input
                    type="text"
                    required
                    value={formPayload.toAddress}
                    onChange={(e) => setFormPayload({ ...formPayload, toAddress: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-500 mb-0.5">To State</label>
                    <input
                      type="text"
                      value={formPayload.toState}
                      onChange={(e) => setFormPayload({ ...formPayload, toState: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-0.5">To PIN (6 digits) *</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={formPayload.toPinCode}
                      onChange={(e) => setFormPayload({ ...formPayload, toPinCode: e.target.value.replace(/\D/g, '') })}
                      placeholder="e.g. 800001"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">3. Part-B Transport Details</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-500 mb-0.5">Mode *</label>
                    <select
                      value={formPayload.transportMode}
                      onChange={(e) =>
                        setFormPayload({
                          ...formPayload,
                          transportMode: e.target.value as EWayBillPayload['transportMode'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Road">Road</option>
                      <option value="Rail">Rail</option>
                      <option value="Air">Air</option>
                      <option value="Ship">Ship</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-0.5">Approx Distance (KM) *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={formPayload.approxDistanceKm}
                      onChange={(e) => setFormPayload({ ...formPayload, approxDistanceKm: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-500 mb-0.5">Vehicle Number</label>
                    <input
                      type="text"
                      value={formPayload.vehicleNumber || ''}
                      onChange={(e) => setFormPayload({ ...formPayload, vehicleNumber: e.target.value.toUpperCase() })}
                      placeholder="BR01GA1234"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-0.5">Transporter ID / LR No.</label>
                    <input
                      type="text"
                      value={formPayload.transporterDocNumber || ''}
                      onChange={(e) => setFormPayload({ ...formPayload, transporterDocNumber: e.target.value })}
                      placeholder="LR / GR / RR No."
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-500 mb-0.5">Transporter Name (Optional)</label>
                  <input
                    type="text"
                    value={formPayload.transporterName || ''}
                    onChange={(e) => setFormPayload({ ...formPayload, transporterName: e.target.value })}
                    placeholder="e.g. VRL Logistics / TCI Freight"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Goods & Tax Summary */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="font-bold text-slate-900">
                  Invoice {formPayload.invoiceNumber} &bull; {(formPayload.items || []).length} Line Item(s) &bull; HSN{' '}
                  {formPayload.items?.[0]?.hsnCode || formPayload.hsnCode || '8419'}
                </div>
                <div className="text-[11px] text-slate-600 font-mono">
                  Taxable: ₹{(formPayload.taxableValue || 0).toLocaleString('en-IN')} | CGST: ₹
                  {(formPayload.cgstAmount || 0).toLocaleString('en-IN')} | SGST: ₹
                  {(formPayload.sgstAmount || 0).toLocaleString('en-IN')} | IGST: ₹
                  {(formPayload.igstAmount || 0).toLocaleString('en-IN')} | Grand Total: ₹
                  {(formPayload.totalInvoiceValue || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={copyPayloadJsonForPortal}
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold rounded-xl inline-flex items-center gap-1.5"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  Copy Verified Data for Portal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm"
                >
                  <FileCheck2 className="w-4 h-4" />
                  {submitting
                    ? 'Validating & Submitting...'
                    : config?.configured
                    ? 'Generate E-Way Bill via API'
                    : 'Validate & Queue for Official Portal'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="py-8 text-center text-xs text-slate-500">
            Select a finalized GST invoice above (or click &ldquo;Generate E-Way Bill&rdquo; from any invoice) to review and validate consignment details.
          </div>
        )}
      </div>

      {/* E-Way Bill Records Register */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">E-Way Bill Records Register</h3>
            <p className="text-xs text-slate-500">
              Generated E-Way Bills cannot be ordinarily edited per GST rules; only Part-B vehicle updates or controlled cancellation are permitted.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(['ALL', 'Generated', 'Pending', 'Failed', 'Cancelled', 'Expired'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            ))}
            <button
              type="button"
              onClick={loadData}
              className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Invoice No.</th>
                <th className="px-4 py-3">Customer / Consignee</th>
                <th className="px-4 py-3">E-Way Bill No.</th>
                <th className="px-4 py-3">Route &amp; Vehicle</th>
                <th className="px-4 py-3 text-right">Consignment Value</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No E-Way Bill records match this filter yet.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{rec.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{rec.customerName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{rec.payload.recipientGstin}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-800">
                      {rec.ewayBillNumber || <span className="text-slate-400">Awaiting Portal/API</span>}
                      {rec.validityDate && (
                        <div className="text-[10px] text-slate-500">Valid upto: {rec.validityDate}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      <div>
                        {rec.payload.fromPinCode} → {rec.payload.toPinCode} ({rec.payload.approxDistanceKm} km)
                      </div>
                      <div className="font-mono text-slate-500">
                        {rec.payload.transportMode} {rec.payload.vehicleNumber ? `• ${rec.payload.vehicleNumber}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                      ₹{rec.payload.totalInvoiceValue.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          rec.status === 'Generated'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rec.status === 'Pending'
                            ? 'bg-amber-100 text-amber-900'
                            : rec.status === 'Cancelled'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {rec.status}
                      </span>
                      <div className="text-[10px] text-slate-500 max-w-[200px] truncate mt-0.5" title={rec.apiResponseMessage}>
                        {rec.apiResponseMessage}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingRecord(rec)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        {rec.status === 'Generated' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPartBRecord(rec);
                              setPartBVehicle(rec.payload.vehicleNumber || '');
                              setPartBMode(rec.payload.transportMode);
                            }}
                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg font-semibold"
                          >
                            Part-B
                          </button>
                        )}
                        {rec.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => setCancellingRecord(rec)}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg font-semibold"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Detail Modal */}
      {viewingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950">E-Way Bill Record — {viewingRecord.invoiceNumber}</h3>
                <p className="text-slate-500">Status: {viewingRecord.status} &bull; Prepared by {viewingRecord.generatedBy}</p>
              </div>
              <button type="button" onClick={() => setViewingRecord(null)} className="text-slate-400 hover:text-slate-800">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <div className="text-slate-500">Supplier GSTIN</div>
                <div className="font-mono font-bold">{viewingRecord.payload.supplierGstin}</div>
              </div>
              <div>
                <div className="text-slate-500">Recipient GSTIN</div>
                <div className="font-mono font-bold">{viewingRecord.payload.recipientGstin}</div>
              </div>
              <div>
                <div className="text-slate-500">From → To PIN</div>
                <div className="font-mono">
                  {viewingRecord.payload.fromPinCode} ({viewingRecord.payload.fromState}) → {viewingRecord.payload.toPinCode} ({viewingRecord.payload.toState})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Transport &amp; Vehicle</div>
                <div className="font-mono">
                  {viewingRecord.payload.transportMode} &bull; {viewingRecord.payload.vehicleNumber || 'N/A'} ({viewingRecord.payload.approxDistanceKm} km)
                </div>
              </div>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950">
              <strong>API / Portal Note:</strong> {viewingRecord.apiResponseMessage}
            </div>
            <div className="flex justify-end gap-2">
              <a
                href="https://ewaybillgst.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-blue-700 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Official Portal
              </a>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="px-4 py-2 bg-slate-900 text-white font-bold rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel E-Way Bill Modal */}
      {cancellingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs">
            <h3 className="text-sm font-bold text-slate-950">Cancel E-Way Bill Record ({cancellingRecord.invoiceNumber})</h3>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Cancellation Reason *</label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Order cancelled / Data entry correction"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancellingRecord(null)} className="px-3.5 py-2 border border-slate-300 rounded-xl font-semibold">
                Back
              </button>
              <button
                type="button"
                onClick={handleCancelRecord}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Part-B Vehicle Update Modal */}
      {partBRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl text-xs">
            <h3 className="text-sm font-bold text-slate-950">Update Part-B Transport ({partBRecord.ewayBillNumber})</h3>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Transport Mode</label>
              <select
                value={partBMode}
                onChange={(e) => setPartBMode(e.target.value as EWayBillPayload['transportMode'])}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
              >
                <option value="Road">Road</option>
                <option value="Rail">Rail</option>
                <option value="Air">Air</option>
                <option value="Ship">Ship</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Vehicle Number *</label>
              <input
                type="text"
                value={partBVehicle}
                onChange={(e) => setPartBVehicle(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reason for Transhipment / Breakdown *</label>
              <input
                type="text"
                value={partBReason}
                onChange={(e) => setPartBReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPartBRecord(null)} className="px-3.5 py-2 border border-slate-300 rounded-xl font-semibold">
                Cancel
              </button>
              <button type="button" onClick={handleUpdatePartB} className="px-4 py-2 bg-blue-700 text-white font-bold rounded-xl">
                Update Part-B
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
