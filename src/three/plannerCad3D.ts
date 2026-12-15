import * as THREE from 'three';
import {
  PlannerCustomShape,
  PlannerLayerConfig,
  PlannerUtilityRoute,
  PlannerUtilityStyleConfig,
  RoomConfig,
  RoomCustomWall,
  RoomOpening,
  RoomPillar,
  RoomUtilityPoint,
  WallSide,
} from '../types';
import { clamp } from '../utils/plannerMath';
import {
  CadEntityRef,
  getLayerConfig,
  getShapeLocalPolygon,
  getUtilityPointMeta,
  getUtilityStyle,
  SHAPE_MATERIAL_META,
} from '../utils/plannerCad';

function tagCadRef(obj: THREE.Object3D, ref: CadEntityRef) {
  obj.userData.cadRef = ref;
  obj.traverse((child) => {
    if (!child.userData.cadRef) {
      child.userData.cadRef = ref;
    }
  });
}

function makeOpaqueOrTransparentMat(
  params: THREE.MeshStandardMaterialParameters,
  opacity: number
): THREE.MeshStandardMaterial {
  const transparent = Boolean(params.transparent) || opacity < 0.99;
  const finalOpacity = (params.opacity ?? 1) * opacity;
  return new THREE.MeshStandardMaterial({
    ...params,
    transparent,
    opacity: clamp(finalOpacity, 0.08, 1),
  });
}

function buildSelectionHighlightBox(
  w: number,
  h: number,
  d: number,
  colorHex: number
): THREE.LineSegments {
  const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.04, h + 0.04, d + 0.04));
  const mat = new THREE.LineBasicMaterial({ color: colorHex });
  return new THREE.LineSegments(geo, mat);
}

/**
 * Builds one exterior room wall with architectural cutouts & detailed 3D doors, windows,
 * ventilators, exhaust openings, and service pass-through openings.
 */
