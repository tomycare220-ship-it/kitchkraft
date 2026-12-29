import { Product, WebsiteSettings } from '../types';

// jsPDF + jspdf-autotable are ~350 KB and only needed when a customer actually
// downloads a spec sheet — loaded on demand so they are never in the initial bundle.
async function loadPdfLibs(): Promise<{
  jsPDF: typeof import('jspdf').default;
  autoTable: typeof import('jspdf-autotable').default;
}> {
  const [jspdfMod, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return {
    jsPDF: jspdfMod.default,
    autoTable: autoTableMod.default,
  };
}

const NAVY_RGB: [number, number, number] = [11, 45, 92]; // #0B2D5C
const EMERALD_RGB: [number, number, number] = [7, 131, 75]; // #07834B
const GOLD_RGB: [number, number, number] = [200, 155, 60]; // #C89B3C
const SLATE_TEXT: [number, number, number] = [30, 41, 59];
const MUTED_TEXT: [number, number, number] = [100, 116, 139];
const BORDER_LIGHT: [number, number, number] = [226, 232, 240];

export interface ProductSpecRow {
  label: string;
  value: string;
}

export function buildProductSpecRows(product: Product): ProductSpecRow[] {
  const rows: ProductSpecRow[] = [];
  const seenLabels = new Set<string>();

  const pushUnique = (label: string, value: string | undefined | null) => {
    const cleanLabel = label.trim();
    const cleanValue = String(value ?? '').trim();
    if (!cleanLabel || !cleanValue) return;
    const key = cleanLabel.toLowerCase();
    if (seenLabels.has(key)) return;
    seenLabels.add(key);
    rows.push({ label: cleanLabel, value: cleanValue });
  };

  pushUnique('SKU Code', product.sku);
  pushUnique('Model Number', product.modelNumber);
  pushUnique('Equipment Category', product.categoryName);
  pushUnique('Machinery Range', product.subcategory);
  pushUnique('HSN Code', product.hsnCode);
  pushUnique('Material / Fabrication', product.materialGrade);
  pushUnique('Dimensions', product.dimensions);
  pushUnique('Sheet Gauge / Thickness', product.sheetThickness);
  pushUnique('Rated Capacity', product.capacity);
  pushUnique('Motor Power', product.motorPower);
  pushUnique('Power Supply', product.powerSupply);
  if (!product.powerSupply?.trim()) {
    pushUnique('Power / Fuel Type', product.powerFuelType);
  }
  pushUnique('Machine Weight', product.weight);
  pushUnique(
    'Warranty',
    product.warranty?.trim() || (product.warrantyMonths ? `${product.warrantyMonths} Months Manufacturer Warranty` : '')
  );
  pushUnique('Availability', product.availability);

  Object.entries(product.specifications || {}).forEach(([k, v]) => {
    pushUnique(k, v);
  });

  return rows;
}

export function buildSpecPdfFilename(product: Product): string {
  const identifier = (product.modelNumber || product.sku || product.name || 'Equipment')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `KitchKraft-SpecSheet-${identifier || 'Equipment'}.pdf`;
}

async function loadImageDataUrlForPdf(
  url?: string
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' } | null> {
  if (!url || typeof window === 'undefined' || typeof document === 'undefined') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:image/png')) {
    return { dataUrl: trimmed, format: 'PNG' };
  }
  if (trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/jpg')) {
    return { dataUrl: trimmed, format: 'JPEG' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 300) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve({ dataUrl, format: 'JPEG' });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = trimmed;
  });
}

function formatInrPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `INR ${safe.toLocaleString('en-IN')}`;
}

