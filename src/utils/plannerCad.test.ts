import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAlignmentDeltas,
  computeUtilityRouteMetrics,
  createHistoryState,
  DEFAULT_PLANNER_LAYERS,
  DEFAULT_SNAP_SETTINGS,
  DEFAULT_VALIDATION_RULES,
  getCustomShapeRect,
  getShapeLocalPolygon,
  isEntityLocked,
  isEntityVisible,
  normalizePlannerLayers,
  PlannerCadSnapshot,
  pushHistorySnapshot,
  redoHistorySnapshot,
  runCadDesignValidation,
  snapAngleDeg,
  snapOpeningToWall,
  snapPositionWithGuides,
  snapRoutePointFromPrevious,
  undoHistorySnapshot,
} from './plannerCad.ts';
import { PlacedEquipmentItem, PlannerCustomShape, PlannerUtilityRoute, RoomConfig, RoomOpening } from '../types/index.ts';

function makeRoom(): RoomConfig {
  return {
    lengthM: 6,
    widthM: 5,
    heightM: 3.1,
    openings: [
      { id: 'door-1', type: 'door', subType: 'single_door', wall: 'south', offsetM: 2.0, widthM: 1.0, heightM: 2.1, label: 'Entry Door' },
      { id: 'win-1', type: 'window', subType: 'sliding_window', wall: 'east', offsetM: 1.2, widthM: 1.4, heightM: 1.1, sillHeightM: 1.05, label: 'East Window' },
    ],
    pillars: [],
    utilities: [],
    customWalls: [],
  };
}

function makeEquip(overrides: Partial<PlacedEquipmentItem> = {}): PlacedEquipmentItem {
  return {
    id: overrides.id || 'eq-1',
    productId: 'prod-1',
    productName: overrides.productName || '4-Burner Commercial Range',
    sku: 'KK-CR-4B',
    categoryId: 'cooking-range',
    categoryName: 'Cooking Range',
    plannerCategory: 'Cooking Equipment',
    xM: 2.0,
    zM: 1.0,
    lengthM: 1.2,
    widthM: 0.8,
    heightM: 0.85,
    rotationDeg: 0,
    allowResize: true,
    dimensionSource: 'admin',
    price: 58000,
    ...overrides,
  };
}

test('snapOpeningToWall keeps windows and doors attached to walls with clamped corner offsets', () => {
  const room = makeRoom();
  const win = room.openings[1];

  // Dragging near north wall attaches to north and clamps offset
  const snappedNorth = snapOpeningToWall(room, 5.8, 0.2, win, DEFAULT_SNAP_SETTINGS, false);
  assert.equal(snappedNorth.wall, 'north');
  assert.ok(snappedNorth.offsetM <= room.lengthM - win.widthM + 0.001);
  assert.equal(snappedNorth.offsetM, 4.6);
  assert.equal(snappedNorth.nearestCorner, 'end');
  assert.equal(snappedNorth.nearestCornerDistanceM, 0);

  // Locking to current wall (east) slides only along east wall
  const slidEast = snapOpeningToWall(room, 1.0, 2.2, win, DEFAULT_SNAP_SETTINGS, true);
  assert.equal(slidEast.wall, 'east');
  assert.equal(slidEast.offsetM, 1.5);
});

test('snapPositionWithGuides snaps to walls, object edges, utility points, and grid', () => {
  const room = makeRoom();
  // Near west & north walls
  const nearCorner = snapPositionWithGuides({
    rawXM: 0.65,
    rawZM: 0.44,
    sizeX: 1.2,
    sizeZ: 0.8,
    room,
    snapSettings: DEFAULT_SNAP_SETTINGS,
    otherRects: [],
  });
  assert.equal(nearCorner.xM, 0.6); // flush against west wall
  assert.equal(nearCorner.zM, 0.4); // flush against north wall
  assert.ok(nearCorner.guides.length >= 2);

  // Snap to utility point center
  const nearUtil = snapPositionWithGuides({
    rawXM: 3.04,
    rawZM: 2.52,
    sizeX: 0.6,
    sizeZ: 0.6,
    room,
    snapSettings: DEFAULT_SNAP_SETTINGS,
    otherRects: [],
    utilityPoints: [{ id: 'u-1', type: 'water_inlet', xM: 3.0, zM: 2.5, label: 'Water 1' }],
  });
  assert.equal(nearUtil.xM, 3.0);
  assert.equal(nearUtil.zM, 2.5);

  // Angle snap
  assert.equal(snapAngleDeg(43, 15), 45);
  assert.equal(snapAngleDeg(82, 45), 90);
  assert.equal(snapAngleDeg(358, 15), 0);
});

