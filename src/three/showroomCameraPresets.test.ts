import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeShowroomCameraPose,
  SHOWROOM_CAMERA_PRESETS,
  ShowroomCameraTransition,
} from './showroomCameraPresets';

test('SHOWROOM_CAMERA_PRESETS exposes Front, Back, Left, Right, Top, and 45-degree Perspective presets', () => {
  const ids = SHOWROOM_CAMERA_PRESETS.map((p) => p.id);
  assert.ok(ids.includes('front'));
  assert.ok(ids.includes('back'));
  assert.ok(ids.includes('left'));
  assert.ok(ids.includes('right'));
  assert.ok(ids.includes('top'));
  assert.ok(ids.includes('perspective45'));
  const persp = SHOWROOM_CAMERA_PRESETS.find((p) => p.id === 'perspective45')!;
  assert.match(persp.label, /45°\s*Perspective/i);
});

test('computeShowroomCameraPose computes exact geometric angles for Front, Back, Left, Right, Top, 45° Perspective, and Side', () => {
  const dims = { lengthM: 1.5, widthM: 0.9, heightM: 0.85 };

  // 45° Perspective: azimuth angle between X and Z must be 45 degrees (x === z)
  const p45 = computeShowroomCameraPose('perspective45', dims);
  const azimuthDeg = THREE.MathUtils.radToDeg(Math.atan2(p45.position.x, p45.position.z));
  assert.ok(Math.abs(azimuthDeg - 45) < 0.01, `Expected 45° azimuth, got ${azimuthDeg}`);
  assert.ok(p45.position.y > p45.target.y, '45° perspective should elevate above equipment center');

  // Front: straight along +Z axis (x === 0, z > 0)
  const front = computeShowroomCameraPose('front', dims);
  assert.equal(front.position.x, 0);
  assert.ok(front.position.z > 1.5);
  assert.ok(Math.abs(front.position.y - front.target.y) < 0.25);

  // Back: straight along -Z axis (x === 0, z < 0)
  const back = computeShowroomCameraPose('back', dims);
  assert.equal(back.position.x, 0);
  assert.ok(back.position.z < -1.5);

  // Left: straight along -X axis (z === 0, x < 0)
  const left = computeShowroomCameraPose('left', dims);
  assert.equal(left.position.z, 0);
  assert.ok(left.position.x < -1.5);

  // Right / Side: straight along +X axis (z === 0, x > 0)
  const right = computeShowroomCameraPose('right', dims);
  assert.equal(right.position.z, 0);
  assert.ok(right.position.x > 1.5);
  const side = computeShowroomCameraPose('side', dims);
  assert.equal(side.position.z, 0);
  assert.equal(side.position.x, right.position.x);

  // Top: directly overhead with tiny pole-safe +Z offset
  const top = computeShowroomCameraPose('top', dims);
  assert.equal(top.position.x, 0);
  assert.ok(top.position.y > dims.heightM + 1.5);
  assert.ok(top.position.z > 0 && top.position.z < 0.12, 'Top view must avoid polar singularity');

  // Larger equipment scales camera distance outward
  const largeFront = computeShowroomCameraPose('front', { lengthM: 4.5, widthM: 2.2, heightM: 2.4 });
  assert.ok(largeFront.position.z > front.position.z * 1.8);
});

test('ShowroomCameraTransition glides smoothly to target pose and cancels cleanly on manual orbit', () => {
  const camera = new THREE.PerspectiveCamera(40, 1.4, 0.1, 100);
  const target = new THREE.Vector3(0, 0.4, 0);
  camera.position.set(2, 1.5, 2);

  const transition = new ShowroomCameraTransition(12, 0.005);
  const topPose = computeShowroomCameraPose('top', { lengthM: 1.2, widthM: 0.8, heightM: 0.85 });

  transition.start(camera, target, topPose, { immediate: false, nowMs: 1000 });
  assert.equal(transition.isActive(), true);

  let t = 1000;
  let steps = 0;
  while (transition.isActive() && steps < 200) {
    t += 16;
    transition.step(camera, target, t);
    steps += 1;
  }

  assert.equal(transition.isActive(), false, 'Transition should settle cleanly');
  assert.ok(camera.position.distanceTo(topPose.position) < 0.001);
  assert.ok(target.distanceTo(topPose.target) < 0.001);

  // Starting a new transition and cancelling immediately stops motion
  const frontPose = computeShowroomCameraPose('front', { lengthM: 1.2, widthM: 0.8, heightM: 0.85 });
  transition.start(camera, target, frontPose, { immediate: false, nowMs: t });
  assert.equal(transition.isActive(), true);
  transition.cancel();
  assert.equal(transition.isActive(), false);
  assert.equal(transition.step(camera, target, t + 16), false);
});
