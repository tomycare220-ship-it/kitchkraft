import * as THREE from 'three';

export type EquipmentModelId = 'range' | 'pulverizer' | 'softy';

export interface EquipmentModelSpec {
  id: EquipmentModelId;
  title: string;
  subtitle: string;
  category: string;
  specs: { label: string; value: string }[];
  defaultCamera: {
    pos: [number, number, number];
    target: [number, number, number];
  };
}

export const EQUIPMENT_CATALOG: EquipmentModelSpec[] = [
  {
    id: 'range',
    title: 'SS-304 4-Burner Commercial Range',
    subtitle: 'Heavy-duty hotel cooking range with cast-iron grates & rear backsplash',
    category: 'Cooking Range',
    specs: [
      { label: 'Body', value: 'AISI 304 · 16 Gauge' },
      { label: 'Burners', value: '4 High-Pressure Brass' },
      { label: 'Dimensions', value: '1200 × 850 × 850 mm' },
    ],
    defaultCamera: { pos: [2.8, 2.0, 3.1], target: [0, 0.85, 0] },
  },
  {
    id: 'pulverizer',
    title: 'Industrial SS-304 Pulverizer Mill',
    subtitle: 'Continuous-duty spice & grain grinding chamber with conical feed hopper',
    category: 'Custom Fabrication',
    specs: [
      { label: 'Chamber', value: 'Food-Grade SS 304' },
      { label: 'Drive', value: '5 HP / 10 HP 3-Phase' },
      { label: 'Output', value: '45 – 120 kg/hr' },
    ],
    defaultCamera: { pos: [2.5, 1.9, 2.8], target: [0, 0.9, 0] },
  },
  {
    id: 'softy',
    title: 'Twin-Flavor Softy Ice Cream Machine',
    subtitle: 'Commercial twin-hopper gravity-fed soft serve dispenser with twist valve',
    category: 'Ice Cream Plant',
    specs: [
      { label: 'Flavors', value: '2 + 1 Twist Dispenser' },
      { label: 'Cooling', value: 'R404a Dual Compressor' },
      { label: 'Capacity', value: '320 – 450 Cones/hr' },
    ],
    defaultCamera: { pos: [2.4, 1.85, 2.9], target: [0, 0.95, 0] },
  },
];

function createBrushedSteelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4dae2';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const shade = 198 + Math.floor(Math.sin(y * 0.7) * 10 + (Math.random() - 0.5) * 18);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGaugeTexture(label: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#475569';
  ctx.stroke();

  // Tick marks
  for (let i = 0; i <= 10; i++) {
    const angle = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const x1 = 128 + Math.cos(angle) * 80;
    const y1 = 128 + Math.sin(angle) * 80;
    const x2 = 128 + Math.cos(angle) * 98;
    const y2 = 128 + Math.sin(angle) * 98;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = i >= 8 ? 5 : 3;
    ctx.strokeStyle = i >= 8 ? '#dc2626' : '#334155';
    ctx.stroke();
  }

  // Needle
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(186, 86);
  ctx.lineWidth = 6;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 128, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 196);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDigitalPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('-6.5°C', 22, 62);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('HARDNESS: 92%', 22, 100);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(190, 24, 42, 24);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('AUTO', 193, 41);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function tagPart(obj: THREE.Object3D, explodeOffset: [number, number, number]): THREE.Object3D {
  obj.userData.basePos = obj.position.clone();
  obj.userData.explodeOffset = new THREE.Vector3(...explodeOffset);
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return obj;
}

function createMaterials() {
  const steelTex = createBrushedSteelTexture();
  return {
    steel: new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0xdbe2ea,
      metalness: 0.82,
      roughness: 0.28,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x3b4758,
      metalness: 0.72,
      roughness: 0.36,
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x26292e,
      metalness: 0.45,
      roughness: 0.76,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      metalness: 0.88,
      roughness: 0.26,
    }),
    navyAccent: new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      metalness: 0.25,
      roughness: 0.42,
    }),
    orangeAccent: new THREE.MeshStandardMaterial({
      color: 0xea580c,
      metalness: 0.2,
      roughness: 0.38,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x14161a,
      metalness: 0.05,
      roughness: 0.9,
    }),
    acrylic: new THREE.MeshPhysicalMaterial({
      color: 0xcbe5ff,
      roughness: 0.12,
      metalness: 0.0,
      transmission: 0.65,
      transparent: true,
      opacity: 0.82,
    }),
  };
}

