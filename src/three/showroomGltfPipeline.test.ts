import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  prepareLoadedGltfEquipment,
  validateGlbModelUrl,
  validateLocalGlbFile,
} from './showroomGltfPipeline';
import { STAINLESS_FINISH_PRESETS } from './showroomPbrMaterials';

/**
 * Builds a minimal spec-compliant GLB 2.0 binary containing a 3D stainless steel equipment mesh
 * so we can test GLTFLoader.parse() -> prepareLoadedGltfEquipment() end-to-end in Node.
 */
function buildMinimalEquipmentGlbBuffer(options?: {
  nodeName?: string;
  materialName?: string;
  baseColorFactor?: [number, number, number, number];
  metallicFactor?: number;
  roughnessFactor?: number;
}): ArrayBuffer {
  // Unit box centered at (2, 1.5, -1) with offset geometry to test auto-centering & grounding
  const positions = new Float32Array([
    // Front face (+Z)
    1.5, 1.0, -0.5, 2.5, 1.0, -0.5, 2.5, 2.0, -0.5,
    1.5, 1.0, -0.5, 2.5, 2.0, -0.5, 1.5, 2.0, -0.5,
    // Top face (+Y)
    1.5, 2.0, -1.5, 1.5, 2.0, -0.5, 2.5, 2.0, -0.5,
    1.5, 2.0, -1.5, 2.5, 2.0, -0.5, 2.5, 2.0, -1.5,
  ]);
  const binBytes = new Uint8Array(positions.buffer);
  const binPad = (4 - (binBytes.byteLength % 4)) % 4;
  const paddedBin = new Uint8Array(binBytes.byteLength + binPad);
  paddedBin.set(binBytes);

  const gltfJson = {
    asset: { version: '2.0', generator: 'kitchkraft-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: options?.nodeName || 'Stainless_Cabinet_Body' }],
    materials: [
      {
        name: options?.materialName || 'SS304_Metal',
        pbrMetallicRoughness: {
          baseColorFactor: options?.baseColorFactor || [0.88, 0.9, 0.93, 1.0],
          metallicFactor: options?.metallicFactor ?? 0.85,
          roughnessFactor: options?.roughnessFactor ?? 0.35,
        },
      },
    ],
    meshes: [
      {
        name: options?.nodeName || 'Stainless_Cabinet_Mesh',
        primitives: [{ attributes: { POSITION: 0 }, material: 0 }],
      },
    ],
    buffers: [{ byteLength: binBytes.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: binBytes.byteLength, target: 34962 }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 12,
        type: 'VEC3',
        min: [1.5, 1.0, -1.5],
        max: [2.5, 2.0, -0.5],
      },
    ],
  };

  const jsonStr = JSON.stringify(gltfJson);
  const jsonEnc = new TextEncoder().encode(jsonStr);
  const jsonPad = (4 - (jsonEnc.byteLength % 4)) % 4;
  const paddedJson = new Uint8Array(jsonEnc.byteLength + jsonPad);
  paddedJson.set(jsonEnc);
  for (let i = 0; i < jsonPad; i++) paddedJson[jsonEnc.byteLength + i] = 0x20;

  const totalLength = 12 + 8 + paddedJson.byteLength + 8 + paddedBin.byteLength;
  const glb = new ArrayBuffer(totalLength);
  const dv = new DataView(glb);
  const u8 = new Uint8Array(glb);

  // GLB Header
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true); // version 2
  dv.setUint32(8, totalLength, true);

  // JSON Chunk
  let offset = 12;
  dv.setUint32(offset, paddedJson.byteLength, true);
  dv.setUint32(offset + 4, 0x4e4f534a, true); // 'JSON'
  u8.set(paddedJson, offset + 8);
  offset += 8 + paddedJson.byteLength;

  // BIN Chunk
  dv.setUint32(offset, paddedBin.byteLength, true);
  dv.setUint32(offset + 4, 0x004e4942, true); // 'BIN\0'
  u8.set(paddedBin, offset + 8);

  return glb;
}