export function buildWallWithDetailedOpenings3D(input: {
  side: WallSide;
  room: RoomConfig;
  wallMat: THREE.Material;
  isSoftwareGl: boolean;
  layers: PlannerLayerConfig[];
  selectedOpeningIds: Set<string>;
}): THREE.Group {
  const { side, room, wallMat, isSoftwareGl, layers, selectedOpeningIds } = input;
  const group = new THREE.Group();
  const thickness = 0.12;
  const H = room.heightM;
  const wallLen = side === 'north' || side === 'south' ? room.lengthM : room.widthM;

  const openingsLayer = getLayerConfig(layers, 'doors_windows');
  const visibleOps = (room.openings || [])
    .filter((o) => o.wall === side && !o.hidden && openingsLayer.visible)
    .sort((a, b) => a.offsetM - b.offsetM);

  const opOpacity = openingsLayer.opacity ?? 1;
  const frameMat = makeOpaqueOrTransparentMat(
    { color: 0x334155, roughness: 0.42, metalness: 0.45 },
    opOpacity
  );
  const selectedFrameMat = makeOpaqueOrTransparentMat(
    { color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.35 },
    opOpacity
  );
  const doorLeafMat = makeOpaqueOrTransparentMat(
    { color: 0x94a3b8, roughness: 0.34, metalness: 0.68 },
    opOpacity
  );
  const handleMat = makeOpaqueOrTransparentMat(
    { color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 },
    opOpacity
  );
  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        roughness: 0.14,
        metalness: 0.1,
        transparent: true,
        opacity: 0.42 * opOpacity,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.38 * opOpacity,
      });

  const addWallSegment = (
    parent: THREE.Object3D,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    mat: THREE.Material,
    extraThick = 0
  ) => {
    const segLen = u1 - u0;
    const segH = y1 - y0;
    if (segLen <= 0.008 || segH <= 0.008) return;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(segLen, segH, thickness + extraThick),
      mat
    );
    mesh.position.set(u0 + segLen / 2, y0 + segH / 2, 0);
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  let cursor = 0;
  for (const op of visibleOps) {
    const start = clamp(op.offsetM, 0, wallLen);
    const end = clamp(op.offsetM + op.widthM, start, wallLen);
    if (start > cursor + 0.005) {
      addWallSegment(group, cursor, start, 0, H, wallMat);
    }

    const sub = op.subType || (op.type === 'door' ? 'single_door' : op.type === 'window' ? 'sliding_window' : 'wall_opening');
    const defaultSill =
      sub === 'ventilator'
        ? Math.min(H - 0.55, 2.2)
        : sub === 'exhaust_opening'
        ? Math.min(H - 0.65, 2.15)
        : sub === 'service_opening'
        ? 0.95
        : op.type === 'window'
        ? 1.05
        : 0;
    const opBottom = clamp(op.sillHeightM ?? defaultSill, 0, Math.max(0, H - 0.25));
    const opTop = clamp(opBottom + op.heightM, opBottom + 0.25, H);

    if (opBottom > 0.01) {
      addWallSegment(group, start, end, 0, opBottom, wallMat);
    }
    if (H - opTop > 0.01) {
      addWallSegment(group, start, end, opTop, H, wallMat);
    }

    // Opening assembly tagged for 3D selection & drag-along-wall
    const opGroup = new THREE.Group();
    const isSelected = selectedOpeningIds.has(op.id);
    const activeFrameMat = isSelected ? selectedFrameMat : frameMat;
    const span = Math.max(0.15, end - start);
    const opH = Math.max(0.2, opTop - opBottom);

    // Outer frame jambs + head
    addWallSegment(opGroup, start, start + 0.05, opBottom, opTop, activeFrameMat, 0.035);
    addWallSegment(opGroup, end - 0.05, end, opBottom, opTop, activeFrameMat, 0.035);
    addWallSegment(opGroup, start, end, opTop - 0.05, opTop, activeFrameMat, 0.035);

    const interiorSign = side === 'north' || side === 'west' ? 1 : -1;

    if (op.type === 'door') {
      const innerW = Math.max(0.3, span - 0.1);
      const leafH = Math.max(0.4, opH - 0.05);

      if (sub === 'double_door') {
        const halfW = innerW / 2 - 0.01;
        const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(halfW, leafH, 0.04), doorLeafMat);
        leftLeaf.position.set(start + 0.05 + halfW * 0.42, opBottom + leafH / 2, interiorSign * 0.18);
        leftLeaf.rotation.y = interiorSign * -0.35;
        opGroup.add(leftLeaf);

        const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(halfW, leafH, 0.04), doorLeafMat);
        rightLeaf.position.set(end - 0.05 - halfW * 0.42, opBottom + leafH / 2, interiorSign * 0.18);
        rightLeaf.rotation.y = interiorSign * 0.35;
        opGroup.add(rightLeaf);
      } else if (sub === 'sliding_door') {
        // Top heavy-duty SS sliding rail + two offset sliding panels
        const rail = new THREE.Mesh(new THREE.BoxGeometry(span + 0.3, 0.06, 0.06), activeFrameMat);
        rail.position.set((start + end) / 2, opTop + 0.03, interiorSign * 0.09);
        opGroup.add(rail);

        const panelW = innerW * 0.54;
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(panelW, leafH, 0.035), doorLeafMat);
        p1.position.set(start + 0.05 + panelW / 2, opBottom + leafH / 2, interiorSign * 0.06);
        opGroup.add(p1);

        const p2 = new THREE.Mesh(new THREE.BoxGeometry(panelW, leafH, 0.035), glassMat);
        p2.position.set(end - 0.05 - panelW / 2, opBottom + leafH / 2, interiorSign * 0.01);
        opGroup.add(p2);
      } else {
        // Single commercial door with vision glass & stainless handle
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(innerW, leafH, 0.04), doorLeafMat);
        leaf.position.set(start + 0.05 + innerW * 0.43, opBottom + leafH / 2, interiorSign * 0.24);
        leaf.rotation.y = interiorSign * -0.36;
        opGroup.add(leaf);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.06), handleMat);
        handle.position.set(start + 0.05 + innerW * 0.78, opBottom + 1.05, interiorSign * 0.38);
        opGroup.add(handle);
      }
    } else if (op.type === 'window') {
      addWallSegment(opGroup, start, end, opBottom, opBottom + 0.05, activeFrameMat, 0.04);
      const innerW = Math.max(0.1, span - 0.1);
      const innerH = Math.max(0.1, opH - 0.1);

      if (sub === 'ventilator') {
        const bladeCount = Math.max(3, Math.floor(innerH / 0.12));
        for (let i = 0; i < bladeCount; i++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.018, 0.08), activeFrameMat);
          blade.position.set(
            (start + end) / 2,
            opBottom + 0.07 + (i + 0.5) * (innerH / bladeCount),
            0
          );
          blade.rotation.x = 0.45;
          opGroup.add(blade);
        }
      } else if (sub === 'exhaust_opening') {
        const collarMat = makeOpaqueOrTransparentMat(
          { color: 0x16a34a, roughness: 0.38, metalness: 0.55 },
          opOpacity
        );
        const collar = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.24), collarMat);
        collar.position.set((start + end) / 2, (opBottom + opTop) / 2, 0);
        opGroup.add(collar);
      } else if (sub === 'sliding_window') {
        const halfW = innerW * 0.52;
        const pane1 = new THREE.Mesh(new THREE.BoxGeometry(halfW, innerH, 0.02), glassMat);
        pane1.position.set(start + 0.05 + halfW / 2, (opBottom + opTop) / 2, -0.02);
        opGroup.add(pane1);

        const pane2 = new THREE.Mesh(new THREE.BoxGeometry(halfW, innerH, 0.02), glassMat);
        pane2.position.set(end - 0.05 - halfW / 2, (opBottom + opTop) / 2, 0.02);
        opGroup.add(pane2);

        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, innerH, 0.06), activeFrameMat);
        mullion.position.set((start + end) / 2, (opBottom + opTop) / 2, 0);
        opGroup.add(mullion);
      } else {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.025), glassMat);
        pane.position.set((start + end) / 2, (opBottom + opTop) / 2, 0);
        opGroup.add(pane);
      }
    } else if (sub === 'service_opening') {
      // Stainless service counter pass-through ledge
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(span + 0.06, 0.05, 0.38),
        makeOpaqueOrTransparentMat({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 }, opOpacity)
      );
      shelf.position.set((start + end) / 2, opBottom + 0.025, 0);
      opGroup.add(shelf);
    }

    // Subtle transparent click proxy so user can easily select/drag openings in 3D
    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(span, opH, thickness + 0.14),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false })
    );
    hitProxy.position.set((start + end) / 2, (opBottom + opTop) / 2, 0);
    opGroup.add(hitProxy);

    if (isSelected) {
      const outline = buildSelectionHighlightBox(span, opH, thickness + 0.12, 0x2563eb);
      outline.position.set((start + end) / 2, (opBottom + opTop) / 2, 0);
      opGroup.add(outline);
    }

    tagCadRef(opGroup, { kind: 'opening', id: op.id });
    group.add(opGroup);
    cursor = Math.max(cursor, end);
  }

  if (cursor < wallLen - 0.005) {
    addWallSegment(group, cursor, wallLen, 0, H, wallMat);
  }

  if (side === 'north') {
    group.position.set(0, 0, -thickness / 2);
  } else if (side === 'south') {
    group.position.set(0, 0, room.widthM + thickness / 2);
  } else if (side === 'west') {
    group.rotation.y = -Math.PI / 2;
    group.position.set(-thickness / 2, 0, 0);
  } else {
    group.rotation.y = -Math.PI / 2;
    group.position.set(room.lengthM + thickness / 2, 0, 0);
  }

  return group;
}

