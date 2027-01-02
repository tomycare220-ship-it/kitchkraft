import React, { useEffect, useState } from 'react';
import {
  BankAccountProfile,
  CentralPaymentPublicConfig,
  DeliveryChallan,
  DocumentKind,
  DocumentStudioConfig,
  DocumentTemplateConfig,
  Invoice,
  Quotation,
  WebsiteSettings,
} from '../../types';
import { Logo } from '../brand/Logo';
import { convertNumberToWordsINR } from '../../utils/tax';
import { getCompanyOffices, OFFICIAL_COMPANY_PROFILE, resolveLogoUrl } from '../../utils/companyProfile';
import {
  formatCompanyAddressForHeader,
  getActiveTermsLines,
  getDefaultBankAccounts,
  getDefaultDocumentTemplates,
  getDefaultTermsTemplates,
  isSafeDocumentImageUrl,
  pickApprovedSignature,
  pickBankAccount,
  pickDefaultTemplate,
} from '../../utils/documentEngine';
import { resolveInvoiceDepositFields } from '../../utils/invoiceDeposit';
import { computeQuotationPayableSummary, DEFAULT_DOCUMENT_PAYMENT_DISPLAY } from '../../utils/centralPayment';
import { api } from '../../utils/api';

let cachedPublicPaymentConfig: CentralPaymentPublicConfig | null = null;
let cachedPublicPaymentConfigAt = 0;

export interface DocumentSheetRendererProps {
  kind: DocumentKind;
  invoice?: Invoice | null;
  quotation?: Quotation | null;
  challan?: DeliveryChallan | null;
  settings: WebsiteSettings;
  studioConfig?: DocumentStudioConfig | null;
  /** Optional central payment config override (e.g. live PDF preview) */
  paymentConfigOverride?: CentralPaymentPublicConfig | null;
  /** Used in Document Studio Live Preview to override template without mutating saved snapshots */
  previewTemplateOverride?: DocumentTemplateConfig;
  /** Optional id for print target; defaults to kk-document-print-root */
  printRootId?: string;
}

