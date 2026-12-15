import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeCameraFollowLightPosition,
  createShowroomLightingRig,
  SHOWROOM_LIGHTING_PRESETS,
} from './showroomLighting';

describe('Showroom 3D Lighting Rig', () => {
  it('mounts ambient light, hemisphere light, studio key, camera-follow directional light, and rim light', () => {
    const scene = new THREE.Scene();
    const rig = createShowroomLightingRig(scene, { isSoftwareGl: true });

    assert.ok(rig.ambientLight instanceof THREE.AmbientLight);
    assert.ok(rig.hemisphereLight instanceof THREE.HemisphereLight);
    assert.ok(rig.keyLight instanceof THREE.DirectionalLight);
    assert.ok(rig.cameraFollowLight instanceof THREE.DirectionalLight);
    assert.ok(rig.rimLight instanceof THREE.DirectionalLight);
    assert.equal(rig.overheadSoftbox, null, 'skips RectAreaLight on software WebGL');
    assert.ok(scene.children.includes(rig.ambientLight));
    assert.ok(scene.children.includes(rig.cameraFollowLight));
    assert.ok(scene.children.includes(rig.cameraFollowLight.target));
    assert.equal(rig.ambientLight.intensity, SHOWROOM_LIGHTING_PRESETS.studio.ambientIntensity);

    rig.dispose();
    assert.ok(!scene.children.includes(rig.ambientLight));
    assert.ok(!scene.children.includes(rig.cameraFollowLight));
  });

  it('tracks camera position dynamically across perspective, rear, side, and top-down views without NaN', () => {
    const scene = new THREE.Scene();
    const rig = createShowroomLightingRig(scene, { isSoftwareGl: true });
    const camera = new THREE.PerspectiveCamera(40, 1.5, 0.1, 100);
    const target = new THREE.Vector3(0, 0.72, 0);

    // Front-right perspective
    camera.position.set(2.5, 1.8, 2.8);
    rig.updateCameraFollow(camera, target);
    const frontPos = rig.cameraFollowLight.position.clone();
    assert.ok(Number.isFinite(frontPos.x) && Number.isFinite(frontPos.y) && Number.isFinite(frontPos.z));
    assert.ok(frontPos.z > 0, 'light stays on camera side of subject');
    assert.deepEqual(
      rig.cameraFollowLight.target.position.toArray(),
      target.toArray()
    );

    // Orbit to opposite rear side (-X, -Z)
    camera.position.set(-2.5, 1.8, -2.8);
    rig.updateCameraFollow(camera, target);
    const rearPos = rig.cameraFollowLight.position.clone();
    assert.ok(rearPos.z < 0, 'light follows camera to rear of equipment');
    assert.ok(rearPos.distanceTo(frontPos) > 4.0, 'light actually moved when camera orbited');

    // Direct zenith / Top-down camera preset edge case
    const topOut = new THREE.Vector3();
    computeCameraFollowLightPosition(new THREE.Vector3(0, 5.0, 0), target, topOut);
    assert.ok(Number.isFinite(topOut.x) && Number.isFinite(topOut.y) && Number.isFinite(topOut.z));
    assert.ok(topOut.y > 4.0, 'top-down camera light remains above equipment');

    rig.dispose();
  });

  it('applies presets, toggles camera-follow highlight, and adapts shadow frustum to equipment size', () => {
    const scene = new THREE.Scene();
    const rig = createShowroomLightingRig(scene, { isSoftwareGl: true });

    rig.applyPreset('bright');
    assert.equal(rig.ambientLight.intensity, SHOWROOM_LIGHTING_PRESETS.bright.ambientIntensity);
    assert.equal(rig.cameraFollowLight.intensity, SHOWROOM_LIGHTING_PRESETS.bright.cameraFollowIntensity);

    rig.setCameraFollowEnabled(false);
    assert.equal(rig.cameraFollowLight.visible, false);
    assert.equal(rig.cameraFollowLight.intensity, 0);

    rig.setCameraFollowEnabled(true);
    assert.equal(rig.cameraFollowLight.visible, true);
    assert.equal(rig.cameraFollowLight.intensity, SHOWROOM_LIGHTING_PRESETS.bright.cameraFollowIntensity);

    rig.fitToEquipment(4.5, 2.2, 2.6);
    assert.ok(rig.keyLight.shadow.camera.right >= 4.5, 'shadow frustum expands for large equipment');

    rig.dispose();
  });
});