function buildCookingRange(): THREE.Group {
  const group = new THREE.Group();
  const mats = createMaterials();

  // 1. 4 Tubular SS Legs + Rubber Leveling Feet
  const legsGroup = new THREE.Group();
  const legPositions: [number, number][] = [
    [-0.78, -0.45],
    [0.78, -0.45],
    [-0.78, 0.45],
    [0.78, 0.45],
  ];
  const legGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.66, 20);
  const footGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.04, 16);
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, mats.steel);
    leg.position.set(lx, 0.35, lz);
    legsGroup.add(leg);
    const foot = new THREE.Mesh(footGeo, mats.rubber);
    foot.position.set(lx, 0.02, lz);
    legsGroup.add(foot);
  }
  group.add(tagPart(legsGroup, [0, -0.25, 0]));

  // 2. Undershelf
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 0.88), mats.steel);
  shelf.position.set(0, 0.24, 0);
  group.add(tagPart(shelf, [0, -0.18, 0]));

  // 3. Main Beveled Range Deck Chassis (ExtrudeGeometry)
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.85, -0.18);
  deckShape.lineTo(0.85, -0.18);
  deckShape.lineTo(0.85, 0.14);
  deckShape.lineTo(-0.85, 0.14);
  deckShape.closePath();
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 1.0,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  deckGeo.center();
  const deck = new THREE.Mesh(deckGeo, mats.steel);
  deck.position.set(0, 0.84, 0);
  group.add(tagPart(deck, [0, 0, 0]));

  // 4. Front Control Fascia + Brand Strip
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.22, 0.06), mats.navyAccent);
  fascia.position.set(0, 0.81, 0.52);
  group.add(tagPart(fascia, [0, 0, 0.28]));

  // 5. 4 Heavy-Duty Control Knobs with Brass Rings
  const knobsGroup = new THREE.Group();
  const knobXs = [-0.56, -0.19, 0.19, 0.56];
  for (const kx of knobXs) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.025, 24), mats.brass);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(kx, 0.81, 0.56);
    knobsGroup.add(bezel);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.045, 20), mats.castIron);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(kx, 0.81, 0.585);
    knobsGroup.add(dial);

    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.015), mats.orangeAccent);
    notch.position.set(kx, 0.822, 0.608);
    knobsGroup.add(notch);
  }
  group.add(tagPart(knobsGroup, [0, 0, 0.45]));

  // 6. Slide-Out Stainless Drip Tray
  const dripTray = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.035, 0.82), mats.darkSteel);
  dripTray.position.set(0, 0.66, 0.04);
  group.add(tagPart(dripTray, [0, -0.05, 0.52]));

  // 7. 4 Cast-Iron Pan Grates + LatheGeometry Brass Burners
  const burnerGroup = new THREE.Group();
  const burnerProfile = [
    new THREE.Vector2(0.03, 0),
    new THREE.Vector2(0.09, 0.015),
    new THREE.Vector2(0.11, 0.045),
    new THREE.Vector2(0.095, 0.055),
    new THREE.Vector2(0.045, 0.055),
    new THREE.Vector2(0.03, 0.02),
  ];
  const burnerGeo = new THREE.LatheGeometry(burnerProfile, 24);
  const burnerCoords: [number, number][] = [
    [-0.44, -0.22],
    [0.44, -0.22],
    [-0.44, 0.22],
    [0.44, 0.22],
  ];
  for (const [bx, bz] of burnerCoords) {
    const crown = new THREE.Mesh(burnerGeo, mats.brass);
    crown.position.set(bx, 1.0, bz);
    burnerGroup.add(crown);

    const grateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.032, 0.38), mats.castIron);
    grateFrame.position.set(bx, 1.045, bz);
    burnerGroup.add(grateFrame);

    // Cross fingers on top of grate
    const finA = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.035), mats.castIron);
    finA.position.set(bx, 1.052, bz);
    burnerGroup.add(finA);
    const finB = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.36), mats.castIron);
    finB.position.set(bx, 1.052, bz);
    burnerGroup.add(finB);
  }
  group.add(tagPart(burnerGroup, [0, 0.42, 0]));

  // 8. Rear Hygienic Backsplash + Top Pot Rail (TubeGeometry)
  const backsplashGroup = new THREE.Group();
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.56, 0.05), mats.steel);
  backPanel.position.set(0, 1.28, -0.49);
  backsplashGroup.add(backPanel);

  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.76, 1.54, -0.46),
    new THREE.Vector3(-0.76, 1.54, -0.34),
    new THREE.Vector3(0.76, 1.54, -0.34),
    new THREE.Vector3(0.76, 1.54, -0.46),
  ]);
  const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 28, 0.018, 12, false), mats.steel);
  backsplashGroup.add(rail);
  group.add(tagPart(backsplashGroup, [0, 0.3, -0.35]));

  return group;
}

