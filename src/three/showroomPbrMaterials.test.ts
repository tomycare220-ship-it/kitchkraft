import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyShowroomPbrMaterials,
  inferEquipmentPbrRole,
  STAINLESS_FINISH_PRESETS,
} from './showroomPbrMaterials';

describe('Showroom 3D PBR Material Helper', () => {
  it('upgrades metallic stainless steel meshes to polished MeshPhysicalMaterial with high reflectivity and clearcoat', () => {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.35 });
    bodyMat.userData.pbrRole = 'stainless_body';
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bodyMat);
    bodyMesh.name = 'cooking_range_deck';

    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.9, roughness: 0.2 });
    trimMat.userData.pbrRole = 'stainless_trim';
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 12), trimMat);
    legMesh.name = 'tubular_leg';

    // Untagged GLB-style mesh with neutral silver color
    const glbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.5, 0.5),
      new THREE.MeshStandardMaterial({ name: 'Stainless_Door_Mat', color: 0xd9e0e7, metalness: 0.7, roughness: 0.4 })
    );
    glbMesh.name = 'ChillerDoor';

    group.add(bodyMesh, legMesh, glbMesh);

    const res = applyShowroomPbrMaterials(group, { finish: 'polished', isSoftwareGl: false });
    assert.equal(res.upgradedMeshes, 3);
    assert.equal(res.finish, 'polished');

    const upgradedBody = bodyMesh.material as THREE.MeshPhysicalMaterial;
    const upgradedTrim = legMesh.material as THREE.MeshPhysicalMaterial;
    const upgradedGlb = glbMesh.material as THREE.MeshPhysicalMaterial;

    assert.ok(upgradedBody instanceof THREE.MeshPhysicalMaterial);
    assert.ok(upgradedTrim instanceof THREE.MeshPhysicalMaterial);
    assert.ok(upgradedGlb instanceof THREE.MeshPhysicalMaterial);

    assert.equal(upgradedBody.metalness, STAINLESS_FINISH_PRESETS.polished.bodyMetalness);
    assert.ok(Math.abs(upgradedBody.reflectivity - STAINLESS_FINISH_PRESETS.polished.bodyReflectivity) < 1e-6);
    assert.equal(upgradedBody.clearcoat, STAINLESS_FINISH_PRESETS.polished.bodyClearcoat);
    assert.ok(upgradedBody.envMapIntensity >= 1.4);

    assert.equal(upgradedTrim.metalness, STAINLESS_FINISH_PRESETS.polished.trimMetalness);
    assert.ok(Math.abs(upgradedTrim.reflectivity - STAINLESS_FINISH_PRESETS.polished.trimReflectivity) < 1e-6);
    assert.ok(upgradedTrim.roughness < upgradedBody.roughness, 'polished trim is smoother than body deck');
    assert.equal(bodyMesh.castShadow, true);
    assert.equal(bodyMesh.receiveShadow, true);
  });

  it('preserves realistic roughness contrast on cast iron, glass, brass, and rubber without turning them into steel', () => {
    const group = new THREE.Group();

    const grateMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82, metalness: 0.35 });
    grateMat.userData.pbrRole = 'cast_iron';
    const grateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), grateMat);

    const glassMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.5 });
    glassMat.userData.pbrRole = 'glass';
    const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.02), glassMat);

    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.05 });
    rubberMat.userData.pbrRole = 'rubber';
    const rubberMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), rubberMat);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.88 });
    brassMat.userData.pbrRole = 'brass';
    const brassMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), brassMat);

    group.add(grateMesh, glassMesh, rubberMesh, brassMesh);
    applyShowroomPbrMaterials(group, { finish: 'polished', isSoftwareGl: false });

    const outGrate = grateMesh.material as THREE.MeshStandardMaterial;
    const outGlass = glassMesh.material as THREE.MeshPhysicalMaterial;
    const outBrass = brassMesh.material as THREE.MeshPhysicalMaterial;

    assert.ok(outGrate.roughness >= 0.8, 'cast iron stays matte for contrast against stainless steel');
    assert.equal(outGlass.transparent, true);
    assert.equal(outGlass.depthWrite, false);
    assert.equal(glassMesh.castShadow, false);
    assert.ok(outBrass instanceof THREE.MeshPhysicalMaterial);
    assert.ok(outBrass.metalness >= 0.9);
    assert.equal(rubberMesh.material, rubberMat, 'rubber material stays preserved');
  });

  it('supports switching finishes live from polished to satin to brushed while preserving semantic roles', () => {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xe8edf3, metalness: 0.85, roughness: 0.3 });
    mat.userData.pbrRole = 'stainless_body';
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    group.add(mesh);

    applyShowroomPbrMaterials(group, { finish: 'polished', isSoftwareGl: true });
    const polishedMat = mesh.material as THREE.MeshPhysicalMaterial;
    assert.equal(polishedMat.anisotropy, 0, 'software WebGL disables anisotropy overhead');
    assert.equal(inferEquipmentPbrRole(mesh, polishedMat), 'stainless_body');

    applyShowroomPbrMaterials(group, { finish: 'brushed', isSoftwareGl: false });
    const brushedMat = mesh.material as THREE.MeshPhysicalMaterial;
    assert.equal(brushedMat.roughness, STAINLESS_FINISH_PRESETS.brushed.bodyRoughness);
    assert.ok(brushedMat.roughness > polishedMat.roughness);
    assert.equal(brushedMat.anisotropy, STAINLESS_FINISH_PRESETS.brushed.bodyAnisotropy);
  });
});
