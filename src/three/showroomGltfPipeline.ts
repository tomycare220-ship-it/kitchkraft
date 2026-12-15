import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  applyShowroomPbrMaterials,
  StainlessSteelFinish,
} from './showroomPbrMaterials';

export interface TargetEquipmentDimsM {
  lengthM: number;
  widthM: number;
  heightM: number;
}

export interface PrepareGltfOptions {
  targetDims?: TargetEquipmentDimsM;
  /** When true, preserves native CAD aspect ratio while fitting within targetDims (useful on initial custom .GLB upload) */
  preserveAspect?: boolean;
  finish?: StainlessSteelFinish;
  isSoftwareGl?: boolean;
  renderer?: THREE.WebGLRenderer;
  /** Enforce high-reflectivity AISI-304 stainless steel PBR textures on all imported equipment surfaces (default: true). */
  enforceStainlessSteel?: boolean;
}

export interface PreparedGltfResult {
  group: THREE.Group;
  fittedDimsM: TargetEquipmentDimsM;
  meshCount: number;
  upgradedMeshes: number;
  enforcedStainless: boolean;
}

/**
 * Safely clones a cached GLTF scene including per-mesh material clones so PBR material
 * upgrades and instance teardown never mutate or dispose the cached source asset.
 */
export function cloneGltfSceneSafely(source: THREE.Object3D): THREE.Group {
  const cloned = source.clone(true);
  cloned.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) {
      mesh.geometry = mesh.geometry.clone();
      if (!mesh.geometry.attributes.normal) {
        mesh.geometry.computeVertexNormals();
      }
    }
    if (mesh.material) {
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.clone())
        : mesh.material.clone();
    }
  });
  const wrapper = new THREE.Group();
  wrapper.name = 'kk_gltf_equipment_root';
  wrapper.add(cloned);
  return wrapper;
}

/**
 * Normalizes a dynamically loaded GLB/GLTF commercial kitchen equipment scene:
 * 1. Safely clones geometries & materials so cached scenes remain pristine.
 * 2. Centers horizontally on (0, 0) and grounds bottom flush on y = 0 (showroom plinth).
 * 3. Scales to target L × B × H (or preserves aspect ratio for newly uploaded CAD files).
 * 4. Enhances embedded texture anisotropy and enforces high-reflectivity stainless steel PBR materials.
 */
export function prepareLoadedGltfEquipment(
  sourceScene: THREE.Object3D,
  options: PrepareGltfOptions = {}
): PreparedGltfResult | null {
  const wrapper = cloneGltfSceneSafely(sourceScene);
  const inner = wrapper.children[0];
  if (!inner) return null;

  inner.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(inner);
  if (rawBox.isEmpty()) return null;

  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  if (rawSize.x < 1e-4 || rawSize.y < 1e-4 || rawSize.z < 1e-4) {
    return null;
  }

  let sx = 1;
  let sy = 1;
  let sz = 1;

  if (options.targetDims) {
    const targetL = Math.max(0.15, options.targetDims.lengthM);
    const targetH = Math.max(0.15, options.targetDims.heightM);
    const targetW = Math.max(0.15, options.targetDims.widthM);

    if (options.preserveAspect) {
      const targetMax = Math.max(targetL, targetH, targetW, 1.1);
      const rawMax = Math.max(rawSize.x, rawSize.y, rawSize.z);
      const uniformScale = targetMax / rawMax;
      sx = uniformScale;
      sy = uniformScale;
      sz = uniformScale;
    } else {
      sx = targetL / rawSize.x;
      sy = targetH / rawSize.y;
      sz = targetW / rawSize.z;
    }
  }

  inner.scale.set(
    inner.scale.x * sx,
    inner.scale.y * sy,
    inner.scale.z * sz
  );
  inner.updateMatrixWorld(true);

  // Recompute scaled bounds and ground bottom-center at (0, 0, 0)
  const scaledBox = new THREE.Box3().setFromObject(inner);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);

  inner.position.set(
    inner.position.x - scaledCenter.x,
    inner.position.y - scaledBox.min.y,
    inner.position.z - scaledCenter.z
  );
  inner.updateMatrixWorld(true);

  const maxAnisotropy = options.renderer
    ? Math.min(16, options.renderer.capabilities.getMaxAnisotropy() || 8)
    : 8;

  let meshCount = 0;
  wrapper.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount += 1;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (!m) return;
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) {
        std.map.colorSpace = THREE.SRGBColorSpace;
        std.map.anisotropy = maxAnisotropy;
      }
      if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
      if (std.metalnessMap) std.metalnessMap.anisotropy = maxAnisotropy;
      if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
    });
  });

  if (meshCount === 0) return null;

  // Enforce Showroom high-reflectivity stainless steel PBR materials on all imported GLB equipment
  const enforceStainlessSteel = options.enforceStainlessSteel ?? true;
  const pbrResult = applyShowroomPbrMaterials(wrapper, {
    finish: options.finish || 'polished',
    isSoftwareGl: Boolean(options.isSoftwareGl),
    renderer: options.renderer,
    enforceStainlessSteel,
  });

  return {
    group: wrapper,
    fittedDimsM: {
      lengthM: Number(scaledSize.x.toFixed(4)),
      widthM: Number(scaledSize.z.toFixed(4)),
      heightM: Number(scaledSize.y.toFixed(4)),
    },
    meshCount,
    upgradedMeshes: pbrResult.upgradedMeshes,
    enforcedStainless: pbrResult.enforcedStainless,
  };
}

