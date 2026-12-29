import { CentralPaymentTransaction, WebsiteSettings } from '../types';

// jsPDF + jspdf-autotable (~350 KB) are loaded only when a PDF is actually exported.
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
import { formatInrAmount } from './centralPayment';

const NAVY_RGB: [number, number, number] = [11, 45, 92]; // #0B2D5C
const EMERALD_RGB: [number, number, number] = [7, 131, 75]; // #07834B
const GOLD_RGB: [number, number, number] = [200, 155, 60]; // #C89B3C
const SLATE_TEXT: [number, number, number] = [30, 41, 59];
const MUTED_TEXT: [number, number, number] = [100, 116, 139];

export async function downloadPaymentReceiptPdf(
  tx: CentralPaymentTransaction,
  settings?: Partial<WebsiteSettings>
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentW = pageWidth - margin * 2;
  let y = 15;

  // Header Banner
  doc.setFillColor(...NAVY_RGB);
  doc.rect(margin, y, contentW, 24, 'F');

  doc.setFillColor(...GOLD_RGB);
  doc.rect(margin, y + 24, contentW, 1.2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(settings?.companyName || 'KITCHKRAFT INDUSTRIES PVT. LTD.', margin + 5, y + 9.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `GSTIN: ${settings?.gstin || '10AAKCK2418A1Z1'}  |  ${settings?.phone || '+91 80021 71076'}  |  ${settings?.email || 'info@kitchkraft.in'}`,
    margin + 5,
    y + 15.5
  );
  doc.text(
    (settings?.manufacturingUnitAddress || settings?.address || 'Patna, Bihar, India').slice(0, 95),
    margin + 5,
    y + 20.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    tx.isAdvanceReceipt ? 'ADVANCE PAYMENT RECEIPT' : 'OFFICIAL PAYMENT RECEIPT',
    pageWidth - margin - 5,
    y + 10,
    { align: 'right' }
  );
  doc.setFontSize(8.5);
  doc.setFont('courier', 'bold');
  doc.text(tx.receiptNumber || tx.transactionId, pageWidth - margin - 5, y + 16, {
    align: 'right',
  });
  if (tx.mode === 'test') {
    doc.setTextColor(254, 240, 138);
    doc.text('TEST MODE TRANSACTION', pageWidth - margin - 5, y + 21, { align: 'right' });
  }

  y += 32;

  // Status Banner
  const isVerified = tx.paymentStatus === 'Paid' && tx.verificationStatus !== 'Rejected';
  doc.setFillColor(isVerified ? 236 : 254, isVerified ? 253 : 243, isVerified ? 245 : 199);
  doc.setDrawColor(isVerified ? 7 : 217, isVerified ? 131 : 119, isVerified ? 75 : 6);
  doc.roundedRect(margin, y, contentW, 13, 2, 2, 'FD');

  doc.setTextColor(...(isVerified ? EMERALD_RGB : ([180, 83, 9] as [number, number, number])));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    isVerified
      ? 'PAYMENT VERIFIED & CREDITED TO KITCHKRAFT LEDGER'
      : `STATUS: ${tx.paymentStatus.toUpperCase()} (${tx.verificationStatus.toUpperCase()})`,
    margin + 4,
    y + 8
  );

  doc.setTextColor(...NAVY_RGB);
  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.text(`INR ${formatInrAmount(tx.amount)}`, pageWidth - margin - 4, y + 8.2, {
    align: 'right',
  });

  y += 20;

  // Linked Entity Summary
  const linkedDoc =
    tx.invoiceNumber
      ? `Invoice #${tx.invoiceNumber}`
      : tx.quotationNumber
      ? `Quotation #${tx.quotationNumber} (Advance Receipt)`
      : tx.orderNumber
      ? `Order #${tx.orderNumber}`
      : tx.entityType.toUpperCase();

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: {
      fillColor: NAVY_RGB,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8.5,
      textColor: SLATE_TEXT,
      cellPadding: 3,
    },
    head: [['Receipt Field', 'Recorded Details']],
    body: [
      ['Transaction ID', tx.transactionId],
      ['Official Receipt No.', tx.receiptNumber || 'Pending Verification'],
      ['Linked Document', linkedDoc],
      ['Customer Name', tx.customerName],
      ['Customer Contact', `${tx.customerMobile || '—'}  |  ${tx.customerEmail || '—'}`],
      ['Payment Method', tx.paymentMethodLabel],
      ['Gateway / Channel', `${tx.gateway} (${tx.mode.toUpperCase()} Mode)`],
      ['Amount Received', `Rs. ${formatInrAmount(tx.amount)} (${tx.currency})`],
      ['Payment Date', tx.paymentDate],
      ['UTR / UPI Reference', tx.utrReference || '—'],
      ['Razorpay Order / Payment ID', [tx.razorpayOrderId, tx.razorpayPaymentId].filter(Boolean).join(' / ') || '—'],
      ['Payment Status', tx.paymentStatus],
      ['Verification Status', tx.verificationStatus],
      ['Verified By / Timestamp', tx.verifiedBy ? `${tx.verifiedBy} (${tx.verifiedAt || ''})` : 'Pending Accounts Verification'],
      ...(tx.refundedAmount > 0
        ? [['Refunded Amount / Status', `Rs. ${formatInrAmount(tx.refundedAmount)} (${tx.refundStatus})`]]
        : []),
      ...(tx.remarks ? [['Remarks', tx.remarks]] : []),
    ],
  });

  const finalY = (doc as any).lastAutoTable?.finalY || y + 90;
  let noteY = finalY + 10;

  if (tx.isAdvanceReceipt) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...NAVY_RGB);
    doc.text('Quotation Advance Receipt Notice:', margin, noteY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED_TEXT);
    doc.text(
      'This receipt acknowledges an advance/booking amount against the referenced commercial quotation only. A GST Tax Invoice will be issued separately upon order confirmation and dispatch.',
      margin,
      noteY + 5,
      { maxWidth: contentW }
    );
    noteY += 15;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, noteY + 8, pageWidth - margin, noteY + 8);
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(
    'This is a computer-generated receipt from KitchKraft Industries Central Payment Management System.',
    margin,
    noteY + 13
  );
  doc.text(`Generated on ${new Date().toLocaleString('en-IN')}`, pageWidth - margin, noteY + 13, {
    align: 'right',
  });

  doc.save(`KitchKraft_Receipt_${tx.receiptNumber || tx.transactionId}.pdf`);
}

