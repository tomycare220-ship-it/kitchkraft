// jsPDF + jspdf-autotable (~350 KB) are loaded on demand only when a PDF is exported.
type JsPdfCtor = typeof import('jspdf').jsPDF;
type AutoTableFn = typeof import('jspdf-autotable').default;
async function loadPdfLibs(): Promise<{ jsPDF: JsPdfCtor; autoTable: AutoTableFn }> {
  const [jspdfMod, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF: jspdfMod.jsPDF, autoTable: autoTableMod.default };
}
import {
  PlacedEquipmentItem,
  PlannerCustomShape,
  PlannerUnit,
  PlannerUtilityRoute,
  RoomConfig,
} from '../types';
import { formatArea, formatLength, roundTo } from './plannerMath';
import { CadValidationSummary, computeUtilityRouteMetrics, getUtilityPointMeta } from './plannerCad';

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function safeFileName(name: string): string {
  return (name || 'kitchkraft-layout').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
}

export function exportDataUrlPng(dataUrl: string, filename: string) {
  triggerDownload(dataUrl, filename);
}

export async function export2DBlueprintPdf(params: {
  designName: string;
  room: RoomConfig;
  unit: PlannerUnit;
  plan2dDataUrl: string;
  utilityOnly?: boolean;
}) {
  const { designName, room, unit, plan2dDataUrl, utilityOnly } = params;
  const { jsPDF } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `KITCHKRAFT INDUSTRIES PVT. LTD. — ${designName}${utilityOnly ? ' (UTILITY LAYOUT)' : ' (2D CAD PLAN)'}`,
    12,
    10
  );
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Room: ${formatLength(room.lengthM, unit)} × ${formatLength(room.widthM, unit)} × ${formatLength(room.heightM, unit)} | Floor Area: ${formatArea(room.lengthM * room.widthM, unit)}`,
    12,
    16
  );
  doc.addImage(plan2dDataUrl, 'PNG', 10, 24, 277, 174);
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8);
  doc.text(
    'Indicative commercial kitchen CAD drawing. Final civil, MEP, gas, and exhaust compliance must be verified by qualified site engineers.',
    12,
    204
  );
  doc.save(`${safeFileName(designName)}-${utilityOnly ? 'utility-layout' : '2d-plan'}.pdf`);
}

export function exportEquipmentListCsv(params: {
  designName: string;
  items: PlacedEquipmentItem[];
  customShapes: PlannerCustomShape[];
  unit: PlannerUnit;
}) {
  const { designName, items, customShapes, unit } = params;
  const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const rows: string[] = [
    ['Type', 'Sr No', 'Name', 'Category / Shape', 'Length', 'Width / Depth', 'Height', 'X Pos', 'Z Pos', 'Rotation (deg)', 'Specs / Notes']
      .map(escapeCsv)
      .join(','),
  ];

  items.forEach((it, idx) => {
    rows.push(
      [
        'KitchKraft Equipment',
        idx + 1,
        it.productName,
        it.plannerCategory,
        formatLength(it.lengthM, unit),
        formatLength(it.widthM, unit),
        formatLength(it.heightM, unit),
        formatLength(it.xM, unit),
        formatLength(it.zM, unit),
        it.rotationDeg,
        it.dimensionSource || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  customShapes.forEach((sh, idx) => {
    rows.push(
      [
        'Custom Site Fabrication',
        idx + 1,
        sh.name,
        sh.shapeType,
        formatLength(sh.lengthM, unit),
        formatLength(sh.widthM, unit),
        formatLength(sh.heightM, unit),
        formatLength(sh.xM, unit),
        formatLength(sh.zM, unit),
        sh.rotationDeg,
        `${sh.material}${sh.description ? ` — ${sh.description}` : ''}`,
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${safeFileName(designName)}-equipment-list.csv`);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportCompleteProjectReportPdf(params: {
  designName: string;
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  customShapes: PlannerCustomShape[];
  utilityRoutes: PlannerUtilityRoute[];
  validation: CadValidationSummary;
  unit: PlannerUnit;
  plan2dDataUrl?: string | null;
  preview3dDataUrl?: string | null;
  utility2dDataUrl?: string | null;
}) {
  const {
    designName,
    room,
    items,
    customShapes,
    utilityRoutes,
    validation,
    unit,
    plan2dDataUrl,
    preview3dDataUrl,
    utility2dDataUrl,
  } = params;

  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Cover Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('KITCHKRAFT INDUSTRIES PVT. LTD.', 14, 12);
  doc.setFontSize(11);
  doc.text(`3D Commercial Kitchen Setup Project Report — ${designName}`, 14, 20);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Generated: ${new Date().toLocaleDateString()} | Room: ${formatLength(room.lengthM, unit)} × ${formatLength(room.widthM, unit)} × ${formatLength(room.heightM, unit)} (${formatArea(room.lengthM * room.widthM, unit)})`,
    14,
    26
  );

  let y = 36;
  if (plan2dDataUrl) {
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('1. 2D CAD Floor Plan', 14, y);
    y += 3;
    doc.addImage(plan2dDataUrl, 'PNG', 14, y, 182, 112);
    y += 118;
  }

  if (preview3dDataUrl) {
    if (y > 180) {
      doc.addPage();
      y = 18;
    }
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('2. 3D Perspective Render', 14, y);
    y += 3;
    doc.addImage(preview3dDataUrl, 'PNG', 14, y, 182, 102);
    y += 108;
  }

  // Equipment & Custom Shapes Schedule
  doc.addPage();
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Equipment & Custom Fabrication Schedule', 14, 18);

  autoTable(doc, {
    startY: 23,
    head: [['#', 'Item Name', 'Type / Category', 'Dimensions (L×W×H)', 'Pos (X, Z)', 'Rot']],
    body: [
      ...items.map((it, i) => [
        String(i + 1),
        it.productName,
        it.plannerCategory,
        `${formatLength(it.lengthM, unit)} × ${formatLength(it.widthM, unit)} × ${formatLength(it.heightM, unit)}`,
        `${formatLength(it.xM, unit)}, ${formatLength(it.zM, unit)}`,
        `${it.rotationDeg}°`,
      ]),
      ...customShapes.map((sh, i) => [
        `C${i + 1}`,
        sh.name,
        `Custom: ${sh.shapeType}`,
        `${formatLength(sh.lengthM, unit)} × ${formatLength(sh.widthM, unit)} × ${formatLength(sh.heightM, unit)}`,
        `${formatLength(sh.xM, unit)}, ${formatLength(sh.zM, unit)}`,
        `${sh.rotationDeg}°`,
      ]),
    ],
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  // MEP Utility Schedule
  const afterEquipY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 100;
  let uY = afterEquipY + 12;
  if (uY > 230) {
    doc.addPage();
    uY = 18;
  }
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('4. MEP Utility Lines & Connection Points Schedule', 14, uY);

  autoTable(doc, {
    startY: uY + 5,
    head: [['Type', 'Label / Name', 'Size / Spec', 'Elevation', 'Total Length / Coords']],
    body: [
      ...utilityRoutes.map((r) => {
        const m = computeUtilityRouteMetrics(r.points);
        const sizeStr =
          r.routeType === 'exhaust_duct' || r.routeType === 'fresh_air'
            ? `${r.ductWidthMm || 400}×${r.ductHeightMm || 280} mm duct`
            : `Ø${r.diameterMm || 32} mm${r.slopePercent ? ` (${r.slopePercent}% slope)` : ''}`;
        return [
          r.routeType.replace(/_/g, ' ').toUpperCase(),
          r.name,
          sizeStr,
          formatLength(r.elevationM, unit),
          `${formatLength(m.totalLengthM, unit)} (${m.bendCount} bends)`,
        ];
      }),
      ...(room.utilities || []).map((u) => {
        const meta = getUtilityPointMeta(u.type);
        return [
          `POINT: ${meta.label}`,
          u.label || meta.shortTag,
          u.diameterMm ? `Ø${u.diameterMm} mm` : meta.mount,
          formatLength(u.elevationM ?? meta.defaultElevationM, unit),
          `X:${formatLength(u.xM, unit)}, Z:${formatLength(u.zM, unit)}`,
        ];
      }),
    ],
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 138] },
  });

  if (utility2dDataUrl) {
    doc.addPage();
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('5. Dedicated MEP Utility Layout', 14, 18);
    doc.addImage(utility2dDataUrl, 'PNG', 14, 24, 182, 114);
  }

  // Design Validation Summary
  doc.addPage();
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('6. Site Validation & Clash Check Summary', 14, 18);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(doc.splitTextToSize(validation.disclaimer, 182), 14, 25);

  autoTable(doc, {
    startY: 38,
    head: [['Severity', 'Check Code', 'Finding']],
    body:
      validation.issues.length > 0
        ? validation.issues.map((iss) => [iss.severity.toUpperCase(), iss.code, iss.message])
        : [['PASS', 'ALL_CLEAR', 'No clashes or warnings detected under configured layout rules.']],
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  // Architectural Openings & Pillars Summary
  const afterValY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 110;
  autoTable(doc, {
    startY: Math.min(afterValY + 10, 220),
    head: [['Site Element', 'Label', 'Location / Wall', 'Dimensions']],
    body: [
      ...(room.openings || []).map((op) => [
        op.subType || op.type,
        op.label || op.type,
        `${op.wall.toUpperCase()} wall @ ${formatLength(op.offsetM, unit)}`,
        `${formatLength(op.widthM, unit)} W × ${formatLength(op.heightM, unit)} H`,
      ]),
      ...(room.pillars || []).map((p) => [
        `${p.kind || 'pillar'} (${p.shape || 'square'})`,
        p.label || 'Pillar',
        `X:${formatLength(p.xM, unit)}, Z:${formatLength(p.zM, unit)}`,
        `${formatLength(p.widthM, unit)} × ${formatLength(p.depthM, unit)} × ${formatLength(p.heightM ?? room.heightM, unit)}`,
      ]),
      ...(room.customWalls || []).map((w) => [
        `Custom Wall (${w.wallType})`,
        w.label || 'Wall',
        `(${roundTo(w.x1M, 2)}, ${roundTo(w.z1M, 2)}) → (${roundTo(w.x2M, 2)}, ${roundTo(w.z2M, 2)})`,
        `Len ${formatLength(Math.hypot(w.x2M - w.x1M, w.z2M - w.z1M), unit)} × H ${formatLength(w.heightM, unit)}`,
      ]),
    ],
    styles: { fontSize: 8 },
    headStyles: { fillColor: [51, 65, 85] },
  });

  doc.save(`${safeFileName(designName)}-complete-project-report.pdf`);
}