test('custom shapes produce valid 2D polygons and world bounds for square, circle, oval, L-shape, and U-shape', () => {
  const baseShape: PlannerCustomShape = {
    id: 'shp-1',
    name: 'L Counter',
    shapeType: 'l_shape',
    xM: 3,
    zM: 2.5,
    elevationM: 0,
    lengthM: 2.0,
    widthM: 1.6,
    heightM: 0.85,
    rotationDeg: 0,
    material: 'stainless_steel',
    fillColor: '#cbd5e1',
    strokeColor: '#334155',
  };

  assert.equal(getShapeLocalPolygon(baseShape).length, 6);
  assert.equal(getShapeLocalPolygon({ ...baseShape, shapeType: 'u_shape' }).length, 8);
  assert.equal(getShapeLocalPolygon({ ...baseShape, shapeType: 'circle' }).length, 28);
  assert.equal(getShapeLocalPolygon({ ...baseShape, shapeType: 'oval', lengthM: 2.0, widthM: 1.0 }).length, 28);

  const bounds = getCustomShapeRect(baseShape);
  assert.equal(bounds.minX, 2);
  assert.equal(bounds.maxX, 4);
  assert.equal(bounds.minZ, 1.7);
  assert.equal(bounds.maxZ, 3.3);
});

test('utility route metrics compute multi-bend length and 90-degree snapped bends accurately', () => {
  const pts = [
    { xM: 0.5, zM: 0.5 },
    { xM: 3.5, zM: 0.5 },
    { xM: 3.5, zM: 2.5 },
  ];
  const metrics = computeUtilityRouteMetrics(pts);
  assert.equal(metrics.totalLengthM, 5.0);
  assert.equal(metrics.bendCount, 1);
  assert.equal(metrics.segments.length, 2);
  assert.equal(metrics.segments[0].angleDeg, 0);
  assert.equal(metrics.segments[1].angleDeg, 90);

  const snapped = snapRoutePointFromPrevious(
    { xM: 1.0, zM: 1.0 },
    { xM: 2.8, zM: 1.15 },
    DEFAULT_SNAP_SETTINGS,
    true
  );
  assert.equal(snapped.zM, 1.0); // forced orthogonal 0 deg
});

test('multi-select alignment and equal distribution compute exact deltas', () => {
  const room = makeRoom();
  const state: PlannerCadSnapshot = {
    room,
    items: [
      makeEquip({ id: 'e1', xM: 1.0, zM: 1.0, lengthM: 1.0, widthM: 0.6 }),
      makeEquip({ id: 'e2', xM: 2.6, zM: 1.5, lengthM: 1.0, widthM: 0.6 }),
      makeEquip({ id: 'e3', xM: 5.0, zM: 2.0, lengthM: 1.0, widthM: 0.6 }),
    ],
    customShapes: [],
    utilityRoutes: [],
    layers: normalizePlannerLayers(),
  };

  const refs = [
    { kind: 'equipment' as const, id: 'e1' },
    { kind: 'equipment' as const, id: 'e2' },
    { kind: 'equipment' as const, id: 'e3' },
  ];

  const alignLeft = computeAlignmentDeltas(refs, state, 'left');
  assert.equal(alignLeft.find((d) => d.ref.id === 'e1')?.dxM, 0);
  assert.equal(alignLeft.find((d) => d.ref.id === 'e2')?.dxM, -1.6);

  const distH = computeAlignmentDeltas(refs, state, 'distribute_h');
  // Centers at 1.0, 3.0, 5.0 -> e2 moves from 2.6 to 3.0 (+0.4)
  assert.equal(distH.find((d) => d.ref.id === 'e2')?.dxM, 0.4);
});

