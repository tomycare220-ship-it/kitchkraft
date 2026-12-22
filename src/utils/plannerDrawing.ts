/**
 * Professional CAD Drawing Pen geometry engine for the 3D Kitchen Setup Planner.
 *
 * Pure, testable helpers: tool metadata, exact geometry construction (straight
 * lines, circles, arcs, rectangles, polygons), snapping, numeric measurement
 * conversion, and conversion of wall drawings to real 3D wall geometry.
 */
import type {
  PlannerDrawing,
  PlannerDrawingKind,
  PlannerDrawingStyle,
  PlannerDrawPresetId,
  PlannerDrawToolId,
  PlannerSnapSettings,
  PlannerUnit,
  RoomConfig,
  RoomCustomWall,
} from '../types';
import { clamp, roundTo, unitToMetres } from './plannerMath';

export interface Point2 {
  xM: number;
  zM: number;
}

export interface DrawToolMeta {
  id: PlannerDrawToolId;
  label: string;
  description: string;
  group: 'basic' | 'cad';
  /** Number of clicks required: 1 = drag, 2 = two-point, 'multi' = polyline-like. */
  points: 2 | 3 | 'multi';
  kind: PlannerDrawingKind;
  /** Whether the contour closes automatically. */
  closed?: boolean;
}

export const DRAWING_PEN_TOOLS: DrawToolMeta[] = [
  { id: 'pen_freehand', label: 'Freehand Pen', description: 'Draw freely with the cursor', group: 'basic', points: 'multi', kind: 'freehand' },
  { id: 'pen_line', label: 'Straight Line', description: 'Perfectly straight line (Shift = 45°/ortho)', group: 'basic', points: 2, kind: 'line' },
  { id: 'pen_polyline', label: 'Polyline', description: 'Connected straight segments (double-click/Enter to finish)', group: 'basic', points: 'multi', kind: 'polyline' },
  { id: 'pen_rectangle', label: 'Rectangle', description: 'Accurate 90° rectangle', group: 'basic', points: 2, kind: 'rectangle', closed: true },
  { id: 'pen_square', label: 'Square', description: 'Equal-length sides', group: 'basic', points: 2, kind: 'rectangle', closed: true },
  { id: 'pen_circle', label: 'Circle', description: 'Click centre, move for radius, click to finish', group: 'basic', points: 2, kind: 'circle', closed: true },
  { id: 'pen_ellipse', label: 'Ellipse', description: 'Draw oval shapes', group: 'basic', points: 2, kind: 'ellipse', closed: true },
  { id: 'pen_arc', label: 'Arc', description: 'Centre → start point → end point', group: 'basic', points: 3, kind: 'arc' },
  { id: 'pen_curve', label: 'Curve', description: 'Smooth curved line through points', group: 'basic', points: 'multi', kind: 'curve' },
  { id: 'pen_polygon', label: 'Polygon', description: 'Triangle, pentagon, hexagon or custom polygon', group: 'basic', points: 'multi', kind: 'polygon', closed: true },

  { id: 'pen_wall', label: 'Wall Pen', description: 'Draw kitchen walls with adjustable thickness (3D)', group: 'cad', points: 2, kind: 'wall' },
  { id: 'pen_partition', label: 'Partition Line', description: 'Create room partitions (3D)', group: 'cad', points: 2, kind: 'wall' },
  { id: 'pen_dimension', label: 'Dimension Line', description: 'Show accurate measurements', group: 'cad', points: 2, kind: 'dimension' },
  { id: 'pen_parallel', label: 'Parallel Line', description: 'Draw parallel lines with specified spacing', group: 'cad', points: 2, kind: 'line' },
  { id: 'pen_offset', label: 'Offset Drawing', description: 'Create a parallel copy at a specified distance', group: 'cad', points: 2, kind: 'line' },
  { id: 'pen_centerline', label: 'Center Line', description: 'Draw centre / reference lines', group: 'cad', points: 2, kind: 'centerline' },
  { id: 'pen_guideline', label: 'Guide Line', description: 'Temporary alignment guides (reference only)', group: 'cad', points: 2, kind: 'guideline' },
  { id: 'pen_doorswing', label: 'Door Swing Arc', description: 'Accurate door-opening arc (hinge → latch → swing)', group: 'cad', points: 3, kind: 'doorswing' },
  { id: 'pen_customshape', label: 'Custom Shape', description: 'Create custom closed shapes', group: 'cad', points: 'multi', kind: 'polygon', closed: true },
];

