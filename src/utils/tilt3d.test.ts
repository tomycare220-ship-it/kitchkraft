import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTilt3D } from './tilt3d.ts';

test('computeTilt3D returns neutral tilt at center of element', () => {
  const result = computeTilt3D(150, 100, { left: 50, top: 50, width: 200, height: 100 }, 5);
  assert.deepEqual(result, { rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 });
});

test('computeTilt3D tilts smoothly toward pointer corners within maxTiltDeg', () => {
  const rect = { left: 0, top: 0, width: 200, height: 100 };

  const topLeft = computeTilt3D(0, 0, rect, 5);
  assert.deepEqual(topLeft, { rotateX: 5, rotateY: -5, glareX: 0, glareY: 0 });

  const bottomRight = computeTilt3D(200, 100, rect, 5);
  assert.deepEqual(bottomRight, { rotateX: -5, rotateY: 5, glareX: 100, glareY: 100 });
});

test('computeTilt3D clamps out-of-bounds coordinates safely', () => {
  const rect = { left: 100, top: 100, width: 200, height: 100 };
  const result = computeTilt3D(999, -50, rect, 4.5);
  assert.deepEqual(result, { rotateX: 4.5, rotateY: 4.5, glareX: 100, glareY: 0 });
});

test('computeTilt3D handles degenerate dimensions gracefully', () => {
  const result = computeTilt3D(25, 25, { left: 0, top: 0, width: 0, height: 100 }, 5);
  assert.deepEqual(result, { rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 });
});
