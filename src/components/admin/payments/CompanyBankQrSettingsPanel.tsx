import React, { useState, useRef } from 'react';
import {
  Landmark,
  QrCode,
  Plus,
  Edit3,
  Trash2,
  Star,
  CheckCircle2,
  Upload,
  Eye,
  ArrowUp,
  ArrowDown,
  Save,
  Sliders,
  FileText,
  AlertTriangle,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  CentralPaymentAdminBundle,
  CompanyBankAccount,
  CompanyBankAccountType,
  CompanyPaymentQr,
  DocumentPaymentDisplaySettings,
  PaymentMethodControl,
} from '../../../types';
import { api } from '../../../utils/api';
import { VALID_ACCOUNT_TYPES, formatInrAmount, validateQrUploadFile } from '../../../utils/centralPayment';

interface CompanyBankQrSettingsPanelProps {
  bundle: CentralPaymentAdminBundle;
  onRefresh: () => Promise<void>;
  onBanner: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export const CompanyBankQrSettingsPanel: React.FC<CompanyBankQrSettingsPanelProps> = ({
  bundle,
  onRefresh,
  onBanner,
}) => {
  // --- A. Bank Account Editor State ---
  const [bankFormOpen, setBankFormOpen] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [bankForm, setBankForm] = useState<{
    id?: string;
    accountHolderName: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
    accountType: CompanyBankAccountType;
    branchAddress: string;
    upiId: string;
    displayName: string;
    paymentInstructions: string;
    isActive: boolean;
    isDefault: boolean;
  }>({
    accountHolderName: 'KitchKraft Industries Pvt. Ltd.',
    bankName: '',
    branchName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifscCode: '',
    accountType: 'Current',
    branchAddress: '',
    upiId: '',
    displayName: '',
    paymentInstructions:
      'Mention your Order No. / Invoice No. / Quotation No. in payment remarks and share the bank or UPI reference (8-30 letters or numbers).',
    isActive: true,
    isDefault: false,
  });

  // --- B. Company Payment QR Upload State ---
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);
  const [qrFormOpen, setQrFormOpen] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [previewLightboxQr, setPreviewLightboxQr] = useState<CompanyPaymentQr | null>(null);
  const [qrForm, setQrForm] = useState<{
    id?: string;
    displayName: string;
    imageUrl: string;
    mimeType: string;
    fileName: string;
    fileSizeBytes: number;
    linkedBankAccountId: string;
    paymentInstructions: string;
    qrReadabilityChecked: boolean;
    qrReadabilityNote: string;
    isActive: boolean;
    isDefault: boolean;
  }>({
    displayName: 'KitchKraft Official Company Payment QR',
    imageUrl: '',
    mimeType: 'image/png',
    fileName: '',
    fileSizeBytes: 0,
    linkedBankAccountId: '',
    paymentInstructions:
      'Scan this official KitchKraft Industries UPI QR, enter the exact payable amount shown on screen, and submit the bank or UPI reference (8-30 letters or numbers).',
    qrReadabilityChecked: false,
    qrReadabilityNote: '',
    isActive: true,
    isDefault: true,
  });

  // --- C. Payment Methods State ---
  const [methodsDraft, setMethodsDraft] = useState<PaymentMethodControl[]>(
    () => [...(bundle.methods || [])].sort((a, b) => a.displayOrder - b.displayOrder)
  );
  const [savingMethods, setSavingMethods] = useState(false);

  // --- D. PDF Document Display Settings + Live Preview ---
  const [docDisplay, setDocDisplay] = useState<DocumentPaymentDisplaySettings>({
    ...bundle.documentDisplay,
  });
  const [savingDisplay, setSavingDisplay] = useState(false);
  const [previewDocMode, setPreviewDocMode] = useState<'invoice' | 'quotation'>('invoice');

  // --- Delete Confirmation Modal (No window.confirm) ---
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'bank' | 'qr';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  React.useEffect(() => {
    setMethodsDraft([...(bundle.methods || [])].sort((a, b) => a.displayOrder - b.displayOrder));
    setDocDisplay({ ...bundle.documentDisplay });
  }, [bundle]);

