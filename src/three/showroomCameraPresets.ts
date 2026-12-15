import * as THREE from 'three';

export type ShowroomCameraPresetId =
  | 'top'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'perspective45'
  | 'side';

export interface ShowroomCameraPresetMeta {
  id: ShowroomCameraPresetId;
  label: string;
  shortLabel: string;
  hotkey: string;
  description: string;
}

export const SHOWROOM_CAMERA_PRESETS: ShowroomCameraPresetMeta[] = [
  {
    id: 'front',
    label: 'Front',
    shortLabel: 'Front',
    hotkey: '1',
    description: 'Straight-on front elevation for doors, knobs, and gauges',
  },
  {
    id: 'back',
    label: 'Back',
    shortLabel: 'Back',
    hotkey: '2',
    description: 'Rear elevation for gas/water manifolds, vents, and backsplash',
  },
  {
    id: 'left',
    label: 'Left',
    shortLabel: 'Left',
    hotkey: '3',
    description: 'Left profile view for depth and side clearance inspection',
  },
  {
    id: 'right',
    label: 'Right',
    shortLabel: 'Right',
    hotkey: '4',
    description: 'Right profile view for depth and side clearance inspection',
  },
  {
    id: 'top',
    label: 'Top',
    shortLabel: 'Top',
    hotkey: '5',
    description: 'Overhead plan view to inspect top surface and floor footprint',
  },
  {
    id: 'perspective45',
    label: '45° Perspective',
    shortLabel: '45° Iso',
    hotkey: '6',
    description: '45-degree isometric studio inspection angle',
  },
];

export interface EquipmentDimensionsM {
  lengthM: number;
  widthM: number;
  heightM: number;
}

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface ComputePoseOptions {
  fovDeg?: number;
  aspect?: number;
}

/**
 * Computes an exact, equipment-fitted camera pose for each predefined showroom inspection angle.
 * Guarantees true 45-degree azimuth for `perspective45`, dead-on frontal elevation for `front`,
 * right-profile elevation for `side`, and pole-safe overhead plan framing for `top`.
 */
export function computeShowroomCameraPose(
  preset: ShowroomCameraPresetId,
  dims: EquipmentDimensionsM,
  options: ComputePoseOptions = {}
): CameraPose {
  const L = Math.max(0.25, Number.isFinite(dims.lengthM) ? dims.lengthM : 1.0);
  const B = Math.max(0.25, Number.isFinite(dims.widthM) ? dims.widthM : 0.75);
  const H = Math.max(0.25, Number.isFinite(dims.heightM) ? dims.heightM : 0.85);

  const fovDeg = THREE.MathUtils.clamp(options.fovDeg ?? 40, 20, 75);
  const aspect = Math.max(0.5, options.aspect ?? 1.35);
  const vFovRad = THREE.MathUtils.degToRad(fovDeg);
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
  const limitingHalfFov = Math.min(vFovRad, hFovRad) / 2;

  // Bounding radius centered vertically on the equipment's visual center
  const centerY = Math.max(0.3, H * 0.48);
  const radius = Math.max(0.45, 0.5 * Math.hypot(L, B, H));
  const baseDist = Math.max(1.95, (radius / Math.sin(limitingHalfFov)) * 1.28);

  const target = new THREE.Vector3(0, centerY, 0);
  const position = new THREE.Vector3();

  if (preset === 'perspective45') {
    // Exact 45-degree azimuth (+X / +Z diagonal) with balanced 28-degree studio elevation
    const azimuthRad = Math.PI / 4; // 45°
    const elevationRad = THREE.MathUtils.degToRad(28);
    const dist = baseDist * 1.02;
    const horiz = dist * Math.cos(elevationRad);
    const vert = dist * Math.sin(elevationRad);

    position.set(
      horiz * Math.cos(azimuthRad),
      Math.max(1.05, centerY + vert),
      horiz * Math.sin(azimuthRad)
    );
  } else if (preset === 'front') {
    // Straight-on front elevation facing the control panel / doors (+Z axis)
    const dist = baseDist * 1.1;
    position.set(0, centerY + H * 0.05, dist);
  } else if (preset === 'back') {
    // Straight-on rear elevation (-Z axis)
    const dist = baseDist * 1.1;
    position.set(0, centerY + H * 0.05, -dist);
  } else if (preset === 'left') {
    // Straight-on left side profile (-X axis)
    const dist = baseDist * 1.1;
    position.set(-dist, centerY + H * 0.05, 0);
  } else if (preset === 'right' || preset === 'side') {
    // Straight-on right side profile (+X axis)
    const dist = baseDist * 1.1;
    position.set(dist, centerY + H * 0.05, 0);
  } else {
    // Overhead plan view with small +Z pole offset so front faces bottom of viewport
    // without triggering OrbitControls polar gimbal lock or roll twist
    const planRadius = Math.max(0.5, 0.5 * Math.hypot(L, B));
    const topDist = Math.max(2.3, (planRadius / Math.sin(limitingHalfFov)) * 1.42, baseDist * 1.08);
    target.set(0, Math.min(0.45, H * 0.35), 0);
    position.set(0, target.y + topDist, Math.max(0.03, topDist * 0.02));
  }

  return { position, target };
}