test('runCadDesignValidation detects pillar overlap, door swing blockage, hidden utility, duct/beam conflict, and custom shape overlap', () => {
  const room = makeRoom();
  room.pillars = [
    { id: 'pil-1', kind: 'pillar', shape: 'square', xM: 2.0, zM: 1.0, widthM: 0.5, depthM: 0.5, label: 'Column A' },
    { id: 'beam-1', kind: 'beam', shape: 'rectangular', xM: 3.0, zM: 2.0, widthM: 2.0, depthM: 0.4, heightM: 0.45, elevationM: 2.5, label: 'Main Beam' },
  ];
  room.utilities = [
    { id: 'u-drain', type: 'floor_drain', xM: 2.0, zM: 1.0, label: 'Floor Drain 1' },
  ];

  const exhaustRoute: PlannerUtilityRoute = {
    id: 'rt-exh',
    name: 'Main Exhaust Duct',
    routeType: 'exhaust_duct',
    points: [{ xM: 3.0, zM: 0.5 }, { xM: 3.0, zM: 3.5 }],
    diameterMm: 350,
    ductWidthMm: 450,
    ductHeightMm: 300,
    elevationM: 2.55,
  };

  const overlappingShape: PlannerCustomShape = {
    id: 'shp-ovl',
    name: 'Prep Block',
    shapeType: 'rectangle',
    xM: 2.1,
    zM: 1.0,
    elevationM: 0,
    lengthM: 1.0,
    widthM: 0.8,
    heightM: 0.85,
    rotationDeg: 0,
    material: 'stainless_steel',
    fillColor: '#cbd5e1',
    strokeColor: '#334155',
  };

  const state: PlannerCadSnapshot = {
    room,
    items: [
      makeEquip({ id: 'eq-pil', xM: 2.0, zM: 1.0 }),
      makeEquip({ id: 'eq-door', xM: 2.5, zM: 4.5, productName: 'Table Blocking Door' }),
    ],
    customShapes: [overlappingShape],
    utilityRoutes: [exhaustRoute],
    layers: normalizePlannerLayers(),
  };

  const summary = runCadDesignValidation(state, DEFAULT_VALIDATION_RULES);
  const codes = new Set(summary.issues.map((i) => i.code));
  assert.ok(codes.has('EQUIPMENT_PILLAR_OVERLAP'));
  assert.ok(codes.has('DOOR_SWING_BLOCKED'));
  assert.ok(codes.has('UTILITY_HIDDEN'));
  assert.ok(codes.has('EXHAUST_BEAM_CONFLICT'));
  assert.ok(codes.has('CUSTOM_SHAPE_OVERLAP'));
  assert.ok(summary.disclaimer.toLowerCase().includes('qualified'));
});

test('layers control visibility and locking, and undo/redo restores exact snapshots', () => {
  const layers = normalizePlannerLayers(DEFAULT_PLANNER_LAYERS).map((l) =>
    l.id === 'gas_pipeline' ? { ...l, visible: false, locked: true } : l
  );
  assert.equal(isEntityVisible({ layerId: 'gas_pipeline' }, 'gas_pipeline', layers), false);
  assert.equal(isEntityLocked({ layerId: 'gas_pipeline' }, 'gas_pipeline', layers), true);
  assert.equal(isEntityVisible({ layerId: 'kitchen_equipment' }, 'kitchen_equipment', layers), true);

  const s1: PlannerCadSnapshot = {
    room: makeRoom(),
    items: [makeEquip({ id: 'e1', xM: 1.0, zM: 1.0 })],
    customShapes: [],
    utilityRoutes: [],
    layers: normalizePlannerLayers(),
  };
  const s2: PlannerCadSnapshot = {
    ...s1,
    items: [makeEquip({ id: 'e1', xM: 2.5, zM: 2.0 })],
  };

  let h = createHistoryState(s1);
  h = pushHistorySnapshot(h, s2);
  assert.equal(h.present.items[0].xM, 2.5);
  h = undoHistorySnapshot(h);
  assert.equal(h.present.items[0].xM, 1.0);
  h = redoHistorySnapshot(h);
  assert.equal(h.present.items[0].xM, 2.5);
});