/**
 * Builds an interior custom wall or partition wall between (x1M, z1M) and (x2M, z2M).
 */
export function buildCustomWall3D(input: {
  wall: RoomCustomWall;
  roomHeightM: number;
  wallMat: THREE.Material;
  isSelected: boolean;
  layerOpacity: number;
  isSoftwareGl: boolean;
}): THREE.Group {
  const { wall, roomHeightM, wallMat, isSelected, layerOpacity, isSoftwareGl } = input;
  const group = new THREE.Group();
  const dx = wall.x2M - wall.x1M;
  const dz = wall.z2M - wall.z1M;
  const len = Math.max(0.15, Math.hypot(dx, dz));
  const h = clamp(wall.heightM || roomHeightM, 0.4, roomHeightM);
  const t = clamp(wall.thicknessM || 0.12, 0.06, 0.45);
  const elev = clamp(wall.elevationM || 0, 0, Math.max(0, roomHeightM - h));

  const mat =
    wall.wallType === 'partition'
      ? makeOpaqueOrTransparentMat({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.25 }, layerOpacity)
      : layerOpacity < 0.99
      ? makeOpaqueOrTransparentMat({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.05 }, layerOpacity)
      : wallMat;

  const body = new THREE.Mesh(new THREE.BoxGeometry(len, h, t), mat);
  body.position.set(0, elev + h / 2, 0);
  body.castShadow = !isSoftwareGl;
  body.receiveShadow = true;
  group.add(body);

  // SS baseboard skirt
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(len + 0.01, 0.1, t + 0.016),
    makeOpaqueOrTransparentMat({ color: 0x475569, roughness: 0.4, metalness: 0.65 }, layerOpacity)
  );
  skirt.position.set(0, elev + 0.05, 0);
  group.add(skirt);

  if (isSelected) {
    const hl = buildSelectionHighlightBox(len, h, t, 0x2563eb);
    hl.position.set(0, elev + h / 2, 0);
    group.add(hl);
  }

  group.position.set((wall.x1M + wall.x2M) / 2, 0, (wall.z1M + wall.z2M) / 2);
  group.rotation.y = -Math.atan2(dz, dx);
  tagCadRef(group, { kind: 'customWall', id: wall.id });
  return group;
}

