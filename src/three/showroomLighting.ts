import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

export type ShowroomLightingPreset = 'studio' | 'bright' | 'warm';

export interface ShowroomLightingPresetConfig {
  label: string;
  ambientColor: number;
  ambientIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  cameraFollowColor: number;
  cameraFollowIntensity: number;
  rimColor: number;
  rimIntensity: number;
  softboxColor: number;
  softboxIntensity: number;
  environmentIntensity: number;
  exposure: number;
}

export const SHOWROOM_LIGHTING_PRESETS: Record<ShowroomLightingPreset, ShowroomLightingPresetConfig> = {
  studio: {
    label: 'Studio SS-304',
    ambientColor: 0xe2e8f0,
    ambientIntensity: 0.48,
    hemiSkyColor: 0xf8fafc,
    hemiGroundColor: 0x1e293b,
    hemiIntensity: 0.72,
    keyColor: 0xfff7ed,
    keyIntensity: 1.65,
    cameraFollowColor: 0xf8fbff,
    cameraFollowIntensity: 1.45,
    rimColor: 0x7dd3fc,
    rimIntensity: 0.85,
    softboxColor: 0xffffff,
    softboxIntensity: 2.1,
    environmentIntensity: 1.05,
    exposure: 1.12,
  },
  bright: {
    label: 'Inspection',
    ambientColor: 0xf8fafc,
    ambientIntensity: 0.72,
    hemiSkyColor: 0xffffff,
    hemiGroundColor: 0x334155,
    hemiIntensity: 0.9,
    keyColor: 0xffffff,
    keyIntensity: 1.95,
    cameraFollowColor: 0xffffff,
    cameraFollowIntensity: 1.75,
    rimColor: 0xbae6fd,
    rimIntensity: 0.75,
    softboxColor: 0xffffff,
    softboxIntensity: 2.6,
    environmentIntensity: 1.2,
    exposure: 1.18,
  },
  warm: {
    label: 'Hospitality',
    ambientColor: 0xfef3c7,
    ambientIntensity: 0.45,
    hemiSkyColor: 0xfffbeb,
    hemiGroundColor: 0x292524,
    hemiIntensity: 0.68,
    keyColor: 0xffedd5,
    keyIntensity: 1.85,
    cameraFollowColor: 0xfff7ed,
    cameraFollowIntensity: 1.35,
    rimColor: 0x93c5fd,
    rimIntensity: 0.78,
    softboxColor: 0xfff7ed,
    softboxIntensity: 1.9,
    environmentIntensity: 0.98,
    exposure: 1.1,
  },
};

// Module-scoped scratch vectors for zero-GC per-frame camera-follow light updates
const _toCamera = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _refUp = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

let rectAreaUniformsInitialized = false;

/**
 * Computes an ergonomically offset position for the camera-following directional light.
 * Anchored to the camera position with a subtle upper-right grazing offset in the camera's
 * local orthonormal basis so specular highlights sweep realistically across brushed
 * stainless steel grain and chamfered edges at every orbit angle (including top-down views).
 */
export function computeCameraFollowLightPosition(
  cameraPos: THREE.Vector3,
  targetPos: THREE.Vector3,
  outPos: THREE.Vector3,
  rightOffsetFactor = 0.24,
  upOffsetFactor = 0.28
): THREE.Vector3 {
  _toCamera.subVectors(cameraPos, targetPos);
  const dist = _toCamera.length();

  if (dist < 1e-4) {
    outPos.set(targetPos.x + 1.5, targetPos.y + 2.0, targetPos.z + 1.5);
    return outPos;
  }

  _dir.copy(_toCamera).divideScalar(dist);

  // Guard against gimbal degeneracy when viewing straight down from the Top preset
  if (Math.abs(_dir.y) > 0.96) {
    _refUp.set(0, 0, -1);
  } else {
    _refUp.set(0, 1, 0);
  }

  _camRight.crossVectors(_refUp, _dir).normalize();
  _camUp.crossVectors(_dir, _camRight).normalize();

  outPos
    .copy(cameraPos)
    .addScaledVector(_camRight, dist * rightOffsetFactor)
    .addScaledVector(_camUp, dist * upOffsetFactor);

  return outPos;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.34)');
  grad.addColorStop(0.85, 'rgba(2, 6, 23, 0.08)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ShowroomLightingRig {
  ambientLight: THREE.AmbientLight;
  hemisphereLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  cameraFollowLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  overheadSoftbox: THREE.RectAreaLight | null;
  contactShadow: THREE.Mesh | null;
  /** Syncs the camera-following directional light to the active camera & orbit target */
  updateCameraFollow: (camera: THREE.Camera, target: THREE.Vector3) => void;
  /** Enables or disables the camera-following stainless steel highlight light */
  setCameraFollowEnabled: (enabled: boolean) => void;
  /** Applies a studio/bright/warm lighting preset to all lights, IBL, and renderer exposure */
  applyPreset: (preset: ShowroomLightingPreset, renderer?: THREE.WebGLRenderer) => void;
  /** Fits shadow frustum, light height, softbox span, and contact shadow to equipment dimensions */
  fitToEquipment: (lengthM: number, widthM: number, heightM: number) => void;
  /** Removes lights from scene and frees GPU resources */
  dispose: () => void;
}