export function downloadRenderedDocumentHtml(elementId: string, filenameBase: string): void {
  const el = document.getElementById(elementId);
  if (!el) return;
  const safeName = (filenameBase || 'KitchKraft_Document').replace(/[^A-Za-z0-9_-]/g, '_');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeName}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { margin: 0; padding: 16px; background: #ffffff; color: #0f172a; font-family: 'Plus Jakarta Sans', 'Inter', Arial, sans-serif; }
  table { border-collapse: collapse; width: 100%; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>${el.outerHTML}</body>
</html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatINR(value: number | undefined): string {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDisplayDate(raw?: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const DocumentSheetRenderer: React.FC<DocumentSheetRendererProps> = ({
  kind,
  invoice,
  quotation,
  challan,
  settings,
  studioConfig,
  paymentConfigOverride,
  previewTemplateOverride,
  printRootId = 'kk-document-print-root',
}) => {
  const [livePaymentConfig, setLivePaymentConfig] = useState<CentralPaymentPublicConfig | null>(
    paymentConfigOverride || cachedPublicPaymentConfig
  );

  useEffect(() => {
    if (paymentConfigOverride) {
      setLivePaymentConfig(paymentConfigOverride);
      return;
    }
    if (cachedPublicPaymentConfig && Date.now() - cachedPublicPaymentConfigAt < 15000) {
      setLivePaymentConfig(cachedPublicPaymentConfig);
      return;
    }
    let active = true;
    api
      .getPublicPaymentConfig()
      .then((cfg) => {
        cachedPublicPaymentConfig = cfg;
        cachedPublicPaymentConfigAt = Date.now();
        if (active) setLivePaymentConfig(cfg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [paymentConfigOverride]);

  const activeDoc = kind === 'invoice' ? invoice : kind === 'quotation' ? quotation : challan;
  // Historical immutability: finalized/issued documents render from their frozen documentSnapshot
  // unless Document Studio Live Preview passes previewTemplateOverride.
  const frozenSnapshot = !previewTemplateOverride ? activeDoc?.documentSnapshot : undefined;

  const fallbackTemplates = studioConfig?.templates?.length
    ? studioConfig.templates
    : getDefaultDocumentTemplates();

  const template: DocumentTemplateConfig =
    previewTemplateOverride ||
    frozenSnapshot?.template ||
    pickDefaultTemplate(fallbackTemplates, kind, activeDoc?.templateId);

  const company = frozenSnapshot?.companyProfile || {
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
  };

  const approvedSignature = frozenSnapshot
    ? frozenSnapshot.signature
    : pickApprovedSignature(
        studioConfig?.signatures || [],
        kind,
        activeDoc?.selectedSignatureId || template.defaultSignatureId,
        false
      );

  const approvedStamp = frozenSnapshot
    ? frozenSnapshot.stamp
    : pickApprovedSignature(
        studioConfig?.signatures || [],
        kind,
        activeDoc?.selectedStampId || template.defaultStampId,
        true
      );

  const resolvedBank: Partial<BankAccountProfile> | undefined = (() => {
    if (frozenSnapshot?.bankAccount) return frozenSnapshot.bankAccount;
    if (kind === 'invoice' && invoice?.bankDetails?.accountNumber) {
      return invoice.bankDetails;
    }
    const picked = pickBankAccount(
      studioConfig?.bankAccounts || getDefaultBankAccounts(settings),
      kind,
      activeDoc?.selectedBankId || template.defaultBankAccountId,
      settings
    );
    if (picked) return picked;
    if (kind === 'challan') return undefined;
    return {
      bankName: settings.bankName,
      branch: settings.branch,
      accountHolder: settings.accountHolder || company.companyName,
      accountNumber: settings.accountNumber,
      ifscCode: settings.ifscCode,
      upiId: settings.upiId,
      qrCodeUrl: settings.qrCodeUrl,
    };
  })();

  const termsLines: string[] = (() => {
    if (activeDoc?.termsAndConditions && activeDoc.termsAndConditions.length > 0) {
      return activeDoc.termsAndConditions.filter((line) => line.trim().length > 0);
    }
    const allTerms = studioConfig?.termsTemplates?.length
      ? studioConfig.termsTemplates
      : getDefaultTermsTemplates();
    const matched =
      (activeDoc?.termsTemplateId && allTerms.find((t) => t.id === activeDoc.termsTemplateId)) ||
      (template.defaultTermsTemplateId && allTerms.find((t) => t.id === template.defaultTermsTemplateId)) ||
      allTerms.find((t) => t.isDefaultFor?.[kind] && !t.isArchived) ||
      allTerms.find((t) => t.appliesTo.includes(kind) && !t.isArchived);
    const lines = getActiveTermsLines(matched);
    if (lines.length > 0) return lines;
    if (kind === 'quotation' && quotation) {
      return [
        quotation.paymentTerms && `Payment Terms: ${quotation.paymentTerms}`,
        quotation.deliveryTerms && `Delivery Terms: ${quotation.deliveryTerms}`,
        quotation.warrantyTerms && `Warranty: ${quotation.warrantyTerms}`,
        quotation.installationTerms && `Installation: ${quotation.installationTerms}`,
        quotation.otherConditions && quotation.otherConditions,
      ].filter(Boolean) as string[];
    }
    return settings.defaultTerms || [];
  })();

  const extraNoteText = (activeDoc?.extraNote || '').trim();
  const showBankBlock =
    template.bankDetailsPosition !== 'hidden' &&
    template.fields.showBankDetails &&
    Boolean(resolvedBank?.bankName && resolvedBank?.accountNumber);

  const bWidth = Math.max(1, Number(template.borderWidthPx) || 1);
  const bColor = template.borderColor || '#334155';
  const cellBorderStyle: React.CSSProperties = {
    border: `${bWidth}px solid ${bColor}`,
  };

  const fontStack =
    template.fontFamily === 'Inter'
      ? "'Inter', system-ui, sans-serif"
      : template.fontFamily === 'Roboto'
      ? "'Roboto', system-ui, sans-serif"
      : template.fontFamily === 'Georgia'
      ? "Georgia, 'Times New Roman', serif"
      : template.fontFamily === 'Arial'
      ? "Arial, Helvetica, sans-serif"
      : "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";

  const logoSrc =
    template.logoUrlOverride && isSafeDocumentImageUrl(template.logoUrlOverride)
      ? template.logoUrlOverride
      : company.logoUrl;

  const renderCompanyHeader = (metaRows: Array<{ label: string; value: string; mono?: boolean; bold?: boolean }>) => (
    <div
      className="grid grid-cols-12"
      style={{
        borderBottom: `${bWidth}px solid ${bColor}`,
        minHeight: `${Math.max(72, template.headerHeightPx || 90)}px`,
      }}
    >
      <div
        className={`col-span-7 p-3 flex flex-col justify-between ${
          template.headerAlignment === 'center' ? 'items-center text-center' : 'items-start text-left'
        }`}
        style={{ borderRight: `${bWidth}px solid ${bColor}` }}
      >
        <div className="flex items-start gap-3">
          {template.fields.showLogo && (
            <div className="shrink-0 pt-0.5">
              {logoSrc && isSafeDocumentImageUrl(logoSrc) ? (
                <img
                  src={logoSrc}
                  alt={company.companyName}
                  className="h-12 w-auto max-w-[110px] object-contain"
                />
              ) : (
                <Logo size="sm" />
              )}
            </div>
          )}
          <div className="space-y-0.5 leading-snug">
            <div className="font-extrabold tracking-tight text-[15.5px]" style={{ color: '#0F294D' }}>
              {company.companyName}
            </div>
            {template.fields.showGstin && (
              <div className="font-mono text-[10.5px] text-[#1E293B]">
                <strong>GSTIN:</strong> {company.gstin}
                {company.panNumber ? (
                  <span className="ml-2.5">
                    <strong>PAN:</strong> {company.panNumber}
                  </span>
                ) : null}
              </div>
            )}
            {template.fields.showManufacturingAddress && (
              <div className="text-[10.5px] text-[#334155] whitespace-pre-line">
                <strong>Address:</strong> {formatCompanyAddressForHeader(company.manufacturingUnitAddress, company.companyName)}
              </div>
            )}
            <div className="text-[10px] text-slate-700 flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
              {template.fields.showPhone && (
                <span>
                  <strong>Ph:</strong> {company.phone}
                  {company.altPhone ? ` / ${company.altPhone}` : ''}
                </span>
              )}
              {template.fields.showEmail && (
                <span>
                  <strong>Email:</strong> {company.email}
                </span>
              )}
              {template.fields.showWebsite && company.website && (
                <span>
                  <strong>Web:</strong> {company.website}
                </span>
              )}
            </div>
          </div>
        </div>
        {template.fields.showAllOffices && (
          <div className="grid grid-cols-3 gap-2 w-full mt-2 pt-2 border-t border-slate-200 text-[9px] text-slate-600">
            {getCompanyOffices({ ...settings, ...company }).map((office) => (
              <div key={office.key}>
                <div className="font-bold text-slate-800 uppercase">{office.heading}</div>
                <div className="whitespace-pre-line">{office.address}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Document Meta Box */}
      <div className="col-span-5 flex flex-col justify-center">
        <table className="w-full border-collapse text-[10.5px]">
          <tbody>
            {metaRows.map((row, i) => (
              <tr
                key={i}
                style={{
                  borderBottom: i < metaRows.length - 1 ? `1px solid #cbd5e1` : 'none',
                }}
              >
                <td className="py-1 px-2.5 font-semibold text-[#0F294D] bg-[#F8FAFC] w-[44%]">
                  {row.label}
                </td>
                <td
                  className={`py-1 px-2.5 text-[#1E293B] ${row.mono ? 'font-mono' : ''} ${
                    row.bold ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {row.value || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderExtraNoteBlock = () => {
    if (!template.fields.showExtraNote || !extraNoteText) return null;
    return (
      <div
        className="kk-avoid-break"
        style={{
          marginTop: `${template.sectionSpacingPx || 8}px`,
          border: `${bWidth}px solid ${bColor}`,
        }}
      >
        <div
          className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
          style={{
            backgroundColor: template.sectionHeaderColor,
            color: template.sectionHeaderTextColor,
          }}
        >
          {kind === 'challan' ? 'Special Instructions / Extra Note' : 'Extra Note / Special Instructions'}
        </div>
        <div className="p-2.5 text-[10.5px] text-slate-800 whitespace-pre-line leading-relaxed bg-amber-50/40">
          {extraNoteText}
        </div>
      </div>
    );
  };

  const renderBankDetailsBlock = () => {
    const docDisplay = livePaymentConfig?.documentDisplay || DEFAULT_DOCUMENT_PAYMENT_DISPLAY;
    const defaultCentralBank = livePaymentConfig?.defaultBankAccount || null;
    const defaultCentralQr = livePaymentConfig?.defaultPaymentQr || null;

    const effectiveBank = resolvedBank || (defaultCentralBank
      ? {
          accountHolder: defaultCentralBank.accountHolderName,
          bankName: defaultCentralBank.bankName,
          branch: defaultCentralBank.branchName,
          accountNumber: defaultCentralBank.accountNumber,
          ifscCode: defaultCentralBank.ifscCode,
          upiId: defaultCentralBank.upiId,
          qrCodeUrl: defaultCentralQr?.imageUrl,
        }
      : null);

    if (!showBankBlock || (!docDisplay.showBankDetails && !docDisplay.showQrInInvoicePdf && !docDisplay.showQrInQuotationPdf)) {
      return null;
    }
    if (!effectiveBank) return null;

    const isInv = kind === 'invoice' && Boolean(invoice);
    const isQt = kind === 'quotation' && Boolean(quotation);
    const invoiceDeposit = invoice ? resolveInvoiceDepositFields(invoice) : null;
    const quotationPay = quotation ? computeQuotationPayableSummary(quotation) : null;

    const paymentQrUrl = defaultCentralQr?.imageUrl || effectiveBank.qrCodeUrl;
    const shouldShowPaymentQr =
      Boolean(paymentQrUrl && isSafeDocumentImageUrl(paymentQrUrl)) &&
      template.fields.showUpiQr &&
      (isInv
        ? docDisplay.showQrInInvoicePdf && (invoiceDeposit ? invoiceDeposit.remainingBalance > 0 : true)
        : isQt
        ? docDisplay.showQrInQuotationPdf && quotation?.paymentConfig?.showPaymentQr !== false
        : true);

    const paymentLinkUrl = isQt ? quotation?.paymentConfig?.paymentLinkUrl : undefined;
    const instructionsText =
      (isQt ? quotation?.paymentConfig?.paymentInstructions : undefined) ||
      defaultCentralBank?.paymentInstructions ||
      '';

    return (
      <div
        className="kk-avoid-break"
        style={{
          marginTop: `${template.sectionSpacingPx || 8}px`,
          border: `${bWidth}px solid ${bColor}`,
        }}
      >
        <div
          className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between"
          style={{
            backgroundColor: template.sectionHeaderColor,
            color: template.sectionHeaderTextColor,
          }}
        >
          <span>
            {isQt
              ? 'Quotation Advance & Company Bank Payment Details'
              : 'Company Bank & Payment QR Details (NEFT / RTGS / IMPS / UPI)'}
          </span>
          {docDisplay.showPaymentStatus && isInv && invoiceDeposit && (
            <span className="text-[9px] font-mono bg-white/15 px-1.5 py-0.5 rounded">
              STATUS: {(invoice?.centralPaymentStatus || invoiceDeposit.paymentStatus).toUpperCase()}
            </span>
          )}
          {docDisplay.showPaymentStatus && isQt && quotation && (
            <span className="text-[9px] font-mono bg-white/15 px-1.5 py-0.5 rounded">
              ADVANCE: {(quotation.advancePaymentStatus || 'Unpaid').toUpperCase()}
            </span>
          )}
        </div>
        <div className="p-2.5 flex items-start justify-between gap-4 bg-white">
          <div className="flex-1 space-y-2">
            {/* Invoice Remaining Balance OR Quotation Advance Summary */}
            {docDisplay.showRemainingBalance && isInv && invoiceDeposit && (
              <div className="grid grid-cols-3 gap-2 p-2 rounded border border-slate-200 bg-slate-50 text-[10px]">
                <div>
                  <span className="text-slate-500 block">Invoice Total</span>
                  <strong className="font-mono text-slate-900">₹{formatINR(invoice?.grandTotal || 0)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Previously Paid</span>
                  <strong className="font-mono text-emerald-800">₹{formatINR(invoiceDeposit.depositAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Remaining Balance Payable</span>
                  <strong className="font-mono text-[#0B2D5C] text-[11px]">
                    ₹{formatINR(invoiceDeposit.remainingBalance)}
                  </strong>
                </div>
              </div>
            )}

            {docDisplay.showRemainingBalance && isQt && quotationPay && (
              <div className="grid grid-cols-3 gap-2 p-2 rounded border border-emerald-200 bg-emerald-50/50 text-[10px]">
                <div>
                  <span className="text-slate-600 block">
                    Quotation Advance ({quotation?.paymentConfig?.mode === 'advance_percent' ? `${quotation.paymentConfig.advancePercentage || 40}%` : quotation?.paymentConfig?.mode === 'booking_amount' ? 'Booking' : 'Payable'})
                  </span>
                  <strong className="font-mono text-[#0B2D5C]">₹{formatINR(quotationPay.configuredPayableAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-600 block">Advance Received</span>
                  <strong className="font-mono text-emerald-800">₹{formatINR(quotationPay.verifiedAdvancePaid)}</strong>
                </div>
                <div>
                  <span className="text-slate-600 block">Balance Advance Due</span>
                  <strong className="font-mono text-amber-800">₹{formatINR(quotationPay.remainingAdvanceDue)}</strong>
                </div>
              </div>
            )}

            {docDisplay.showBankDetails && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-1 text-[10.5px]">
                <div>
                  <span className="text-slate-500">Account Holder:</span>{' '}
                  <strong className="text-slate-900">{effectiveBank.accountHolder || company.companyName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Bank Name:</span>{' '}
                  <strong className="text-slate-900">{effectiveBank.bankName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Branch:</span>{' '}
                  <strong className="text-slate-900">{effectiveBank.branch || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Account No.:</span>{' '}
                  <strong className="font-mono text-slate-900">{effectiveBank.accountNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-500">IFSC Code:</span>{' '}
                  <strong className="font-mono text-slate-900">{effectiveBank.ifscCode}</strong>
                </div>
                {docDisplay.showUpiId && (effectiveBank.upiId || defaultCentralBank?.upiId) && (
                  <div>
                    <span className="text-slate-500">UPI ID:</span>{' '}
                    <strong className="font-mono text-emerald-800">
                      {effectiveBank.upiId || defaultCentralBank?.upiId}
                    </strong>
                  </div>
                )}
              </div>
            )}

            {docDisplay.showPaymentLink && paymentLinkUrl && (
              <div className="text-[9.5px] text-slate-700 bg-blue-50/60 border border-blue-200 px-2 py-1 rounded">
                <span className="font-bold text-[#0B2D5C]">Online Payment Link: </span>
                <span className="font-mono break-all">{paymentLinkUrl}</span>
              </div>
            )}

            {docDisplay.showPaymentInstructions && (instructionsText || isQt) && (
              <div className="text-[9.5px] text-slate-600 leading-snug">
                {instructionsText && <div>{instructionsText}</div>}
                {isQt && (
                  <div className="text-[9px] font-semibold text-slate-700 mt-0.5">
                    Note: Quotation payments are recorded as Quotation Advance Receipts and do not auto-convert into a GST Tax Invoice.
                  </div>
                )}
              </div>
            )}
          </div>

          {shouldShowPaymentQr && paymentQrUrl && (
            <div className="shrink-0 text-center border border-emerald-200 bg-emerald-50/40 p-1.5 rounded w-[106px]">
              <img
                src={paymentQrUrl}
                alt="Company Payment QR"
                className="w-[74px] h-[74px] object-contain border border-slate-200 p-0.5 bg-white mx-auto"
              />
              <div className="text-[8px] font-bold uppercase tracking-wider text-emerald-900 mt-1 leading-tight">
                {isInv ? 'Scan to Pay Balance' : isQt ? 'Scan to Pay Advance' : 'Scan to Pay'}
              </div>
              <div className="text-[7px] text-slate-600 leading-tight mt-0.5">
                Payment QR (Enter exact amount)
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderAuthorisedSignatureBox = () => {
    const alignClass =
      template.signaturePosition === 'left'
        ? 'items-start text-left'
        : template.signaturePosition === 'center'
        ? 'items-center text-center'
        : 'items-end text-right';

    return (
      <div className={`p-3 flex flex-col justify-between min-h-[120px] ${alignClass}`}>
        <div className="text-[11px] font-bold text-slate-900">
          For {company.companyName}
        </div>
        <div className="flex items-center gap-3 my-2 min-h-[52px]">
          {template.fields.showStamp &&
            approvedStamp &&
            isSafeDocumentImageUrl(approvedStamp.imageUrl) && (
              <img
                src={approvedStamp.imageUrl}
                alt={approvedStamp.label}
                style={{
                  width: `${approvedStamp.widthPx || template.stampWidthPx || 80}px`,
                  maxHeight: '72px',
                }}
                className="object-contain opacity-90"
              />
            )}
          {template.fields.showSignature &&
            approvedSignature &&
            isSafeDocumentImageUrl(approvedSignature.imageUrl) && (
              <img
                src={approvedSignature.imageUrl}
                alt={approvedSignature.label}
                style={{
                  width: `${approvedSignature.widthPx || template.signatureWidthPx || 140}px`,
                  height: `${approvedSignature.heightPx || template.signatureHeightPx || 54}px`,
                }}
                className="object-contain"
              />
            )}
        </div>
        <div className="pt-1 border-t border-slate-400 min-w-[155px]">
          <div className="text-[10.5px] font-bold text-slate-800">
            {approvedSignature?.role || 'Authorised Signatory'}
          </div>
          {approvedSignature?.signerName && (
            <div className="text-[9.5px] text-slate-600">{approvedSignature.signerName}</div>
          )}
        </div>
      </div>
    );
  };

  // =========================================================================
  // 1. DELIVERY CHALLAN LAYOUT (SEPARATE INDIAN COMMERCIAL FORMAT)
  // =========================================================================
  if (kind === 'challan' && challan) {
    const challanMeta = [
      { label: 'Challan No.', value: challan.challanNumber, mono: true, bold: true },
      { label: 'Challan Date', value: formatDisplayDate(challan.challanDate), bold: true },
      { label: 'Ref. Invoice No.', value: challan.referenceInvoiceNo || 'Standalone', mono: true },
      { label: 'Invoice Date', value: formatDisplayDate(challan.referenceInvoiceDate) },
      { label: 'Customer PO / Order #', value: challan.customerOrderNumber || challan.orderId || '—', mono: true },
      { label: 'Delivery Date', value: formatDisplayDate(challan.deliveryDate) },
    ];

    return (
      <div
        id={printRootId}
        className="kk-document-sheet bg-white text-slate-900 mx-auto w-full"
        style={{
          fontFamily: fontStack,
          fontSize: `${template.fontSizePx || 11}px`,
          padding: `${Math.max(4, template.pageMarginMm || 10)}mm`,
          maxWidth: '210mm',
        }}
      >
        <div style={{ border: `${bWidth}px solid ${bColor}` }}>
          {/* Top Title Bar */}
          <div
            className="px-4 py-2.5 flex items-center justify-between"
            style={{
              backgroundColor: template.titleBarColor,
              color: template.titleBarTextColor,
              borderBottom: `${bWidth}px solid ${bColor}`,
            }}
          >
            <div>
              <div className="text-[18px] font-black tracking-wider uppercase leading-none">
                {template.title || 'DELIVERY CHALLAN'}
              </div>
              {template.subtitle && (
                <div className="text-[9.5px] opacity-90 mt-1 font-medium tracking-wide">
                  {template.subtitle}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase px-2 py-0.5 border border-white/40 inline-block">
                {challan.isPartialDelivery ? 'PARTIAL DELIVERY' : 'CONSIGNMENT COPY'}
              </div>
              <div className="text-[9.5px] opacity-85 mt-0.5 font-mono">
                Status: {challan.status}
              </div>
            </div>
          </div>

          {/* Statutory Non-Invoice Notice Strip */}
          <div
            className="px-3 py-1 bg-slate-100 text-[9.5px] font-semibold text-slate-700 flex justify-between items-center"
            style={{ borderBottom: `${bWidth}px solid ${bColor}` }}
          >
            <span>NOT A TAX INVOICE — Issued for physical delivery &amp; movement of goods under GST rules.</span>
            <span>Reason: <strong>{challan.reasonForTransportation}</strong></span>
          </div>

          {/* Company & Challan Metadata */}
          {renderCompanyHeader(challanMeta)}

          {/* Consignee & Transport Details */}
          <div
            className="grid grid-cols-2"
            style={{ borderBottom: `${bWidth}px solid ${bColor}` }}
          >
            <div style={{ borderRight: `${bWidth}px solid ${bColor}` }}>
              <div
                className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: template.sectionHeaderColor,
                  color: template.sectionHeaderTextColor,
                  borderBottom: `${bWidth}px solid ${bColor}`,
                }}
              >
                Consignee / Customer Details
              </div>
              <div className="p-2.5 space-y-1 text-[10.5px]">
                <div className="font-bold text-slate-900 text-[11.5px]">
                  {challan.companyName || challan.customerName}
                </div>
                {challan.companyName && challan.customerName && (
                  <div className="text-slate-700">Attn: {challan.customerName}</div>
                )}
                <div className="text-slate-700 whitespace-pre-line">
                  <strong>Delivery Address:</strong> {challan.deliveryTo || challan.shippingAddress || challan.billingAddress}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 pt-0.5">
                  {challan.phone && <span><strong>Mobile:</strong> {challan.phone}</span>}
                  {challan.gstin && (
                    <span className="font-mono"><strong>GSTIN:</strong> {challan.gstin}</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-600">
                  Place of Supply: <strong>{challan.placeOfSupply || '—'}</strong>
                  {challan.stateCode ? ` (Code: ${challan.stateCode})` : ''}
                </div>
              </div>
            </div>

            <div>
              <div
                className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: template.sectionHeaderColor,
                  color: template.sectionHeaderTextColor,
                  borderBottom: `${bWidth}px solid ${bColor}`,
                }}
              >
                Dispatch &amp; Transport Details
              </div>
              <div className="p-2.5 space-y-1 text-[10.5px]">
                <div>
                  <span className="text-slate-500">Dispatch From:</span>{' '}
                  <strong className="text-slate-900">{challan.dispatchFrom}</strong>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
                  <div>
                    <span className="text-slate-500">Vehicle No.:</span>{' '}
                    <strong className="font-mono text-slate-900">{challan.vehicleNumber || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Transporter:</span>{' '}
                    <strong className="text-slate-900">{challan.transporterName || 'Direct / Self'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Transporter ID:</span>{' '}
                    <strong className="font-mono text-slate-900">{challan.transporterId || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Reason:</span>{' '}
                    <strong className="text-slate-900">{challan.reasonForTransportation}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Challan Goods Table (Strictly Non-Taxable Delivery Schedule) */}
          <table className="w-full border-collapse">
            <thead>
              <tr
                style={{
                  backgroundColor: template.tableHeaderColor,
                  color: template.tableHeaderTextColor,
                }}
              >
                <th className="py-2 px-2 text-center font-bold w-[6%]" style={cellBorderStyle}>S.No.</th>
                <th className="py-2 px-2 text-left font-bold w-[36%]" style={cellBorderStyle}>Product Description</th>
                {template.fields.showSizeColumn && (
                  <th className="py-2 px-2 text-center font-bold w-[15%]" style={cellBorderStyle}>Size / Dimensions</th>
                )}
                {template.fields.showHsnColumn && (
                  <th className="py-2 px-2 text-center font-bold w-[11%]" style={cellBorderStyle}>HSN Code</th>
                )}
                <th className="py-2 px-2 text-center font-bold w-[9%]" style={cellBorderStyle}>Quantity</th>
                <th className="py-2 px-2 text-center font-bold w-[8%]" style={cellBorderStyle}>Unit</th>
                <th className="py-2 px-2 text-left font-bold w-[15%]" style={cellBorderStyle}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {challan.items.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-2 px-2 text-center font-mono" style={cellBorderStyle}>
                    {item.sNo || idx + 1}
                  </td>
                  <td className="py-2 px-2" style={cellBorderStyle}>
                    <div className="font-semibold text-slate-900">{item.description}</div>
                    {item.sku && <div className="text-[9.5px] font-mono text-slate-500">SKU: {item.sku}</div>}
                    {item.invoicedQuantity !== undefined && (
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        Invoiced: {item.invoicedQuantity} | Remaining after dispatch: {item.remainingQuantity ?? 0}
                      </div>
                    )}
                  </td>
                  {template.fields.showSizeColumn && (
                    <td className="py-2 px-2 text-center text-slate-700" style={cellBorderStyle}>
                      {item.size || 'Standard'}
                    </td>
                  )}
                  {template.fields.showHsnColumn && (
                    <td className="py-2 px-2 text-center font-mono text-slate-700" style={cellBorderStyle}>
                      {item.hsnCode || '—'}
                    </td>
                  )}
                  <td className="py-2 px-2 text-center font-mono font-bold text-slate-900" style={cellBorderStyle}>
                    {item.quantity}
                  </td>
                  <td className="py-2 px-2 text-center text-slate-700" style={cellBorderStyle}>
                    {item.unit || 'Nos'}
                  </td>
                  <td className="py-2 px-2 text-slate-700 text-[10px]" style={cellBorderStyle}>
                    {item.remarks || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Total Quantity Strip */}
          <div
            className="px-3 py-2 flex items-center justify-between font-bold text-[11.5px]"
            style={{
              backgroundColor: template.totalHighlightColor,
              color: template.totalHighlightTextColor,
              borderBottom: `${bWidth}px solid ${bColor}`,
            }}
          >
            <span>Total Consignment Items: {challan.items.length} Line(s)</span>
            <span className="font-mono">Total Quantity Dispatched: {challan.totalQuantity}</span>
          </div>

          {/* Challan Terms & Extra Note */}
          {template.fields.showTerms && termsLines.length > 0 && (
            <div className="p-2.5 text-[10px] text-slate-700" style={{ borderBottom: `${bWidth}px solid ${bColor}` }}>
              <div className="font-bold uppercase text-slate-900 mb-1">Delivery Terms &amp; Declarations:</div>
              <ol className="list-decimal pl-4 space-y-0.5">
                {termsLines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ol>
            </div>
          )}

          {extraNoteText && template.fields.showExtraNote && (
            <div className="p-2.5 bg-amber-50/40 text-[10.5px]" style={{ borderBottom: `${bWidth}px solid ${bColor}` }}>
              <div className="font-bold uppercase text-slate-900 text-[10px] mb-0.5">
                Special Instructions / Extra Note:
              </div>
              <div className="whitespace-pre-line text-slate-800">{extraNoteText}</div>
            </div>
          )}

          {/* Receiver Details + Company Authorised Signature */}
          <div className="grid grid-cols-2 kk-avoid-break">
            <div className="p-3 space-y-2 text-[10.5px]" style={{ borderRight: `${bWidth}px solid ${bColor}` }}>
              <div className="font-bold uppercase text-[10px] text-slate-800 border-b border-slate-300 pb-1">
                Customer / Receiver Acknowledgement
              </div>
              <p className="text-[9.5px] text-slate-600 italic">
                Received the above-mentioned goods in good physical condition and correct quantities.
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1">
                <div>
                  <span className="text-slate-500 block text-[9.5px]">Receiver Name</span>
                  <div className="font-semibold text-slate-900 border-b border-dotted border-slate-400 min-h-[16px]">
                    {challan.receiverName || ''}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9.5px]">Receiver Mobile</span>
                  <div className="font-mono font-semibold text-slate-900 border-b border-dotted border-slate-400 min-h-[16px]">
                    {challan.receiverMobile || ''}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9.5px]">Date &amp; Place</span>
                  <div className="font-semibold text-slate-900 border-b border-dotted border-slate-400 min-h-[16px]">
                    {challan.receivedAt || challan.deliveryPlace
                      ? `${challan.receivedAt ? formatDisplayDate(challan.receivedAt) : ''}${
                          challan.deliveryPlace ? ` (${challan.deliveryPlace})` : ''
                        }`
                      : ''}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9.5px]">Receiver Signature</span>
                  <div className="font-semibold text-slate-900 border-b border-dotted border-slate-400 min-h-[16px]">
                    {challan.receiverSignature || ''}
                  </div>
                </div>
              </div>
            </div>

            {renderAuthorisedSignatureBox()}
          </div>
        </div>

        {/* Optional Bank Details on Challan ONLY if Super Admin enabled it */}
        {renderBankDetailsBlock()}
      </div>
    );
  }

  // =========================================================================
  // 2. TAX INVOICE & QUOTATION LAYOUT (MATCHING UPLOADED REFERENCE PDF DESIGN)
  // =========================================================================
  const isInvoice = kind === 'invoice';
  const doc = isInvoice ? invoice : quotation;
  if (!doc) return null;

  const docNumber = isInvoice ? invoice!.invoiceNumber : quotation!.quotationNumber;
  const docDate = isInvoice ? invoice!.invoiceDate : quotation!.quotationDate || quotation!.createdAt;
  const docItems = isInvoice
    ? invoice!.items.map((it, idx) => ({
        sNo: it.sNo || idx + 1,
        description: it.description,
        size: it.size || '',
        sku: it.sku || '',
        hsnCode: it.hsnCode || '',
        quantity: it.quantity,
        unit: it.unit || 'Nos',
        rate: it.rate,
        discountAmount: it.discountAmount || 0,
        gstRate: it.gstRate,
        amount: it.taxableValue,
      }))
    : quotation!.items.map((it, idx) => ({
        sNo: idx + 1,
        description: it.description,
        size: it.size || '',
        sku: it.sku || '',
        hsnCode: it.hsnCode || '',
        quantity: it.quantity,
        unit: it.unit || 'Nos',
        rate: it.unitPrice,
        discountAmount: it.discountPercent
          ? Number(((it.quantity * it.unitPrice * it.discountPercent) / 100).toFixed(2))
          : 0,
        gstRate: it.gstRate,
        amount: it.taxableAmount,
      }));

  const subtotal = isInvoice
    ? invoice!.subtotal ?? invoice!.taxableTotal
    : quotation!.subtotal ?? quotation!.taxableAmount;
  const discountTotal = isInvoice ? invoice!.discountTotal || 0 : quotation!.discountAmount || 0;
  const taxableTotal = isInvoice ? invoice!.taxableTotal : quotation!.taxableAmount;
  const cgstTotal = isInvoice ? invoice!.cgstTotal : quotation!.cgstAmount;
  const sgstTotal = isInvoice ? invoice!.sgstTotal : quotation!.sgstAmount;
  const igstTotal = isInvoice ? invoice!.igstTotal : quotation!.igstAmount;
  const freightCharges = isInvoice ? invoice!.freightCharges || 0 : quotation!.freightInstallationCharges || 0;
  const otherCharges = doc.otherCharges || 0;
  const otherChargesLabel = doc.otherChargesLabel || 'Other Charges';
  const roundOff = doc.roundOff || 0;
  const grandTotal = doc.grandTotal;
  const invoiceDepositSummary = isInvoice && invoice ? resolveInvoiceDepositFields(invoice) : null;
  const amountInWords = doc.amountInWords || convertNumberToWordsINR(grandTotal);
  const isExempt = doc.taxMode === 'exempt' || (cgstTotal === 0 && sgstTotal === 0 && igstTotal === 0);

  const invoiceQr = isInvoice
    ? frozenSnapshot?.qrCode ||
      (invoice?.qrCodeDataUrl
        ? {
            verificationToken: invoice.verificationToken || '',
            verificationUrl: invoice.verificationUrl || '',
            qrCodeDataUrl: invoice.qrCodeDataUrl,
            generatedAt: invoice.qrGeneratedAt || '',
          }
        : undefined)
    : undefined;

  const headerMetaRows: Array<{ label: string; value: string; mono?: boolean; bold?: boolean }> = isInvoice
    ? [
        { label: 'Invoice No.', value: invoice!.invoiceNumber, mono: true, bold: true },
        { label: 'Invoice Date', value: formatDisplayDate(invoice!.invoiceDate), bold: true },
        { label: 'Invoice Time', value: invoice!.invoiceTime || '—', mono: true },
        { label: 'Vehicle No.', value: invoice!.vehicleNumber || '—', mono: true },
        { label: 'State Name', value: invoice!.stateName || invoice!.placeOfSupply || 'Bihar' },
        { label: 'State Code', value: invoice!.stateCode || '10', mono: true },
      ]
    : [
        { label: 'Quotation No.', value: quotation!.quotationNumber, mono: true, bold: true },
        { label: 'Quotation Date', value: formatDisplayDate(docDate), bold: true },
        { label: 'Valid Until', value: formatDisplayDate(quotation!.validUntil), bold: true },
        ...(template.fields.showReferenceNumber && quotation!.referenceNumber
          ? [{ label: 'Reference No.', value: quotation!.referenceNumber, mono: true }]
          : []),
        ...(template.fields.showSalesperson && quotation!.assignedSalesperson
          ? [{ label: 'Salesperson', value: quotation!.assignedSalesperson }]
          : []),
        {
          label: 'Place of Supply',
          value: `${quotation!.placeOfSupply || 'Bihar'}${
            template.fields.showStateCode && quotation!.stateCode ? ` (${quotation!.stateCode})` : ''
          }`,
        },
      ];

  const colW = template.columnWidths;

  return (
    <div
      id={printRootId}
      className="kk-document-sheet bg-white text-slate-900 mx-auto w-full"
      style={{
        fontFamily: fontStack,
        fontSize: `${template.fontSizePx || 11}px`,
        padding: `${Math.max(4, template.pageMarginMm || 10)}mm`,
        maxWidth: '210mm',
      }}
    >
      <div style={{ border: `${bWidth}px solid ${bColor}` }}>
        {/* 1. PURPLE TOP TITLE BAR */}
        <div
          className="px-4 py-2.5 flex items-center justify-between"
          style={{
            backgroundColor: template.titleBarColor,
            color: template.titleBarTextColor,
            borderBottom: `${bWidth}px solid ${bColor}`,
          }}
        >
          <div className="text-[19px] font-black tracking-widest uppercase leading-none">
            {template.title || (isInvoice ? 'TAX INVOICE' : 'QUOTATION')}
          </div>
          <div className="text-right">
            {template.subtitle && (
              <div className="text-[10px] font-semibold uppercase tracking-wide opacity-95">
                {template.subtitle}
              </div>
            )}
            <div className="text-[9.5px] font-mono opacity-85">
              {docNumber}
              {doc.version && doc.version > 1 ? ` · Rev v${doc.version}` : ''}
            </div>
          </div>
        </div>

        {/* 2. COMPANY HEADER & DOCUMENT METADATA */}
        {renderCompanyHeader(headerMetaRows)}

        {/* 3. BLUE HORIZONTAL SECTION HEADERS — BILLING & DELIVERY DETAILS */}
        <div
          className={`grid ${template.fields.showDeliveryAddress ? 'grid-cols-2' : 'grid-cols-1'}`}
          style={{ borderBottom: `${bWidth}px solid ${bColor}` }}
        >
          <div
            style={
              template.fields.showDeliveryAddress
                ? { borderRight: `${bWidth}px solid ${bColor}` }
                : undefined
            }
          >
            <div
              className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: template.sectionHeaderColor,
                color: template.sectionHeaderTextColor,
                borderBottom: `${bWidth}px solid ${bColor}`,
              }}
            >
              {isInvoice ? 'Details of Receiver (Billed To)' : 'Customer / Billing Details'}
            </div>
            <div className="p-2.5 space-y-0.5 text-[10.5px] leading-snug">
              <div className="font-bold text-[11.5px] text-slate-900">
                {doc.companyName || doc.customerName}
              </div>
              {doc.companyName && doc.customerName && (
                <div className="text-slate-800">Kind Attn: {doc.customerName}</div>
              )}
              {doc.billingAddress && (
                <div className="text-slate-700 whitespace-pre-line">{doc.billingAddress}</div>
              )}
              <div className="pt-1 flex flex-wrap gap-x-4 gap-y-0.5">
                {doc.phone && (
                  <span>
                    <strong>Mobile:</strong> {doc.phone}
                  </span>
                )}
                {doc.email && (
                  <span>
                    <strong>Email:</strong> {doc.email}
                  </span>
                )}
              </div>
              <div className="font-mono text-[10.5px] pt-0.5">
                <strong>GSTIN:</strong> {doc.gstin || 'Unregistered / B2C'}
              </div>
            </div>
          </div>

          {template.fields.showDeliveryAddress && (
            <div>
              <div
                className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: template.sectionHeaderColor,
                  color: template.sectionHeaderTextColor,
                  borderBottom: `${bWidth}px solid ${bColor}`,
                }}
              >
                {isInvoice ? 'Details of Consignee (Delivery / Shipped To)' : 'Delivery / Site Address'}
              </div>
              <div className="p-2.5 space-y-0.5 text-[10.5px] leading-snug">
                <div className="font-bold text-[11.5px] text-slate-900">
                  {doc.companyName || doc.customerName}
                </div>
                <div className="text-slate-700 whitespace-pre-line">
                  {doc.shippingAddress || doc.billingAddress || 'Same as Billing Address'}
                </div>
                <div className="pt-1 text-[10px] text-slate-600 flex flex-wrap gap-x-4 gap-y-0.5">
                  <span>
                    <strong>Supply Type:</strong>{' '}
                    {isExempt ? 'GST Exempt' : doc.isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
                  </span>
                  {isInvoice && invoice!.dueDate && (
                    <span>
                      <strong>Due Date:</strong> {formatDisplayDate(invoice!.dueDate)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4. STRUCTURED BORDERED PRODUCT TABLE */}
        <table className="w-full border-collapse">
          <thead>
            <tr
              style={{
                backgroundColor: template.tableHeaderColor,
                color: template.tableHeaderTextColor,
              }}
            >
              <th className="py-2 px-1.5 text-center font-bold" style={{ ...cellBorderStyle, width: `${colW.sNo}%` }}>
                S.No.
              </th>
              <th className="py-2 px-2 text-left font-bold" style={{ ...cellBorderStyle, width: `${colW.description}%` }}>
                Description
              </th>
              {template.fields.showSizeColumn && (
                <th className="py-2 px-1.5 text-center font-bold" style={{ ...cellBorderStyle, width: `${colW.size}%` }}>
                  Size
                </th>
              )}
              {template.fields.showHsnColumn && (
                <th className="py-2 px-1.5 text-center font-bold" style={{ ...cellBorderStyle, width: `${colW.hsn}%` }}>
                  HSN
                </th>
              )}
              <th className="py-2 px-1.5 text-center font-bold" style={{ ...cellBorderStyle, width: `${colW.qty}%` }}>
                Qty
              </th>
              {template.fields.showUnitColumn && (
                <th className="py-2 px-1.5 text-center font-bold w-[7%]" style={cellBorderStyle}>
                  Unit
                </th>
              )}
              <th className="py-2 px-2 text-right font-bold" style={{ ...cellBorderStyle, width: `${colW.price}%` }}>
                Price (₹)
              </th>
              {template.fields.showDiscountColumn && (
                <th className="py-2 px-1.5 text-right font-bold w-[9%]" style={cellBorderStyle}>
                  Disc (₹)
                </th>
              )}
              {template.fields.showTaxRateColumn && (
                <th className="py-2 px-1.5 text-center font-bold w-[7%]" style={cellBorderStyle}>
                  GST
                </th>
              )}
              <th className="py-2 px-2 text-right font-bold" style={{ ...cellBorderStyle, width: `${colW.amount}%` }}>
                Amount (₹)
              </th>
            </tr>
          </thead>
          <tbody>
            {docItems.map((item, idx) => (
              <tr
                key={idx}
                style={{ backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF' }}
              >
                <td className="py-2 px-1.5 text-center font-mono text-[#334155]" style={cellBorderStyle}>
                  {item.sNo}
                </td>
                <td className="py-2 px-2" style={cellBorderStyle}>
                  <div className="font-semibold text-[#1E293B]">{item.description}</div>
                  {item.sku && <div className="text-[9.5px] font-mono text-slate-500">SKU: {item.sku}</div>}
                </td>
                {template.fields.showSizeColumn && (
                  <td className="py-2 px-1.5 text-center text-slate-700" style={cellBorderStyle}>
                    {item.size || '—'}
                  </td>
                )}
                {template.fields.showHsnColumn && (
                  <td className="py-2 px-1.5 text-center font-mono text-slate-700" style={cellBorderStyle}>
                    {item.hsnCode || '—'}
                  </td>
                )}
                <td className="py-2 px-1.5 text-center font-mono font-bold text-slate-900" style={cellBorderStyle}>
                  {item.quantity}
                  {!template.fields.showUnitColumn && item.unit && item.unit !== 'Nos' ? ` ${item.unit}` : ''}
                </td>
                {template.fields.showUnitColumn && (
                  <td className="py-2 px-1.5 text-center text-slate-700" style={cellBorderStyle}>
                    {item.unit}
                  </td>
                )}
                <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-800" style={cellBorderStyle}>
                  {formatINR(item.rate)}
                </td>
                {template.fields.showDiscountColumn && (
                  <td className="py-2 px-1.5 text-right font-mono tabular-nums text-slate-700" style={cellBorderStyle}>
                    {item.discountAmount > 0 ? formatINR(item.discountAmount) : '—'}
                  </td>
                )}
                {template.fields.showTaxRateColumn && (
                  <td className="py-2 px-1.5 text-center font-mono text-slate-700" style={cellBorderStyle}>
                    {isExempt ? '0%' : `${item.gstRate}%`}
                  </td>
                )}
                <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-slate-900" style={cellBorderStyle}>
                  {formatINR(item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* 5. AMOUNT IN WORDS & YELLOW-HIGHLIGHTED TOTALS SUMMARY */}
        <div
          className="grid grid-cols-12 kk-avoid-break"
          style={{ borderBottom: `${bWidth}px solid ${bColor}` }}
        >
          {/* Left: Amount in Words + Permanent Invoice Verification QR Code */}
          <div
            className="col-span-7 p-3 flex items-stretch justify-between gap-3"
            style={{ borderRight: `${bWidth}px solid ${bColor}` }}
          >
            <div className="flex-1 flex flex-col justify-between gap-2">
              {template.fields.showAmountInWords && (
                <div>
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#0F294D]">
                    Total Amount in Words
                  </div>
                  <div className="font-bold text-[11.5px] text-[#1E293B] mt-0.5 leading-snug">
                    {amountInWords}
                  </div>
                </div>
              )}
              <div className="text-[9.5px] text-slate-600 pt-2 border-t border-slate-200 space-y-0.5">
                <div>
                  Tax Basis:{' '}
                  <strong className="text-[#1E293B]">
                    {isExempt
                      ? 'GST Exempt / Zero-Rated'
                      : doc.isInterState
                      ? 'Inter-State Supply (IGST Applicable)'
                      : 'Intra-State Supply (CGST + SGST Applicable)'}
                  </strong>
                </div>
                {!isInvoice && quotation && (
                  <div>
                    Validity: Prices valid up to <strong>{formatDisplayDate(quotation.validUntil)}</strong>
                  </div>
                )}
              </div>
            </div>

            {isInvoice && (
              <div className="shrink-0 w-[104px] flex flex-col items-center justify-center border border-[#CBD5E1] bg-[#F8FAFC] p-1.5 text-center">
                {invoiceQr && isSafeDocumentImageUrl(invoiceQr.qrCodeDataUrl) ? (
                  <>
                    <img
                      src={invoiceQr.qrCodeDataUrl}
                      alt="Invoice Verification QR Code"
                      className="w-[78px] h-[78px] object-contain bg-white p-0.5 border border-slate-200"
                    />
                    <div className="text-[7.5px] font-bold uppercase tracking-wider text-[#0F294D] mt-1 leading-tight">
                      Verify Authenticity
                    </div>
                    <div className="text-[7px] text-slate-500 leading-tight">Verification QR</div>
                    <div className="text-[7.5px] font-mono text-slate-500 leading-tight mt-0.5">
                      {invoiceQr.verificationToken.slice(0, 10).toUpperCase()}
                    </div>
                  </>
                ) : (
                  <div className="w-[78px] h-[78px] flex flex-col items-center justify-center border border-dashed border-slate-300 bg-white px-1">
                    <div className="text-[8px] font-bold uppercase text-[#0F294D]">Verification QR</div>
                    <div className="text-[7.5px] text-slate-500 mt-1 leading-tight">
                      Authenticity QR on finalize
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Structured Tax & Pale Gold Grand Total Summary */}
          <div className="col-span-5">
            <table className="w-full border-collapse text-[10.5px]">
              <tbody>
                <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                  <td className="py-1.5 px-2.5 text-[#1E293B] font-medium">Total Without Tax</td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-[#1E293B]">
                    ₹{formatINR(subtotal)}
                  </td>
                </tr>
                {discountTotal > 0 && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-[#1E293B] font-medium">Less: Discount</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-rose-700">
                      -₹{formatINR(discountTotal)}
                    </td>
                  </tr>
                )}
                {!isInvoice && freightCharges > 0 && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-[#1E293B] font-medium">Freight / Packing</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#1E293B]">
                      ₹{formatINR(freightCharges)}
                    </td>
                  </tr>
                )}
                {!isInvoice && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-[#1E293B] font-semibold">Taxable Amount</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                      ₹{formatINR(taxableTotal)}
                    </td>
                  </tr>
                )}
                {template.fields.showTaxBreakdown && !isExempt && !doc.isInterState && (
                  <>
                    <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                      <td className="py-1.5 px-2.5 text-slate-700">Add: CGST</td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                        ₹{formatINR(cgstTotal)}
                      </td>
                    </tr>
                    <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                      <td className="py-1.5 px-2.5 text-slate-700">Add: SGST</td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                        ₹{formatINR(sgstTotal)}
                      </td>
                    </tr>
                  </>
                )}
                {template.fields.showTaxBreakdown && !isExempt && doc.isInterState && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-slate-700">Add: IGST</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                      ₹{formatINR(igstTotal)}
                    </td>
                  </tr>
                )}
                {isInvoice && freightCharges > 0 && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-[#1E293B] font-medium">Freight / Packing</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#1E293B]">
                      ₹{formatINR(freightCharges)}
                    </td>
                  </tr>
                )}
                {template.fields.showOtherCharges && otherCharges > 0 && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-slate-700">{otherChargesLabel}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                      ₹{formatINR(otherCharges)}
                    </td>
                  </tr>
                )}
                {template.fields.showRoundOff && roundOff !== 0 && (
                  <tr style={{ borderBottom: `1px solid #cbd5e1` }}>
                    <td className="py-1.5 px-2.5 text-slate-600 text-[10px]">Round Off</td>
                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[10px]">
                      {roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}
                    </td>
                  </tr>
                )}
                <tr
                  style={{
                    backgroundColor: template.totalHighlightColor,
                    color: template.totalHighlightTextColor,
                    borderTop: `${bWidth}px solid ${bColor}`,
                    borderBottom: isInvoice ? `1px solid #cbd5e1` : undefined,
                  }}
                >
                  <td className="py-2 px-2.5 font-black uppercase text-[11.5px] tracking-wide">
                    Total With Tax
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono tabular-nums font-black text-[13.5px]">
                    ₹{formatINR(grandTotal)}
                  </td>
                </tr>
                {isInvoice && invoiceDepositSummary && (
                  <>
                    <tr
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderBottom: `1px solid #cbd5e1`,
                      }}
                    >
                      <td className="py-1.5 px-2.5 font-semibold text-[#1E293B]">
                        Deposit Amount
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-[#1E293B]">
                        ₹{formatINR(invoiceDepositSummary.depositAmount)}
                      </td>
                    </tr>
                    <tr
                      style={{
                        backgroundColor: template.tableHeaderColor || '#EEF3F9',
                        color: template.tableHeaderTextColor || '#0F294D',
                      }}
                    >
                      <td className="py-2 px-2.5 font-extrabold uppercase text-[10.5px] tracking-wide">
                        Rest / Balance Amount
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-extrabold text-[12px]">
                        ₹{formatINR(invoiceDepositSummary.remainingBalance)}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 6. TERMS & CONDITIONS + AUTHORISED SIGNATURE */}
        <div className="grid grid-cols-12 kk-avoid-break">
          <div
            className="col-span-7"
            style={{ borderRight: `${bWidth}px solid ${bColor}` }}
          >
            {template.fields.showTerms && (
              <>
                <div
                  className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: template.sectionHeaderColor,
                    color: template.sectionHeaderTextColor,
                    borderBottom: `${bWidth}px solid ${bColor}`,
                  }}
                >
                  Terms &amp; Conditions
                </div>
                <div className="p-2.5 text-[10px] text-slate-700 leading-relaxed">
                  {termsLines.length > 0 ? (
                    <ol className="list-decimal pl-4 space-y-0.5">
                      {termsLines.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-slate-500 italic">Standard commercial terms apply. E. &amp; O. E.</p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="col-span-5">{renderAuthorisedSignatureBox()}</div>
        </div>
      </div>

      {/* 7. EXTRA NOTE / SPECIAL INSTRUCTIONS (ONLY RENDERED WHEN ENTERED) */}
      {template.extraNotePosition === 'bottom' ? (
        <>
          {renderBankDetailsBlock()}
          {renderExtraNoteBlock()}
        </>
      ) : (
        <>
          {renderExtraNoteBlock()}
          {renderBankDetailsBlock()}
        </>
      )}
    </div>
  );
};