/**
 * Builds structural pillars (square, rectangular, round), ceiling beams, staircases, and site obstructions.
 */
export function buildPillarOrObstruction3D(input: {
  pillar: RoomPillar;
  roomHeightM: number;
  isSelected: boolean;
  hasWarning: boolean;
  layerOpacity: number;
  isSoftwareGl: boolean;
}): THREE.Group {
  const { pillar, roomHeightM, isSelected, hasWarning, layerOpacity, isSoftwareGl } = input;
  const group = new THREE.Group();
  const kind = pillar.kind || 'pillar';
  const shape = pillar.shape || 'square';
  const w = Math.max(0.15, pillar.widthM);
  const d = Math.max(0.15, pillar.depthM);
  const elev = Math.max(0, pillar.elevationM ?? (kind === 'beam' ? Math.max(2.2, roomHeightM - 0.45) : 0));
  const h =
    kind === 'beam'
      ? clamp(pillar.heightM ?? 0.4, 0.15, Math.max(0.2, roomHeightM - elev))
      : clamp(pillar.heightM ?? roomHeightM, 0.2, Math.max(0.25, roomHeightM - elev));

  const baseColor = hasWarning
    ? 0xdc2626
    : kind === 'beam'
    ? 0x334155
    : kind === 'staircase'
    ? 0x78716c
    : kind === 'obstruction'
    ? 0xb45309
    : 0x64748b;

  const mainMat = makeOpaqueOrTransparentMat(
    {
      color: baseColor,
      roughness: kind === 'beam' ? 0.5 : 0.72,
      metalness: kind === 'beam' ? 0.45 : 0.12,
    },
    layerOpacity
  );
  const trimMat = makeOpaqueOrTransparentMat(
    { color: 0x334155, roughness: 0.45, metalness: 0.55 },
    layerOpacity
  );

  if (kind === 'staircase') {
    const steps = Math.max(5, Math.min(14, Math.round(d / 0.26)));
    const stepD = d / steps;
    const stepH = h / steps;
    for (let i = 0; i < steps; i++) {
      const sh = stepH * (i + 1);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(w, sh, stepD - 0.006), mainMat);
      tread.position.set(0, elev + sh / 2, -d / 2 + stepD * (i + 0.5));
      tread.castShadow = !isSoftwareGl;
      tread.receiveShadow = true;
      group.add(tread);
    }
    // Handrail posts
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, Math.hypot(d, h)), trimMat);
    rail.position.set(w / 2 - 0.04, elev + h / 2 + 0.42, 0);
    rail.rotation.x = -Math.atan2(h, d);
    group.add(rail);
  } else if (kind === 'beam') {
    // Structural ceiling I-beam / RCC drop beam
    const web = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.78), mainMat);
    web.position.set(0, elev + h / 2, 0);
    group.add(web);
    const botFlange = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, d), trimMat);
    botFlange.position.set(0, elev + 0.0225, 0);
    group.add(botFlange);
    const topFlange = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, d), trimMat);
    topFlange.position.set(0, elev + h - 0.0225, 0);
    group.add(topFlange);
  } else if (shape === 'round') {
    const radius = Math.max(w, d) / 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 24), mainMat);
    col.position.set(0, elev + h / 2, 0);
    col.castShadow = !isSoftwareGl;
    col.receiveShadow = true;
    group.add(col);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.03, radius + 0.03, 0.14, 24), trimMat);
    plinth.position.set(0, elev + 0.07, 0);
    group.add(plinth);
  } else {
    const col = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mainMat);
    col.position.set(0, elev + h / 2, 0);
    col.castShadow = !isSoftwareGl;
    col.receiveShadow = true;
    group.add(col);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, d + 0.04), trimMat);
    plinth.position.set(0, elev + 0.06, 0);
    group.add(plinth);
  }

  if (isSelected || hasWarning) {
    const hl = buildSelectionHighlightBox(w, h, d, isSelected ? 0x2563eb : 0xdc2626);
    hl.position.set(0, elev + h / 2, 0);
    group.add(hl);
  }

  group.position.set(pillar.xM, 0, pillar.zM);
  group.rotation.y = -((pillar.rotationDeg || 0) * Math.PI) / 180;
  tagCadRef(group, { kind: 'pillar', id: pillar.id });
  return group;
}

