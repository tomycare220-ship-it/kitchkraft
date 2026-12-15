import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CORE_FLOOR_FINISHES,
  computeFloorTextureRepeat,
  createPlannerFloorMaterial,
  cycleFloorFinish,
  ensureCoreFloorFinishes,
  getFloorFinishUiMeta,
  updateFloorMeshMaterial,
} from './plannerFloorMaterials';
import { PlannerFinishOption } from '../types';

test('ensureCoreFloorFinishes injects Anti-Skid Tile, Epoxy, and Stainless Steel while preserving custom finishes', () => {
  const legacyList: PlannerFinishOption[] = [
    {
      id: 'floor-epoxy-grey',
      name: 'Anti-Skid Industrial Epoxy Grey',
      colorHex: '#94a3b8',
      roughness: 0.55,
      metalness: 0.08,
      pattern: 'epoxy',
    },
    {
      id: 'floor-custom-blue',
      name: 'Custom Kitchen Blue Tile',
      colorHex: '#1d4ed8',
      roughness: 0.5,
      metalness: 0.05,
      pattern: 'tile',
    },
  ];

  const hydrated = ensureCoreFloorFinishes(legacyList);
  assert.ok(hydrated.some((f) => f.pattern === 'antiskid_tile'), 'Missing Anti-Skid Tile');
  assert.ok(hydrated.some((f) => f.pattern === 'epoxy'), 'Missing Epoxy');
  assert.ok(hydrated.some((f) => f.pattern === 'steel'), 'Missing Stainless Steel');
  assert.ok(hydrated.some((f) => f.id === 'floor-custom-blue'), 'Custom admin finish must be preserved');
  assert.equal(new Set(hydrated.map((f) => f.id)).size, hydrated.length, 'No duplicate finish IDs');
});

test('cycleFloorFinish cycles forward and backward with wrap-around', () => {
  const list = CORE_FLOOR_FINISHES;
  const first = list[0];
  const second = list[1];
  const last = list[list.length - 1];

  assert.equal(cycleFloorFinish(list, first.id, 1).id, second.id);
  assert.equal(cycleFloorFinish(list, last.id, 1).id, first.id);
  assert.equal(cycleFloorFinish(list, first.id, -1).id, last.id);
  assert.equal(cycleFloorFinish(list, second.id, -1).id, first.id);
});

test('createPlannerFloorMaterial & updateFloorMeshMaterial apply calibrated PBR floor finishes and dispose prior material', () => {
  const antiSkid = CORE_FLOOR_FINISHES.find((f) => f.pattern === 'antiskid_tile')!;
  const epoxy = CORE_FLOOR_FINISHES.find((f) => f.pattern === 'epoxy')!;
  const steel = CORE_FLOOR_FINISHES.find((f) => f.pattern === 'steel')!;

  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(6, 0.08, 4.5),
    createPlannerFloorMaterial(antiSkid, 6, 4.5, { isSoftwareGl: false })
  );

  let disposedCount = 0;
  const firstMat = floorMesh.material as THREE.MeshStandardMaterial;
  const origDispose = firstMat.dispose.bind(firstMat);
  firstMat.dispose = () => {
    disposedCount += 1;
    origDispose();
  };

  assert.equal(firstMat.userData.plannerFloorPattern, 'antiskid_tile');
  assert.ok(firstMat instanceof THREE.MeshStandardMaterial);

  // Swap in-place to Epoxy
  const epoxyMat = updateFloorMeshMaterial(floorMesh, epoxy, 6, 4.5, { isSoftwareGl: false });
  assert.equal(disposedCount, 1, 'Previous floor material must be disposed on swap');
  assert.ok(epoxyMat instanceof THREE.MeshPhysicalMaterial, 'Epoxy should use MeshPhysicalMaterial for resin clearcoat');
  assert.ok((epoxyMat as THREE.MeshPhysicalMaterial).clearcoat >= 0.45);
  assert.equal(epoxyMat.userData.plannerFloorPattern, 'epoxy');

  // Swap in-place to Stainless Steel
  const steelMat = updateFloorMeshMaterial(floorMesh, steel, 6, 4.5, { isSoftwareGl: false });
  assert.ok(steelMat instanceof THREE.MeshPhysicalMaterial, 'Stainless Steel should use MeshPhysicalMaterial');
  assert.ok(steelMat.metalness >= 0.84, 'Stainless Steel floor must have high metalness');
  assert.ok((steelMat as THREE.MeshPhysicalMaterial).anisotropy > 0, 'Hardware GL stainless steel uses anisotropy');

  // Software GL disables anisotropy on stainless steel
  const steelSwMat = updateFloorMeshMaterial(floorMesh, steel, 6, 4.5, { isSoftwareGl: true });
  assert.equal((steelSwMat as THREE.MeshPhysicalMaterial).anisotropy, 0);

  // World-space UV tiling stays proportional for rectangular rooms
  const repeat = computeFloorTextureRepeat(6.0, 3.0, 'antiskid_tile');
  assert.ok(repeat.repeatX > repeat.repeatY, 'Longer room axis should have higher texture repeat');

  // Swatch UI metadata exists for each core pattern
  for (const f of [antiSkid, epoxy, steel]) {
    const meta = getFloorFinishUiMeta(f);
    assert.ok(meta.specTag.length > 0);
    assert.ok(meta.swatchStyle.backgroundColor);
  }

  floorMesh.geometry.dispose();
  steelSwMat.dispose();
});
