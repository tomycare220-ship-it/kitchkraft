import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Equipment3DArchetype, PlannerUnit } from '../types';
import { formatLength, sanitizeAssetUrl } from '../utils/plannerMath';

export interface BuildEquipment3DOptions {
  archetype: Equipment3DArchetype;
  lengthM: number;
  widthM: number;
  heightM: number;
  productName?: string;
  isSelected?: boolean;
  hasWarning?: boolean;
  isSoftwareGl?: boolean;
  showFloorShadowRing?: boolean;
  /** When true, exhaust hoods / wall shelves stay grounded at y=0 for showroom studio inspection */
  studioGrounded?: boolean;
}

interface BrushedSteelMaps {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

let cachedSteelMaps: BrushedSteelMaps | null = null;
const gltfCache = new Map<string, Promise<THREE.Group>>();
const sharedGltfLoader = new GLTFLoader();

function getBrushedSteelMaps(): BrushedSteelMaps {
  if (cachedSteelMaps) return cachedSteelMaps;

  const size = 512;

  // 1. Albedo map (SRGB): fine SS-304 directional brushed satin grain
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  aCtx.fillStyle = '#dde3ea';
  aCtx.fillRect(0, 0, size, size);

  // 2. Roughness map (linear): subtle anisotropic sheen variation across horizontal brush streaks
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(74,74,74)'; // ~0.29 base roughness multiplier
  rCtx.fillRect(0, 0, size, size);

  // 3. Bump map (linear): micro-scratches that catch the camera-following directional light
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random streaks for consistent, realistic satin SS-304 finish
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 0.14) * 5 + Math.cos(y * 0.43) * 3;
    const jitter = (nextRand() - 0.5) * 18;
    const aShade = Math.max(194, Math.min(244, Math.round(218 + wave + jitter * 0.7)));
    aCtx.fillStyle = `rgb(${aShade},${Math.min(248, aShade + 2)},${Math.min(252, aShade + 6)})`;
    aCtx.fillRect(0, y, size, 1);

    const rShade = Math.max(46, Math.min(116, Math.round(74 - wave * 1.4 - jitter * 1.1)));
    rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rCtx.fillRect(0, y, size, 1);

    const bShade = Math.max(70, Math.min(186, Math.round(128 + wave * 2.2 + jitter * 1.6)));
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(0, y, size, 1);
  }

  // Fine broken hairline micro-brushing passes
  for (let i = 0; i < 420; i++) {
    const x = Math.floor(nextRand() * size);
    const y = Math.floor(nextRand() * size);
    const len = 28 + Math.floor(nextRand() * 140);
    const bright = nextRand() > 0.5;

    aCtx.fillStyle = bright ? 'rgba(255,255,255,0.16)' : 'rgba(130,145,165,0.12)';
    aCtx.fillRect(x, y, len, 1);

    rCtx.fillStyle = bright ? 'rgba(42,42,42,0.35)' : 'rgba(128,128,128,0.3)';
    rCtx.fillRect(x, y, len, 1);

    bCtx.fillStyle = bright ? 'rgba(195,195,195,0.35)' : 'rgba(68,68,68,0.35)';
    bCtx.fillRect(x, y, len, 1);
  }

  const configureTex = (
    canvas: HTMLCanvasElement,
    colorSpace: THREE.ColorSpace
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = colorSpace;
    tex.anisotropy = 8;
    tex.userData.shared = true;
    return tex;
  };

  cachedSteelMaps = {
    albedo: configureTex(albedoCanvas, THREE.SRGBColorSpace),
    roughness: configureTex(roughCanvas, THREE.NoColorSpace),
    bump: configureTex(bumpCanvas, THREE.NoColorSpace),
  };
  return cachedSteelMaps;
}

interface EquipmentPalette {
  ssBody: THREE.MeshStandardMaterial;
  ssTrim: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  brandAccent: THREE.MeshStandardMaterial;
  glass: THREE.Material;
  ledDisplay: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  granite: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  warmGlow: THREE.MeshStandardMaterial;
}

function createEquipmentPalette(opts: {
  isSelected?: boolean;
  hasWarning?: boolean;
  isSoftwareGl?: boolean;
}): EquipmentPalette {
  const steelMaps = getBrushedSteelMaps();
  const tint = opts.hasWarning ? 0xfca5a5 : opts.isSelected ? 0xcbe9ff : 0xe8edf3;
  const glass = opts.isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.48,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.08,
        metalness: 0.05,
        transmission: 0.55,
        transparent: true,
        opacity: 0.62,
      });

  const palette: EquipmentPalette = {
    ssBody: new THREE.MeshStandardMaterial({
      color: tint,
      map: steelMaps.albedo,
      roughnessMap: steelMaps.roughness,
      bumpMap: steelMaps.bump,
      bumpScale: 0.0024,
      roughness: 0.88,
      metalness: 0.86,
      envMapIntensity: 1.15,
    }),
    ssTrim: new THREE.MeshStandardMaterial({
      color: opts.hasWarning ? 0xfef2f2 : 0xf4f7fb,
      roughnessMap: steelMaps.roughness,
      roughness: 0.62,
      metalness: 0.94,
      envMapIntensity: 1.25,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.68,
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.82,
      metalness: 0.35,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.88,
    }),
    brandAccent: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.32,
      metalness: 0.45,
    }),
    glass,
    ledDisplay: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.92,
      metalness: 0.05,
    }),
    granite: new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.22,
      metalness: 0.15,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.7,
      metalness: 0.04,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    }),
  };

  palette.ssBody.userData.pbrRole = 'stainless_body';
  palette.ssTrim.userData.pbrRole = 'stainless_trim';
  palette.darkSteel.userData.pbrRole = 'dark_steel';
  palette.castIron.userData.pbrRole = 'cast_iron';
  palette.brass.userData.pbrRole = 'brass';
  palette.brandAccent.userData.pbrRole = 'brand_accent';
  palette.glass.userData.pbrRole = 'glass';
  palette.ledDisplay.userData.pbrRole = 'led_display';
  palette.rubber.userData.pbrRole = 'rubber';
  palette.granite.userData.pbrRole = 'granite';
  palette.wood.userData.pbrRole = 'wood';
  palette.warmGlow.userData.pbrRole = 'warm_glow';

  return palette;
}

function addPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  explodeOffset: [number, number, number] = [0, 0, 0],
  rot?: [number, number, number],
  castShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.userData.basePos = new THREE.Vector3(pos[0], pos[1], pos[2]);
  mesh.userData.explodeOffset = new THREE.Vector3(explodeOffset[0], explodeOffset[1], explodeOffset[2]);
  parent.add(mesh);
  return mesh;
}