  const openAddBank = () => {
    setBankForm({
      accountHolderName: 'KitchKraft Industries Pvt. Ltd.',
      bankName: '',
      branchName: '',
      accountNumber: '',
      confirmAccountNumber: '',
      ifscCode: '',
      accountType: 'Current',
      branchAddress: '',
      upiId: '',
      displayName: '',
      paymentInstructions:
        'Mention your Order No. / Invoice No. / Quotation No. in payment remarks and share the bank or UPI reference (8-30 letters or numbers).',
      isActive: true,
      isDefault: bundle.bankAccounts.length === 0,
    });
    setBankFormOpen(true);
  };

  const openEditBank = (acc: CompanyBankAccount) => {
    setBankForm({
      id: acc.id,
      accountHolderName: acc.accountHolderName,
      bankName: acc.bankName,
      branchName: acc.branchName,
      accountNumber: acc.accountNumber,
      confirmAccountNumber: acc.accountNumber,
      ifscCode: acc.ifscCode,
      accountType: acc.accountType,
      branchAddress: acc.branchAddress,
      upiId: acc.upiId,
      displayName: acc.displayName,
      paymentInstructions: acc.paymentInstructions,
      isActive: acc.isActive,
      isDefault: acc.isDefault,
    });
    setBankFormOpen(true);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBank(true);
    try {
      await api.saveCompanyBankAccount(bankForm);
      await onRefresh();
      setBankFormOpen(false);
      onBanner('Company bank account saved and synced across website & documents.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Failed to save bank account.', 'error');
    } finally {
      setSavingBank(false);
    }
  };

  const handleBankState = async (id: string, updates: { isActive?: boolean; isDefault?: boolean }) => {
    try {
      await api.updateCompanyBankAccountState(id, updates);
      await onRefresh();
      onBanner('Company bank account status updated.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Failed to update bank account.', 'error');
    }
  };

  const openAddQr = () => {
    const defaultBank = bundle.bankAccounts.find((b) => b.isDefault && b.isActive) || bundle.bankAccounts[0];
    setQrForm({
      displayName: 'KitchKraft Official Company Payment QR',
      imageUrl: '',
      mimeType: 'image/png',
      fileName: '',
      fileSizeBytes: 0,
      linkedBankAccountId: defaultBank?.id || '',
      paymentInstructions:
        'Scan this official KitchKraft Industries UPI QR, enter the exact payable amount shown on screen, and submit the bank or UPI reference (8-30 letters or numbers).',
      qrReadabilityChecked: false,
      qrReadabilityNote: '',
      isActive: true,
      isDefault: bundle.paymentQrs.length === 0,
    });
    setQrFormOpen(true);
  };

  const openEditQr = (qr: CompanyPaymentQr) => {
    setQrForm({
      id: qr.id,
      displayName: qr.displayName,
      imageUrl: qr.imageUrl,
      mimeType: qr.mimeType,
      fileName: qr.fileName,
      fileSizeBytes: qr.fileSizeBytes,
      linkedBankAccountId: qr.linkedBankAccountId || '',
      paymentInstructions: qr.paymentInstructions,
      qrReadabilityChecked: Boolean(qr.qrReadabilityChecked),
      qrReadabilityNote: qr.qrReadabilityNote || '',
      isActive: qr.isActive,
      isDefault: qr.isDefault,
    });
    setQrFormOpen(true);
  };