export const DRAW_TOOL_META: Record<PlannerDrawToolId, DrawToolMeta> = DRAWING_PEN_TOOLS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<PlannerDrawToolId, DrawToolMeta>
);

export interface DrawPreset {
  id: PlannerDrawPresetId;
  label: string;
  style: PlannerDrawingStyle;
}

export const DRAWING_STYLE_PRESETS: DrawPreset[] = [
  { id: 'wall', label: 'Wall Line', style: { strokeColor: '#0f172a', strokeWidthMm: 3, strokeStyle: 'solid', opacity: 1, lineCap: 'round', presetId: 'wall' } },
  { id: 'partition', label: 'Partition Line', style: { strokeColor: '#475569', strokeWidthMm: 2, strokeStyle: 'solid', opacity: 1, lineCap: 'round', presetId: 'partition' } },
  { id: 'measurement', label: 'Measurement Line', style: { strokeColor: '#1e3a8a', strokeWidthMm: 1, strokeStyle: 'solid', opacity: 1, lineCap: 'butt', presetId: 'measurement' } },
  { id: 'electrical', label: 'Electrical', style: { strokeColor: '#f97316', strokeWidthMm: 1.5, strokeStyle: 'dashed', opacity: 1, lineCap: 'round', presetId: 'electrical' } },
  { id: 'water', label: 'Water', style: { strokeColor: '#2563eb', strokeWidthMm: 1.5, strokeStyle: 'solid', opacity: 1, lineCap: 'round', presetId: 'water' } },
  { id: 'gas', label: 'Gas', style: { strokeColor: '#eab308', strokeWidthMm: 1.5, strokeStyle: 'dashed', opacity: 1, lineCap: 'round', presetId: 'gas' } },
  { id: 'exhaust', label: 'Exhaust', style: { strokeColor: '#16a34a', strokeWidthMm: 2, strokeStyle: 'dotted', opacity: 1, lineCap: 'round', presetId: 'exhaust' } },
  { id: 'annotation', label: 'Annotation', style: { strokeColor: '#7c3aed', strokeWidthMm: 0.75, strokeStyle: 'solid', opacity: 1, lineCap: 'round', presetId: 'annotation' } },
  { id: 'custom', label: 'Custom', style: { strokeColor: '#dc2626', strokeWidthMm: 1.5, strokeStyle: 'solid', opacity: 1, lineCap: 'round', presetId: 'custom' } },
];

export const DEFAULT_DRAWING_STYLE: PlannerDrawingStyle = {
  strokeColor: '#0f172a',
  strokeWidthMm: 1.5,
  strokeStyle: 'solid',
  opacity: 1,
  fillColor: '#93c5fd',
  fillTransparent: true,
  lineCap: 'round',
  presetId: 'custom',
};

export function getDrawingPreset(id: PlannerDrawPresetId): DrawPreset {
  return DRAWING_STYLE_PRESETS.find((p) => p.id === id) || DRAWING_STYLE_PRESETS[DRAWING_STYLE_PRESETS.length - 1];
}