/**
 * Builds distinct 3D assemblies for all 15 MEP utility points.
 */
export function buildUtilityPoint3D(input: {
  point: RoomUtilityPoint;
  roomHeightM: number;
  isSelected: boolean;
  layerOpacity: number;
}): THREE.Group {
  const { point, roomHeightM, isSelected, layerOpacity } = input;
  const group = new THREE.Group();
  const meta = getUtilityPointMeta(point.type);
  const color = new THREE.Color(meta.colorHex);
  const mat = makeOpaqueOrTransparentMat(
    { color, roughness: 0.32, metalness: 0.5 },
    layerOpacity
  );
  const steelMat = makeOpaqueOrTransparentMat(
    { color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 },
    layerOpacity
  );
  const elev = clamp(point.elevationM ?? meta.defaultElevationM, 0, roomHeightM - 0.08);

  if (point.type === 'floor_drain' || point.type === 'drainage') {
    const size = point.type === 'floor_drain' ? 0.3 : 0.24;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(size, 0.025, size), steelMat);
    plate.position.set(0, 0.0125, 0);
    group.add(plate);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(size + 0.04, 0.014, size + 0.04), mat);
    ring.position.set(0, 0.007, 0);
    group.add(ring);
  } else if (point.type === 'grease_trap') {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.42), steelMat);
    tank.position.set(0, 0.17, 0);
    group.add(tank);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.03, 0.44), mat);
    lid.position.set(0, 0.355, 0);
    group.add(lid);
  } else if (point.type === 'exhaust_outlet' || point.type === 'exhaust' || point.type === 'fresh_air_inlet') {
    const yPos = Math.max(2.0, Math.min(roomHeightM - 0.15, elev));
    const r = Math.max(0.14, ((point.diameterMm || 320) / 1000) / 2);
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.38, 18), mat);
    duct.position.set(0, yPos, 0);
    group.add(duct);
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.8, r * 1.15, 20),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.7 * layerOpacity })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.set(0, 0.01, 0);
    group.add(floorRing);
  } else if (point.type === 'fire_suppression') {
    const yPos = Math.max(2.2, Math.min(roomHeightM - 0.1, elev));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 12), mat);
    stem.position.set(0, yPos, 0);
    group.add(stem);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.08, 14), steelMat);
    head.position.set(0, yPos - 0.12, 0);
    group.add(head);
  } else if (
    point.type === 'electrical_point' ||
    point.type === 'power_socket' ||
    point.type === 'three_phase' ||
    point.type === 'power'
  ) {
    const boxW = point.type === 'three_phase' || point.type === 'power' ? 0.22 : 0.14;
    const boxH = point.type === 'three_phase' || point.type === 'power' ? 0.28 : 0.14;
    const yPos = Math.max(0.45, Math.min(roomHeightM - 0.4, elev));
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, yPos, 10), steelMat);
    conduit.position.set(0, yPos / 2, 0);
    group.add(conduit);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, 0.1), mat);
    panel.position.set(0, yPos, 0);
    group.add(panel);
  } else {
    // Water / Hot water / Cold water / Gas vertical riser with valve wheel
    const yPos = Math.max(0.45, Math.min(roomHeightM - 0.5, elev));
    const r = Math.max(0.032, ((point.diameterMm || 32) / 1000) * 0.9);
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(r, r, yPos, 14), mat);
    riser.position.set(0, yPos / 2, 0);
    group.add(riser);
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 16), steelMat);
    valve.position.set(0, yPos + 0.02, 0);
    valve.rotation.x = Math.PI / 2;
    group.add(valve);
  }

  if (isSelected) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.26, 24),
      new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.018, 0);
    group.add(ring);
  }

  group.position.set(point.xM, 0, point.zM);
  tagCadRef(group, { kind: 'utilityPoint', id: point.id });
  return group;
}

