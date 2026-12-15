import * as THREE from 'three';

export type StainlessSteelFinish = 'polished' | 'satin' | 'brushed';

export type EquipmentPbrRole =
  | 'stainless_body'
  | 'stainless_trim'
  | 'dark_steel'
  | 'cast_iron'
  | 'brass'
  | 'brand_accent'
  | 'glass'
  | 'led_display'
  | 'rubber'
  | 'granite'
  | 'wood'
  | 'warm_glow';

export interface StainlessFinishPreset {
  label: string;
  bodyMetalness: number;
  bodyRoughness: number;
  bodyReflectivity: number;
  bodyClearcoat: number;
  bodyClearcoatRoughness: number;
  bodyAnisotropy: number;
  bodyBumpScale: number;
  bodyEnvMapIntensity: number;
  trimMetalness: number;
  trimRoughness: number;
  trimReflectivity: number;
  trimClearcoat: number;
  trimClearcoatRoughness: number;
  trimEnvMapIntensity: number;
}

/**
 * Calibrated AISI-304 stainless steel PBR material presets designed for the
 * Showroom3DView RoomEnvironment + studio 3-point + camera-following directional light rig.
 */
export const STAINLESS_FINISH_PRESETS: Record<StainlessSteelFinish, StainlessFinishPreset> = {
  polished: {
    label: 'Polished SS-304',
    bodyMetalness: 0.94,
    bodyRoughness: 0.26,
    bodyReflectivity: 0.98,
    bodyClearcoat: 0.52,
    bodyClearcoatRoughness: 0.1,
    bodyAnisotropy: 0.62,
    bodyBumpScale: 0.0014,
    bodyEnvMapIntensity: 1.48,
    trimMetalness: 0.97,
    trimRoughness: 0.14,
    trimReflectivity: 1.0,
    trimClearcoat: 0.68,
    trimClearcoatRoughness: 0.06,
    trimEnvMapIntensity: 1.65,
  },
  satin: {
    label: 'Satin No.4',
    bodyMetalness: 0.89,
    bodyRoughness: 0.42,
    bodyReflectivity: 0.9,
    bodyClearcoat: 0.28,
    bodyClearcoatRoughness: 0.2,
    bodyAnisotropy: 0.78,
    bodyBumpScale: 0.0022,
    bodyEnvMapIntensity: 1.28,
    trimMetalness: 0.94,
    trimRoughness: 0.26,
    trimReflectivity: 0.95,
    trimClearcoat: 0.4,
    trimClearcoatRoughness: 0.14,
    trimEnvMapIntensity: 1.42,
  },
  brushed: {
    label: 'Brushed Grain',
    bodyMetalness: 0.85,
    bodyRoughness: 0.58,
    bodyReflectivity: 0.84,
    bodyClearcoat: 0.14,
    bodyClearcoatRoughness: 0.3,
    bodyAnisotropy: 0.9,
    bodyBumpScale: 0.0032,
    bodyEnvMapIntensity: 1.15,
    trimMetalness: 0.91,
    trimRoughness: 0.38,
    trimReflectivity: 0.9,
    trimClearcoat: 0.24,
    trimClearcoatRoughness: 0.22,
    trimEnvMapIntensity: 1.28,
  },
};

export interface ApplyShowroomPbrOptions {
  finish?: StainlessSteelFinish;
  isSoftwareGl?: boolean;
  renderer?: THREE.WebGLRenderer;
  /**
   * When true (enabled for all imported .GLB/.GLTF equipment files), enforces high-reflectivity
   * AISI-304 stainless steel PBR materials and procedural hairline maps on all non-accent meshes,
   * even when source CAD files export generic names or matte default Blender materials.
   */
  enforceStainlessSteel?: boolean;
}