/** Default style for each tool (sets sensible preset for CAD tools). */
export function getDefaultStyleForTool(tool: PlannerDrawToolId): PlannerDrawingStyle {
  const base = { ...DEFAULT_DRAWING_STYLE };
  switch (tool) {
    case 'pen_wall':
      return { ...getDrawingPreset('wall').style, fillTransparent: true };
    case 'pen_partition':
      return { ...getDrawingPreset('partition').style, fillTransparent: true };
    case 'pen_dimension':
      return { ...getDrawingPreset('measurement').style, fillTransparent: true };
    case 'pen_centerline':
      return { strokeColor: '#dc2626', strokeWidthMm: 1, strokeStyle: 'dashed', opacity: 0.9, fillTransparent: true, lineCap: 'butt', presetId: 'custom' };
    case 'pen_guideline':
      return { strokeColor: '#94a3b8', strokeWidthMm: 0.5, strokeStyle: 'dotted', opacity: 0.9, fillTransparent: true, lineCap: 'butt', presetId: 'annotation' };
    case 'pen_doorswing':
      return { strokeColor: '#16a34a', strokeWidthMm: 1.25, strokeStyle: 'solid', opacity: 1, fillTransparent: true, lineCap: 'round', presetId: 'custom' };
    case 'pen_circle':
    case 'pen_ellipse':
    case 'pen_rectangle':
    case 'pen_square':
    case 'pen_arc':
    case 'pen_curve':
    case 'pen_polygon':
    case 'pen_customshape':
      return { ...base, fillColor: '#93c5fd', fillTransparent: false };
    default:
      return base;
  }
}

// ==========================================
// EXACT GEOMETRY CONSTRUCTION
// ==========================================

/** Constrain a point relative to an origin to horizontal, vertical or 45° multiples. */
export function constrainAngle(from: Point2, to: Point2, stepDeg = 45): Point2 {
  const dx = to.xM - from.xM;
  const dz = to.zM - from.zM;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return { ...to };
  const rawDeg = (Math.atan2(dz, dx) * 180) / Math.PI;
  const snappedDeg = Math.round(rawDeg / stepDeg) * stepDeg;
  const rad = (snappedDeg * Math.PI) / 180;
  return {
    xM: roundTo(from.xM + Math.cos(rad) * dist, 4),
    zM: roundTo(from.zM + Math.sin(rad) * dist, 4),
  };
}

export function distanceBetween(a: Point2, b: Point2): number {
  return Math.hypot(b.xM - a.xM, b.zM - a.zM);
}

export function angleBetween(a: Point2, b: Point2): number {
  const deg = (Math.atan2(b.zM - a.zM, b.xM - a.xM) * 180) / Math.PI;
  return Math.round(deg * 100) / 100;
}

/**
 * Build an exact rectangle/circle/polygon from two corner points with optional
 * snapping to grid. Guarantees 90° corners.
 */
export function buildRectanglePoints(a: Point2, b: Point2): Point2[] {
  const minX = Math.min(a.xM, b.xM);
  const maxX = Math.max(a.xM, b.xM);
  const minZ = Math.min(a.zM, b.zM);
  const maxZ = Math.max(a.zM, b.zM);
  return [
    { xM: roundTo(minX, 4), zM: roundTo(minZ, 4) },
    { xM: roundTo(maxX, 4), zM: roundTo(minZ, 4) },
    { xM: roundTo(maxX, 4), zM: roundTo(maxZ, 4) },
    { xM: roundTo(minX, 4), zM: roundTo(maxZ, 4) },
  ];
}

/** Sample an exact circle as a smooth vector polygon (world points). */
export function buildCirclePoints(center: Point2, radiusM: number, segments = 96): Point2[] {
  const n = Math.max(24, segments);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { xM: roundTo(center.xM + Math.cos(a) * radiusM, 4), zM: roundTo(center.zM + Math.sin(a) * radiusM, 4) };
  });
}

export function buildEllipsePoints(center: Point2, radiusX: number, radiusZ: number, rotationDeg = 0, segments = 96): Point2[] {
  const n = Math.max(24, segments);
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const lx = Math.cos(a) * radiusX;
    const lz = Math.sin(a) * radiusZ;
    return {
      xM: roundTo(center.xM + lx * cos - lz * sin, 4),
      zM: roundTo(center.zM + lx * sin + lz * cos, 4),
    };
  });
}

export function buildArcPoints(center: Point2, radiusM: number, startDeg: number, endDeg: number, segments = 64): Point2[] {
  const sweep = endDeg - startDeg;
  const n = Math.max(8, Math.round(Math.max(1, Math.abs(sweep) / 360) * segments));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((startDeg + (sweep * i) / n) * Math.PI) / 180;
    return { xM: roundTo(center.xM + Math.cos(a) * radiusM, 4), zM: roundTo(center.zM + Math.sin(a) * radiusM, 4) };
  });
}