function decodeBase64DataUriToArrayBuffer(dataUri: string): ArrayBuffer | null {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) return null;
  const meta = dataUri.slice(0, commaIdx).toLowerCase();
  if (!meta.includes(';base64')) return null;
  const base64 = dataUri.slice(commaIdx + 1).replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
  return null;
}

/**
 * Promisified GLTFLoader.load wrapper with normalized progress reporting and
 * direct ArrayBuffer parsing for base64 data: URI .GLB assets.
 */
export function loadEquipmentGlbFromUrl(
  loader: GLTFLoader,
  url: string,
  onProgress?: (pct: number) => void
): Promise<GLTF> {
  if (/^data:/i.test(url)) {
    const buffer = decodeBase64DataUriToArrayBuffer(url);
    if (buffer) {
      onProgress?.(60);
      return parseEquipmentGlbBuffer(loader, buffer, '').then((gltf) => {
        onProgress?.(100);
        return gltf;
      });
    }
  }
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => resolve(gltf),
      (xhr) => {
        if (onProgress && xhr.total && xhr.total > 0) {
          onProgress(Math.max(10, Math.min(99, Math.round((xhr.loaded / xhr.total) * 100))));
        }
      },
      (err) => reject(err)
    );
  });
}

/**
 * Promisified GLTFLoader.parse wrapper for binary .GLB ArrayBuffers or .GLTF JSON strings.
 */
export function parseEquipmentGlbBuffer(
  loader: GLTFLoader,
  data: ArrayBuffer | string,
  resourcePath = ''
): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    loader.parse(
      data,
      resourcePath,
      (gltf) => resolve(gltf),
      (err) => reject(err)
    );
  });
}

/**
 * Generates an in-memory standards-compliant binary .GLB (glTF 2.0) commercial equipment asset
 * from an existing Three.js equipment group, intentionally stripping metallic materials to matte
 * neutral CAD defaults so loading it via GLTFLoader demonstrates live stainless steel PBR enforcement.
 */
export function buildSampleEquipmentGlbBuffer(sourceGroup: THREE.Object3D): Promise<ArrayBuffer> {
  const clone = cloneGltfSceneSafely(sourceGroup);
  const rawCadMat = new THREE.MeshStandardMaterial({
    name: 'Raw_CAD_Matte_Default',
    color: 0x7b8088,
    metalness: 0.05,
    roughness: 0.85,
  });

  const tempDisposables: THREE.Material[] = [rawCadMat];
  clone.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const role = (mesh.material as THREE.Material | undefined)?.userData?.pbrRole || mesh.userData?.pbrRole;
    // Preserve specialty accents (brass knobs, cast iron grates, glass) while stripping body panels to matte CAD
    if (role === 'brass' || role === 'cast_iron' || role === 'glass' || role === 'rubber') {
      const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (m) {
        const std = m as THREE.MeshStandardMaterial;
        const cleanAccent = new THREE.MeshStandardMaterial({
          name: role === 'brass' ? 'Brass_Burner_Knob' : role === 'cast_iron' ? 'Cast_Iron_Grate' : role === 'glass' ? 'Tempered_Glass' : 'Rubber_Foot',
          color: std.color ? std.color.clone() : new THREE.Color(0x444444),
          metalness: role === 'brass' ? 0.8 : role === 'cast_iron' ? 0.3 : 0.05,
          roughness: role === 'glass' ? 0.1 : role === 'brass' ? 0.25 : 0.85,
          transparent: role === 'glass',
          opacity: role === 'glass' ? 0.45 : 1,
        });
        tempDisposables.push(cleanAccent);
        mesh.material = cleanAccent;
      }
    } else {
      mesh.name = mesh.name || 'Imported_Equipment_Part';
      mesh.material = rawCadMat;
    }
  });

  const exporter = new GLTFExporter();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      clone,
      (result) => {
        clone.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh && mesh.geometry) mesh.geometry.dispose();
        });
        tempDisposables.forEach((m) => m.dispose());
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('GLTFExporter did not return a binary GLB ArrayBuffer.'));
        }
      },
      (error) => {
        tempDisposables.forEach((m) => m.dispose());
        reject(error);
      },
      { binary: true }
    );
  });
}

/**
 * Validates a user-selected local GLB/GLTF file before parsing in GLTFLoader.
 */
export function validateLocalGlbFile(file: { name: string; size: number }): {
  valid: boolean;
  error?: string;
} {
  const lower = (file.name || '').trim().toLowerCase();
  if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
    return { valid: false, error: 'Please select a valid .glb or .gltf 3D equipment file.' };
  }
  const MAX_BYTES = 50 * 1024 * 1024; // 50 MB client-side guard
  if (file.size <= 0) {
    return { valid: false, error: 'The selected 3D model file is empty.' };
  }
  if (file.size > MAX_BYTES) {
    return { valid: false, error: '3D model file exceeds the 50 MB showroom preview limit.' };
  }
  return { valid: true };
}

/**
 * Validates a user-provided remote/local URL for dynamic GLTFLoader fetching.
 */
export function validateGlbModelUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a .glb or .gltf asset URL to load.' };
  }
  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return { valid: false, error: 'Unsupported URL scheme for 3D equipment asset.' };
  }
  const isRelative = trimmed.startsWith('/');
  const isHttp = /^https?:\/\//i.test(trimmed);
  if (!isRelative && !isHttp) {
    return { valid: false, error: 'URL must start with https://, http://, or /' };
  }
  const withoutQuery = trimmed.split(/[?#]/)[0].toLowerCase();
  if (!withoutQuery.endsWith('.glb') && !withoutQuery.endsWith('.gltf')) {
    return { valid: false, error: 'Asset URL must point to a .glb or .gltf 3D equipment file.' };
  }
  return { valid: true, normalizedUrl: trimmed };
}