function addTubularLegs(
  group: THREE.Group,
  L: number,
  W: number,
  legH: number,
  pal: EquipmentPalette,
  castShadow: boolean,
  withCasters = false
) {
  const insetX = Math.min(0.075, L * 0.14);
  const insetZ = Math.min(0.075, W * 0.14);
  const xOff = Math.max(0.05, L / 2 - insetX);
  const zOff = Math.max(0.05, W / 2 - insetZ);
  const rad = Math.min(0.024, Math.min(L, W) * 0.045);
  const footH = withCasters ? 0.075 : 0.035;
  const tubeH = Math.max(0.08, legH - footH);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * xOff;
      const lz = sz * zOff;
      addPart(
        group,
        new THREE.CylinderGeometry(rad, rad, tubeH, 12),
        pal.ssTrim,
        [lx, footH + tubeH / 2, lz],
        [sx * 0.08, -0.08, sz * 0.08],
        undefined,
        castShadow
      );
      if (withCasters) {
        addPart(
          group,
          new THREE.CylinderGeometry(0.036, 0.036, 0.026, 14),
          pal.rubber,
          [lx, 0.036, lz],
          [sx * 0.08, -0.14, sz * 0.08],
          [0, 0, Math.PI / 2],
          castShadow
        );
      } else {
        addPart(
          group,
          new THREE.CylinderGeometry(rad * 1.15, rad * 1.35, footH, 10),
          pal.darkSteel,
          [lx, footH / 2, lz],
          [sx * 0.08, -0.12, sz * 0.08],
          undefined,
          castShadow
        );
      }
    }
  }
}

/**
 * Builds an actual multi-part commercial kitchen 3D equipment model dynamically sized to (lengthM, widthM, heightM).
 * Grounded at y = 0 with bottom-center pivot (0, 0, 0).
 */