function buildPulverizer(): THREE.Group {
  const group = new THREE.Group();
  const mats = createMaterials();

  // 1. Welded Heavy Frame Base + Isolation Feet
  const baseGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.92), mats.navyAccent);
  basePlate.position.set(0, 0.08, 0);
  baseGroup.add(basePlate);
  const footCoords: [number, number][] = [
    [-0.6, -0.38],
    [0.6, -0.38],
    [-0.6, 0.38],
    [0.6, 0.38],
  ];
  for (const [fx, fz] of footCoords) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.04, 16), mats.rubber);
    pad.position.set(fx, 0.02, fz);
    baseGroup.add(pad);
  }
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.62), mats.steel);
  pedestal.position.set(-0.22, 0.4, 0);
  baseGroup.add(pedestal);
  group.add(tagPart(baseGroup, [0, -0.22, 0]));

  // 2. Cylindrical Grinding Chamber Drum + Front Hinged Door with Bolts
  const chamberGroup = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.42, 32), mats.steel);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(-0.22, 0.92, 0);
  chamberGroup.add(drum);

  const flangeRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 12, 32), mats.darkSteel);
  flangeRing.position.set(-0.22, 0.92, 0.21);
  chamberGroup.add(flangeRing);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.07, 6), mats.brass);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(-0.22 + Math.cos(a) * 0.35, 0.92 + Math.sin(a) * 0.35, 0.24);
    chamberGroup.add(bolt);
  }
  group.add(tagPart(chamberGroup, [-0.15, 0.08, 0.3]));

  // 3. Conical Stainless Feed Hopper (LatheGeometry)
  const hopperPts = [
    new THREE.Vector2(0.07, 0),
    new THREE.Vector2(0.09, 0.14),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.34, 0.62),
  ];
  const hopper = new THREE.Mesh(new THREE.LatheGeometry(hopperPts, 32), mats.steel);
  hopper.position.set(-0.22, 1.24, 0);
  group.add(tagPart(hopper, [0, 0.52, 0]));

  // 4. Discharge Chute & Cloth Sleeve Collar
  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 20), mats.darkSteel);
  chute.position.set(-0.22, 0.46, 0.26);
  chute.rotation.x = 0.35;
  group.add(tagPart(chute, [0, -0.15, 0.4]));

  // 5. 5 HP Electric Motor with Cooling Fins
  const motorGroup = new THREE.Group();
  const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.52, 24), mats.navyAccent);
  motorBody.rotation.z = Math.PI / 2;
  motorBody.position.set(0.38, 0.36, 0);
  motorGroup.add(motorBody);
  for (let f = -0.18; f <= 0.18; f += 0.06) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.015, 24), mats.darkSteel);
    fin.rotation.z = Math.PI / 2;
    fin.position.set(0.38 + f, 0.36, 0);
    motorGroup.add(fin);
  }
  const terminalBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.14), mats.castIron);
  terminalBox.position.set(0.38, 0.59, 0);
  motorGroup.add(terminalBox);
  group.add(tagPart(motorGroup, [0.42, 0, 0]));

  // 6. Safety V-Belt Guard (ExtrudeGeometry)
  const guardShape = new THREE.Shape();
  guardShape.absarc(0, 0, 0.17, -Math.PI / 2, Math.PI / 2, false);
  guardShape.absarc(-0.56, 0.52, 0.21, Math.PI / 2, -Math.PI / 2, false);
  guardShape.closePath();
  const beltGuard = new THREE.Mesh(
    new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    }),
    mats.orangeAccent
  );
  beltGuard.position.set(0.36, 0.36, -0.34);
  group.add(tagPart(beltGuard, [0.15, 0.1, -0.45]));

  // 7. Side Ammeter / Load Control Panel with Gauge Texture
  const panelGroup = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.12), mats.darkSteel);
  box.position.set(0.38, 0.94, 0.16);
  panelGroup.add(box);

  const gaugeMat = new THREE.MeshStandardMaterial({
    map: createGaugeTexture('AMP', '#ea580c'),
    roughness: 0.2,
    metalness: 0.1,
  });
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 24), gaugeMat);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.38, 1.0, 0.225);
  panelGroup.add(dial);

  const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 16), mats.brass);
  startBtn.rotation.x = Math.PI / 2;
  startBtn.position.set(0.33, 0.85, 0.225);
  panelGroup.add(startBtn);
  group.add(tagPart(panelGroup, [0.35, 0.22, 0.25]));

  return group;
}

