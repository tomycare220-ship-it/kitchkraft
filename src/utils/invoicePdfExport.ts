// jsPDF + jspdf-autotable (~350 KB) are loaded on demand only when an invoice PDF is exported.
async function loadPdfLibs(): Promise<{
  jsPDF: typeof import('jspdf').default;
  autoTable: typeof import('jspdf-autotable').default;
}> {
  const [jspdfMod, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF: jspdfMod.default, autoTable: autoTableMod.default };
}
import {
  DocumentStudioConfig,
  Invoice,
  WebsiteSettings,
} from '../types';
import { convertNumberToWordsINR } from './tax';
import { OFFICIAL_COMPANY_PROFILE, resolveLogoUrl } from './companyProfile';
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
} from './documentEngine';
import { resolveInvoiceDepositFields } from './invoiceDeposit';
import { DEFAULT_DOCUMENT_PAYMENT_DISPLAY } from './centralPayment';
import { api } from './api';

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return fallback;
}

function formatINR(num: number): string {
  return (Number(num) || 0).toLocaleString('en-IN', {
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

async function loadImageAsDataUrl(src?: string): Promise<string | null> {
  if (!src || !isSafeDocumentImageUrl(src)) return null;
  if (src.startsWith('data:image/')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function inferImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (/^data:image\/jpe?g/i.test(dataUrl)) return 'JPEG';
  if (/^data:image\/webp/i.test(dataUrl)) return 'WEBP';
  return 'PNG';
}

/**
 * Generates and downloads a genuine A4 Corporate Tax Invoice PDF matching the live
 * DocumentSheetRenderer preview (Deep Navy + Purple accent + Pale Gold total highlight,
 * Address: label, Vehicle No. & Invoice Time, no Place of Supply / PO No. / Taxable Amount,
 * and embedded permanent Invoice Verification QR Code).
 */
export async function downloadInvoicePdf(params: {
  invoice: Invoice;
  settings: WebsiteSettings;
  studioConfig?: DocumentStudioConfig | null;
}): Promise<void> {
  const { invoice, settings, studioConfig } = params;
  const frozenSnapshot = invoice.documentSnapshot;

  const fallbackTemplates = getDefaultDocumentTemplates();
  const fallbackTerms = getDefaultTermsTemplates();
  const templates = studioConfig?.templates?.length ? studioConfig.templates : fallbackTemplates;
  const termsTemplates = studioConfig?.termsTemplates?.length ? studioConfig.termsTemplates : fallbackTerms;
  const bankAccounts = studioConfig?.bankAccounts?.length
    ? studioConfig.bankAccounts
    : getDefaultBankAccounts(settings);
  const signatures = studioConfig?.signatures || [];

  const template =
    frozenSnapshot?.template ||
    pickDefaultTemplate(templates, 'invoice', invoice.templateId);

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

  const approvedSig =
    frozenSnapshot?.signature ||
    pickApprovedSignature(
      signatures,
      'invoice',
      invoice.selectedSignatureId || template.defaultSignatureId,
      false
    );
  const approvedStamp =
    frozenSnapshot?.stamp ||
    pickApprovedSignature(
      signatures,
      'invoice',
      invoice.selectedStampId || template.defaultStampId,
      true
    );
  const resolvedBank =
    frozenSnapshot?.bankAccount ||
    invoice.bankDetails ||
    pickBankAccount(
      bankAccounts,
      'invoice',
      invoice.selectedBankId || template.defaultBankAccountId,
      settings
    );

  const invoiceQr =
    frozenSnapshot?.qrCode ||
    (invoice.qrCodeDataUrl
      ? {
          verificationToken: invoice.verificationToken || '',
          verificationUrl: invoice.verificationUrl || '',
          qrCodeDataUrl: invoice.qrCodeDataUrl,
          generatedAt: invoice.qrGeneratedAt || '',
        }
      : undefined);

  const termsLines =
    Array.isArray(invoice.termsAndConditions) && invoice.termsAndConditions.length > 0
      ? invoice.termsAndConditions
      : getActiveTermsLines(
          termsTemplates.find((t) => t.id === (invoice.termsTemplateId || template.defaultTermsTemplateId)) ||
            termsTemplates.find((t) => t.isDefaultFor?.invoice)
        );

  const centralPaymentCfg = await api.getPublicPaymentConfig().catch(() => null);
  const docDisplay = centralPaymentCfg?.documentDisplay || DEFAULT_DOCUMENT_PAYMENT_DISPLAY;
  const paymentQrSrc =
    centralPaymentCfg?.defaultPaymentQr?.imageUrl || resolvedBank?.qrCodeUrl || undefined;
  const effectiveUpiId =
    resolvedBank?.upiId || centralPaymentCfg?.defaultBankAccount?.upiId || '';
  const paymentInstructions = centralPaymentCfg?.defaultBankAccount?.paymentInstructions || '';

  const [logoDataUrl, sigDataUrl, stampDataUrl, upiQrDataUrl] = await Promise.all([
    template.fields.showLogo ? loadImageAsDataUrl(template.logoUrlOverride || company.logoUrl) : Promise.resolve(null),
    template.fields.showSignature ? loadImageAsDataUrl(approvedSig?.imageUrl) : Promise.resolve(null),
    template.fields.showStamp ? loadImageAsDataUrl(approvedStamp?.imageUrl) : Promise.resolve(null),
    template.fields.showUpiQr && docDisplay.showQrInInvoicePdf
      ? loadImageAsDataUrl(paymentQrSrc)
      : Promise.resolve(null),
  ]);

  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 10;
  const contentW = pageWidth - margin * 2; // 190

  const purpleRgb = hexToRgb(template.titleBarColor || '#5B2C83', [91, 44, 131]);
  const navyRgb = hexToRgb(template.sectionHeaderColor || '#0F294D', [15, 41, 77]);
  const tableHeaderBgRgb = hexToRgb(template.tableHeaderColor || '#EEF3F9', [238, 243, 249]);
  const tableHeaderTextRgb = hexToRgb(template.tableHeaderTextColor || '#0F294D', [15, 41, 77]);
  const totalHighlightRgb = hexToRgb(template.totalHighlightColor || '#FEF3C7', [254, 243, 199]);
  const borderRgb: [number, number, number] = [203, 213, 225];
  const textDarkRgb: [number, number, number] = [30, 41, 59];
  const textMutedRgb: [number, number, number] = [100, 116, 139];

  let y = margin;

  // 1. TOP TITLE BAR (Subtle Corporate Purple Accent)
  const titleBarH = 12;
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentW, titleBarH, 'F');
  doc.setDrawColor(...borderRgb);
  doc.rect(margin, y, contentW, titleBarH, 'S');
  doc.setTextColor(...navyRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text((template.title || 'TAX INVOICE').toUpperCase(), margin + 4, y + 7.8);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text((template.subtitle || 'ORIGINAL FOR RECIPIENT').toUpperCase(), margin + contentW - 4, y + 5.2, {
    align: 'right',
  });
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  const revSuffix = invoice.version && invoice.version > 1 ? ` | Rev v${invoice.version}` : '';
  doc.text(`${invoice.invoiceNumber}${revSuffix}`, margin + contentW - 4, y + 9.4, { align: 'right' });

  y += titleBarH;

  // 2. COMPANY HEADER & INVOICE DETAILS METADATA
  const leftW = contentW * 0.58; // 110.2mm
  const rightW = contentW - leftW; // 79.8mm
  const metaRows: Array<[string, string]> = [
    ['Invoice No.', invoice.invoiceNumber || '—'],
    ['Invoice Date', formatDisplayDate(invoice.invoiceDate)],
    ['Invoice Time', invoice.invoiceTime || '—'],
    ['Vehicle No.', invoice.vehicleNumber || '—'],
    ['State Name', invoice.stateName || invoice.placeOfSupply || 'Bihar'],
    ['State Code', invoice.stateCode || '10'],
  ];
  const metaRowH = 5.4;
  const headerH = Math.max(33, metaRows.length * metaRowH);

  doc.setDrawColor(...borderRgb);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentW, headerH);
  doc.line(margin + leftW, y, margin + leftW, y + headerH);

  let compTextX = margin + 3;
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, inferImageFormat(logoDataUrl), margin + 3, y + 3.5, 19, 13, undefined, 'FAST');
      compTextX = margin + 24;
    } catch {
      // fallback without logo image
    }
  }
  const compMaxW = leftW - (compTextX - margin) - 3;
  let cy = y + 6;
  doc.setTextColor(...navyRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(company.companyName, compTextX, cy);
  cy += 4.5;

  doc.setTextColor(...textDarkRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  const gstLine = `GSTIN: ${company.gstin}${company.panNumber ? `   |   PAN: ${company.panNumber}` : ''}`;
  doc.text(gstLine, compTextX, cy);
  cy += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const cleanAddr = formatCompanyAddressForHeader(company.manufacturingUnitAddress, company.companyName);
  const addrLines = doc.splitTextToSize(`Address: ${cleanAddr}`, compMaxW);
  doc.text(addrLines, compTextX, cy);
  cy += addrLines.length * 3.4 + 1;

  const contactBits = [
    company.phone ? `Ph: ${company.phone}${company.altPhone ? ` / ${company.altPhone}` : ''}` : '',
    company.email ? `Email: ${company.email}` : '',
    company.website ? `Web: ${company.website}` : '',
  ].filter(Boolean);
  const contactLines = doc.splitTextToSize(contactBits.join('  |  '), compMaxW);
  doc.setTextColor(...textMutedRgb);
  doc.setFontSize(7.2);
  doc.text(contactLines, compTextX, cy);

  // Right metadata grid (exact 6 rows)
  const metaLabelW = rightW * 0.42;
  metaRows.forEach(([label, val], idx) => {
    const ry = y + idx * metaRowH;
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + leftW, ry, metaLabelW, metaRowH, 'F');
    if (idx > 0) {
      doc.setDrawColor(...borderRgb);
      doc.line(margin + leftW, ry, margin + contentW, ry);
    }
    doc.setTextColor(...navyRgb);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(label, margin + leftW + 2.2, ry + 3.7);

    doc.setTextColor(...textDarkRgb);
    doc.setFont(idx === 0 || idx === 2 || idx === 3 || idx === 5 ? 'courier' : 'helvetica', idx <= 1 ? 'bold' : 'normal');
    doc.setFontSize(7.7);
    doc.text(String(val || '—').slice(0, 34), margin + leftW + metaLabelW + 2.2, ry + 3.7);
  });

  y += headerH;

  // 3. BILLED TO & CONSIGNEE SECTION HEADERS (Deep Navy Blue)
  const halfW = contentW / 2;
  const secHeaderH = 5.8;
  doc.setFillColor(...tableHeaderBgRgb);
  doc.rect(margin, y, contentW, secHeaderH, 'F');
  doc.setDrawColor(...borderRgb);
  doc.rect(margin, y, contentW, secHeaderH, 'S');
  doc.setTextColor(...tableHeaderTextRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('DETAILS OF RECEIVER (BILLED TO)', margin + 2.5, y + 4);
  doc.text('DETAILS OF CONSIGNEE (DELIVERY / SHIPPED TO)', margin + halfW + 2.5, y + 4);
  y += secHeaderH;

  const billPrimary = invoice.companyName || invoice.customerName || 'Valued Customer';
  const billAttn = invoice.companyName && invoice.customerName ? `Kind Attn: ${invoice.customerName}` : '';
  const billAddrLines = doc.splitTextToSize(invoice.billingAddress || '—', halfW - 5);
  const shipAddrLines = doc.splitTextToSize(
    invoice.shippingAddress || invoice.billingAddress || 'Same as Billing Address',
    halfW - 5
  );
  const isExempt =
    invoice.taxMode === 'exempt' ||
    (invoice.cgstTotal === 0 && invoice.sgstTotal === 0 && invoice.igstTotal === 0);

  const partyBoxH = Math.max(22, Math.max(billAddrLines.length, shipAddrLines.length) * 3.4 + 14.5);
  doc.setDrawColor(...borderRgb);
  doc.rect(margin, y, contentW, partyBoxH);
  doc.line(margin + halfW, y, margin + halfW, y + partyBoxH);

  let by = y + 4.5;
  doc.setTextColor(...textDarkRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(billPrimary, margin + 2.5, by);
  by += 3.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  if (billAttn) {
    doc.text(billAttn, margin + 2.5, by);
    by += 3.4;
  }
  doc.text(billAddrLines, margin + 2.5, by);
  by += billAddrLines.length * 3.4 + 0.8;
  const contactStr = [
    invoice.phone ? `Mobile: ${invoice.phone}` : '',
    invoice.email ? `Email: ${invoice.email}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contactStr) {
    doc.text(contactStr, margin + 2.5, by);
    by += 3.4;
  }
  doc.setFont('courier', 'bold');
  doc.text(`GSTIN: ${invoice.gstin || 'Unregistered / B2C'}`, margin + 2.5, by);

  let sy = y + 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(billPrimary, margin + halfW + 2.5, sy);
  sy += 3.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(shipAddrLines, margin + halfW + 2.5, sy);
  sy += shipAddrLines.length * 3.4 + 1.4;
  doc.setTextColor(...textMutedRgb);
  doc.setFontSize(7.3);
  doc.text(
    `Supply Type: ${isExempt ? 'GST Exempt' : invoice.isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}`,
    margin + halfW + 2.5,
    sy
  );
  if (invoice.dueDate) {
    sy += 3.4;
    doc.text(`Due Date: ${formatDisplayDate(invoice.dueDate)}`, margin + halfW + 2.5, sy);
  }

  y += partyBoxH;

  // 4. PRODUCT TABLE (Light Blue-Grey Header + Crisp Zebra Rows)
  const tableHead = [['S.No.', 'Description', 'Size', 'HSN', 'Qty', 'Price (INR)', 'Amount (INR)']];
  const tableBody = (invoice.items || []).map((it, idx) => [
    String(it.sNo || idx + 1),
    it.sku ? `${it.description}\nSKU: ${it.sku}` : it.description,
    it.size || '—',
    it.hsnCode || '—',
    `${it.quantity}${it.unit && it.unit !== 'Nos' ? ` ${it.unit}` : ''}`,
    formatINR(it.rate),
    formatINR(it.taxableValue),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      textColor: textDarkRgb,
      lineColor: borderRgb,
      lineWidth: 0.25,
      cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 },
    },
    headStyles: {
      fillColor: tableHeaderBgRgb,
      textColor: tableHeaderTextRgb,
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 11 },
      1: { halign: 'left', cellWidth: 69 },
      2: { halign: 'center', cellWidth: 24 },
      3: { halign: 'center', cellWidth: 20, font: 'courier' },
      4: { halign: 'center', cellWidth: 14, font: 'courier', fontStyle: 'bold' },
      5: { halign: 'right', cellWidth: 25, font: 'courier' },
      6: { halign: 'right', cellWidth: 27, font: 'courier', fontStyle: 'bold' },
    },
  });

  y = (doc as any).lastAutoTable?.finalY ?? y + 30;

  // Ensure sufficient space for Summary + QR + Terms + Bank, else add clean page break
  if (y > pageHeight - 92) {
    doc.addPage();
    y = margin;
  }

  // 5. AMOUNT IN WORDS + PERMANENT VERIFICATION QR CODE + TOTALS SUMMARY (NO TAXABLE AMOUNT ROW)
  const subtotal = invoice.subtotal ?? invoice.taxableTotal;
  const discountTotal = invoice.discountTotal || 0;
  const freightCharges = invoice.freightCharges || 0;
  const otherCharges = invoice.otherCharges || 0;
  const otherChargesLabel = invoice.otherChargesLabel || 'Other Charges';
  const roundOff = invoice.roundOff || 0;
  const grandTotal = invoice.grandTotal;
  const depositSummary = resolveInvoiceDepositFields(invoice);
  const amountInWords = invoice.amountInWords || convertNumberToWordsINR(grandTotal);

  const summaryRows: Array<{
    label: string;
    value: string;
    variant?: 'default' | 'total' | 'deposit' | 'balance';
  }> = [
    { label: 'Total Without Tax', value: `INR ${formatINR(subtotal)}`, variant: 'default' },
  ];
  if (discountTotal > 0) {
    summaryRows.push({ label: 'Less: Discount', value: `-INR ${formatINR(discountTotal)}`, variant: 'default' });
  }
  if (!isExempt && !invoice.isInterState) {
    summaryRows.push({ label: 'Add: CGST', value: `INR ${formatINR(invoice.cgstTotal)}`, variant: 'default' });
    summaryRows.push({ label: 'Add: SGST', value: `INR ${formatINR(invoice.sgstTotal)}`, variant: 'default' });
  } else if (!isExempt && invoice.isInterState) {
    summaryRows.push({ label: 'Add: IGST', value: `INR ${formatINR(invoice.igstTotal)}`, variant: 'default' });
  }
  if (freightCharges > 0) {
    summaryRows.push({ label: 'Freight / Packing', value: `INR ${formatINR(freightCharges)}`, variant: 'default' });
  }
  if (otherCharges > 0) {
    summaryRows.push({ label: otherChargesLabel, value: `INR ${formatINR(otherCharges)}`, variant: 'default' });
  }
  if (roundOff !== 0) {
    summaryRows.push({
      label: 'Round Off',
      value: `${roundOff > 0 ? '+' : ''}${roundOff.toFixed(2)}`,
      variant: 'default',
    });
  }
  summaryRows.push({ label: 'TOTAL WITH TAX', value: `INR ${formatINR(grandTotal)}`, variant: 'total' });
  summaryRows.push({
    label: 'Deposit Amount',
    value: `INR ${formatINR(depositSummary.depositAmount)}`,
    variant: 'deposit',
  });
  summaryRows.push({
    label: 'REST / BALANCE AMOUNT',
    value: `INR ${formatINR(depositSummary.remainingBalance)}`,
    variant: 'balance',
  });

  const sumRowH = 5.6;
  const grandRowH = 7.0;
  const balanceRowH = 6.6;
  const computedSummaryRowsH = summaryRows.reduce(
    (acc, row) =>
      acc + (row.variant === 'total' ? grandRowH : row.variant === 'balance' ? balanceRowH : sumRowH),
    0
  );
  const totalSummaryH = Math.max(36, computedSummaryRowsH);

  doc.setDrawColor(...borderRgb);
  doc.rect(margin, y, contentW, totalSummaryH);
  doc.line(margin + leftW, y, margin + leftW, y + totalSummaryH);

  // Left side: Amount in words + Verification QR Code neatly aligned on right of left box
  const qrBoxW = 28;
  const wordsMaxW = leftW - qrBoxW - 6;
  doc.setTextColor(...navyRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('TOTAL AMOUNT IN WORDS', margin + 2.5, y + 4.8);

  doc.setTextColor(...textDarkRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  const wordsLines = doc.splitTextToSize(amountInWords, wordsMaxW);
  doc.text(wordsLines, margin + 2.5, y + 9.2);

  doc.setTextColor(...textMutedRgb);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(
    `Tax Basis: ${
      isExempt
        ? 'GST Exempt / Zero-Rated'
        : invoice.isInterState
        ? 'Inter-State Supply (IGST)'
        : 'Intra-State Supply (CGST + SGST)'
    }`,
    margin + 2.5,
    y + totalSummaryH - 3.2
  );

  // Verification QR Card
  const qrBoxX = margin + leftW - qrBoxW - 2.2;
  const qrBoxY = y + 2;
  const qrBoxH = totalSummaryH - 4;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...borderRgb);
  doc.rect(qrBoxX, qrBoxY, qrBoxW, qrBoxH, 'FD');

  if (invoiceQr && isSafeDocumentImageUrl(invoiceQr.qrCodeDataUrl)) {
    const qrSize = Math.min(20, qrBoxH - 7.5);
    const qrImgX = qrBoxX + (qrBoxW - qrSize) / 2;
    try {
      doc.addImage(
        invoiceQr.qrCodeDataUrl,
        inferImageFormat(invoiceQr.qrCodeDataUrl),
        qrImgX,
        qrBoxY + 1.5,
        qrSize,
        qrSize,
        undefined,
        'FAST'
      );
    } catch {
      // ignore image error
    }
    doc.setTextColor(...navyRgb);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text('SCAN TO VERIFY', qrBoxX + qrBoxW / 2, qrBoxY + qrSize + 4.2, { align: 'center' });
    doc.setTextColor(...textMutedRgb);
    doc.setFont('courier', 'normal');
    doc.setFontSize(5.8);
    doc.text(
      invoiceQr.verificationToken.slice(0, 10).toUpperCase(),
      qrBoxX + qrBoxW / 2,
      qrBoxY + qrSize + 6.8,
      { align: 'center' }
    );
  } else {
    doc.setTextColor(...navyRgb);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('VERIFY QR', qrBoxX + qrBoxW / 2, qrBoxY + qrBoxH / 2 - 1, { align: 'center' });
    doc.setTextColor(...textMutedRgb);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.text('Issued on finalize', qrBoxX + qrBoxW / 2, qrBoxY + qrBoxH / 2 + 2.8, { align: 'center' });
  }

  // Right side: Totals rows (including Deposit Amount & Rest / Balance Amount immediately below Total With Tax)
  let ry = y;
  summaryRows.forEach((row, idx) => {
    const isLast = idx === summaryRows.length - 1;
    const targetH =
      row.variant === 'total' ? grandRowH : row.variant === 'balance' ? balanceRowH : sumRowH;
    const rowH = isLast ? Math.max(targetH, y + totalSummaryH - ry) : targetH;

    if (row.variant === 'total') {
      doc.setFillColor(...totalHighlightRgb);
      doc.rect(margin + leftW, ry, rightW, rowH, 'F');
    } else if (row.variant === 'balance') {
      doc.setFillColor(...tableHeaderBgRgb);
      doc.rect(margin + leftW, ry, rightW, rowH, 'F');
    }
    if (idx > 0) {
      doc.setDrawColor(...borderRgb);
      doc.line(margin + leftW, ry, margin + contentW, ry);
    }

    const isTotal = row.variant === 'total';
    const isBalance = row.variant === 'balance';
    const isDeposit = row.variant === 'deposit';

    doc.setTextColor(...(isBalance ? tableHeaderTextRgb : textDarkRgb));
    doc.setFont('helvetica', isTotal || isBalance || isDeposit ? 'bold' : 'normal');
    doc.setFontSize(isTotal ? 8.6 : isBalance ? 8.0 : 7.8);
    doc.text(row.label, margin + leftW + 2.5, ry + rowH * 0.65);

    doc.setFont('courier', isTotal || isBalance || isDeposit ? 'bold' : 'normal');
    doc.setFontSize(isTotal ? 9.0 : isBalance ? 8.5 : 8.0);
    doc.text(row.value, margin + contentW - 2.5, ry + rowH * 0.65, { align: 'right' });
    ry += rowH;
  });

  y += totalSummaryH;

  // 6. TERMS & CONDITIONS + AUTHORISED SIGNATURE
  const termsBlockH = 34;
  if (y + termsBlockH > pageHeight - 28) {
    doc.addPage();
    y = margin;
  }

  doc.setDrawColor(...borderRgb);
  doc.rect(margin, y, contentW, termsBlockH);
  doc.line(margin + leftW, y, margin + leftW, y + termsBlockH);

  // Terms Header bar on left
  doc.setFillColor(...tableHeaderBgRgb);
  doc.rect(margin, y, leftW, 5.4, 'F');
  doc.setTextColor(...tableHeaderTextRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('TERMS & CONDITIONS', margin + 2.5, y + 3.7);

  let ty = y + 9;
  doc.setTextColor(...textDarkRgb);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  const safeTerms = termsLines.length > 0 ? termsLines : ['Standard commercial terms apply. E. & O. E.'];
  safeTerms.slice(0, 6).forEach((line, i) => {
    const wrapped = doc.splitTextToSize(`${i + 1}. ${line}`, leftW - 5);
    if (ty + wrapped.length * 3.1 <= y + termsBlockH - 1.5) {
      doc.text(wrapped, margin + 2.5, ty);
      ty += wrapped.length * 3.1 + 0.8;
    }
  });

  // Right: Authorised Signature Box
  doc.setTextColor(...navyRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`For ${company.companyName}`, margin + contentW - 3, y + 5.5, { align: 'right' });

  if (stampDataUrl) {
    try {
      doc.addImage(stampDataUrl, inferImageFormat(stampDataUrl), margin + leftW + 8, y + 8.5, 16, 16, undefined, 'FAST');
    } catch {
      // ignore
    }
  }
  if (sigDataUrl) {
    try {
      doc.addImage(sigDataUrl, inferImageFormat(sigDataUrl), margin + contentW - 34, y + 9, 30, 12, undefined, 'FAST');
    } catch {
      // ignore
    }
  }

  doc.setDrawColor(148, 163, 184);
  doc.line(margin + contentW - 44, y + termsBlockH - 8.5, margin + contentW - 3, y + termsBlockH - 8.5);
  doc.setTextColor(...textDarkRgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text(approvedSig?.role || 'Authorised Signatory', margin + contentW - 3, y + termsBlockH - 4.8, {
    align: 'right',
  });
  if (approvedSig?.signerName) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...textMutedRgb);
    doc.text(approvedSig.signerName, margin + contentW - 3, y + termsBlockH - 1.8, { align: 'right' });
  }

  y += termsBlockH + 3;

  // 7. EXTRA NOTE (ONLY IF NON-EMPTY)
  const extraNoteText = (invoice.extraNote || '').trim();
  if (template.fields.showExtraNote && extraNoteText) {
    const noteLines = doc.splitTextToSize(extraNoteText, contentW - 5);
    const noteH = 5.4 + noteLines.length * 3.4 + 4;
    if (y + noteH > pageHeight - 24) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(...navyRgb);
    doc.rect(margin, y, contentW, 5.4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.text('EXTRA NOTE / SPECIAL INSTRUCTIONS', margin + 2.5, y + 3.7);

    doc.setDrawColor(...borderRgb);
    doc.rect(margin, y, contentW, noteH);
    doc.setTextColor(...textDarkRgb);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(noteLines, margin + 2.5, y + 9.2);
    y += noteH + 3;
  }

  // 8. BANK DETAILS & PAYMENT QR FOOTER (Strictly separate from Invoice Verification QR above)
  const canRenderBankSection =
    template.fields.showBankDetails &&
    template.bankDetailsPosition !== 'hidden' &&
    resolvedBank &&
    (docDisplay.showBankDetails || docDisplay.showQrInInvoicePdf);

  if (canRenderBankSection) {
    const showPayQr = Boolean(upiQrDataUrl && docDisplay.showQrInInvoicePdf && depositSummary.remainingBalance > 0);
    const hasInstructions = Boolean(docDisplay.showPaymentInstructions && paymentInstructions);
    const bankH = hasInstructions ? 29 : 24;
    if (y + bankH > pageHeight - 8) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(...navyRgb);
    doc.rect(margin, y, contentW, 5.4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.text('COMPANY BANK & PAYMENT QR DETAILS (NEFT / RTGS / IMPS / UPI)', margin + 2.5, y + 3.7);
    if (docDisplay.showPaymentStatus) {
      doc.text(
        `PAYMENT STATUS: ${(invoice.centralPaymentStatus || depositSummary.paymentStatus).toUpperCase()}`,
        margin + contentW - 2.5,
        y + 3.7,
        { align: 'right' }
      );
    }

    doc.setDrawColor(...borderRgb);
    doc.rect(margin, y, contentW, bankH);

    const col1X = margin + 2.5;
    const col2X = margin + 62;
    const col3X = margin + 118;
    doc.setTextColor(...textDarkRgb);
    doc.setFontSize(7.4);

    if (docDisplay.showBankDetails) {
      doc.setFont('helvetica', 'normal');
      doc.text('Account Holder:', col1X, y + 10.2);
      doc.setFont('helvetica', 'bold');
      doc.text((resolvedBank.accountHolder || company.companyName).slice(0, 28), col1X + 21, y + 10.2);

      doc.setFont('helvetica', 'normal');
      doc.text('Bank:', col2X, y + 10.2);
      doc.setFont('helvetica', 'bold');
      doc.text((resolvedBank.bankName || '—').slice(0, 24), col2X + 9, y + 10.2);

      doc.setFont('helvetica', 'normal');
      doc.text('Branch:', col3X, y + 10.2);
      doc.setFont('helvetica', 'bold');
      doc.text((resolvedBank.branch || '—').slice(0, 22), col3X + 11, y + 10.2);

      doc.setFont('helvetica', 'normal');
      doc.text('Account No.:', col1X, y + 15.5);
      doc.setFont('courier', 'bold');
      doc.text(resolvedBank.accountNumber || '—', col1X + 18, y + 15.5);

      doc.setFont('helvetica', 'normal');
      doc.text('IFSC:', col2X, y + 15.5);
      doc.setFont('courier', 'bold');
      doc.text(resolvedBank.ifscCode || '—', col2X + 9, y + 15.5);

      if (docDisplay.showUpiId && effectiveUpiId) {
        doc.setFont('helvetica', 'normal');
        doc.text('UPI ID:', col3X, y + 15.5);
        doc.setFont('courier', 'bold');
        doc.text(effectiveUpiId.slice(0, 24), col3X + 11, y + 15.5);
      }
    }

    if (docDisplay.showRemainingBalance) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...navyRgb);
      doc.text(
        `Balance Payable: INR ${formatINR(depositSummary.remainingBalance)}  (Paid: INR ${formatINR(
          depositSummary.depositAmount
        )})`,
        col1X,
        y + 20.6
      );
    }

    if (hasInstructions) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(...textMutedRgb);
      doc.text(paymentInstructions.slice(0, 115), col1X, y + 25.5);
    }

    if (showPayQr && upiQrDataUrl) {
      try {
        doc.addImage(
          upiQrDataUrl,
          inferImageFormat(upiQrDataUrl),
          margin + contentW - 18.5,
          y + 6.2,
          14.5,
          14.5,
          undefined,
          'FAST'
        );
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.setTextColor(7, 131, 75);
        doc.text('PAYMENT QR', margin + contentW - 11.2, y + 22.7, { align: 'center' });
      } catch {
        // ignore
      }
    }
  }

  const safeFileName = `${(invoice.invoiceNumber || 'KitchKraft_Tax_Invoice').replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
  doc.save(safeFileName);
}