export function buildCommercialEquipment3D(opts: BuildEquipment3DOptions): THREE.Group {
  const group = new THREE.Group();
  const L = Math.max(0.22, opts.lengthM);
  const W = Math.max(0.22, opts.widthM);
  const H = Math.max(0.18, opts.heightM);
  const castShadow = !opts.isSoftwareGl;
  const pal = createEquipmentPalette(opts);
  const nameLower = (opts.productName || '').toLowerCase();

  switch (opts.archetype) {
    case 'cooking_range':
    case 'chinese_wok': {
      const isWok = opts.archetype === 'chinese_wok';
      const deckH = Math.min(0.24, H * 0.34);
      const legH = Math.max(0.18, H - deckH);
      addTubularLegs(group, L, W, legH, pal, castShadow);

      // Lower stainless undershelf
      addPart(
        group,
        new THREE.BoxGeometry(L - 0.1, 0.032, W - 0.1),
        pal.ssBody,
        [0, Math.min(0.22, legH * 0.36), 0],
        [0, -0.1, 0],
        undefined,
        castShadow
      );

      // Main burner deck housing
      addPart(
        group,
        new THREE.BoxGeometry(L, deckH, W),
        pal.ssBody,
        [0, H - deckH / 2, 0],
        [0, 0.04, 0],
        undefined,
        castShadow
      );

      // Front manifold bezel & drip tray
      addPart(
        group,
        new THREE.BoxGeometry(L - 0.04, deckH * 0.52, 0.025),
        pal.darkSteel,
        [0, H - deckH * 0.48, W / 2 + 0.012],
        [0, 0.04, 0.14],
        undefined,
        castShadow
      );

      // Determine burner layout dynamically from name + Length
      let cols = Math.max(1, Math.min(4, Math.round(L / 0.46)));
      let rows = !isWok && (nameLower.includes('four') || nameLower.includes('4') || nameLower.includes('six') || nameLower.includes('6') || W >= 0.74) ? 2 : 1;
      if (nameLower.includes('single') || nameLower.includes('1 burner')) {
        cols = 1;
        rows = 1;
      } else if (nameLower.includes('double') || nameLower.includes('two') || nameLower.includes('twin')) {
        cols = 2;
        rows = 1;
      } else if (nameLower.includes('four') || nameLower.includes('4 burner')) {
        cols = 2;
        rows = 2;
      } else if (nameLower.includes('six') || nameLower.includes('6 burner')) {
        cols = 3;
        rows = 2;
      }

      const cellW = (L - 0.12) / cols;
      const cellD = (W - 0.14) / rows;
      for (let c = 0; c < cols; c++) {
        const bx = -L / 2 + 0.06 + (c + 0.5) * cellW;
        for (let r = 0; r < rows; r++) {
          const bz = -W / 2 + 0.07 + (r + 0.5) * cellD;
          if (isWok) {
            // Circular cast-iron wok ring + raised crown
            addPart(
              group,
              new THREE.TorusGeometry(Math.min(cellW, cellD) * 0.34, 0.024, 10, 24),
              pal.castIron,
              [bx, H + 0.028, bz],
              [0, 0.24, 0],
              [Math.PI / 2, 0, 0],
              castShadow
            );
          } else {
            // Square heavy-duty cast-iron pan support grate
            addPart(
              group,
              new THREE.BoxGeometry(cellW * 0.78, 0.032, cellD * 0.78),
              pal.castIron,
              [bx, H + 0.018, bz],
              [0, 0.22, 0],
              undefined,
              castShadow
            );
          }
          // Brass burner head
          addPart(
            group,
            new THREE.CylinderGeometry(Math.min(0.065, cellW * 0.16), Math.min(0.078, cellW * 0.19), 0.024, 16),
            pal.brass,
            [bx, H + 0.036, bz],
            [0, 0.32, 0],
            undefined,
            castShadow
          );
        }
        // Control knobs across front rail
        for (let r = 0; r < rows; r++) {
          const kx = bx + (rows === 2 ? (r === 0 ? -0.045 : 0.045) : 0);
          addPart(
            group,
            new THREE.CylinderGeometry(0.022, 0.026, 0.03, 14),
            pal.brass,
            [kx, H - deckH * 0.48, W / 2 + 0.03],
            [0, 0.04, 0.2],
            [Math.PI / 2, 0, 0],
            castShadow
          );
        }
      }

      // Tall rear backsplash (with swing water faucets on Chinese Wok)
      const splashH = isWok ? 0.3 : 0.18;
      addPart(
        group,
        new THREE.BoxGeometry(L, splashH, 0.045),
        pal.ssBody,
        [0, H + splashH / 2, -W / 2 + 0.024],
        [0, 0.24, -0.16],
        undefined,
        castShadow
      );
      if (isWok) {
        for (let c = 0; c < cols; c++) {
          const bx = -L / 2 + 0.06 + (c + 0.5) * cellW;
          addPart(
            group,
            new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10),
            pal.ssTrim,
            [bx, H + 0.22, -W / 2 + 0.12],
            [0, 0.28, -0.14],
            [Math.PI / 2, 0, 0],
            castShadow
          );
        }
      }
      break;
    }

    case 'tandoor': {
      const bodyH = H - 0.075;
      addTubularLegs(group, L, W, 0.08, pal, castShadow, true);
      // Insulated square stainless outer casing
      addPart(
        group,
        new THREE.BoxGeometry(L, bodyH, W),
        pal.ssBody,
        [0, 0.075 + bodyH / 2, 0],
        [0, 0.05, 0],
        undefined,
        castShadow
      );
      // Top bevel rim + dark circular clay mouth opening
      const mouthR = Math.min(L, W) * 0.3;
      addPart(
        group,
        new THREE.TorusGeometry(mouthR, 0.032, 12, 28),
        pal.brass,
        [0, H + 0.012, 0],
        [0, 0.24, 0],
        [Math.PI / 2, 0, 0],
        castShadow
      );
      addPart(
        group,
        new THREE.CylinderGeometry(mouthR * 0.92, mouthR * 0.92, 0.02, 24),
        pal.castIron,
        [0, H + 0.004, 0],
        [0, 0.2, 0],
        undefined,
        false
      );
      // Ash cleanout door & side push handles
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.28, bodyH * 0.22, 0.025),
        pal.darkSteel,
        [0, 0.2, W / 2 + 0.012],
        [0, 0, 0.16],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.72, 0.028, 0.045),
        pal.ssTrim,
        [0, H * 0.76, W / 2 + 0.03],
        [0, 0.05, 0.18],
        undefined,
        castShadow
      );
      break;
    }

    case 'deep_fryer': {
      const tankH = Math.min(0.32, H * 0.42);
      addTubularLegs(group, L, W, H - tankH, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L, tankH, W),
        pal.ssBody,
        [0, H - tankH / 2, 0],
        [0, 0.05, 0],
        undefined,
        castShadow
      );
      // Twin oil vats & wire mesh fryer baskets
      const vats = L >= 0.55 ? 2 : 1;
      for (let i = 0; i < vats; i++) {
        const vx = vats === 2 ? (i === 0 ? -L * 0.23 : L * 0.23) : 0;
        const vatW = vats === 2 ? L * 0.38 : L * 0.72;
        addPart(
          group,
          new THREE.BoxGeometry(vatW, 0.04, W * 0.66),
          pal.darkSteel,
          [vx, H + 0.01, -0.02],
          [0, 0.22, 0],
          undefined,
          castShadow
        );
        // Basket handle
        addPart(
          group,
          new THREE.BoxGeometry(0.032, 0.026, 0.22),
          pal.brandAccent,
          [vx, H + 0.075, W * 0.38],
          [0, 0.3, 0.14],
          [-0.25, 0, 0],
          castShadow
        );
      }
      // Thermostat control hood at rear
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.18, 0.12),
        pal.ssTrim,
        [0, H + 0.09, -W / 2 + 0.06],
        [0, 0.22, -0.14],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.32, 0.055, 0.02),
        pal.ledDisplay,
        [0, H - tankH * 0.38, W / 2 + 0.012],
        [0, 0.05, 0.15],
        undefined,
        false
      );
      break;
    }

    case 'griddle_plate': {
      const deckH = Math.min(0.24, H * 0.32);
      addTubularLegs(group, L, W, H - deckH, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L - 0.1, 0.03, W - 0.1),
        pal.ssBody,
        [0, 0.22, 0],
        [0, -0.1, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L, deckH, W),
        pal.ssBody,
        [0, H - deckH / 2, 0],
        [0, 0.04, 0],
        undefined,
        castShadow
      );
      // Heavy MS polished griddle / tawa hot plate
      addPart(
        group,
        new THREE.BoxGeometry(L - 0.06, 0.035, W - 0.08),
        pal.castIron,
        [0, H + 0.018, 0],
        [0, 0.22, 0],
        undefined,
        castShadow
      );
      // 3-sided grease splash guard
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.12, 0.025),
        pal.ssTrim,
        [0, H + 0.06, -W / 2 + 0.014],
        [0, 0.26, -0.12],
        undefined,
        castShadow
      );
      for (const sx of [-1, 1]) {
        addPart(
          group,
          new THREE.BoxGeometry(0.025, 0.1, W - 0.04),
          pal.ssTrim,
          [sx * (L / 2 - 0.014), H + 0.05, 0],
          [sx * 0.12, 0.24, 0],
          undefined,
          castShadow
        );
      }
      // Front control knobs
      const knobs = Math.max(2, Math.min(4, Math.round(L / 0.38)));
      for (let k = 0; k < knobs; k++) {
        const kx = -L / 2 + ((k + 0.5) * L) / knobs;
        addPart(
          group,
          new THREE.CylinderGeometry(0.022, 0.025, 0.03, 14),
          pal.brass,
          [kx, H - deckH * 0.5, W / 2 + 0.022],
          [0, 0.04, 0.18],
          [Math.PI / 2, 0, 0],
          castShadow
        );
      }
      break;
    }

    case 'tilting_pan': {
      // Twin side pedestal columns + tilting stainless cooking vessel + handwheel
      for (const sx of [-1, 1]) {
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.14, H * 0.84, W * 0.52),
          pal.ssBody,
          [sx * (L * 0.43), H * 0.42, 0],
          [sx * 0.18, 0, 0],
          undefined,
          castShadow
        );
      }
      // Tilting pan/drum vessel
      const panW = L * 0.7;
      const panH = H * 0.42;
      addPart(
        group,
        new THREE.BoxGeometry(panW, panH, W * 0.84),
        pal.ssTrim,
        [0, H * 0.64, 0],
        [0, 0.18, 0],
        undefined,
        castShadow
      );
      // Hinged lid
      addPart(
        group,
        new THREE.BoxGeometry(panW * 0.96, 0.045, W * 0.8),
        pal.ssBody,
        [0, H * 0.88, 0],
        [0, 0.34, 0],
        undefined,
        castShadow
      );
      // Side tilt handwheel
      addPart(
        group,
        new THREE.TorusGeometry(0.11, 0.018, 10, 22),
        pal.darkSteel,
        [L * 0.52, H * 0.62, 0],
        [0.24, 0, 0],
        [0, Math.PI / 2, 0],
        castShadow
      );
      break;
    }

    case 'bain_marie':
    case 'display_counter': {
      const isBain = opts.archetype === 'bain_marie';
      const baseH = H * 0.66;
      const glassH = Math.max(0.24, H - baseH);
      // Lower stainless counter cabinet with front brand panel
      addPart(
        group,
        new THREE.BoxGeometry(L, baseH, W),
        pal.ssBody,
        [0, baseH / 2, 0],
        [0, -0.05, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.94, baseH * 0.72, 0.025),
        isBain ? pal.darkSteel : pal.brandAccent,
        [0, baseH * 0.5, W / 2 + 0.012],
        [0, -0.05, 0.14],
        undefined,
        castShadow
      );
      // GN pans / illuminated display trays on deck
      const pans = Math.max(2, Math.min(6, Math.round(L / 0.32)));
      const panStep = (L - 0.14) / pans;
      for (let i = 0; i < pans; i++) {
        const px = -L / 2 + 0.07 + (i + 0.5) * panStep;
        addPart(
          group,
          new THREE.BoxGeometry(panStep * 0.84, 0.05, W * 0.66),
          pal.ssTrim,
          [px, baseH + 0.025, 0],
          [0, 0.16, 0],
          undefined,
          castShadow
        );
      }
      // Tempered glass sneeze guard / curved display canopy
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.96, glassH, W * 0.82),
        pal.glass,
        [0, baseH + glassH / 2, -W * 0.04],
        [0, 0.28, 0],
        undefined,
        false
      );
      // Internal glass shelf for display counters
      if (!isBain && glassH > 0.35) {
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.9, 0.018, W * 0.56),
          pal.glass,
          [0, baseH + glassH * 0.48, -W * 0.06],
          [0, 0.22, 0],
          undefined,
          false
        );
      }
      // Top stainless canopy rail + warm LED light strip
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.036, W * 0.86),
        pal.ssTrim,
        [0, H - 0.018, -W * 0.04],
        [0, 0.38, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.86, 0.018, 0.03),
        pal.warmGlow,
        [0, H - 0.045, 0],
        [0, 0.34, 0],
        undefined,
        false
      );
      break;
    }

    case 'refrigerator_single':
    case 'refrigerator_double':
    case 'display_chiller': {
      const isGlassFront = opts.archetype === 'display_chiller';
      const legH = 0.1;
      const cabH = H - legH;
      addTubularLegs(group, L, W, legH, pal, castShadow, true);

      // Insulated cabinet body
      addPart(
        group,
        new THREE.BoxGeometry(L, cabH, W),
        pal.ssBody,
        [0, legH + cabH / 2, 0],
        [0, 0.02, 0],
        undefined,
        castShadow
      );

      // Top compressor louver grille + digital temp controller
      const headerH = Math.min(0.24, cabH * 0.15);
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.92, headerH, 0.025),
        pal.darkSteel,
        [0, H - headerH / 2 - 0.02, W / 2 + 0.012],
        [0, 0.14, 0.14],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(0.14, 0.055, 0.028),
        pal.ledDisplay,
        [L * 0.28, H - headerH / 2 - 0.02, W / 2 + 0.018],
        [0, 0.14, 0.18],
        undefined,
        false
      );

      // Door panels (1, 2, or 4 doors based on width/archetype)
      const doorCols = opts.archetype === 'refrigerator_double' || L >= 1.1 ? 2 : 1;
      const doorRows = H >= 1.75 && !isGlassFront ? 2 : 1;
      const doorsAreaH = cabH - headerH - 0.06;
      const dW = (L - 0.06 - (doorCols - 1) * 0.025) / doorCols;
      const dH = (doorsAreaH - (doorRows - 1) * 0.025) / doorRows;

      for (let c = 0; c < doorCols; c++) {
        const dx = -L / 2 + 0.03 + dW / 2 + c * (dW + 0.025);
        for (let r = 0; r < doorRows; r++) {
          const dy = legH + 0.03 + dH / 2 + r * (dH + 0.025);
          addPart(
            group,
            new THREE.BoxGeometry(dW, dH, 0.038),
            isGlassFront ? pal.glass : pal.ssTrim,
            [dx, dy, W / 2 + 0.02],
            [(c - (doorCols - 1) / 2) * 0.14, 0, 0.2],
            undefined,
            !isGlassFront && castShadow
          );
          // Vertical stainless door handle
          const handleX = doorCols === 2 ? (c === 0 ? dx + dW * 0.36 : dx - dW * 0.36) : dx + dW * 0.36;
          addPart(
            group,
            new THREE.BoxGeometry(0.026, Math.min(0.42, dH * 0.52), 0.042),
            pal.darkSteel,
            [handleX, dy, W / 2 + 0.055],
            [(c - (doorCols - 1) / 2) * 0.14, 0, 0.26],
            undefined,
            castShadow
          );
        }
      }
      break;
    }

    case 'deep_freezer': {
      // Horizontal chest freezer OR tall freezer based on height
      const legH = 0.075;
      addTubularLegs(group, L, W, legH, pal, castShadow, true);
      const bodyH = H - legH - 0.06;
      addPart(
        group,
        new THREE.BoxGeometry(L, bodyH, W),
        pal.ssBody,
        [0, legH + bodyH / 2, 0],
        [0, 0.02, 0],
        undefined,
        castShadow
      );
      // Twin top insulated lift lids
      const lids = L >= 1.0 ? 2 : 1;
      const lidW = (L - 0.04) / lids;
      for (let i = 0; i < lids; i++) {
        const lx = -L / 2 + 0.02 + lidW / 2 + i * lidW;
        addPart(
          group,
          new THREE.BoxGeometry(lidW - 0.015, 0.06, W - 0.02),
          pal.ssTrim,
          [lx, H - 0.03, 0],
          [0, 0.25, 0],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.BoxGeometry(lidW * 0.42, 0.028, 0.04),
          pal.darkSteel,
          [lx, H + 0.012, W / 2 - 0.08],
          [0, 0.3, 0],
          undefined,
          castShadow
        );
      }
      addPart(
        group,
        new THREE.BoxGeometry(0.14, 0.05, 0.02),
        pal.ledDisplay,
        [L * 0.34, legH + 0.16, W / 2 + 0.012],
        [0, 0, 0.14],
        undefined,
        false
      );
      break;
    }

    case 'undercounter_fridge': {
      const legH = 0.12;
      const topH = 0.05;
      const cabH = Math.max(0.35, H - legH - topH);
      addTubularLegs(group, L, W, legH, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L, cabH, W - 0.03),
        pal.ssBody,
        [0, legH + cabH / 2, 0],
        [0, 0.02, 0],
        undefined,
        castShadow
      );
      // Granite / SS prep worktop
      addPart(
        group,
        new THREE.BoxGeometry(L + 0.02, topH, W),
        nameLower.includes('granite') ? pal.granite : pal.ssTrim,
        [0, H - topH / 2, 0],
        [0, 0.22, 0],
        undefined,
        castShadow
      );
      // Compressor louver bay on right + doors
      const doors = Math.max(2, Math.min(4, Math.round(L / 0.5)));
      const louverW = Math.min(0.32, L * 0.2);
      const doorsSpan = L - louverW - 0.06;
      const dW = doorsSpan / doors - 0.018;
      for (let i = 0; i < doors; i++) {
        const dx = -L / 2 + 0.03 + dW / 2 + i * (dW + 0.018);
        addPart(
          group,
          new THREE.BoxGeometry(dW, cabH - 0.06, 0.03),
          pal.ssTrim,
          [dx, legH + cabH / 2, W / 2],
          [0, 0, 0.16],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.BoxGeometry(dW * 0.5, 0.025, 0.036),
          pal.darkSteel,
          [dx, legH + cabH - 0.1, W / 2 + 0.03],
          [0, 0, 0.22],
          undefined,
          castShadow
        );
      }
      addPart(
        group,
        new THREE.BoxGeometry(louverW - 0.03, cabH - 0.08, 0.025),
        pal.darkSteel,
        [L / 2 - louverW / 2 - 0.02, legH + cabH / 2, W / 2],
        [0.14, 0, 0.12],
        undefined,
        castShadow
      );
      break;
    }

    case 'sink_unit': {
      const apronH = Math.min(0.36, H * 0.44);
      const legH = Math.max(0.2, H - apronH);
      addTubularLegs(group, L, W, legH, pal, castShadow);
      // Lower cross-bracing pipes
      addPart(
        group,
        new THREE.BoxGeometry(L - 0.14, 0.024, 0.024),
        pal.ssTrim,
        [0, 0.2, -W / 2 + 0.075],
        [0, -0.08, 0],
        undefined,
        castShadow
      );
      // Sink apron deck
      addPart(
        group,
        new THREE.BoxGeometry(L, apronH, W),
        pal.ssBody,
        [0, H - apronH / 2, 0],
        [0, 0.06, 0],
        undefined,
        castShadow
      );
      // 1, 2, or 3 recessed sink basins based on name/length
      const bowls = nameLower.includes('three') || nameLower.includes('3')
        ? 3
        : nameLower.includes('single') || L < 0.95
        ? 1
        : 2;
      const hasDrainboard = nameLower.includes('drain') || L >= 1.35;
      const bowlsSpan = hasDrainboard ? L * 0.68 : L * 0.88;
      const startX = -L / 2 + 0.08;
      const bowlW = (bowlsSpan - (bowls - 1) * 0.06) / bowls;
      for (let b = 0; b < bowls; b++) {
        const bx = startX + bowlW / 2 + b * (bowlW + 0.06);
        addPart(
          group,
          new THREE.BoxGeometry(bowlW, 0.035, W * 0.68),
          pal.darkSteel,
          [bx, H + 0.008, 0.03],
          [0, 0.18, 0],
          undefined,
          false
        );
        // Gooseneck faucet
        addPart(
          group,
          new THREE.CylinderGeometry(0.014, 0.018, 0.26, 12),
          pal.ssTrim,
          [bx, H + 0.14, -W / 2 + 0.08],
          [0, 0.3, -0.08],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10),
          pal.ssTrim,
          [bx, H + 0.26, -W / 2 + 0.14],
          [0, 0.32, -0.05],
          [Math.PI / 2, 0, 0],
          castShadow
        );
      }
      // Backsplash
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.2, 0.04),
        pal.ssBody,
        [0, H + 0.1, -W / 2 + 0.02],
        [0, 0.22, -0.14],
        undefined,
        castShadow
      );
      break;
    }

    case 'dishwasher': {
      const baseH = H * 0.56;
      const hoodH = H - baseH;
      addTubularLegs(group, L, W, 0.14, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L, baseH - 0.14, W),
        pal.ssBody,
        [0, 0.14 + (baseH - 0.14) / 2, 0],
        [0, 0, 0],
        undefined,
        castShadow
      );
      // Pass-through lift hood upper chamber
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.94, hoodH, W * 0.94),
        pal.ssTrim,
        [0, baseH + hoodH / 2, 0],
        [0, 0.3, 0],
        undefined,
        castShadow
      );
      // Wrap-around lift handle bar
      addPart(
        group,
        new THREE.BoxGeometry(L + 0.08, 0.028, 0.028),
        pal.darkSteel,
        [0, baseH + hoodH * 0.25, W / 2 + 0.055],
        [0, 0.32, 0.14],
        undefined,
        castShadow
      );
      // Digital wash cycle panel
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.38, 0.075, 0.025),
        pal.ledDisplay,
        [0, baseH * 0.72, W / 2 + 0.015],
        [0, 0, 0.16],
        undefined,
        false
      );
      break;
    }

    case 'exhaust_hood': {
      const mountY = opts.studioGrounded ? 0 : 1.95;
      // Box/trapezoid commercial exhaust canopy
      addPart(
        group,
        new THREE.BoxGeometry(L, H * 0.45, W),
        pal.ssBody,
        [0, mountY + H * 0.225, 0],
        [0, 0, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.9, H * 0.55, W * 0.78),
        pal.ssTrim,
        [0, mountY + H * 0.725, -W * 0.08],
        [0, 0.16, 0],
        undefined,
        castShadow
      );
      // Sloped stainless baffle grease filters
      const filters = Math.max(2, Math.min(6, Math.round(L / 0.45)));
      const fW = (L - 0.16) / filters;
      for (let i = 0; i < filters; i++) {
        const fx = -L / 2 + 0.08 + fW / 2 + i * fW;
        addPart(
          group,
          new THREE.BoxGeometry(fW - 0.03, 0.04, W * 0.62),
          pal.darkSteel,
          [fx, mountY + 0.05, -W * 0.08],
          [0, -0.14, 0],
          [0.32, 0, 0],
          castShadow
        );
      }
      // Top exhaust duct collar
      addPart(
        group,
        new THREE.BoxGeometry(Math.min(L * 0.32, 0.5), 0.32, Math.min(W * 0.38, 0.4)),
        pal.ssTrim,
        [0, mountY + H + 0.16, -W * 0.12],
        [0, 0.32, 0],
        undefined,
        castShadow
      );
      break;
    }

    case 'storage_rack':
    case 'proofer': {
      const isProofer = opts.archetype === 'proofer';
      if (isProofer) {
        addTubularLegs(group, L, W, 0.08, pal, castShadow, true);
        addPart(
          group,
          new THREE.BoxGeometry(L, H - 0.08, W),
          pal.ssBody,
          [0, 0.08 + (H - 0.08) / 2, 0],
          [0, 0.04, 0],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.78, (H - 0.3) * 0.82, 0.03),
          pal.glass,
          [0, 0.16 + (H - 0.25) / 2, W / 2 + 0.015],
          [0, 0.04, 0.2],
          undefined,
          false
        );
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.4, 0.07, 0.025),
          pal.ledDisplay,
          [0, H - 0.1, W / 2 + 0.015],
          [0, 0.12, 0.16],
          undefined,
          false
        );
      } else {
        const tiers = Math.max(3, Math.min(6, Math.round(H / 0.38)));
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            addPart(
              group,
              new THREE.CylinderGeometry(0.02, 0.02, H, 10),
              pal.ssTrim,
              [sx * (L / 2 - 0.035), H / 2, sz * (W / 2 - 0.035)],
              [sx * 0.12, 0, sz * 0.12],
              undefined,
              castShadow
            );
          }
        }
        for (let t = 0; t < tiers; t++) {
          const sy = 0.16 + ((H - 0.22) * t) / Math.max(1, tiers - 1);
          addPart(
            group,
            new THREE.BoxGeometry(L, 0.034, W),
            pal.ssBody,
            [0, sy, 0],
            [0, (t - (tiers - 1) / 2) * 0.09, 0],
            undefined,
            castShadow
          );
        }
      }
      break;
    }

    case 'wall_shelf': {
      const mountY = opts.studioGrounded ? 0 : 1.45;
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.035, W),
        pal.ssBody,
        [0, mountY + H - 0.02, 0],
        [0, 0.12, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.07, 0.022),
        pal.ssTrim,
        [0, mountY + H + 0.02, -W / 2 + 0.011],
        [0, 0.18, -0.08],
        undefined,
        castShadow
      );
      for (const sx of [-1, 1]) {
        addPart(
          group,
          new THREE.BoxGeometry(0.03, H, W * 0.72),
          pal.ssTrim,
          [sx * (L * 0.38), mountY + H / 2, -W * 0.12],
          [sx * 0.12, -0.08, 0],
          undefined,
          castShadow
        );
      }
      break;
    }

    case 'cabinet': {
      const legH = 0.1;
      const cabH = H - legH;
      addTubularLegs(group, L, W, legH, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L, cabH, W),
        pal.ssBody,
        [0, legH + cabH / 2, 0],
        [0, 0.02, 0],
        undefined,
        castShadow
      );
      // Sliding / double doors
      const dW = (L - 0.06) / 2;
      for (const sx of [-1, 1]) {
        addPart(
          group,
          new THREE.BoxGeometry(dW - 0.015, cabH - 0.08, 0.028),
          pal.ssTrim,
          [sx * (dW / 2), legH + cabH / 2, W / 2 + 0.014],
          [sx * 0.14, 0, 0.18],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.BoxGeometry(0.022, Math.min(0.28, cabH * 0.3), 0.035),
          pal.darkSteel,
          [sx * 0.06, legH + cabH * 0.55, W / 2 + 0.036],
          [sx * 0.14, 0, 0.24],
          undefined,
          castShadow
        );
      }
      break;
    }

    case 'trolley': {
      addTubularLegs(group, L, W, H - 0.06, pal, castShadow, true);
      const tiers = H > 1.2 ? 5 : 3;
      for (let t = 0; t < tiers; t++) {
        const sy = 0.18 + ((H - 0.3) * t) / Math.max(1, tiers - 1);
        addPart(
          group,
          new THREE.BoxGeometry(L - 0.04, 0.03, W - 0.04),
          pal.ssBody,
          [0, sy, 0],
          [0, (t - 1) * 0.09, 0],
          undefined,
          castShadow
        );
      }
      // Push handlebar
      addPart(
        group,
        new THREE.CylinderGeometry(0.016, 0.016, W, 12),
        pal.darkSteel,
        [L / 2 + 0.04, H - 0.04, 0],
        [0.16, 0.08, 0],
        [Math.PI / 2, 0, 0],
        castShadow
      );
      break;
    }

    case 'bakery_oven': {
      const standH = H * 0.34;
      const decks = nameLower.includes('three') || nameLower.includes('3 deck') || H >= 1.65 ? 3 : 2;
      const bodyH = H - standH;
      addTubularLegs(group, L, W, standH, pal, castShadow, true);
      addPart(
        group,
        new THREE.BoxGeometry(L, bodyH, W),
        pal.ssBody,
        [0, standH + bodyH / 2, 0],
        [0, 0.04, 0],
        undefined,
        castShadow
      );
      const deckH = (bodyH - 0.08) / decks;
      for (let d = 0; d < decks; d++) {
        const dy = standH + 0.04 + deckH / 2 + d * deckH;
        // Oven door frame + glowing glass viewing window + handle
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.68, deckH * 0.72, 0.036),
          pal.darkSteel,
          [-L * 0.09, dy, W / 2 + 0.018],
          [0, 0, 0.18],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.48, deckH * 0.34, 0.042),
          pal.warmGlow,
          [-L * 0.09, dy + deckH * 0.06, W / 2 + 0.022],
          [0, 0, 0.22],
          undefined,
          false
        );
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.55, 0.024, 0.04),
          pal.ssTrim,
          [-L * 0.09, dy + deckH * 0.28, W / 2 + 0.05],
          [0, 0, 0.26],
          undefined,
          castShadow
        );
        // Right digital temp/timer control panel per deck
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.18, deckH * 0.68, 0.03),
          pal.ledDisplay,
          [L * 0.36, dy, W / 2 + 0.016],
          [0.14, 0, 0.16],
          undefined,
          false
        );
      }
      break;
    }

    case 'ice_cream_machine': {
      const isVat = nameLower.includes('vat') || nameLower.includes('tank') || nameLower.includes('pasteur');
      if (isVat) {
        // Cylindrical stainless dairy/ice-cream vat with agitator bridge & top motor
        const rad = Math.min(L, W) * 0.46;
        const vatH = H * 0.68;
        addTubularLegs(group, L * 0.72, W * 0.72, H * 0.22, pal, castShadow);
        addPart(
          group,
          new THREE.CylinderGeometry(rad, rad, vatH, 28),
          pal.ssBody,
          [0, H * 0.22 + vatH / 2, 0],
          [0, 0.06, 0],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.CylinderGeometry(rad * 1.03, rad * 1.03, 0.05, 28),
          pal.ssTrim,
          [0, H * 0.9, 0],
          [0, 0.26, 0],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.CylinderGeometry(rad * 0.22, rad * 0.24, H * 0.16, 16),
          pal.brandAccent,
          [0, H - H * 0.08, 0],
          [0, 0.36, 0],
          undefined,
          castShadow
        );
      } else {
        // Soft-serve / Batch Ice Cream Freezer tower with twin hoppers & dispensing handles
        addTubularLegs(group, L, W, 0.08, pal, castShadow, true);
        const bodyH = H - 0.08;
        addPart(
          group,
          new THREE.BoxGeometry(L, bodyH, W),
          pal.ssBody,
          [0, 0.08 + bodyH / 2, 0],
          [0, 0.04, 0],
          undefined,
          castShadow
        );
        // Front brand header + digital screen
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.9, bodyH * 0.16, 0.03),
          pal.brandAccent,
          [0, H - bodyH * 0.12, W / 2 + 0.015],
          [0, 0.14, 0.16],
          undefined,
          castShadow
        );
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.34, 0.08, 0.03),
          pal.ledDisplay,
          [0, H - bodyH * 0.12, W / 2 + 0.022],
          [0, 0.14, 0.2],
          undefined,
          false
        );
        // Front dispensing head block + 3 pull handles + drip tray
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.56, bodyH * 0.16, 0.14),
          pal.ssTrim,
          [0, H * 0.62, W / 2 + 0.07],
          [0, 0.08, 0.24],
          undefined,
          castShadow
        );
        for (const hx of [-L * 0.16, 0, L * 0.16]) {
          addPart(
            group,
            new THREE.CylinderGeometry(0.014, 0.014, 0.18, 12),
            pal.darkSteel,
            [hx, H * 0.72, W / 2 + 0.11],
            [0, 0.18, 0.3],
            [0.2, 0, 0],
            castShadow
          );
        }
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.68, 0.04, 0.18),
          pal.darkSteel,
          [0, H * 0.44, W / 2 + 0.09],
          [0, -0.06, 0.2],
          undefined,
          castShadow
        );
      }
      break;
    }

    case 'prep_machine': {
      // Spiral dough kneader / planetary mixer / veg cutter / meat mincer
      const baseH = H * 0.22;
      addPart(
        group,
        new THREE.BoxGeometry(L, baseH, W),
        pal.ssBody,
        [0, baseH / 2, 0],
        [0, -0.08, 0],
        undefined,
        castShadow
      );
      // Rear vertical column + overhanging drive head
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.46, H - baseH, W * 0.42),
        pal.ssBody,
        [0, baseH + (H - baseH) / 2, -W * 0.26],
        [0, 0.06, -0.14],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.52, H * 0.24, W * 0.72),
        pal.brandAccent,
        [0, H - H * 0.14, 0.04],
        [0, 0.24, 0.08],
        undefined,
        castShadow
      );
      // Stainless cylindrical mixing/processing bowl
      const bowlR = Math.min(L, W) * 0.34;
      addPart(
        group,
        new THREE.CylinderGeometry(bowlR, bowlR * 0.88, H * 0.38, 24),
        pal.ssTrim,
        [0, baseH + H * 0.2, W * 0.14],
        [0, 0.14, 0.22],
        undefined,
        castShadow
      );
      // Safety guard ring & control button
      addPart(
        group,
        new THREE.TorusGeometry(bowlR * 1.02, 0.015, 8, 24),
        pal.darkSteel,
        [0, baseH + H * 0.4, W * 0.14],
        [0, 0.24, 0.22],
        [Math.PI / 2, 0, 0],
        castShadow
      );
      break;
    }

    case 'food_truck': {
      // Mobile commercial kitchen truck / kiosk with wheels, serving hatch, awning, and roof exhaust
      const wheelR = Math.min(0.36, H * 0.16);
      const bodyH = H - wheelR * 1.2;
      // Chassis & 4 rubber tires
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addPart(
            group,
            new THREE.CylinderGeometry(wheelR, wheelR, 0.2, 20),
            pal.rubber,
            [sx * (L * 0.32), wheelR, sz * (W * 0.46)],
            [sx * 0.12, -0.14, sz * 0.12],
            [Math.PI / 2, 0, 0],
            castShadow
          );
          addPart(
            group,
            new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, 0.22, 14),
            pal.ssTrim,
            [sx * (L * 0.32), wheelR, sz * (W * 0.46)],
            [sx * 0.12, -0.14, sz * 0.12],
            [Math.PI / 2, 0, 0],
            castShadow
          );
        }
      }
      // Main kitchen container shell
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.8, bodyH, W),
        pal.ssBody,
        [-L * 0.08, wheelR + bodyH / 2, 0],
        [0, 0.06, 0],
        undefined,
        castShadow
      );
      // Driver cab front
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.22, bodyH * 0.78, W * 0.94),
        pal.brandAccent,
        [L * 0.4, wheelR + bodyH * 0.39, 0],
        [0.18, 0.04, 0],
        undefined,
        castShadow
      );
      // Windshield
      addPart(
        group,
        new THREE.BoxGeometry(0.06, bodyH * 0.34, W * 0.84),
        pal.glass,
        [L * 0.51, wheelR + bodyH * 0.58, 0],
        [0.24, 0.08, 0],
        undefined,
        false
      );
      // Side serving window recess + raised serving awning flap + foldout counter
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.48, bodyH * 0.38, 0.05),
        pal.darkSteel,
        [-L * 0.08, wheelR + bodyH * 0.56, W / 2 + 0.015],
        [0, 0.06, 0.16],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.5, 0.04, 0.55),
        pal.brandAccent,
        [-L * 0.08, wheelR + bodyH * 0.84, W / 2 + 0.25],
        [0, 0.24, 0.24],
        [0.28, 0, 0],
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.5, 0.035, 0.3),
        pal.ssTrim,
        [-L * 0.08, wheelR + bodyH * 0.34, W / 2 + 0.15],
        [0, 0, 0.22],
        undefined,
        castShadow
      );
      // Roof exhaust turbine vent
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.22, 0.22, W * 0.42),
        pal.ssTrim,
        [-L * 0.12, wheelR + bodyH + 0.11, 0],
        [0, 0.3, 0],
        undefined,
        castShadow
      );
      break;
    }

    case 'train_resto': {
      // Elevated automated food-delivery train track + miniature bullet train locomotive & food carriage
      const tableH = H * 0.72;
      addTubularLegs(group, L, W, tableH - 0.06, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.07, W),
        pal.granite,
        [0, tableH - 0.035, 0],
        [0, 0.02, 0],
        undefined,
        castShadow
      );
      // Twin stainless rails along track
      for (const rz of [-W * 0.14, W * 0.14]) {
        addPart(
          group,
          new THREE.BoxGeometry(L * 0.94, 0.025, 0.028),
          pal.ssTrim,
          [0, tableH + 0.012, rz],
          [0, 0.14, 0],
          undefined,
          castShadow
        );
      }
      // Sleek bullet train engine & tray carriage
      const trainH = H - tableH;
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.28, trainH * 0.82, W * 0.42),
        pal.brandAccent,
        [L * 0.22, tableH + trainH * 0.45, 0],
        [0.14, 0.26, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.34, trainH * 0.55, W * 0.42),
        pal.ssTrim,
        [-L * 0.14, tableH + trainH * 0.32, 0],
        [-0.14, 0.24, 0],
        undefined,
        castShadow
      );
      break;
    }

    case 'dining_table': {
      // Canteen stainless table with attached stools on both sides
      addTubularLegs(group, L * 0.92, W * 0.56, H - 0.05, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.05, W * 0.58),
        pal.ssBody,
        [0, H - 0.025, 0],
        [0, 0.18, 0],
        undefined,
        castShadow
      );
      const seatsPerSide = Math.max(2, Math.min(4, Math.round(L / 0.58)));
      const seatStep = (L - 0.2) / seatsPerSide;
      for (let i = 0; i < seatsPerSide; i++) {
        const sx = -L / 2 + 0.1 + (i + 0.5) * seatStep;
        for (const sz of [-1, 1]) {
          const zPos = sz * (W * 0.42);
          addPart(
            group,
            new THREE.CylinderGeometry(0.14, 0.14, 0.03, 18),
            pal.ssTrim,
            [sx, H * 0.58, zPos],
            [0, 0.06, sz * 0.14],
            undefined,
            castShadow
          );
          addPart(
            group,
            new THREE.CylinderGeometry(0.02, 0.02, H * 0.56, 10),
            pal.darkSteel,
            [sx, H * 0.28, zPos],
            [0, -0.06, sz * 0.14],
            undefined,
            castShadow
          );
        }
      }
      break;
    }

    case 'industrial_machine': {
      // Heavy industrial processing unit (pulverizer / roaster / expeller / food machinery)
      const skidH = 0.12;
      addPart(
        group,
        new THREE.BoxGeometry(L, skidH, W),
        pal.darkSteel,
        [0, skidH / 2, 0],
        [0, -0.1, 0],
        undefined,
        castShadow
      );
      // Main stainless grinding/processing chamber
      const bodyH = (H - skidH) * 0.58;
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.62, bodyH, W * 0.72),
        pal.ssBody,
        [-L * 0.14, skidH + bodyH / 2, 0],
        [-0.1, 0.06, 0],
        undefined,
        castShadow
      );
      // Top conical feed hopper
      const hopperH = (H - skidH) * 0.38;
      addPart(
        group,
        new THREE.CylinderGeometry(Math.min(L, W) * 0.28, Math.min(L, W) * 0.11, hopperH, 20),
        pal.ssTrim,
        [-L * 0.14, skidH + bodyH + hopperH / 2, 0],
        [-0.1, 0.28, 0],
        undefined,
        castShadow
      );
      // Side industrial electric motor + control starter panel
      const motorR = Math.min(W * 0.24, bodyH * 0.34);
      addPart(
        group,
        new THREE.CylinderGeometry(motorR, motorR, L * 0.28, 18),
        pal.brandAccent,
        [L * 0.3, skidH + motorR + 0.06, 0],
        [0.2, 0.04, 0],
        [0, 0, Math.PI / 2],
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L * 0.2, bodyH * 0.45, 0.12),
        pal.ledDisplay,
        [L * 0.3, skidH + bodyH * 0.78, W * 0.32],
        [0.18, 0.14, 0.16],
        undefined,
        castShadow
      );
      break;
    }

    case 'work_table':
    default: {
      // Heavy-duty SS-304 Commercial Work / Preparation Table with undershelf & optional backsplash
      const topH = 0.06;
      const legH = Math.max(0.2, H - topH);
      addTubularLegs(group, L, W, legH, pal, castShadow);
      addPart(
        group,
        new THREE.BoxGeometry(L - 0.09, 0.032, W - 0.09),
        pal.ssBody,
        [0, Math.min(0.24, legH * 0.34), 0],
        [0, -0.1, 0],
        undefined,
        castShadow
      );
      addPart(
        group,
        new THREE.BoxGeometry(L, topH, W),
        pal.ssTrim,
        [0, H - topH / 2, 0],
        [0, 0.18, 0],
        undefined,
        castShadow
      );
      // Rear upstand backsplash
      addPart(
        group,
        new THREE.BoxGeometry(L, 0.12, 0.032),
        pal.ssBody,
        [0, H + 0.06, -W / 2 + 0.016],
        [0, 0.24, -0.1],
        undefined,
        castShadow
      );
      break;
    }
  }

  // Selection or warning perimeter ring on floor
  if (opts.isSelected || opts.hasWarning) {
    const ringGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(L + 0.05, 0.03, W + 0.05));
    const ringMat = new THREE.LineBasicMaterial({
      color: opts.hasWarning ? 0xef4444 : 0x38bdf8,
    });
    const ring = new THREE.LineSegments(ringGeo, ringMat);
    ring.position.y = 0.02;
    group.add(ring);
  }

  return group;
}

