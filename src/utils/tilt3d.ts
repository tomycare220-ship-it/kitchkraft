export interface TiltRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Tilt3DResult {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes subtle cursor-following 3D perspective rotation angles and specular
 * glass reflection coordinates for an interactive card or tile.
 */
export function computeTilt3D(
  clientX: number,
  clientY: number,
  rect: TiltRect,
  maxTiltDeg = 5
): Tilt3DResult {
  if (rect.width <= 0 || rect.height <= 0 || maxTiltDeg <= 0) {
    return { rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 };
  }

  const ratioX = clamp((clientX - rect.left) / rect.width, 0, 1);
  const ratioY = clamp((clientY - rect.top) / rect.height, 0, 1);

  // Normalized [-1, 1] offsets from element center
  const normX = ratioX * 2 - 1;
  const normY = ratioY * 2 - 1;

  // Invert X rotation so hovering top tilts top slightly back and bottom slightly forward
  const rotateX = round2(-normY * maxTiltDeg);
  const rotateY = round2(normX * maxTiltDeg);

  return {
    rotateX: Object.is(rotateX, -0) ? 0 : rotateX,
    rotateY: Object.is(rotateY, -0) ? 0 : rotateY,
    glareX: round2(ratioX * 100),
    glareY: round2(ratioY * 100),
  };
}