/** Smooth Catmull-Rom curve sampled through a set of control points. */
export function buildSmoothCurvePoints(ctrl: Point2[], samplesPerSegment = 12): Point2[] {
  if (ctrl.length < 3) return ctrl.map((p) => ({ ...p }));
  const out: Point2[] = [];
  const pts = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.xM + (-p0.xM + p2.xM) * t + (2 * p0.xM - 5 * p1.xM + 4 * p2.xM - p3.xM) * t2 + (-p0.xM + 3 * p1.xM - 3 * p2.xM + p3.xM) * t3);
      const z =
        0.5 *
        (2 * p1.zM + (-p0.zM + p2.zM) * t + (2 * p0.zM - 5 * p1.zM + 4 * p2.zM - p3.zM) * t2 + (-p0.zM + 3 * p1.zM - 3 * p2.zM + p3.zM) * t3);
      out.push({ xM: roundTo(x, 4), zM: roundTo(z, 4) });
    }
  }
  out.push({ ...ctrl[ctrl.length - 1] });
  return out;
}

/** Regular N-gon inscribed in circle (used by polygon tool default mode). */
export function buildRegularPolygon(center: Point2, radiusM: number, sides: number, rotationDeg = -90): Point2[] {
  const n = Math.max(3, Math.round(sides));
  const start = (rotationDeg * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2;
    return { xM: roundTo(center.xM + Math.cos(a) * radiusM, 4), zM: roundTo(center.zM + Math.sin(a) * radiusM, 4) };
  });
}

/** Door swing arc: hinge point, latch point (radius), and opening sweep. */
export function buildDoorSwing(hinge: Point2, latch: Point2, swingTo: Point2): { radiusM: number; startDeg: number; endDeg: number; points: Point2[] } {
  const radiusM = distanceBetween(hinge, latch);
  const startDeg = angleBetween(hinge, swingTo);
  const endDeg = angleBetween(hinge, latch);
  return { radiusM, startDeg, endDeg, points: buildArcPoints(hinge, radiusM, startDeg, endDeg) };
}

/** Parallel line offset from p1→p2 by a distance (metres). Positive = left side. */
export function buildParallelLine(p1: Point2, p2: Point2, offsetM: number): [Point2, Point2] {
  const dx = p2.xM - p1.xM;
  const dz = p2.zM - p1.zM;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;
  return [
    { xM: roundTo(p1.xM + nx * offsetM, 4), zM: roundTo(p1.zM + nz * offsetM, 4) },
    { xM: roundTo(p2.xM + nx * offsetM, 4), zM: roundTo(p2.zM + nz * offsetM, 4) },
  ];
}

// ==========================================
// SNAPPING
// ==========================================

export interface SnapResult {
  xM: number;
  zM: number;
  snapped: boolean;
  guideX?: number;
  guideZ?: number;
  nearEndpoint?: boolean;
}

/**
 * Snap a raw pointer position using grid, endpoint, midpoint, centre, edge and
 * alignment logic. Ctrl disables snapping.
 */