export function createShowroomLightingRig(
  scene: THREE.Scene,
  options: {
    isSoftwareGl: boolean;
    initialPreset?: ShowroomLightingPreset;
    renderer?: THREE.WebGLRenderer;
    ambientLight?: THREE.AmbientLight;
    cameraFollowLight?: THREE.DirectionalLight;
  }
): ShowroomLightingRig {
  const presetKey: ShowroomLightingPreset = options.initialPreset || 'studio';
  const cfg = SHOWROOM_LIGHTING_PRESETS[presetKey];
  let activePresetKey: ShowroomLightingPreset = presetKey;
  let cameraFollowEnabled = true;

  // 1. Soft Ambient Light — eliminates pitch-black crevices under grates, burners & cabinets
  const ambientLight =
    options.ambientLight || new THREE.AmbientLight(cfg.ambientColor, cfg.ambientIntensity);
  ambientLight.color.setHex(cfg.ambientColor);
  ambientLight.intensity = cfg.ambientIntensity;
  ambientLight.name = ambientLight.name || 'showroom_ambient_light';
  if (ambientLight.parent !== scene) {
    scene.add(ambientLight);
  }

  // 2. Hemisphere Bounce Light — sky/ceiling highlight paired with dark slate floor bounce
  const hemisphereLight = new THREE.HemisphereLight(
    cfg.hemiSkyColor,
    cfg.hemiGroundColor,
    cfg.hemiIntensity
  );
  hemisphereLight.position.set(0, 10, 0);
  hemisphereLight.name = 'showroom_hemisphere_light';
  scene.add(hemisphereLight);

  // 3. Overhead Studio Key Directional Light (Primary Shadow Caster)
  const keyLight = new THREE.DirectionalLight(cfg.keyColor, cfg.keyIntensity);
  keyLight.position.set(4.5, 7.4, 4.2);
  keyLight.target.position.set(0, 0.65, 0);
  keyLight.name = 'showroom_studio_key_light';
  keyLight.castShadow = !options.isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -3.2;
  keyLight.shadow.camera.right = 3.2;
  keyLight.shadow.camera.top = 3.2;
  keyLight.shadow.camera.bottom = -3.2;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // 4. Camera-Following Directional Light — dynamically sweeps highlights across SS-304 stainless steel
  const cameraFollowLight =
    options.cameraFollowLight ||
    new THREE.DirectionalLight(cfg.cameraFollowColor, cfg.cameraFollowIntensity);
  cameraFollowLight.color.setHex(cfg.cameraFollowColor);
  cameraFollowLight.intensity = cfg.cameraFollowIntensity;
  if (!options.cameraFollowLight) {
    cameraFollowLight.position.set(2.8, 2.2, 3.0);
    cameraFollowLight.target.position.set(0, 0.72, 0);
  }
  cameraFollowLight.castShadow = false;
  cameraFollowLight.name = cameraFollowLight.name || 'showroom_camera_follow_light';
  if (cameraFollowLight.parent !== scene) {
    scene.add(cameraFollowLight);
  }
  if (cameraFollowLight.target.parent !== scene) {
    scene.add(cameraFollowLight.target);
  }

  // 5. Cool Metallic Rim / Backlight — defines stainless steel bevels against dark backdrop
  const rimLight = new THREE.DirectionalLight(cfg.rimColor, cfg.rimIntensity);
  rimLight.position.set(-4.6, 3.9, -4.4);
  rimLight.target.position.set(0, 0.7, 0);
  rimLight.castShadow = false;
  rimLight.name = 'showroom_rim_light';
  scene.add(rimLight);
  scene.add(rimLight.target);

  // 6. Overhead Studio Softbox (RectAreaLight) — skipped on software WebGL per performance standard
  let overheadSoftbox: THREE.RectAreaLight | null = null;
  if (!options.isSoftwareGl) {
    if (!rectAreaUniformsInitialized) {
      RectAreaLightUniformsLib.init();
      rectAreaUniformsInitialized = true;
    }
    overheadSoftbox = new THREE.RectAreaLight(cfg.softboxColor, cfg.softboxIntensity, 4.2, 1.5);
    overheadSoftbox.position.set(0, 4.2, 0.6);
    overheadSoftbox.lookAt(0, 0.65, 0);
    overheadSoftbox.name = 'showroom_overhead_softbox';
    scene.add(overheadSoftbox);
  }

  // 7. Grounded Contact Shadow Plane (gives realistic plinth grounding on both GPU & software WebGL)
  let contactShadow: THREE.Mesh | null = null;
  let contactShadowTex: THREE.CanvasTexture | null = null;
  let contactShadowGeo: THREE.PlaneGeometry | null = null;
  let contactShadowMat: THREE.MeshBasicMaterial | null = null;

  contactShadowTex = createContactShadowTexture();
  if (contactShadowTex) {
    contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.004, 0);
    contactShadow.scale.set(1.6, 1.2, 1);
    contactShadow.name = 'showroom_contact_shadow';
    scene.add(contactShadow);
  }

  scene.environmentIntensity = cfg.environmentIntensity;
  if (options.renderer) {
    options.renderer.toneMappingExposure = cfg.exposure;
  }

  const updateCameraFollow = (camera: THREE.Camera, target: THREE.Vector3) => {
    computeCameraFollowLightPosition(camera.position, target, cameraFollowLight.position);
    cameraFollowLight.target.position.copy(target);
    cameraFollowLight.target.updateMatrixWorld();
  };

  const setCameraFollowEnabled = (enabled: boolean) => {
    cameraFollowEnabled = enabled;
    const activeCfg = SHOWROOM_LIGHTING_PRESETS[activePresetKey];
    cameraFollowLight.visible = enabled;
    cameraFollowLight.intensity = enabled ? activeCfg.cameraFollowIntensity : 0;
  };

  const applyPreset = (preset: ShowroomLightingPreset, renderer?: THREE.WebGLRenderer) => {
    activePresetKey = preset;
    const next = SHOWROOM_LIGHTING_PRESETS[preset];

    ambientLight.color.setHex(next.ambientColor);
    ambientLight.intensity = next.ambientIntensity;

    hemisphereLight.color.setHex(next.hemiSkyColor);
    hemisphereLight.groundColor.setHex(next.hemiGroundColor);
    hemisphereLight.intensity = next.hemiIntensity;

    keyLight.color.setHex(next.keyColor);
    keyLight.intensity = next.keyIntensity;

    cameraFollowLight.color.setHex(next.cameraFollowColor);
    cameraFollowLight.visible = cameraFollowEnabled;
    cameraFollowLight.intensity = cameraFollowEnabled ? next.cameraFollowIntensity : 0;

    rimLight.color.setHex(next.rimColor);
    rimLight.intensity = next.rimIntensity;

    if (overheadSoftbox) {
      overheadSoftbox.color.setHex(next.softboxColor);
      overheadSoftbox.intensity = next.softboxIntensity;
    }

    scene.environmentIntensity = next.environmentIntensity;
    const targetRenderer = renderer || options.renderer;
    if (targetRenderer) {
      targetRenderer.toneMappingExposure = next.exposure;
    }
  };

  const fitToEquipment = (lengthM: number, widthM: number, heightM: number) => {
    const maxSpan = Math.max(lengthM, widthM, heightM, 1.0);
    const centerY = Math.max(0.35, heightM * 0.48);

    // Tighten directional shadow frustum to match the equipment size for crisp shadows
    const frustumHalf = Math.max(2.0, maxSpan * 1.45);
    keyLight.position.set(frustumHalf * 1.35, Math.max(5.5, heightM * 3.2 + 2.8), frustumHalf * 1.25);
    keyLight.target.position.set(0, centerY, 0);
    keyLight.target.updateMatrixWorld();

    keyLight.shadow.camera.left = -frustumHalf;
    keyLight.shadow.camera.right = frustumHalf;
    keyLight.shadow.camera.top = frustumHalf;
    keyLight.shadow.camera.bottom = -frustumHalf;
    keyLight.shadow.camera.far = Math.max(24, frustumHalf * 7);
    keyLight.shadow.camera.updateProjectionMatrix();

    rimLight.position.set(-frustumHalf * 1.45, Math.max(3.2, heightM * 2.2 + 1.5), -frustumHalf * 1.35);
    rimLight.target.position.set(0, centerY, 0);
    rimLight.target.updateMatrixWorld();

    if (overheadSoftbox) {
      overheadSoftbox.width = Math.min(8, Math.max(3.2, lengthM * 1.8));
      overheadSoftbox.height = Math.min(4, Math.max(1.2, widthM * 1.6));
      overheadSoftbox.position.set(0, Math.max(3.4, heightM + 2.4), Math.max(0.4, widthM * 0.35));
      overheadSoftbox.lookAt(0, centerY, 0);
    }

    if (contactShadow) {
      contactShadow.scale.set(Math.max(0.65, lengthM * 1.38), Math.max(0.65, widthM * 1.38), 1);
    }
  };

  const dispose = () => {
    scene.remove(ambientLight);
    scene.remove(hemisphereLight);
    scene.remove(keyLight);
    scene.remove(keyLight.target);
    scene.remove(cameraFollowLight);
    scene.remove(cameraFollowLight.target);
    scene.remove(rimLight);
    scene.remove(rimLight.target);
    if (overheadSoftbox) {
      scene.remove(overheadSoftbox);
    }
    if (contactShadow) {
      scene.remove(contactShadow);
    }
    contactShadowGeo?.dispose();
    contactShadowMat?.dispose();
    contactShadowTex?.dispose();
  };

  return {
    ambientLight,
    hemisphereLight,
    keyLight,
    cameraFollowLight,
    rimLight,
    overheadSoftbox,
    contactShadow,
    updateCameraFollow,
    setCameraFollowEnabled,
    applyPreset,
    fitToEquipment,
    dispose,
  };
}
