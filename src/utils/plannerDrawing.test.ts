import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAWING_PEN_TOOLS,
  DRAWING_STYLE_PRESETS,
  buildArcPoints,
  buildCirclePoints,
  buildDoorSwing,
  buildEllipsePoints,
  buildParallelLine,
  buildRectanglePoints,
  buildRegularPolygon,
  buildSmoothCurvePoints,
  constrainAngle,
  distanceBetween,
  drawingsToCustomWalls,
  getDrawingPreset,
  snapDrawingPoint,
} from './plannerDrawing.ts';
import { DEFAULT_SNAP_SETTINGS } from './plannerCad.ts';
import type { PlannerDrawing, PlannerDrawingStyle, RoomConfig } from '../types/index.ts';

const room: RoomConfig = { lengthM: 6, widthM: 4, heightM: 3, openings: [], pillars: [] };

test('Drawing Pen exposes all 19 professional tools in basic + CAD groups', () => {
  assert.equal(DRAWING_PEN_TOOLS.length, 19);
  assert.equal(DRAWING_PEN_TOOLS.filter((t) => t.group === 'basic').length, 10);
  assert.equal(DRAWING_PEN_TOOLS.filter((t) => t.group === 'cad').length, 9);
  const ids = new Set(DRAWING_PEN_TOOLS.map((t) => t.id));
  for (const expected of ['pen_freehand', 'pen_line', 'pen_polyline', 'pen_rectangle', 'pen_square', 'pen_circle', 'pen_ellipse', 'pen_arc', 'pen_curve', 'pen_polygon', 'pen_wall', 'pen_partition', 'pen_dimension', 'pen_parallel', 'pen_offset', 'pen_centerline', 'pen_guideline', 'pen_doorswing', 'pen_customshape']) {
    assert.ok(ids.has(expected as any), `missing tool ${expected}`);
  }
});

test('Straight line stays mathematically straight and snaps to exact 45°/90° angles', () => {
  const from = { xM: 1, zM: 1 };
  const to = { xM: 4, zM: 1.08 };
  const snapped = constrainAngle(from, to, 45);
  // Horizontal snap keeps z exact
  assert.equal(snapped.zM, 1);
  assert.ok(Math.abs(snapped.xM - from.xM - 2.996) < 0.01);

  const diag = constrainAngle(from, { xM: 4, zM: 4.1 }, 45);
  assert.ok(Math.abs(diag.xM - diag.zM) < 0.01, '45° constraint gives equal dx/dz');

  const v = constrainAngle({ xM: 2, zM: 0 }, { xM: 2.05, zM: 3 }, 45);
  assert.equal(v.xM, 2, 'vertical line keeps x exact');
});

test('Circle is mathematically exact: every sampled point is equidistant from centre', () => {
  const center = { xM: 3, zM: 2 };
  const radius = 1.25;
  const pts = buildCirclePoints(center, radius);
  assert.ok(pts.length >= 64);
  for (const p of pts) {
    const r = Math.hypot(p.xM - center.xM, p.zM - center.zM);
    assert.ok(Math.abs(r - radius) < 0.0002, `point radius ${r} != ${radius}`);
  }
});

test('Rectangle has exactly four 90° corners; square has equal sides', () => {
  const a = { xM: 1, zM: 1 };
  const b = { xM: 4, zM: 3 };
  const rect = buildRectanglePoints(a, b);
  assert.equal(rect.length, 4);
  // Widths/heights alternate and are perpendicular
  assert.ok(Math.abs(rect[1].xM - rect[0].xM - 3) < 1e-6);
  assert.ok(Math.abs(rect[2].zM - rect[1].zM - 2) < 1e-6);
  assert.ok(Math.abs(rect[1].zM - rect[0].zM) < 1e-6, 'top edge horizontal');
  assert.ok(Math.abs(rect[3].xM - rect[0].xM) < 1e-6, 'left edge vertical');

  // Square built by caller with equal side
  const sq = buildRectanglePoints({ xM: 0, zM: 0 }, { xM: 2, zM: 2 });
  assert.ok(Math.abs(sq[1].xM - sq[0].xM - 2) < 1e-6);
  assert.ok(Math.abs(sq[2].zM - sq[1].zM - 2) < 1e-6);
});

test('Arc is smooth with constant radius and correct sweep angle', () => {
  const center = { xM: 2, zM: 2 };
  const pts = buildArcPoints(center, 1.5, 0, 90);
  assert.ok(pts.length >= 8);
  for (const p of pts) {
    const r = Math.hypot(p.xM - center.xM, p.zM - center.zM);
    assert.ok(Math.abs(r - 1.5) < 0.001);
  }
  assert.ok(Math.abs(pts[0].xM - 3.5) < 0.001);
  assert.ok(Math.abs(pts[0].zM - 2) < 0.001);
  assert.ok(Math.abs(pts[pts.length - 1].xM - 2) < 0.001);
  assert.ok(Math.abs(pts[pts.length - 1].zM - 3.5) < 0.001);
});

test('Ellipse respects independent radii; curve is smooth through control points', () => {
  const c = { xM: 0, zM: 0 };
  const ell = buildEllipsePoints(c, 2, 1);
  for (const p of ell) {
    const value = (p.xM * p.xM) / 4 + (p.zM * p.zM) / 1;
    assert.ok(Math.abs(value - 1) < 0.002, `point ${JSON.stringify(p)} not on ellipse`);
  }

  const ctrl = [{ xM: 0, zM: 0 }, { xM: 1, zM: 1 }, { xM: 2, zM: 0 }];
  const curve = buildSmoothCurvePoints(ctrl);
  assert.ok(curve.length > ctrl.length);
  assert.deepEqual(curve[0], ctrl[0]);
  assert.deepEqual(curve[curve.length - 1], ctrl[2]);
});