interface ProceduralStainlessMaps {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

let cachedPbrMaps: ProceduralStainlessMaps | null = null;

function getProceduralStainlessMaps(maxAnisotropy = 8): ProceduralStainlessMaps | null {
  if (typeof document === 'undefined') return null;
  if (cachedPbrMaps) {
    cachedPbrMaps.albedo.anisotropy = Math.max(cachedPbrMaps.albedo.anisotropy, maxAnisotropy);
    cachedPbrMaps.roughness.anisotropy = Math.max(cachedPbrMaps.roughness.anisotropy, maxAnisotropy);
    cachedPbrMaps.bump.anisotropy = Math.max(cachedPbrMaps.bump.anisotropy, maxAnisotropy);
    return cachedPbrMaps;
  }

  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (!aCtx || !rCtx || !bCtx) return null;

  aCtx.fillStyle = '#e6ecf2';
  aCtx.fillRect(0, 0, size, size);

  // Neutral-bright linear roughness base (~0.72 so preset roughness scales cleanly into polished/satin/brushed range)
  rCtx.fillStyle = 'rgb(184,184,184)';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  let seed = 4201;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 0.16) * 4.5 + Math.cos(y * 0.51) * 2.5;
    const jitter = (nextRand() - 0.5) * 14;

    const aVal = Math.max(210, Math.min(250, Math.round(230 + wave + jitter * 0.55)));
    aCtx.fillStyle = `rgb(${aVal},${Math.min(252, aVal + 2)},${Math.min(255, aVal + 5)})`;
    aCtx.fillRect(0, y, size, 1);

    const rVal = Math.max(132, Math.min(232, Math.round(182 - wave * 2.4 - jitter * 1.8)));
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(0, y, size, 1);

    const bVal = Math.max(76, Math.min(182, Math.round(128 + wave * 2.1 + jitter * 1.5)));
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1);
  }

  // Fine horizontal hairline polishing passes
  for (let i = 0; i < 460; i++) {
    const x = Math.floor(nextRand() * size);
    const y = Math.floor(nextRand() * size);
    const len = 36 + Math.floor(nextRand() * 160);
    const highlight = nextRand() > 0.48;

    aCtx.fillStyle = highlight ? 'rgba(255,255,255,0.14)' : 'rgba(148,163,184,0.1)';
    aCtx.fillRect(x, y, len, 1);

    rCtx.fillStyle = highlight ? 'rgba(118,118,118,0.34)' : 'rgba(225,225,225,0.28)';
    rCtx.fillRect(x, y, len, 1);

    bCtx.fillStyle = highlight ? 'rgba(196,196,196,0.32)' : 'rgba(72,72,72,0.32)';
    bCtx.fillRect(x, y, len, 1);
  }

  const wrap = (canvas: HTMLCanvasElement, colorSpace: THREE.ColorSpace): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = colorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.userData.shared = true;
    return tex;
  };

  cachedPbrMaps = {
    albedo: wrap(albedoCanvas, THREE.SRGBColorSpace),
    roughness: wrap(roughCanvas, THREE.NoColorSpace),
    bump: wrap(bumpCanvas, THREE.NoColorSpace),
  };
  return cachedPbrMaps;
}

const _hsl = { h: 0, s: 0, l: 0 };

/**
 * Classifies a mesh/material into a semantic commercial kitchen equipment PBR role.
 * Respects explicit `userData.pbrRole` tags from procedural models and falls back to
 * material/name heuristics for uploaded GLB/GLTF CAD assets.
 */