export async function downloadProductSpecSheetPdf(
  product: Product,
  options?: {
    imageSrc?: string;
    settings?: Partial<WebsiteSettings>;
  }
): Promise<string> {
  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageWidth - margin * 2;
  const settings = options?.settings;
  let y = 14;

  // 1. Official KitchKraft Header Banner
  doc.setFillColor(...NAVY_RGB);
  doc.rect(margin, y, contentW, 25, 'F');

  doc.setFillColor(...GOLD_RGB);
  doc.rect(margin, y + 25, contentW, 1.3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(settings?.companyName || 'KITCHKRAFT INDUSTRIES PVT. LTD.', margin + 4.5, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `GSTIN: ${settings?.gstin || '10AAJCK7521N1ZF'}  |  ${settings?.phone || '+91 9431892187'}  |  ${settings?.email || 'officekitchkraft@gmail.com'}`,
    margin + 4.5,
    y + 14.5
  );
  const addressLine = (
    settings?.manufacturingUnitAddress ||
    settings?.address ||
    'Harprasad, Jandaha, Vaishali, Bihar 844505 | Corporate Office: Anishabad, Patna'
  ).slice(0, 96);
  doc.text(addressLine, margin + 4.5, y + 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('PRODUCT SPECIFICATION SHEET', pageWidth - margin - 4.5, y + 9.5, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(254, 240, 138);
  doc.text(`SKU: ${product.sku || 'N/A'}`, pageWidth - margin - 4.5, y + 15.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(226, 232, 240);
  const issuedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.text(`Generated: ${issuedDate}`, pageWidth - margin - 4.5, y + 20.5, { align: 'right' });

  y += 31;

  // 2. Equipment Hero Summary (Optional Photo + Key Commercial Details)
  const imageSource = options?.imageSrc || product.images?.[0] || product.thumbnailUrl;
  const loadedImage = await loadImageDataUrlForPdf(imageSource);

  const heroBoxHeight = loadedImage ? 48 : 34;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.roundedRect(margin, y, contentW, heroBoxHeight, 2, 2, 'FD');

  let textStartX = margin + 4.5;
  let textMaxW = contentW - 9;

  if (loadedImage) {
    const imgW = 46;
    const imgH = 40;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(margin + 4, y + 4, imgW, imgH, 1.5, 1.5, 'FD');
    try {
      doc.addImage(loadedImage.dataUrl, loadedImage.format, margin + 5, y + 5, imgW - 2, imgH - 2);
    } catch {
      // Ignore image insertion edge cases cleanly
    }
    textStartX = margin + imgW + 9;
    textMaxW = contentW - imgW - 13;
  }

  doc.setTextColor(...EMERALD_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const categoryBadge = [product.categoryName, product.hsnCode ? `HSN: ${product.hsnCode}` : '']
    .filter(Boolean)
    .join('  |  ')
    .toUpperCase();
  doc.text(categoryBadge, textStartX, y + 8);

  doc.setTextColor(...NAVY_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const wrappedTitle = doc.splitTextToSize(product.name || 'Commercial Kitchen Equipment', textMaxW);
  doc.text(wrappedTitle.slice(0, 2), textStartX, y + 14.5);

  const afterTitleY = y + 14.5 + Math.min(wrappedTitle.length, 2) * 5.2;

  doc.setTextColor(...MUTED_TEXT);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  const modelLine = [
    product.sku ? `SKU: ${product.sku}` : '',
    product.modelNumber ? `Model: ${product.modelNumber}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  doc.text(modelLine, textStartX, afterTitleY + 1);

  const isQuotationMode =
    Boolean(product.isQuotationOnly) ||
    product.purchaseMode === 'price_on_request' ||
    product.purchaseMode === 'request_quote' ||
    !product.price ||
    product.price <= 0;

  const effectivePrice =
    !isQuotationMode &&
    typeof product.discountPrice === 'number' &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price
      ? product.discountPrice
      : !isQuotationMode && product.discountPercent
      ? Math.round(product.price * (1 - product.discountPercent / 100))
      : product.price;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...SLATE_TEXT);
  if (isQuotationMode) {
    doc.text('Price on Request (Custom Factory Quotation)', textStartX, afterTitleY + 8);
  } else {
    doc.text(
      `${formatInrPlain(effectivePrice)}  (+ ${product.gstRate || 18}% GST Applicable)`,
      textStartX,
      afterTitleY + 8
    );
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...EMERALD_RGB);
  doc.text(
    `Status: ${product.availability || 'In Factory Stock'}  |  Warranty: ${product.warrantyMonths || 12} Months`,
    textStartX,
    afterTitleY + 13.5
  );

  y += heroBoxHeight + 6;

  // 3. Overview / Description
  const descText = (product.description || product.shortDescription || '').trim();
  if (descText) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY_RGB);
    doc.text('EQUIPMENT OVERVIEW', margin, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_TEXT);
    const descLines = doc.splitTextToSize(descText, contentW);
    doc.text(descLines, margin, y);
    y += descLines.length * 4.2 + 5;
  }

  // 4. Technical Specifications & Construction Table
  const specRows = buildProductSpecRows(product);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY_RGB);
  doc.text('TECHNICAL SPECIFICATIONS & CONSTRUCTION', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: {
      fillColor: NAVY_RGB,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 3,
    },
    styles: {
      fontSize: 8.5,
      textColor: SLATE_TEXT,
      cellPadding: 2.8,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 62, textColor: NAVY_RGB },
      1: { cellWidth: contentW - 62 },
    },
    head: [['Specification Parameter', 'Standard Factory Specification']],
    body:
      specRows.length > 0
        ? specRows.map((row) => [row.label, row.value])
        : [
            [
              'Custom Engineering',
              'Dimensions, material grade (AISI 304 / heavy-duty MS), and production capacity engineered to client specification.',
            ],
          ],
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || y + 30) + 7;

  // 5. Factory Quality & Dispatch Notes
  const assuranceY = finalY > pageHeight - 42 ? (doc.addPage(), 18) : finalY;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(margin, assuranceY, contentW, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...EMERALD_RGB);
  doc.text('KITCHKRAFT FACTORY ASSURANCE & DISPATCH TERMS', margin + 4, assuranceY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(
    `• ${product.warrantyMonths || 12} Months comprehensive manufacturer warranty on SS 304 fabrication & core components.`,
    margin + 4,
    assuranceY + 11.2
  );
  doc.text(
    '• Pan-India heavy-duty wooden crate dispatch with GST Tax Invoice (Input Tax Credit eligible). Specifications subject to engineering improvements.',
    margin + 4,
    assuranceY + 16
  );

  // 6. Footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(
      `www.kitchkraft.in  |  Sales & Technical Support: ${settings?.phone || '+91 9431892187'}  |  ${settings?.email || 'officekitchkraft@gmail.com'}`,
      margin,
      pageHeight - 8.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, { align: 'right' });
  }

  const filename = buildSpecPdfFilename(product);
  doc.save(filename);
  return filename;
}