/**
 * Builds true 3D solid, extruded, or composite fabrication geometry for all 15 custom shapes.
 */
export function buildCustomShape3D(input: {
  shape: PlannerCustomShape;
  isSelected: boolean;
  hasWarning: boolean;
  layerOpacity: number;
  isSoftwareGl: boolean;
}): THREE.Group {
  const { shape, isSelected, hasWarning, layerOpacity, isSoftwareGl } = input;
  const group = new THREE.Group();
  const matMeta = SHAPE_MATERIAL_META[shape.material] || SHAPE_MATERIAL_META.stainless_steel;
  const finalColor = new THREE.Color(hasWarning ? '#ef4444' : shape.fillColor || matMeta.colorHex);
  const finalOpacity = (shape.material === 'glass' ? 0.48 : 1) * layerOpacity;

  const mainMat = makeOpaqueOrTransparentMat(
    {
      color: finalColor,
      roughness: matMeta.roughness,
      metalness: matMeta.metalness,
    },
    finalOpacity
  );
  const trimMat = makeOpaqueOrTransparentMat(
    { color: shape.strokeColor || '#334155', roughness: 0.42, metalness: 0.45 },
    layerOpacity
  );
  const ssLegMat = makeOpaqueOrTransparentMat(
    { color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 },
    layerOpacity
  );

  const L = Math.max(0.15, shape.lengthM);
  const W = Math.max(0.15, shape.shapeType === 'square' || shape.shapeType === 'circle' ? shape.lengthM : shape.widthM);
  const H = Math.max(0.05, shape.heightM);
  const elev = Math.max(0, shape.elevationM || 0);

  if (shape.shapeType === 'circle' || shape.shapeType === 'oval') {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, H, 32), mainMat);
    cyl.scale.set(L, 1, W);
    cyl.position.set(0, elev + H / 2, 0);
    cyl.castShadow = !isSoftwareGl;
    cyl.receiveShadow = true;
    group.add(cyl);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.505, 0.505, Math.min(0.045, H * 0.2), 32), trimMat);
    rim.scale.set(L, 1, W);
    rim.position.set(0, elev + H - Math.min(0.0225, H * 0.1), 0);
    group.add(rim);
  } else if (
    shape.shapeType === 'l_shape' ||
    shape.shapeType === 'u_shape' ||
    shape.shapeType === 'polygon' ||
    shape.shapeType === 'freeform'
  ) {
    const pts = getShapeLocalPolygon(shape);
    if (pts.length >= 3) {
      const threeShape = new THREE.Shape();
      // Map (xM, zM) -> (xM, -zM) so rotating -PI/2 on X aligns +Z_extrude to +Y and -Y to +zM
      threeShape.moveTo(pts[0].xM, -pts[0].zM);
      for (let i = 1; i < pts.length; i++) {
        threeShape.lineTo(pts[i].xM, -pts[i].zM);
      }
      threeShape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(threeShape, {
        depth: H,
        bevelEnabled: true,
        bevelThickness: Math.min(0.015, H * 0.08),
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      const mesh = new THREE.Mesh(extrudeGeo, mainMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = elev;
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  } else if (shape.shapeType === 'fabrication_table' || shape.shapeType === 'island_counter') {
    const topThick = Math.min(0.06, H * 0.18);
    const legH = Math.max(0.1, H - topThick);
    const top = new THREE.Mesh(new THREE.BoxGeometry(L, topThick, W), mainMat);
    top.position.set(0, elev + H - topThick / 2, 0);
    top.castShadow = !isSoftwareGl;
    top.receiveShadow = true;
    group.add(top);

    // Undershelf
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(L - 0.1, 0.03, W - 0.1), ssLegMat);
    shelf.position.set(0, elev + Math.min(0.22, legH * 0.35), 0);
    group.add(shelf);

    // 4 or 6 SS tubular legs
    const legCols = L >= 1.8 ? [-L / 2 + 0.06, 0, L / 2 - 0.06] : [-L / 2 + 0.06, L / 2 - 0.06];
    const legRows = [-W / 2 + 0.06, W / 2 - 0.06];
    for (const lx of legCols) {
      for (const lz of legRows) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, legH, 10), ssLegMat);
        leg.position.set(lx, elev + legH / 2, lz);
        group.add(leg);
      }
    }
    if (shape.shapeType === 'fabrication_table') {
      const splash = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.025), ssLegMat);
      splash.position.set(0, elev + H + 0.06, -W / 2 + 0.015);
      group.add(splash);
    }
  } else if (shape.shapeType === 'storage_block') {
    // 4 corner uprights + 4 shelving tiers
    const postGeo = new THREE.BoxGeometry(0.045, H, 0.045);
    const xs = [-L / 2 + 0.03, L / 2 - 0.03];
    const zs = [-W / 2 + 0.03, W / 2 - 0.03];
    for (const px of xs) {
      for (const pz of zs) {
        const post = new THREE.Mesh(postGeo, trimMat);
        post.position.set(px, elev + H / 2, pz);
        group.add(post);
      }
    }
    const shelves = Math.max(2, Math.min(5, Math.round(H / 0.42)));
    for (let i = 0; i < shelves; i++) {
      const sy = elev + 0.12 + (i * (H - 0.18)) / Math.max(1, shelves - 1);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(L - 0.02, 0.035, W - 0.02), mainMat);
      shelf.position.set(0, sy, 0);
      shelf.castShadow = !isSoftwareGl;
      shelf.receiveShadow = true;
      group.add(shelf);
    }
  } else if (shape.shapeType === 'partition') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(L, Math.min(0.14, H * 0.15), W + 0.02), trimMat);
    base.position.set(0, elev + Math.min(0.07, H * 0.075), 0);
    group.add(base);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(L, H, W), mainMat);
    panel.position.set(0, elev + H / 2, 0);
    group.add(panel);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(L + 0.01, 0.04, W + 0.025), trimMat);
    cap.position.set(0, elev + H, 0);
    group.add(cap);
  } else {
    // Rectangle, Square, Counter, Equipment Base, Service Block
    const plinthH = shape.shapeType === 'equipment_base' ? 0 : Math.min(0.1, H * 0.15);
    if (plinthH > 0.01) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(L - 0.04, plinthH, W - 0.04), trimMat);
      plinth.position.set(0, elev + plinthH / 2, 0);
      group.add(plinth);
    }
    const bodyH = Math.max(0.04, H - plinthH);
    const body = new THREE.Mesh(new THREE.BoxGeometry(L, bodyH, W), mainMat);
    body.position.set(0, elev + plinthH + bodyH / 2, 0);
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    group.add(body);

    if (shape.shapeType === 'counter' || shape.shapeType === 'service_block') {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(L + 0.04, 0.045, W + 0.04), trimMat);
      cap.position.set(0, elev + H + 0.01, 0);
      group.add(cap);
    }
  }

  if (isSelected || hasWarning) {
    const hl = buildSelectionHighlightBox(L, H, W, isSelected ? 0x2563eb : 0xdc2626);
    hl.position.set(0, elev + H / 2, 0);
    group.add(hl);
  }

  group.position.set(shape.xM, 0, shape.zM);
  group.rotation.y = -((shape.rotationDeg || 0) * Math.PI) / 180;
  tagCadRef(group, { kind: 'customShape', id: shape.id });
  return group;
}