function buildSoftyMachine(): THREE.Group {
  const group = new THREE.Group();
  const mats = createMaterials();

  // 1. 4 Heavy Industrial Casters
  const casters = new THREE.Group();
  const cCoords: [number, number][] = [
    [-0.28, -0.32],
    [0.28, -0.32],
    [-0.28, 0.32],
    [0.28, 0.32],
  ];
  for (const [cx, cz] of cCoords) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 18), mats.rubber);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(cx, 0.055, cz);
    casters.add(wheel);
  }
  group.add(tagPart(casters, [0, -0.22, 0]));

  // 2. Main Brushed Stainless Vertical Cabinet
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.38, 0.82), mats.steel);
  body.position.set(0, 0.8, 0);
  group.add(tagPart(body, [0, 0, 0]));

  // 3. Side Louvered Cooling Vents
  const vents = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const slatL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.54), mats.darkSteel);
    slatL.position.set(-0.375, 0.36 + i * 0.09, 0);
    vents.add(slatL);
    const slatR = slatL.clone();
    slatR.position.x = 0.375;
    vents.add(slatR);
  }
  group.add(tagPart(vents, [0, 0, -0.25]));

  // 4. Upper Twin Mix Hoppers + Clear Acrylic Lids
  const hoppers = new THREE.Group();
  const topCollar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.84), mats.navyAccent);
  topCollar.position.set(0, 1.52, 0);
  hoppers.add(topCollar);

  for (const hx of [-0.18, 0.18]) {
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.56), mats.acrylic);
    lid.position.set(hx, 1.59, -0.02);
    hoppers.add(lid);
  }
  group.add(tagPart(hoppers, [0, 0.45, 0]));

  // 5. Digital Temperature & Hardness Control Panel
  const digitalMat = new THREE.MeshStandardMaterial({
    map: createDigitalPanelTexture(),
    roughness: 0.2,
    metalness: 0.1,
  });
  const display = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.24, 0.03), digitalMat);
  display.position.set(0, 1.34, 0.42);
  group.add(tagPart(display, [0, 0.12, 0.32]));

  // 6. Front Dispensing Block + 3 Sculpted Levers + 3 Star Nozzles
  const dispenser = new THREE.Group();
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.16), mats.darkSteel);
  block.position.set(0, 1.04, 0.48);
  dispenser.add(block);

  const leverXs = [-0.17, 0, 0.17];
  leverXs.forEach((lx, idx) => {
    const lever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, 0.24, 14),
      idx === 1 ? mats.orangeAccent : mats.brass
    );
    lever.rotation.x = 0.42;
    lever.position.set(lx, 1.19, 0.55);
    dispenser.add(lever);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 16), mats.navyAccent);
    knob.position.set(lx, 1.3, 0.6);
    dispenser.add(knob);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.024, 0.08, 12), mats.steel);
    nozzle.position.set(lx, 0.88, 0.49);
    dispenser.add(nozzle);
  });
  group.add(tagPart(dispenser, [0, 0, 0.48]));

  // 7. Slotted Stainless Drip Tray
  const dripTray = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.26), mats.steel);
  dripTray.position.set(0, 0.62, 0.52);
  group.add(tagPart(dripTray, [0, -0.1, 0.42]));

  return group;
}

export function createEquipmentModel(id: EquipmentModelId): THREE.Group {
  if (id === 'pulverizer') return buildPulverizer();
  if (id === 'softy') return buildSoftyMachine();
  return buildCookingRange();
}

export function applyExplodeFactor(group: THREE.Group, factor: number): void {
  const clamped = Math.max(0, Math.min(1, factor));
  for (const child of group.children) {
    const basePos = child.userData.basePos as THREE.Vector3 | undefined;
    const offset = child.userData.explodeOffset as THREE.Vector3 | undefined;
    if (basePos && offset) {
      child.position.copy(basePos).addScaledVector(offset, clamped);
    }
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        mat.dispose();
      }
    }
  });
}