describe('Showroom 3D GLTFLoader & PBR Normalization Pipeline', () => {
  it('parses a binary GLB via GLTFLoader, grounds it on y=0, fits dimensions, and upgrades metallic surfaces to Polished PBR', async () => {
    const loader = new GLTFLoader();
    const glbBuffer = buildMinimalEquipmentGlbBuffer();

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(glbBuffer, '', resolve, reject);
    });

    const prepared = prepareLoadedGltfEquipment(gltf.scene, {
      targetDims: { lengthM: 1.5, widthM: 0.8, heightM: 0.9 },
      preserveAspect: false,
      finish: 'polished',
      isSoftwareGl: false,
    });

    assert.ok(prepared, 'returns prepared equipment result');
    assert.equal(prepared.meshCount, 1);
    assert.equal(prepared.upgradedMeshes, 1);
    assert.equal(prepared.enforcedStainless, true);

    // Check grounding & centering
    prepared.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(prepared.group);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    assert.ok(Math.abs(box.min.y) < 1e-4, `bottom sits flush on plinth y=0 (got ${box.min.y})`);
    assert.ok(Math.abs(center.x) < 1e-4, `horizontally centered on X (got ${center.x})`);
    assert.ok(Math.abs(center.z) < 1e-4, `horizontally centered on Z (got ${center.z})`);
    assert.ok(Math.abs(size.x - 1.5) < 1e-3);
    assert.ok(Math.abs(size.y - 0.9) < 1e-3);
    assert.ok(Math.abs(size.z - 0.8) < 1e-3);

    // Verify PBR upgrade and computed normals
    const collectedMats: THREE.Material[] = [];
    let hasNormals = false;
    prepared.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        if (!Array.isArray(mesh.material)) {
          collectedMats.push(mesh.material);
        }
        hasNormals = Boolean(mesh.geometry.attributes.normal);
      }
    });

    const upgradedMat = collectedMats[0];
    assert.equal(hasNormals, true, 'computes vertex normals when absent in GLB');
    assert.ok(upgradedMat instanceof THREE.MeshPhysicalMaterial);
    assert.equal(
      upgradedMat.metalness,
      STAINLESS_FINISH_PRESETS.polished.bodyMetalness
    );
    assert.equal(
      upgradedMat.clearcoat,
      STAINLESS_FINISH_PRESETS.polished.bodyClearcoat
    );
  });

  it('enforces high-reflectivity stainless steel PBR on generic matte CAD GLB imports', async () => {
    const loader = new GLTFLoader();
    const rawMatteGlb = buildMinimalEquipmentGlbBuffer({
      nodeName: 'Cube_001',
      materialName: 'Material.001',
      baseColorFactor: [0.42, 0.43, 0.45, 1.0],
      metallicFactor: 0.0,
      roughnessFactor: 0.88,
    });

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(rawMatteGlb, '', resolve, reject);
    });

    const prepared = prepareLoadedGltfEquipment(gltf.scene, {
      finish: 'polished',
      isSoftwareGl: false,
    });

    assert.ok(prepared);
    assert.equal(prepared.enforcedStainless, true);

    let upgradedMat: THREE.MeshPhysicalMaterial | null = null;
    prepared.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshPhysicalMaterial) {
        upgradedMat = mesh.material;
      }
    });

    assert.ok(upgradedMat, 'generic matte GLB mesh must be upgraded to MeshPhysicalMaterial');
    const mat = upgradedMat as THREE.MeshPhysicalMaterial;
    assert.equal(mat.userData.pbrRole, 'stainless_body');
    assert.equal(mat.userData.enforcedStainless, true);
    assert.ok(mat.metalness >= 0.94, `expected metalness >= 0.94, got ${mat.metalness}`);
    assert.ok(mat.reflectivity >= 0.979, `expected reflectivity >= 0.979, got ${mat.reflectivity}`);
    assert.ok(mat.envMapIntensity >= 1.5, `expected envMapIntensity >= 1.5, got ${mat.envMapIntensity}`);
    const hsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(hsl);
    assert.ok(hsl.l >= 0.8, `expected lifted stainless albedo luminance >= 0.8, got ${hsl.l}`);
  });

  it('validates local GLB/GLTF uploads and remote GLB asset URLs', () => {
    assert.equal(validateLocalGlbFile({ name: 'four_burner_range.glb', size: 120_000 }).valid, true);
    assert.equal(validateLocalGlbFile({ name: 'chiller.GLTF', size: 45_000 }).valid, true);
    assert.equal(validateLocalGlbFile({ name: 'drawing.pdf', size: 25_000 }).valid, false);
    assert.equal(validateLocalGlbFile({ name: 'empty.glb', size: 0 }).valid, false);
    assert.equal(validateLocalGlbFile({ name: 'huge.glb', size: 60 * 1024 * 1024 }).valid, false);

    assert.equal(validateGlbModelUrl('https://cdn.example.com/models/range.glb').valid, true);
    assert.equal(validateGlbModelUrl('/assets/freezer.gltf?v=2').valid, true);
    assert.equal(validateGlbModelUrl('javascript:alert(1)').valid, false);
    assert.equal(validateGlbModelUrl('https://cdn.example.com/image.png').valid, false);
  });
});