/**
 * Applies exploded assembly offset to all sub-parts created by buildCommercialEquipment3D.
 */
export function applyEquipmentExplodeFactor(group: THREE.Object3D, factor: number): void {
  const f = Math.max(0, Math.min(1, factor));
  group.traverse((obj) => {
    const basePos = obj.userData?.basePos as THREE.Vector3 | undefined;
    const offset = obj.userData?.explodeOffset as THREE.Vector3 | undefined;
    if (basePos && offset) {
      obj.position.set(
        basePos.x + offset.x * f,
        basePos.y + offset.y * f,
        basePos.z + offset.z * f
      );
    }
  });
}

function createDimensionSprite(text: string, bgColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 68;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Rounded badge pill
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(10, 10, 236, 48, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.56, 0.15, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/**
 * Builds live 3D architectural measurement brackets & labels (L, B, H) around a 3D equipment model.
 */
export function buildDimensionGuides3D(
  lengthM: number,
  widthM: number,
  heightM: number,
  unit: PlannerUnit,
  yBase = 0
): THREE.Group {
  const g = new THREE.Group();
  const L = Math.max(0.2, lengthM);
  const W = Math.max(0.2, widthM);
  const H = Math.max(0.15, heightM);
  const pad = 0.14;
  const tick = 0.05;

  const makeLine = (pts: THREE.Vector3[], color: number) => {
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 15;
    g.add(line);
  };

  // Length (X axis) along front edge
  const lz = W / 2 + pad;
  const ly = yBase + 0.025;
  makeLine([new THREE.Vector3(-L / 2, ly, lz), new THREE.Vector3(L / 2, ly, lz)], 0x38bdf8);
  makeLine([new THREE.Vector3(-L / 2, ly, lz - tick), new THREE.Vector3(-L / 2, ly, lz + tick)], 0x38bdf8);
  makeLine([new THREE.Vector3(L / 2, ly, lz - tick), new THREE.Vector3(L / 2, ly, lz + tick)], 0x38bdf8);
  const labelL = createDimensionSprite(`L: ${formatLength(L, unit)}`, '#0284c7');
  labelL.position.set(0, ly + 0.09, lz + 0.08);
  g.add(labelL);

  // Breadth (Z axis) along right side
  const bx = L / 2 + pad;
  makeLine([new THREE.Vector3(bx, ly, -W / 2), new THREE.Vector3(bx, ly, W / 2)], 0x10b981);
  makeLine([new THREE.Vector3(bx - tick, ly, -W / 2), new THREE.Vector3(bx + tick, ly, -W / 2)], 0x10b981);
  makeLine([new THREE.Vector3(bx - tick, ly, W / 2), new THREE.Vector3(bx + tick, ly, W / 2)], 0x10b981);
  const labelB = createDimensionSprite(`B: ${formatLength(W, unit)}`, '#059669');
  labelB.position.set(bx + 0.12, ly + 0.09, 0);
  g.add(labelB);

  // Height (Y axis) along left-front corner
  const hx = -L / 2 - pad;
  const hz = W / 2 + 0.04;
  makeLine([new THREE.Vector3(hx, yBase, hz), new THREE.Vector3(hx, yBase + H, hz)], 0xf59e0b);
  makeLine([new THREE.Vector3(hx - tick, yBase, hz), new THREE.Vector3(hx + tick, yBase, hz)], 0xf59e0b);
  makeLine([new THREE.Vector3(hx - tick, yBase + H, hz), new THREE.Vector3(hx + tick, yBase + H, hz)], 0xf59e0b);
  const labelH = createDimensionSprite(`H: ${formatLength(H, unit)}`, '#d97706');
  labelH.position.set(hx - 0.14, yBase + H / 2, hz);
  g.add(labelH);

  return g;
}

/**
 * Lazy-loads and caches an uploaded .GLB/.GLTF 3D model, then clones & scales it to exact target (L, B, H) metres
 * grounded at bottom-center (y = 0).
 */
export async function loadCachedGltfModel(
  rawUrl: string,
  targetDims: { lengthM: number; widthM: number; heightM: number },
  isSoftwareGl = false
): Promise<THREE.Group | null> {
  const safeUrl = sanitizeAssetUrl(rawUrl);
  if (!safeUrl) return null;

  let cachedPromise = gltfCache.get(safeUrl);
  if (!cachedPromise) {
    cachedPromise = new Promise<THREE.Group>((resolve, reject) => {
      sharedGltfLoader.load(
        safeUrl,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });
    gltfCache.set(safeUrl, cachedPromise);
  }

  try {
    const baseScene = await cachedPromise;
    const cloned = baseScene.clone(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    if (size.x < 0.001 || size.y < 0.001 || size.z < 0.001) {
      return null;
    }

    const sx = targetDims.lengthM / size.x;
    const sy = targetDims.heightM / size.y;
    const sz = targetDims.widthM / size.z;

    const wrapper = new THREE.Group();
    cloned.scale.set(sx, sy, sz);
    cloned.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);
    cloned.traverse((child: any) => {
      if (child.isMesh) {
        child.castShadow = !isSoftwareGl;
        child.receiveShadow = true;
      }
    });
    wrapper.add(cloned);
    return wrapper;
  } catch {
    gltfCache.delete(safeUrl);
    return null;
  }
}

/**
 * Cleanly disposes geometries, per-instance materials, and non-shared textures on a 3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj: any) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m: any) => {
        for (const mapKey of ['map', 'roughnessMap', 'bumpMap', 'normalMap']) {
          const tex = m[mapKey];
          if (tex && !tex.userData?.shared && typeof tex.dispose === 'function') {
            tex.dispose();
          }
        }
        if (typeof m.dispose === 'function') {
          m.dispose();
        }
      });
    }
  });
}