export function inferEquipmentPbrRole(
  mesh: THREE.Mesh,
  material: THREE.Material,
  enforceStainlessSteel = false
): EquipmentPbrRole {
  const explicit = (material.userData?.pbrRole || mesh.userData?.pbrRole) as
    | EquipmentPbrRole
    | undefined;
  if (explicit) return explicit;

  const combinedName = `${mesh.name || ''} ${material.name || ''}`.toLowerCase();

  if (/glass|acrylic|window|visor|crystal|pane/.test(combinedName)) return 'glass';
  if (/rubber|caster|wheel|gasket|foot|seal/.test(combinedName)) return 'rubber';
  if (/wood|oak|teak|butcher/.test(combinedName)) return 'wood';
  if (/granite|marble|stone/.test(combinedName)) return 'granite';
  if (/brass|copper|gold|burner_cap|knob/.test(combinedName)) return 'brass';
  if (/cast_iron|grate|pan_support/.test(combinedName)) return 'cast_iron';
  if (/led|screen|display|indicator/.test(combinedName)) return 'led_display';
  if (/trim|handle|rail|leg|tube|chrome|bevel/.test(combinedName)) return 'stainless_trim';
  if (/steel|stainless|ss304|ss_304|metal|body|hood|door|cabinet|counter|sink|deck/.test(combinedName)) {
    return 'stainless_body';
  }

  const std = material as THREE.MeshStandardMaterial;
  if (std.transparent && typeof std.opacity === 'number' && std.opacity < 0.85) {
    return 'glass';
  }
  if (std.emissive && std.emissive.getHex() !== 0x000000 && (std.emissiveIntensity ?? 1) > 0.2) {
    return 'led_display';
  }

  const metalness = typeof std.metalness === 'number' ? std.metalness : 0;
  const roughness = typeof std.roughness === 'number' ? std.roughness : 0.5;

  if (std.color) {
    std.color.getHSL(_hsl);
    if (metalness >= 0.65) {
      if (_hsl.s > 0.45 && _hsl.h >= 0.05 && _hsl.h <= 0.16) return 'brass';
      if (!enforceStainlessSteel && _hsl.l < 0.28) return 'dark_steel';
      return roughness <= 0.22 ? 'stainless_trim' : 'stainless_body';
    }
    if (roughness >= 0.78 && _hsl.l < 0.22) {
      return metalness >= 0.2 ? 'cast_iron' : 'rubber';
    }
    // Untextured light neutral CAD meshes default to commercial stainless steel
    if (!std.map && _hsl.s < 0.18 && _hsl.l >= 0.48) {
      return 'stainless_body';
    }
  }

  // For imported .GLB commercial kitchen equipment, enforce high-reflectivity stainless steel
  // on generic/unclassified CAD body geometry instead of falling back to dull dark steel.
  return enforceStainlessSteel ? 'stainless_body' : 'dark_steel';
}