/**
 * Builds 3D overhead/wall/floor pipelines (cylindrical pipes) and rectangular galvanized exhaust/fresh-air ducts.
 */
export function buildUtilityRoute3D(input: {
  route: PlannerUtilityRoute;
  styles: PlannerUtilityStyleConfig[];
  isSelected: boolean;
  hasWarning: boolean;
  layerOpacity: number;
}): THREE.Group {
  const { route, styles, isSelected, hasWarning, layerOpacity } = input;
  const group = new THREE.Group();
  if (!route.points || route.points.length < 2) return group;

  const style = getUtilityStyle(route.routeType, styles);
  const colorHex = hasWarning ? '#dc2626' : route.colorHex || style.colorHex;
  const isDuct = route.routeType === 'exhaust_duct' || route.routeType === 'fresh_air';
  const mat = makeOpaqueOrTransparentMat(
    {
      color: new THREE.Color(colorHex),
      emissive: isSelected ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
      emissiveIntensity: isSelected ? 0.35 : 0,
      roughness: isDuct ? 0.35 : 0.28,
      metalness: isDuct ? 0.65 : 0.5,
    },
    layerOpacity
  );
  const flangeMat = makeOpaqueOrTransparentMat(
    { color: isSelected ? 0x2563eb : 0x334155, roughness: 0.4, metalness: 0.6 },
    layerOpacity
  );

  const slopeRatio = route.routeType === 'drainage' && route.slopePercent ? route.slopePercent / 100 : 0;
  const pipeRadius = clamp(((route.diameterMm || style.defaultDiameterMm || 32) / 1000) / 2, 0.016, 0.14);
  const ductW = clamp((route.ductWidthMm || style.defaultDuctWidthMm || 400) / 1000, 0.15, 1.2);
  const ductH = clamp((route.ductHeightMm || style.defaultDuctHeightMm || 280) / 1000, 0.12, 0.9);

  let cumulativeDist = 0;
  const pt3Ds: THREE.Vector3[] = route.points.map((pt, idx) => {
    if (idx > 0) {
      const prev = route.points[idx - 1];
      cumulativeDist += Math.hypot(pt.xM - prev.xM, pt.zM - prev.zM);
    }
    const y = Math.max(0.03, route.elevationM - cumulativeDist * slopeRatio);
    return new THREE.Vector3(pt.xM, y, pt.zM);
  });

  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < pt3Ds.length - 1; i++) {
    const a = pt3Ds[i];
    const b = pt3Ds[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.02) continue;
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);

    if (isDuct) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, ductH, ductW), mat);
      seg.position.copy(mid);
      seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      group.add(seg);

      // End flange collar
      const flange = new THREE.Mesh(new THREE.BoxGeometry(0.035, ductH + 0.04, ductW + 0.04), flangeMat);
      flange.position.copy(mid);
      flange.rotation.y = seg.rotation.y;
      group.add(flange);
    } else {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(pipeRadius, pipeRadius, len, 12), mat);
      seg.position.copy(mid);
      seg.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      group.add(seg);

      // Directional flow indicator cone at segment midpoint
      if (route.showArrows !== false && len >= 0.45) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(pipeRadius * 1.8, Math.min(0.16, pipeRadius * 4), 10),
          flangeMat
        );
        cone.position.copy(mid);
        cone.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        group.add(cone);
      }
    }
  }

  // Bend elbows / junction joints
  for (const pt of pt3Ds) {
    if (isDuct) {
      const joint = new THREE.Mesh(new THREE.BoxGeometry(ductW + 0.02, ductH + 0.02, ductW + 0.02), flangeMat);
      joint.position.copy(pt);
      group.add(joint);
    } else {
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(pipeRadius * 1.25, 10, 10), flangeMat);
      elbow.position.copy(pt);
      group.add(elbow);
    }
  }

  tagCadRef(group, { kind: 'utilityRoute', id: route.id });
  return group;
}