export async function downloadTransactionsReportPdf(
  transactions: CentralPaymentTransaction[],
  settings?: Partial<WebsiteSettings>,
  filterSummary = 'All Transactions'
): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 12;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(...NAVY_RGB);
  doc.rect(margin, 10, pageWidth - margin * 2, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    `${settings?.companyName || 'KitchKraft Industries Pvt. Ltd.'} — Payment Transactions Register`,
    margin + 4,
    17
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `Scope: ${filterSummary}  |  Records: ${transactions.length}  |  Exported: ${new Date().toLocaleString('en-IN')}`,
    margin + 4,
    22.5
  );

  autoTable(doc, {
    startY: 30,
    margin: { left: margin, right: margin },
    headStyles: { fillColor: NAVY_RGB, fontSize: 7.5 },
    styles: { fontSize: 7, cellPadding: 2 },
    head: [
      [
        'Tx ID',
        'Document',
        'Customer',
        'Method / Gateway',
        'Ref / Razorpay ID',
        'Amount (INR)',
        'Date',
        'Status',
        'Verification',
        'Refund',
        'Verified By',
      ],
    ],
    body: transactions.map((t) => [
      `${t.transactionId}${t.mode === 'test' ? ' [TEST]' : ''}`,
      t.invoiceNumber || t.quotationNumber || t.orderNumber || t.entityType,
      `${t.customerName}\n${t.customerMobile}`,
      `${t.paymentMethodLabel}\n(${t.gateway})`,
      t.razorpayPaymentId || t.utrReference || '—',
      formatInrAmount(t.amount),
      t.paymentDate,
      t.paymentStatus,
      t.verificationStatus,
      t.refundedAmount > 0 ? `${t.refundStatus} (${formatInrAmount(t.refundedAmount)})` : t.refundStatus,
      t.verifiedBy || '—',
    ]),
  });

  doc.save(`KitchKraft_Payment_Ledger_${new Date().toISOString().slice(0, 10)}.pdf`);
}