function createUpgradedPbrMaterial(
  original: THREE.Material,
  role: EquipmentPbrRole,
  preset: StainlessFinishPreset,
  maps: ProceduralStainlessMaps | null,
  isSoftwareGl: boolean,
  enforceStainlessSteel = false
): THREE.Material {
  const src = original as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  const baseColor = src.color ? src.color.clone() : new THREE.Color(0xe8edf3);
  const preserveExternalMap = Boolean(src.map && !src.map.userData?.shared);

  // When enforcing stainless steel on imported CAD/GLB meshes, lift muddy neutral grays
  // into authentic food-grade AISI-304 silver-steel albedo so reflectivity reads brightly.
  if (enforceStainlessSteel && (role === 'stainless_body' || role === 'stainless_trim')) {
    baseColor.getHSL(_hsl);
    if (_hsl.s < 0.25 && _hsl.l < 0.78) {
      baseColor.setHSL(0.58, 0.08, Math.max(0.84, Math.min(0.94, 0.72 + _hsl.l * 0.26)));
    }
  }

  switch (role) {
    case 'stainless_body': {
      const useProceduralSteelMaps = enforceStainlessSteel || !preserveExternalMap;
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_stainless_body',
        color: baseColor,
        map: useProceduralSteelMaps ? maps?.albedo ?? src.map ?? null : src.map,
        roughnessMap: useProceduralSteelMaps
          ? maps?.roughness ?? src.roughnessMap ?? null
          : src.roughnessMap ?? null,
        bumpMap: useProceduralSteelMaps ? maps?.bump ?? src.bumpMap ?? null : src.bumpMap ?? null,
        bumpScale: preset.bodyBumpScale,
        metalness: enforceStainlessSteel ? Math.max(preset.bodyMetalness, 0.94) : preset.bodyMetalness,
        roughness: preset.bodyRoughness,
        reflectivity: enforceStainlessSteel ? Math.max(preset.bodyReflectivity, 0.98) : preset.bodyReflectivity,
        clearcoat: preset.bodyClearcoat,
        clearcoatRoughness: preset.bodyClearcoatRoughness,
        anisotropy: isSoftwareGl ? 0 : preset.bodyAnisotropy,
        specularIntensity: 1.0,
        specularColor: new THREE.Color(0xffffff),
        envMapIntensity: enforceStainlessSteel
          ? Math.max(preset.bodyEnvMapIntensity, 1.54)
          : preset.bodyEnvMapIntensity,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      mat.userData.enforcedStainless = enforceStainlessSteel;
      return mat;
    }

    case 'stainless_trim': {
      const useProceduralSteelMaps = enforceStainlessSteel || !preserveExternalMap;
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_stainless_trim',
        color: baseColor,
        roughnessMap: useProceduralSteelMaps
          ? maps?.roughness ?? src.roughnessMap ?? null
          : src.roughnessMap ?? null,
        bumpMap: useProceduralSteelMaps ? maps?.bump ?? src.bumpMap ?? null : src.bumpMap ?? null,
        bumpScale: preset.bodyBumpScale * 0.65,
        metalness: enforceStainlessSteel ? Math.max(preset.trimMetalness, 0.97) : preset.trimMetalness,
        roughness: preset.trimRoughness,
        reflectivity: enforceStainlessSteel ? 1.0 : preset.trimReflectivity,
        clearcoat: preset.trimClearcoat,
        clearcoatRoughness: preset.trimClearcoatRoughness,
        anisotropy: isSoftwareGl ? 0 : preset.bodyAnisotropy * 0.85,
        specularIntensity: 1.0,
        specularColor: new THREE.Color(0xffffff),
        envMapIntensity: enforceStainlessSteel
          ? Math.max(preset.trimEnvMapIntensity, 1.68)
          : preset.trimEnvMapIntensity,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      mat.userData.enforcedStainless = enforceStainlessSteel;
      return mat;
    }

    case 'brass': {
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_brass',
        color: baseColor,
        metalness: 0.92,
        roughness: 0.22,
        reflectivity: 0.96,
        clearcoat: 0.4,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.38,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      return mat;
    }

    case 'dark_steel': {
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_dark_steel',
        color: baseColor,
        map: preserveExternalMap ? src.map : null,
        metalness: 0.68,
        roughness: 0.44,
        reflectivity: 0.72,
        clearcoat: 0.18,
        clearcoatRoughness: 0.28,
        envMapIntensity: 1.05,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      return mat;
    }

    case 'cast_iron': {
      const mat = new THREE.MeshStandardMaterial({
        name: original.name || 'kk_pbr_cast_iron',
        color: baseColor,
        metalness: 0.36,
        roughness: 0.84,
        envMapIntensity: 0.75,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      return mat;
    }

    case 'glass': {
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_glass',
        color: baseColor,
        metalness: 0.04,
        roughness: 0.06,
        reflectivity: 0.92,
        ior: 1.52,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transmission: isSoftwareGl ? 0 : 0.62,
        thickness: 0.12,
        transparent: true,
        opacity: isSoftwareGl ? 0.44 : 0.68,
        depthWrite: false,
        envMapIntensity: 1.4,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      return mat;
    }

    case 'brand_accent': {
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_brand_accent',
        color: baseColor,
        metalness: 0.48,
        roughness: 0.28,
        reflectivity: 0.86,
        clearcoat: 0.6,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.2,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      return mat;
    }

    case 'granite': {
      const mat = new THREE.MeshPhysicalMaterial({
        name: original.name || 'kk_pbr_granite',
        color: baseColor,
        metalness: 0.12,
        roughness: 0.22,
        reflectivity: 0.82,
        clearcoat: 0.55,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.15,
      });
      mat.userData.pbrRole = role;
      mat.userData.pbrManaged = true;
      return mat;
    }

    default: {
      // Preserve rubber, wood, led_display, and warm_glow materials faithfully
      if (original.userData) {
        original.userData.pbrRole = role;
      }
      return original;
    }
  }
}

/**
 * Traverses a 3D commercial kitchen equipment model (procedural THREE.Group or loaded GLB/GLTF)
 * and applies calibrated Physically Based Rendering (PBR) materials so stainless steel surfaces
 * exhibit realistic polished reflectivity, clearcoat sheen, brushed micro-grain, and crisp
 * roughness contrast against cast iron, brass, glass, and non-metallic parts.
 */
export function applyShowroomPbrMaterials(
  root: THREE.Object3D,
  options: ApplyShowroomPbrOptions = {}
): { upgradedMeshes: number; finish: StainlessSteelFinish; enforcedStainless: boolean } {
  const finish: StainlessSteelFinish = options.finish || 'polished';
  const isSoftwareGl = Boolean(options.isSoftwareGl);
  const enforceStainlessSteel = Boolean(options.enforceStainlessSteel);
  const preset = STAINLESS_FINISH_PRESETS[finish];
  const maxAnisotropy = options.renderer
    ? Math.min(16, options.renderer.capabilities.getMaxAnisotropy() || 8)
    : 8;
  const maps = getProceduralStainlessMaps(maxAnisotropy);

  // Pool materials per (role + color hex + external-map flag) within this model so identical parts share materials
  const pool = new Map<string, THREE.Material>();
  const toDispose = new Set<THREE.Material>();
  let upgradedMeshes = 0;

  const upgradeSingle = (mesh: THREE.Mesh, mat: THREE.Material): THREE.Material => {
    const role = inferEquipmentPbrRole(mesh, mat, enforceStainlessSteel);
    const src = mat as THREE.MeshStandardMaterial;
    const colorHex = src.color ? src.color.getHexString() : 'none';
    const hasCustomMap = Boolean(src.map && !src.map.userData?.shared);
    const poolKey = `${role}:${enforceStainlessSteel ? 'ss' : 'std'}:${colorHex}:${hasCustomMap ? src.map?.uuid : 'proc'}`;

    let nextMat = pool.get(poolKey);
    if (!nextMat) {
      nextMat = createUpgradedPbrMaterial(
        mat,
        role,
        preset,
        maps,
        isSoftwareGl,
        enforceStainlessSteel
      );
      pool.set(poolKey, nextMat);
    }

    if (nextMat !== mat) {
      toDispose.add(mat);
    }

    if (role === 'glass' || role === 'led_display' || role === 'warm_glow') {
      mesh.castShadow = false;
    } else {
      mesh.castShadow = !isSoftwareGl;
    }
    mesh.receiveShadow = true;

    return nextMat;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => upgradeSingle(mesh, m));
    } else {
      mesh.material = upgradeSingle(mesh, mesh.material);
    }
    upgradedMeshes += 1;
  });

  // Dispose replaced old materials without disposing external or shared textures still referenced
  toDispose.forEach((oldMat) => {
    if (!Array.from(pool.values()).includes(oldMat) && typeof oldMat.dispose === 'function') {
      oldMat.dispose();
    }
  });

  return { upgradedMeshes, finish, enforcedStainless: enforceStainlessSteel };
}

/**
 * Convenience PBR helper dedicated to imported .GLB/.GLTF commercial kitchen equipment.
 * Enforces high-reflectivity AISI-304 stainless steel PBR materials and brushed hairline maps
 * across all imported equipment body/trim surfaces while preserving specialty accents.
 */
export function enforceImportedStainlessSteelPbr(
  root: THREE.Object3D,
  options: Omit<ApplyShowroomPbrOptions, 'enforceStainlessSteel'> = {}
): { upgradedMeshes: number; finish: StainlessSteelFinish; enforcedStainless: boolean } {
  return applyShowroomPbrMaterials(root, {
    ...options,
    enforceStainlessSteel: true,
  });
}