export function snapDrawingPoint(
  raw: Point2,
  opts: {
    snapSettings: PlannerSnapSettings;
    disableSnap?: boolean;
    existingPoints?: Point2[];
    centers?: Point2[];
    shapes?: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
    alignTo?: Point2 | null;
    room: RoomConfig;
  }
): SnapResult {
  const { snapSettings, disableSnap, existingPoints = [], centers = [], shapes = [], alignTo, room } = opts;
  if (disableSnap || !snapSettings.enabled) {
    return { xM: clamp(raw.xM, 0, room.lengthM), zM: clamp(raw.zM, 0, room.widthM), snapped: false };
  }

  const threshold = 0.18; // metres snap radius
  let best: SnapResult = { xM: raw.xM, zM: raw.zM, snapped: false };
  let bestDist = threshold;

  // Endpoint / vertex snapping
  for (const p of existingPoints) {
    const d = Math.hypot(p.xM - raw.xM, p.zM - raw.zM);
    if (d < bestDist) {
      bestDist = d;
      best = { xM: p.xM, zM: p.zM, snapped: true, nearEndpoint: true };
    }
  }

  // Centre snapping
  for (const c of centers) {
    const d = Math.hypot(c.xM - raw.xM, c.zM - raw.zM);
    if (d < bestDist) {
      bestDist = d;
      best = { xM: c.xM, zM: c.zM, snapped: true };
    }
  }

  // Room corners & wall snapping
  if (snapSettings.snapToCorner) {
    const corners: Point2[] = [
      { xM: 0, zM: 0 },
      { xM: room.lengthM, zM: 0 },
      { xM: 0, zM: room.widthM },
      { xM: room.lengthM, zM: room.widthM },
    ];
    for (const c of corners) {
      const d = Math.hypot(c.xM - raw.xM, c.zM - raw.zM);
      if (d < bestDist) {
        bestDist = d;
        best = { xM: c.xM, zM: c.zM, snapped: true };
      }
    }
  }
  if (snapSettings.snapToWall) {
    const dists = [
      { d: Math.abs(raw.zM), x: raw.xM, z: 0 },
      { d: Math.abs(raw.zM - room.widthM), x: raw.xM, z: room.widthM },
      { d: Math.abs(raw.xM), x: 0, z: raw.zM },
      { d: Math.abs(raw.xM - room.lengthM), x: room.lengthM, z: raw.zM },
    ];
    for (const w of dists) {
      if (w.d < bestDist && w.d < 0.12) {
        bestDist = w.d;
        best = { xM: w.x, zM: w.z, snapped: true };
      }
    }
  }

  // Alignment guide snapping (same X or Z as previous point)
  if (alignTo) {
    if (Math.abs(raw.xM - alignTo.xM) < 0.1) {
      best = { xM: alignTo.xM, zM: raw.zM, snapped: true, guideZ: alignTo.zM };
      return finalizeSnap(best, snapSettings, raw);
    }
    if (Math.abs(raw.zM - alignTo.zM) < 0.1) {
      best = { xM: raw.xM, zM: alignTo.zM, snapped: true, guideX: alignTo.xM };
      return finalizeSnap(best, snapSettings, raw);
    }
  }

  // Edge snapping: project onto nearest bounding-box edge
  if (snapSettings.snapToEdge || snapSettings.snapToCenter) {
    for (const s of shapes) {
      const edges = [
        { x: s.minX, z: clamp(raw.zM, s.minZ, s.maxZ) },
        { x: s.maxX, z: clamp(raw.zM, s.minZ, s.maxZ) },
        { x: clamp(raw.xM, s.minX, s.maxX), z: s.minZ },
        { x: clamp(raw.xM, s.minX, s.maxX), z: s.maxZ },
      ];
      for (const e of edges) {
        const d = Math.hypot(e.x - raw.xM, e.z - raw.zM);
        if (d < bestDist && snapSettings.snapToEdge) {
          bestDist = d;
          best = { xM: e.x, zM: e.z, snapped: true };
        }
      }
      if (snapSettings.snapToCenter) {
        const cx = (s.minX + s.maxX) / 2;
        const cz = (s.minZ + s.maxZ) / 2;
        const d = Math.hypot(cx - raw.xM, cz - raw.zM);
        if (d < Math.min(bestDist, 0.14)) {
          bestDist = d;
          best = { xM: cx, zM: cz, snapped: true };
        }
      }
    }
  }

  // Grid fallback
  if (!best.snapped && snapSettings.snapToGrid) {
    const g = Math.min(snapSettings.gridSizeM || 0.25, 0.5);
    best = {
      xM: roundTo(Math.round(raw.xM / g) * g, 3),
      zM: roundTo(Math.round(raw.zM / g) * g, 3),
      snapped: true,
    };
  }

  return finalizeSnap(best, snapSettings, raw);
}

function finalizeSnap(s: SnapResult, snapSettings: PlannerSnapSettings, _raw: Point2): SnapResult {
  let xM = s.xM;
  let zM = s.zM;
  if (!s.snapped && snapSettings.snapToGrid) {
    const g = Math.min(snapSettings.gridSizeM || 0.25, 0.5);
    xM = Math.round(xM / g) * g;
    zM = Math.round(zM / g) * g;
  }
  return { ...s, xM: roundTo(xM, 4), zM: roundTo(zM, 4), guideX: undefined, guideZ: undefined };
}