  const handleQrFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateQrUploadFile({
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    if (!validation.valid) {
      onBanner(validation.error || 'Unsupported QR image file.', 'error');
      return;
    }

    setUploadingQr(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read uploaded file.'));
        reader.readAsDataURL(file);
      });

      // Best-effort browser QR readability check (BarcodeDetector where available)
      let qrReadabilityChecked = false;
      let qrReadabilityNote = 'Uploaded original image preserved untouched.';
      try {
        const BarcodeDetectorCtor = (window as any).BarcodeDetector;
        if (typeof BarcodeDetectorCtor === 'function') {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          const bitmap = await createImageBitmap(file);
          const detected = await detector.detect(bitmap);
          qrReadabilityChecked = true;
          if (detected && detected.length > 0) {
            qrReadabilityNote = 'QR code pattern detected and verified readable.';
          } else {
            qrReadabilityNote = 'QR pattern not auto-detected — please visually verify scannability before activating.';
          }
        }
      } catch {
        // Fallback silently when BarcodeDetector is unsupported in browser
      }

      const uploaded = await api.uploadCompanyPaymentQrImage(file.name, dataUrl);
      setQrForm((prev) => ({
        ...prev,
        imageUrl: uploaded.url,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.sizeBytes,
        qrReadabilityChecked,
        qrReadabilityNote,
      }));
      onBanner(`Uploaded "${uploaded.fileName}" preserving original QR pixels intact.`, 'info');
    } catch (err: any) {
      onBanner(err.message || 'QR upload failed.', 'error');
    } finally {
      setUploadingQr(false);
      if (qrFileInputRef.current) qrFileInputRef.current.value = '';
    }
  };

  const handleSaveQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrForm.imageUrl) {
      onBanner('Please upload your actual Company Bank / UPI QR image first.', 'error');
      return;
    }
    setSavingQr(true);
    try {
      await api.saveCompanyPaymentQr({
        ...qrForm,
        linkedBankAccountId: qrForm.linkedBankAccountId || undefined,
      });
      await onRefresh();
      setQrFormOpen(false);
      onBanner('Company Payment QR saved and synced across Checkout, Invoices & Quotations.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Failed to save Payment QR.', 'error');
    } finally {
      setSavingQr(false);
    }
  };

  const handleQrState = async (id: string, updates: { isActive?: boolean; isDefault?: boolean }) => {
    try {
      await api.updateCompanyPaymentQrState(id, updates);
      await onRefresh();
      onBanner('Company Payment QR state updated.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Failed to update Payment QR.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.kind === 'bank') {
        await api.deleteCompanyBankAccount(confirmDelete.id);
        onBanner('Company bank account deleted.', 'info');
      } else {
        await api.deleteCompanyPaymentQr(confirmDelete.id);
        onBanner('Company Payment QR removed.', 'info');
      }
      await onRefresh();
      setConfirmDelete(null);
    } catch (err: any) {
      onBanner(err.message || 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const moveMethod = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= methodsDraft.length) return;
    const next = [...methodsDraft];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setMethodsDraft(next.map((m, idx) => ({ ...m, displayOrder: idx + 1 })));
  };

  const handleSaveMethods = async () => {
    setSavingMethods(true);
    try {
      await api.updatePaymentMethodsConfig(
        methodsDraft.map((m, idx) => ({
          key: m.key,
          enabled: m.enabled,
          displayOrder: idx + 1,
        }))
      );
      await onRefresh();
      onBanner('Centralized payment methods & display order saved.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Failed to save payment methods.', 'error');
    } finally {
      setSavingMethods(false);
    }
  };

  const handleSaveDocDisplay = async () => {
    setSavingDisplay(true);
    try {
      await api.updateDocumentPaymentDisplay(docDisplay);
      await onRefresh();
      onBanner('Invoice & Quotation PDF payment display settings saved.', 'success');
    } catch (err: any) {
      onBanner(err.message || 'Failed to save PDF display settings.', 'error');
    } finally {
      setSavingDisplay(false);
    }
  };

  const activeDefaultBank =
    bundle.bankAccounts.find((b) => b.isActive && b.isDefault) ||
    bundle.bankAccounts.find((b) => b.isActive) ||
    null;
  const activeDefaultQr =
    bundle.paymentQrs.find((q) => q.isActive && q.isDefault) ||
    bundle.paymentQrs.find((q) => q.isActive) ||
    null;

  return (
    <div className="space-y-6">
      {/* SECTION A: COMPANY BANK DETAILS */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Landmark className="w-5 h-5 text-[#0B2D5C]" />
            <div>
              <h3 className="text-sm font-bold text-[#0B2D5C]">A. Company Bank Details</h3>
              <p className="text-xs text-slate-500">
                Central corporate bank accounts displayed on Checkout, GST Invoices, and Quotations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openAddBank}
            className="px-3.5 py-2 bg-[#0B2D5C] hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bank Account</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          {bundle.bankAccounts.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600">
              No company bank accounts configured yet. Click <strong>Add Bank Account</strong> to configure corporate NEFT/IMPS/UPI details.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {bundle.bankAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    acc.isDefault
                      ? 'border-[#07834B] bg-emerald-50/25'
                      : acc.isActive
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-200 bg-slate-50 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900">{acc.displayName}</h4>
                        {acc.isDefault && (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-[#07834B]">
                            Default Active
                          </span>
                        )}
                        {!acc.isActive && (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{acc.accountHolderName}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditBank(acc)}
                        title="Edit Bank Account"
                        className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({ kind: 'bank', id: acc.id, label: acc.displayName })
                        }
                        title="Delete Bank Account"
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs border-t border-slate-200/80 pt-3">
                    <div>
                      <span className="text-slate-500">Bank:</span>{' '}
                      <strong className="text-slate-900">{acc.bankName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Branch:</span>{' '}
                      <strong className="text-slate-900">{acc.branchName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Account No:</span>{' '}
                      <strong className="font-mono text-slate-900">{acc.accountNumber}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">IFSC:</span>{' '}
                      <strong className="font-mono text-slate-900">{acc.ifscCode}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Type:</span>{' '}
                      <strong className="text-slate-800">{acc.accountType}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">UPI ID:</span>{' '}
                      <strong className="font-mono text-[#07834B]">{acc.upiId || '—'}</strong>
                    </div>
                  </div>
                  {acc.branchAddress && (
                    <div className="text-[11px] text-slate-500">
                      Branch Address: {acc.branchAddress}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                    <div className="flex items-center gap-2">
                      {!acc.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleBankState(acc.id, { isDefault: true, isActive: true })}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 hover:border-[#07834B] text-slate-800 rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Star className="w-3 h-3 text-[#C89B3C]" />
                          <span>Set Default</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleBankState(acc.id, { isActive: !acc.isActive })}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md cursor-pointer"
                      >
                        {acc.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      Updated by {acc.updatedBy}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add / Edit Bank Account Form */}
          {bankFormOpen && (
            <form
              onSubmit={handleSaveBank}
              className="rounded-xl border border-[#0B2D5C]/30 bg-slate-50 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#0B2D5C]">
                  {bankForm.id ? 'Edit Company Bank Account' : 'Add New Company Bank Account'}
                </h4>
                <button
                  type="button"
                  onClick={() => setBankFormOpen(false)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Account Holder / Company Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={bankForm.accountHolderName}
                    onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bank Name *</label>
                  <input
                    required
                    type="text"
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    placeholder="e.g. ICICI Bank"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Branch Name *</label>
                  <input
                    required
                    type="text"
                    value={bankForm.branchName}
                    onChange={(e) => setBankForm({ ...bankForm, branchName: e.target.value })}
                    placeholder="e.g. Hajipur Industrial Area"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Number *</label>
                  <input
                    required
                    type="text"
                    value={bankForm.accountNumber}
                    onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Confirm Account Number *
                  </label>
                  <input
                    required
                    type="text"
                    value={bankForm.confirmAccountNumber}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, confirmAccountNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">IFSC Code *</label>
                  <input
                    required
                    type="text"
                    maxLength={11}
                    value={bankForm.ifscCode}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })
                    }
                    placeholder="ICIC0001234"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Type</label>
                  <select
                    value={bankForm.accountType}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        accountType: e.target.value as CompanyBankAccountType,
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {VALID_ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UPI ID / UPI VPA</label>
                  <input
                    type="text"
                    value={bankForm.upiId}
                    onChange={(e) => setBankForm({ ...bankForm, upiId: e.target.value })}
                    placeholder="kitchkraft@icici"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Account Display Name
                  </label>
                  <input
                    type="text"
                    value={bankForm.displayName}
                    onChange={(e) => setBankForm({ ...bankForm, displayName: e.target.value })}
                    placeholder="Primary Corporate Account"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bank Branch Address
                  </label>
                  <input
                    type="text"
                    value={bankForm.branchAddress}
                    onChange={(e) => setBankForm({ ...bankForm, branchAddress: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payment Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={bankForm.paymentInstructions}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, paymentInstructions: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bankForm.isActive}
                      onChange={(e) => setBankForm({ ...bankForm, isActive: e.target.checked })}
                    />
                    <span className="font-medium text-slate-700">Active</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bankForm.isDefault}
                      onChange={(e) => setBankForm({ ...bankForm, isDefault: e.target.checked })}
                    />
                    <span className="font-medium text-slate-700">Set as Default Account</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBankFormOpen(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingBank}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingBank ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* SECTION B: COMPANY PAYMENT QR IMAGE UPLOAD */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#07834B]" />
            <div>
              <h3 className="text-sm font-bold text-[#0B2D5C]">
                B. Company Payment QR Image Upload
              </h3>
              <p className="text-xs text-slate-500">
                Upload your actual official Company Bank / UPI QR (PNG, JPG, JPEG, WEBP). Original image pixels are preserved untouched.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openAddQr}
            className="px-3.5 py-2 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Company QR</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-[#0B2D5C]">
            <strong>Static UPI QR Compliance Notice:</strong> Uploaded static company bank QRs do not auto-lock the amount inside the customer&apos;s UPI app unless supported by the bank QR itself. Customers will always see the exact payable amount and a clear manual-amount entry notice alongside this QR.
          </div>

          {bundle.paymentQrs.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600">
              No Company Payment QR uploaded yet. Click <strong>Upload Company QR</strong> to upload your real bank UPI QR image. (Fake placeholder QRs are never generated.)
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bundle.paymentQrs.map((qr) => {
                const linkedBank = bundle.bankAccounts.find((b) => b.id === qr.linkedBankAccountId);
                return (
                  <div
                    key={qr.id}
                    className={`rounded-xl border p-4 flex gap-4 ${
                      qr.isDefault
                        ? 'border-[#07834B] bg-emerald-50/20'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewLightboxQr(qr)}
                      className="w-28 h-28 shrink-0 bg-white border border-slate-200 rounded-lg p-1.5 flex items-center justify-center hover:border-[#0B2D5C] cursor-pointer"
                      title="Click to enlarge QR preview"
                    >
                      <img
                        src={qr.imageUrl}
                        alt={qr.displayName}
                        className="max-w-full max-h-full object-contain"
                      />
                    </button>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 truncate">
                            {qr.displayName}
                          </h4>
                          <div className="text-[11px] text-slate-500">
                            {qr.isDefault ? (
                              <span className="font-bold text-[#07834B]">Default Active QR</span>
                            ) : qr.isActive ? (
                              <span className="text-slate-700 font-medium">Active</span>
                            ) : (
                              <span className="text-slate-400">Inactive</span>
                            )}
                            {' · '}
                            {qr.fileName}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewLightboxQr(qr)}
                            title="Preview QR"
                            className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditQr(qr)}
                            title="Replace / Edit QR"
                            className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({ kind: 'qr', id: qr.id, label: qr.displayName })
                            }
                            title="Remove QR"
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {linkedBank && (
                        <div className="text-[11px] text-slate-600">
                          Linked Bank: <strong>{linkedBank.displayName}</strong>
                        </div>
                      )}
                      {qr.qrReadabilityNote && (
                        <div className="text-[11px] text-emerald-700">{qr.qrReadabilityNote}</div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {!qr.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleQrState(qr.id, { isDefault: true, isActive: true })}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 hover:border-[#07834B] rounded-md cursor-pointer"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleQrState(qr.id, { isActive: !qr.isActive })}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md cursor-pointer"
                        >
                          {qr.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Upload / Replace QR Form */}
          {qrFormOpen && (
            <form
              onSubmit={handleSaveQr}
              className="rounded-xl border border-[#07834B]/40 bg-slate-50 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#0B2D5C]">
                  {qrForm.id ? 'Edit / Replace Company Payment QR' : 'Upload Company Payment QR'}
                </h4>
                <button
                  type="button"
                  onClick={() => setQrFormOpen(false)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-4 space-y-2">
                  <div className="aspect-square max-w-[200px] bg-white border-2 border-dashed border-slate-300 rounded-xl flex items-center justify-center p-2 overflow-hidden">
                    {qrForm.imageUrl ? (
                      <img
                        src={qrForm.imageUrl}
                        alt="Uploaded QR Preview"
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-xs text-slate-400 p-3">
                        <QrCode className="w-8 h-8 mx-auto mb-1 opacity-40" />
                        Upload real PNG / JPG / WEBP QR
                      </div>
                    )}
                  </div>
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                    onChange={handleQrFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingQr}
                    onClick={() => qrFileInputRef.current?.click()}
                    className="px-3 py-2 bg-[#0B2D5C] hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingQr
                        ? 'Uploading...'
                        : qrForm.imageUrl
                        ? 'Replace QR Image'
                        : 'Select QR Image'}
                    </span>
                  </button>
                  {qrForm.qrReadabilityNote && (
                    <p className="text-[11px] text-emerald-700">{qrForm.qrReadabilityNote}</p>
                  )}
                </div>

                <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      QR Display Name *
                    </label>
                    <input
                      required
                      type="text"
                      value={qrForm.displayName}
                      onChange={(e) => setQrForm({ ...qrForm, displayName: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Link to Company Bank Account (Optional)
                    </label>
                    <select
                      value={qrForm.linkedBankAccountId}
                      onChange={(e) =>
                        setQrForm({ ...qrForm, linkedBankAccountId: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">— No specific bank link —</option>
                      {bundle.bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.displayName} ({b.bankName} — {b.accountNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Payment Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={qrForm.paymentInstructions}
                      onChange={(e) =>
                        setQrForm({ ...qrForm, paymentInstructions: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={qrForm.isActive}
                      onChange={(e) => setQrForm({ ...qrForm, isActive: e.target.checked })}
                    />
                    <span className="font-medium text-slate-700">Active on Website &amp; PDFs</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={qrForm.isDefault}
                      onChange={(e) => setQrForm({ ...qrForm, isDefault: e.target.checked })}
                    />
                    <span className="font-medium text-slate-700">Set as Default QR</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setQrFormOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQr || !qrForm.imageUrl}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingQr ? 'Saving...' : 'Save Company QR'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* SECTION C: CENTRALIZED PAYMENT OPTIONS CONTROL */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#0B2D5C]" />
            <div>
              <h3 className="text-sm font-bold text-[#0B2D5C]">
                C. Centralized Payment Options &amp; Display Order
              </h3>
              <p className="text-xs text-slate-500">
                Enable, disable, and reorder payment methods. Disabled options are completely hidden from customer checkout.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={savingMethods}
            onClick={handleSaveMethods}
            className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingMethods ? 'Saving...' : 'Save Payment Options'}</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {methodsDraft.map((method, idx) => (
            <div
              key={method.key}
              className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="flex items-start gap-3 flex-1 min-w-[240px]">
                <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <span>{method.label}</span>
                    {method.requiresRazorpay && (
                      <span className="text-[10px] font-semibold text-[#0B2D5C]">
                        (Requires Active Razorpay)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{method.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveMethod(idx, -1)}
                    aria-label="Move method up"
                    className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === methodsDraft.length - 1}
                    onClick={() => moveMethod(idx, 1)}
                    aria-label="Move method down"
                    className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={method.enabled}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setMethodsDraft((prev) =>
                        prev.map((m) => (m.key === method.key ? { ...m, enabled: checked } : m))
                      );
                    }}
                    className="w-4 h-4 accent-[#07834B]"
                  />
                  <span className={method.enabled ? 'text-[#07834B]' : 'text-slate-400'}>
                    {method.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION D: INVOICE & QUOTATION PDF PAYMENT DISPLAY SETTINGS + LIVE PREVIEW */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#0B2D5C]" />
            <div>
              <h3 className="text-sm font-bold text-[#0B2D5C]">
                D. Invoice, Quotation &amp; PDF Payment Settings + Live Preview
              </h3>
              <p className="text-xs text-slate-500">
                Control payment visibility across printed documents and PDFs. Invoice Verification QR stays strictly separate from Payment QR.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={savingDisplay}
            onClick={handleSaveDocDisplay}
            className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingDisplay ? 'Saving...' : 'Save PDF Display Settings'}</span>
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Toggles Column */}
          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs">
              {(
                [
                  ['showQrInInvoicePdf', 'Show Payment QR in Invoice PDF'],
                  ['showQrInQuotationPdf', 'Show Payment QR in Quotation PDF'],
                  ['showBankDetails', 'Show Company Bank Details'],
                  ['showUpiId', 'Show UPI ID / VPA'],
                  ['showPaymentInstructions', 'Show Payment Instructions'],
                  ['showPaymentLink', 'Show Payment Link (when generated)'],
                  ['showRemainingBalance', 'Show Remaining Balance / Paid Summary'],
                  ['showPaymentStatus', 'Show Payment Status Label'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="font-medium text-slate-800">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(docDisplay[key])}
                    onChange={(e) =>
                      setDocDisplay((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#07834B]"
                  />
                </label>
              ))}
            </div>

            <div className="space-y-2 pt-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Invoice Payment Notice
                </label>
                <textarea
                  rows={2}
                  value={docDisplay.invoicePaymentNotice}
                  onChange={(e) =>
                    setDocDisplay((prev) => ({ ...prev, invoicePaymentNotice: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Quotation Advance Notice
                </label>
                <textarea
                  rows={2}
                  value={docDisplay.quotationPaymentNotice}
                  onChange={(e) =>
                    setDocDisplay((prev) => ({ ...prev, quotationPaymentNotice: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Live Document Payment Section Preview */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Live PDF Payment Section Preview
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewDocMode('invoice')}
                  className={`px-3 py-1 font-semibold cursor-pointer ${
                    previewDocMode === 'invoice'
                      ? 'bg-[#0B2D5C] text-white'
                      : 'bg-white text-slate-600'
                  }`}
                >
                  Invoice Preview
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDocMode('quotation')}
                  className={`px-3 py-1 font-semibold cursor-pointer ${
                    previewDocMode === 'quotation'
                      ? 'bg-[#0B2D5C] text-white'
                      : 'bg-white text-slate-600'
                  }`}
                >
                  Quotation Preview
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-300 bg-white shadow-xs overflow-hidden">
              <div className="bg-[#0B2D5C] text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold">
                <span>
                  {previewDocMode === 'invoice'
                    ? 'OFFICIAL PAYMENT DETAILS — GST INVOICE'
                    : 'ADVANCE / BOOKING PAYMENT DETAILS — QUOTATION'}
                </span>
                {docDisplay.showPaymentStatus && (
                  <span className="text-[#C89B3C]">
                    {previewDocMode === 'invoice' ? 'Status: Partially Paid' : 'Status: Advance Due'}
                  </span>
                )}
              </div>

              <div className="p-4 flex flex-col sm:flex-row gap-4 items-start justify-between">
                <div className="space-y-2.5 flex-1 text-xs">
                  {docDisplay.showRemainingBalance && (
                    <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] text-slate-500 font-sans">
                          {previewDocMode === 'invoice' ? 'Invoice Total' : 'Quotation Total'}
                        </div>
                        <div className="font-bold text-slate-900">₹{formatInrAmount(118000)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-sans">
                          {previewDocMode === 'invoice' ? 'Previously Paid' : 'Advance Required (50%)'}
                        </div>
                        <div className="font-bold text-[#07834B]">
                          ₹{formatInrAmount(previewDocMode === 'invoice' ? 40000 : 59000)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-sans">
                          {previewDocMode === 'invoice' ? 'Remaining Balance' : 'Balance After Advance'}
                        </div>
                        <div className="font-bold text-[#0B2D5C]">
                          ₹{formatInrAmount(previewDocMode === 'invoice' ? 78000 : 59000)}
                        </div>
                      </div>
                    </div>
                  )}

                  {docDisplay.showBankDetails && activeDefaultBank && (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                      <div>
                        <span className="text-slate-500">A/C Holder:</span>{' '}
                        <strong>{activeDefaultBank.accountHolderName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Bank:</span>{' '}
                        <strong>{activeDefaultBank.bankName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Account No:</span>{' '}
                        <strong className="font-mono">{activeDefaultBank.accountNumber}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">IFSC:</span>{' '}
                        <strong className="font-mono">{activeDefaultBank.ifscCode}</strong>
                      </div>
                      {docDisplay.showUpiId && activeDefaultBank.upiId && (
                        <div className="col-span-2">
                          <span className="text-slate-500">UPI ID:</span>{' '}
                          <strong className="font-mono text-[#07834B]">{activeDefaultBank.upiId}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {docDisplay.showPaymentLink && (
                    <div className="text-[11px] text-[#0B2D5C] font-medium">
                      Online Payment Link: <span className="underline">https://kitchkraft.in/pay/sample-ref</span>
                    </div>
                  )}

                  {docDisplay.showPaymentInstructions && (
                    <p className="text-[11px] text-slate-600 leading-relaxed border-t border-slate-100 pt-2">
                      {previewDocMode === 'invoice'
                        ? docDisplay.invoicePaymentNotice
                        : docDisplay.quotationPaymentNotice}
                    </p>
                  )}
                </div>

                {/* Payment QR Box (strictly separate from Invoice Verification QR) */}
                {((previewDocMode === 'invoice' && docDisplay.showQrInInvoicePdf) ||
                  (previewDocMode === 'quotation' && docDisplay.showQrInQuotationPdf)) && (
                  <div className="shrink-0 w-32 text-center border border-slate-200 rounded-lg p-2 bg-slate-50">
                    {activeDefaultQr ? (
                      <img
                        src={activeDefaultQr.imageUrl}
                        alt="Payment QR Preview"
                        className="w-24 h-24 mx-auto object-contain bg-white p-1 border border-slate-200 rounded"
                      />
                    ) : (
                      <div className="w-24 h-24 mx-auto bg-white border border-dashed border-slate-300 rounded flex items-center justify-center text-[10px] text-slate-400 p-2">
                        Upload Company QR above
                      </div>
                    )}
                    <div className="text-[10px] font-bold text-[#07834B] mt-1">
                      Scan to Pay {previewDocMode === 'invoice' ? 'Balance' : 'Advance'}
                    </div>
                    <div className="text-[9px] text-slate-500">
                      (Separate from Invoice Verification QR)
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* QR Lightbox Preview Modal */}
      {previewLightboxQr && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0B2D5C]">{previewLightboxQr.displayName}</h4>
              <button
                type="button"
                onClick={() => setPreviewLightboxQr(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex justify-center">
              <img
                src={previewLightboxQr.imageUrl}
                alt={previewLightboxQr.displayName}
                className="max-h-72 object-contain"
              />
            </div>
            <p className="text-xs text-slate-600">{previewLightboxQr.paymentInstructions}</p>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (In-App — Zero window.confirm) */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Confirm Deletion
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to remove <strong>{confirmDelete.label}</strong>? Existing historical transactions and PDFs remain preserved.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