test('Regular polygon builds the requested number of equal-radius vertices', () => {
  const center = { xM: 2, zM: 2 };
  for (const sides of [3, 5, 6]) {
    const poly = buildRegularPolygon(center, 1.2, sides);
    assert.equal(poly.length, sides);
    for (const p of poly) {
      assert.ok(Math.abs(distanceBetween(center, p) - 1.2) < 0.001);
    }
  }
});

test('Door swing arc uses hinge as centre and latch distance as radius', () => {
  const hinge = { xM: 0, zM: 0 };
  const latch = { xM: 0.9, zM: 0 };
  const swing = buildDoorSwing(hinge, latch, { xM: 0, zM: 0.9 });
  assert.ok(Math.abs(swing.radiusM - 0.9) < 1e-6);
  for (const p of swing.points) {
    assert.ok(Math.abs(distanceBetween(hinge, p) - 0.9) < 0.001);
  }
});

test('Parallel line offset produces a truly parallel copy at the given spacing', () => {
  const [a, b] = buildParallelLine({ xM: 0, zM: 0 }, { xM: 4, zM: 0 }, 0.5);
  assert.ok(Math.abs(a.xM - 0) < 1e-6 && Math.abs(b.xM - 4) < 1e-6);
  assert.ok(Math.abs(a.zM - 0.5) < 1e-6 && Math.abs(b.zM - 0.5) < 1e-6);
  // Direction is unchanged
  assert.ok(Math.abs((b.xM - a.xM) - 4) < 1e-6);
  assert.ok(Math.abs(b.zM - a.zM) < 1e-6);
});

test('Grid snapping rounds a raw pointer position to the nearest grid intersection', () => {
  const snap = snapDrawingPoint(
    { xM: 1.37, zM: 2.71 },
    { snapSettings: { ...DEFAULT_SNAP_SETTINGS, enabled: true, snapToGrid: true, gridSizeM: 0.5, snapToWall: false, snapToCorner: false, snapToEdge: false, snapToCenter: false }, room }
  );
  assert.equal(snap.xM, 1.5);
  assert.equal(snap.zM, 2.5);
  assert.equal(snap.snapped, true);
});

test('Endpoint snapping locks to an existing geometry vertex', () => {
  const existing = [{ xM: 2, zM: 2 }];
  const snap = snapDrawingPoint(
    { xM: 2.05, zM: 2.03 },
    {
      snapSettings: { ...DEFAULT_SNAP_SETTINGS, enabled: true, snapToGrid: false, snapToWall: false, snapToCorner: false, snapToEdge: false, snapToCenter: false },
      existingPoints: existing,
      room,
    }
  );
  assert.equal(snap.xM, 2);
  assert.equal(snap.zM, 2);
  assert.equal(snap.nearEndpoint, true);
});

test('Ctrl (disableSnap) disables snapping entirely', () => {
  const snap = snapDrawingPoint(
    { xM: 1.37, zM: 2.71 },
    {
      snapSettings: { ...DEFAULT_SNAP_SETTINGS, enabled: true, snapToGrid: true, gridSizeM: 0.5 },
      disableSnap: true,
      room,
    }
  );
  assert.equal(snap.snapped, false);
  assert.equal(snap.xM, 1.37);
  assert.equal(snap.zM, 2.71);
});

test('Wall drawings convert into real 3D wall geometry with thickness and height', () => {
  const style: PlannerDrawingStyle = getDrawingPreset('wall').style;
  const wallDrawing: PlannerDrawing = {
    id: 'd1',
    kind: 'wall',
    points: [{ xM: 1, zM: 1 }, { xM: 4, zM: 1 }],
    thicknessM: 0.15,
    heightM: 2.8,
    extruded3D: true,
    style,
  };
  const notExtruded: PlannerDrawing = { ...wallDrawing, id: 'd2', extruded3D: false };
  const guide: PlannerDrawing = { id: 'd3', kind: 'guideline', points: [{ xM: 0, zM: 0 }, { xM: 2, zM: 2 }], style, extruded3D: true };

  const walls = drawingsToCustomWalls([wallDrawing, notExtruded, guide]);
  assert.equal(walls.length, 1);
  assert.equal(walls[0].x1M, 1);
  assert.equal(walls[0].x2M, 4);
  assert.equal(walls[0].thicknessM, 0.15);
  assert.equal(walls[0].heightM, 2.8);
  assert.equal(walls[0].wallType, 'custom');
});

test('Style presets cover wall, partition, measurement, utility and annotation categories', () => {
  const ids = DRAWING_STYLE_PRESETS.map((p) => p.id);
  for (const id of ['wall', 'partition', 'measurement', 'electrical', 'water', 'gas', 'exhaust', 'annotation', 'custom']) {
    assert.ok(ids.includes(id as any), `missing preset ${id}`);
  }
  // Utility line styles are visibly distinct (colour or dash)
  const styles = new Set(DRAWING_STYLE_PRESETS.map((p) => `${p.style.strokeColor}|${p.style.strokeStyle}`));
  assert.ok(styles.size >= 7);
});