/** Convert a numeric measurement entered by the user into metres using the planner unit. */
export function measurementToMetres(value: number, unit: PlannerUnit): number {
  return unitToMetres(value, unit);
}

// ==========================================
// WALL DRAWING -> 3D WALL GEOMETRY
// ==========================================

/**
 * Convert every wall/partition drawing flagged for 3D extrusion into real
 * RoomCustomWall entries (rendered by the existing 3D engine).
 */
export function drawingsToCustomWalls(drawings: PlannerDrawing[]): RoomCustomWall[] {
  const walls: RoomCustomWall[] = [];
  for (const d of drawings) {
    if (d.hidden || !d.extruded3D) continue;
    if (d.kind !== 'wall') continue;
    if (!d.points || d.points.length < 2) continue;
    for (let i = 0; i < d.points.length - 1; i++) {
      const a = d.points[i];
      const b = d.points[i + 1];
      if (distanceBetween(a, b) < 0.05) continue;
      walls.push({
        id: `drwall-${d.id}-${i}`,
        label: d.name || (d.style.presetId === 'partition' ? 'Partition Wall' : 'Drawn Wall'),
        wallType: d.style.presetId === 'partition' ? 'partition' : 'custom',
        x1M: a.xM,
        z1M: a.zM,
        x2M: b.xM,
        z2M: b.zM,
        thicknessM: d.thicknessM ?? 0.12,
        heightM: d.heightM ?? 3.0,
        elevationM: 0,
        layerId: 'walls_structure',
      });
    }
  }
  return walls;
}

/** Bounding box of a drawing's geometry. */
export function getDrawingBounds(d: PlannerDrawing): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of d.points) {
    if (p.xM < minX) minX = p.xM;
    if (p.xM > maxX) maxX = p.xM;
    if (p.zM < minZ) minZ = p.zM;
    if (p.zM > maxZ) maxZ = p.zM;
  }
  if (d.kind === 'circle' || d.kind === 'ellipse') {
    const cx = d.centerXM ?? 0;
    const cz = d.centerZM ?? 0;
    const rx = d.radiusXM ?? d.radiusM ?? 0;
    const rz = d.radiusZM ?? d.radiusM ?? 0;
    minX = Math.min(minX, cx - rx);
    maxX = Math.max(maxX, cx + rx);
    minZ = Math.min(minZ, cz - rz);
    maxZ = Math.max(maxZ, cz + rz);
  }
  return { minX, maxX, minZ, maxZ };
}

/** Return a human readable measurement label for a drawing. */
export function describeDrawing(d: PlannerDrawing, unit: PlannerUnit, formatLen: (m: number, u: PlannerUnit) => string): string {
  switch (d.kind) {
    case 'circle': {
      const r = d.radiusM ?? 0;
      return `R ${formatLen(r, unit)} · Ø ${formatLen(r * 2, unit)}`;
    }
    case 'ellipse':
      return `${formatLen(d.radiusXM ?? 0, unit)} × ${formatLen(d.radiusZM ?? 0, unit)}`;
    case 'arc':
      return `R ${formatLen(d.radiusM ?? 0, unit)} · ${Math.round(Math.abs((d.endAngleDeg ?? 0) - (d.startAngleDeg ?? 0)))}°`;
    case 'rectangle':
    case 'polygon': {
      if (d.points.length >= 2) {
        const b = getDrawingBounds(d);
        return `${formatLen(b.maxX - b.minX, unit)} × ${formatLen(b.maxZ - b.minZ, unit)}`;
      }
      return '';
    }
    default: {
      if (d.points.length >= 2) {
        const len = d.points.reduce((sum, p, i) => (i === 0 ? 0 : sum + distanceBetween(d.points[i - 1], p)), 0);
        return formatLen(len, unit);
      }
      return '';
    }
  }
}

/** Deep clone helper for undo/redo snapshot safety. */
export function cloneDrawings(drawings: PlannerDrawing[]): PlannerDrawing[] {
  return JSON.parse(JSON.stringify(drawings));
}