/**
 * Zero-GC frame-rate-independent spherical orbit damping controller for Showroom3DView camera presets.
 * Interpolates (radius, polar phi, shortest-arc azimuth theta) around the orbit target so transitions
 * arc cleanly around equipment (e.g. Front -> Side) and Top settles dead-square with zero pole twist.
 */
export class ShowroomCameraTransition {
  private active = false;
  private readonly goalPos = new THREE.Vector3();
  private readonly goalTarget = new THREE.Vector3();
  private readonly goalSpherical = new THREE.Spherical();
  private readonly curSpherical = new THREE.Spherical();
  private readonly scratchOffset = new THREE.Vector3();
  private lastTimestampMs = 0;
  private readonly lambda: number;
  private readonly settleEpsilon: number;

  constructor(lambda = 12, settleEpsilon = 0.004) {
    this.lambda = lambda;
    this.settleEpsilon = settleEpsilon;
  }

  public isActive(): boolean {
    return this.active;
  }

  public cancel(): void {
    this.active = false;
    this.lastTimestampMs = 0;
  }

  public start(
    camera: THREE.Camera,
    controlsTarget: THREE.Vector3,
    pose: CameraPose,
    options: { immediate?: boolean; nowMs?: number } = {}
  ): void {
    this.goalPos.copy(pose.position);
    this.goalTarget.copy(pose.target);
    this.scratchOffset.subVectors(this.goalPos, this.goalTarget);
    this.goalSpherical.setFromVector3(this.scratchOffset);

    if (options.immediate) {
      camera.position.copy(this.goalPos);
      controlsTarget.copy(this.goalTarget);
      this.active = false;
      this.lastTimestampMs = 0;
      return;
    }

    this.active = true;
    this.lastTimestampMs = options.nowMs ?? 0;
  }

  /**
   * Advances the damped spherical transition by elapsed wall-clock time.
   * Returns true while still gliding toward the preset, or false once settled.
   */
  public step(
    camera: THREE.Camera,
    controlsTarget: THREE.Vector3,
    nowMs: number
  ): boolean {
    if (!this.active) return false;

    const dtSec =
      this.lastTimestampMs > 0
        ? THREE.MathUtils.clamp((nowMs - this.lastTimestampMs) / 1000, 1 / 120, 0.5)
        : 1 / 60;
    this.lastTimestampMs = nowMs;

    // Extract current spherical offset before damping target
    this.scratchOffset.subVectors(camera.position, controlsTarget);
    this.curSpherical.setFromVector3(this.scratchOffset);

    // Damp target smoothly
    controlsTarget.x = THREE.MathUtils.damp(controlsTarget.x, this.goalTarget.x, this.lambda, dtSec);
    controlsTarget.y = THREE.MathUtils.damp(controlsTarget.y, this.goalTarget.y, this.lambda, dtSec);
    controlsTarget.z = THREE.MathUtils.damp(controlsTarget.z, this.goalTarget.z, this.lambda, dtSec);

    // Shortest angular delta for azimuth theta
    const deltaTheta = Math.atan2(
      Math.sin(this.goalSpherical.theta - this.curSpherical.theta),
      Math.cos(this.goalSpherical.theta - this.curSpherical.theta)
    );

    const nextRadius = THREE.MathUtils.damp(
      this.curSpherical.radius,
      this.goalSpherical.radius,
      this.lambda,
      dtSec
    );
    const nextPhi = THREE.MathUtils.damp(
      this.curSpherical.phi,
      this.goalSpherical.phi,
      this.lambda,
      dtSec
    );
    const nextTheta = THREE.MathUtils.damp(
      this.curSpherical.theta,
      this.curSpherical.theta + deltaTheta,
      this.lambda,
      dtSec
    );

    this.curSpherical.set(nextRadius, Math.max(0.005, nextPhi), nextTheta);
    this.scratchOffset.setFromSpherical(this.curSpherical);
    camera.position.copy(controlsTarget).add(this.scratchOffset);

    const posDistSq = camera.position.distanceToSquared(this.goalPos);
    const tgtDistSq = controlsTarget.distanceToSquared(this.goalTarget);
    const angleErr = Math.abs(this.goalSpherical.phi - nextPhi) + Math.abs(
      Math.atan2(
        Math.sin(this.goalSpherical.theta - nextTheta),
        Math.cos(this.goalSpherical.theta - nextTheta)
      )
    );
    const epsSq = this.settleEpsilon * this.settleEpsilon;

    if (posDistSq <= epsSq && tgtDistSq <= epsSq && angleErr <= 0.008) {
      camera.position.copy(this.goalPos);
      controlsTarget.copy(this.goalTarget);
      this.active = false;
      this.lastTimestampMs = 0;
      return false;
    }

    return true;
  }
}
