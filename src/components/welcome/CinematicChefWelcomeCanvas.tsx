import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ChefWelcomeCharacterConfig, ChefWelcomeConfig } from '../../types';
import {
  buildUpgradedFlagTexturePack,
  createUpgradedFlagMaterial,
} from './kitchkraftFlagRenderer';

interface CinematicChefWelcomeCanvasProps {
  config: ChefWelcomeConfig;
  companyLogoUrl?: string;
  progressRef: React.MutableRefObject<number>;
  isPausedRef: React.MutableRefObject<boolean>;
  isSpeakingRef: React.MutableRefObject<boolean>;
  reducedMotion?: boolean;
  onWebglUnavailable?: () => void;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Generates an alpha-feathered studio chef texture so the dark navy backdrop
 * blends organically into the illuminated 3D hospitality kitchen stage, and
 * crops the inner banner margin cleanly right at each chef's gripping hand/pole.
 */
function buildFeatheredChefTexture(
  img: HTMLImageElement,
  side: 'left' | 'right',
  uniformAppearance: ChefWelcomeCharacterConfig['uniformAppearance']
): THREE.CanvasTexture {
  const width = 720;
  const height = 960;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallbackTex = new THREE.Texture(img);
    fallbackTex.colorSpace = THREE.SRGBColorSpace;
    fallbackTex.needsUpdate = true;
    return fallbackTex as unknown as THREE.CanvasTexture;
  }

  // Crop source slightly to eliminate the blank generated pennant on the inner edge
  // while keeping the chef's full face, chef toque, crisp coat, and pole-gripping hands.
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const cropLeftFrac = side === 'right' ? 0.16 : 0.0;
  const cropRightFrac = side === 'left' ? 0.88 : 1.0;
  const sx = Math.round(srcW * cropLeftFrac);
  const sw = Math.max(1, Math.round(srcW * (cropRightFrac - cropLeftFrac)));

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, sx, 0, sw, srcH, 0, 0, width, height);

  // Apply subtle uniform tint tone if customized by Admin
  if (uniformAppearance === 'ivory_gold') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(255, 238, 198, 0.16)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  } else if (uniformAppearance === 'emerald_piping') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(215, 255, 236, 0.08)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Border-connected studio backdrop removal (eliminates grey/navy studio backdrop cleanly
  // without touching the chef's dark hair, eyes, skin, white toque, or crisp coat)
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Sample average studio backdrop color from the upper corners (guaranteed background)
  const sampleRegions: Array<[number, number]> = [
    [16, 16],
    [width - 17, 16],
    [16, Math.round(height * 0.22)],
    [width - 17, Math.round(height * 0.22)],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [sxPt, syPt] of sampleRegions) {
    const pIdx = (syPt * width + sxPt) * 4;
    bgR += data[pIdx];
    bgG += data[pIdx + 1];
    bgB += data[pIdx + 2];
  }
  bgR /= sampleRegions.length;
  bgG /= sampleRegions.length;
  bgB /= sampleRegions.length;

  // Determine whether a pixel belongs to the cool/neutral studio backdrop
  const isBackdropPixel = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // Bright white chef toque / chef coat -> foreground
    if (lum > 168 && sat < 0.22) return false;
    // Warm skin tones (red noticeably higher than blue) -> foreground
    if (r - b > 14 && r > 78) return false;
    // Dark hair, beard, eyebrows, and jacket buttons -> foreground (distinct from mid-slate studio backdrop)
    if (lum < 60 && Math.hypot(r - bgR, g - bgG, b - bgB) > 38) return false;

    const distToSample = Math.hypot(r - bgR, g - bgG, b - bgB);
    // Studio slate-blue/navy gradient backdrop (cool or neutral, darker than white coat)
    const isCoolOrNeutral = b >= r - 4 && lum >= 58 && lum < 156;
    return distToSample < 56 || (isCoolOrNeutral && lum < 128 && sat < 0.36);
  };

  // Flood-fill from outer top/left/right edges so only connected background is keyed out
  const totalPx = width * height;
  const bgMask = new Uint8Array(totalPx); // 1 = background
  const queue = new Int32Array(totalPx);
  let qHead = 0;
  let qTail = 0;

  const enqueueIfBg = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const pos = y * width + x;
    if (bgMask[pos] !== 0) return;
    if (isBackdropPixel(x, y)) {
      bgMask[pos] = 1;
      queue[qTail++] = pos;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, 1);
  }
  for (let y = 0; y < Math.round(height * 0.72); y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (qHead < qTail) {
    const pos = queue[qHead++];
    const cx = pos % width;
    const cy = (pos - cx) / width;
    if (cx > 0) enqueueIfBg(cx - 1, cy);
    if (cx + 1 < width) enqueueIfBg(cx + 1, cy);
    if (cy > 0) enqueueIfBg(cx, cy - 1);
    if (cy + 1 < height) enqueueIfBg(cx, cy + 1);
  }

  // Soft 2-pass alpha feather along the foreground/background boundary for smooth studio edges
  const alphaFloat = new Float32Array(totalPx);
  for (let i = 0; i < totalPx; i++) {
    alphaFloat[i] = bgMask[i] ? 0 : 1;
  }
  const feathered = new Float32Array(totalPx);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      if (alphaFloat[pos] === 0) {
        feathered[pos] = 0;
        continue;
      }
      let sum = 0;
      let count = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const nyIdx = y + dy;
        if (nyIdx < 0 || nyIdx >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nxIdx = x + dx;
          if (nxIdx < 0 || nxIdx >= width) continue;
          sum += alphaFloat[nyIdx * width + nxIdx];
          count++;
        }
      }
      feathered[pos] = count > 0 ? sum / count : 1;
    }
  }

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    // Soft bottom fade so lower coat melts seamlessly into the stage glow
    const bottomFade = ny > 0.80 ? Math.max(0, 1 - (ny - 0.80) / 0.20) : 1;
    const topFade = ny < 0.03 ? ny / 0.03 : 1;

    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const pos = y * width + x;
      const idx = pos * 4;

      let horizFade = 1;
      if (side === 'left') {
        if (nx < 0.06) horizFade = nx / 0.06;
        else if (nx > 0.94) horizFade = Math.max(0, 1 - (nx - 0.94) / 0.06);
      } else {
        if (nx < 0.06) horizFade = nx / 0.06;
        else if (nx > 0.94) horizFade = Math.max(0, 1 - (nx - 0.94) / 0.06);
      }

      const finalAlpha = Math.max(0, Math.min(1, feathered[pos] * bottomFade * topFade * horizFade));
      data[idx + 3] = Math.round(data[idx + 3] * finalAlpha);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTurnedPole(poleHeight: number, poleColorHex: string): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(poleColorHex || '#C9A24D'),
    metalness: 0.86,
    roughness: 0.22,
  });
  const darkGripMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1E293B'),
    metalness: 0.35,
    roughness: 0.55,
  });

  // Main pole shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.048, poleHeight, 18),
    metalMat
  );
  group.add(shaft);

  // Decorative crown finial on top (LatheGeometry)
  const finialPoints = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.068, 0.02),
    new THREE.Vector2(0.048, 0.06),
    new THREE.Vector2(0.088, 0.13),
    new THREE.Vector2(0.072, 0.21),
    new THREE.Vector2(0.026, 0.27),
    new THREE.Vector2(0.001, 0.31),
  ];
  const finial = new THREE.Mesh(new THREE.LatheGeometry(finialPoints, 20), metalMat);
  finial.position.y = poleHeight / 2;
  group.add(finial);

  // Decorative upper & lower flag mounting rings
  const ringGeo = new THREE.TorusGeometry(0.064, 0.015, 10, 20);
  const topRing = new THREE.Mesh(ringGeo, metalMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = poleHeight * 0.29;
  group.add(topRing);

  const botRing = new THREE.Mesh(ringGeo, metalMat);
  botRing.rotation.x = Math.PI / 2;
  botRing.position.y = -poleHeight * 0.29;
  group.add(botRing);

  // Ergonomic grip collar where chef holds the pole
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.55, 16),
    darkGripMat
  );
  grip.position.y = -poleHeight * 0.18;
  group.add(grip);

  return group;
}

export const CinematicChefWelcomeCanvas: React.FC<CinematicChefWelcomeCanvasProps> = ({
  config,
  companyLogoUrl,
  progressRef,
  isPausedRef,
  isSpeakingRef,
  reducedMotion = false,
  onWebglUnavailable,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onWebglUnavailableRef = useRef(onWebglUnavailable);
  onWebglUnavailableRef.current = onWebglUnavailable;

  const configKey = JSON.stringify(config);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let softwareTimerId = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebglUnavailableRef.current?.();
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      onWebglUnavailableRef.current?.();
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL(gl);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('data-testid', 'chef-welcome-webgl-canvas');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Environment reflections for brass poles and satin cloth highlights
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 80);
    camera.position.set(0, 0.15, 7.6);

    // 3-Point Hospitality Stage Studio Lighting
    const masterLight = config.animation.lightingIntensity || 1.15;
    const hemiLight = new THREE.HemisphereLight('#F8FAFC', '#0F2547', 0.95 * masterLight);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF6E5', 1.65 * masterLight);
    keyLight.position.set(2.8, 5.2, 6.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#CFE8FF', 0.85 * masterLight);
    fillLight.position.set(-4.2, 2.6, 4.4);
    scene.add(fillLight);

    const emeraldRim = new THREE.PointLight('#07834B', 2.4 * masterLight, 14);
    emeraldRim.position.set(0, -1.6, 2.4);
    scene.add(emeraldRim);

    const warmTopSpot = new THREE.PointLight('#FFE2A8', 2.2 * masterLight, 16);
    warmTopSpot.position.set(0, 3.6, 3.2);
    scene.add(warmTopSpot);

    // Root stage group for responsive mobile/tablet scaling
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // --- Center Two-Pole KitchKraft Flag ---
    const flagGroup = new THREE.Group();
    flagGroup.position.set(0, 0.44, 0.24);
    stageGroup.add(flagGroup);

    const flagW = config.flag.flagWidth;
    const flagH = config.flag.flagHeight;
    const poleSpanX = Math.max(flagW / 2, config.flag.poleOffsetX);
    const poleH = Math.max(flagH + 1.15, config.flag.poleHeight);

    const leftPole = createTurnedPole(poleH, config.flag.poleColor);
    leftPole.position.set(-poleSpanX, -0.35, 0.04);
    flagGroup.add(leftPole);

    const rightPole = createTurnedPole(poleH, config.flag.poleColor);
    rightPole.position.set(poleSpanX, -0.35, 0.04);
    flagGroup.add(rightPole);

    const segX = isSoftwareGl ? 30 : 52;
    const segY = isSoftwareGl ? 16 : 26;
    const flagGeo = new THREE.PlaneGeometry(poleSpanX * 2, flagH, segX, segY);
    const basePositions = new Float32Array(flagGeo.attributes.position.array);

    const { material: flagMat, uniforms: flagUniforms } = createUpgradedFlagMaterial(config);
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0, 0.1, 0);
    flagMesh.visible = false;
    flagGroup.add(flagMesh);

    const disposables: Array<{ dispose: () => void }> = [flagGeo, flagMat, envTarget];
    const mixers: THREE.AnimationMixer[] = [];
    const gltfMorphTargets: Array<{ mesh: THREE.Mesh; index: number }> = [];

    // Load Upgraded Flag Texture Pack (Exact full-colour KitchKraft logo + 4-sided Indian Tricolour border + 3D relief + light mask)
    void buildUpgradedFlagTexturePack(config, companyLogoUrl, isSoftwareGl).then((pack) => {
      if (disposed) {
        pack.dispose();
        return;
      }
      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      pack.colorTex.anisotropy = maxAniso;
      pack.bumpTex.anisotropy = maxAniso;
      flagMat.map = pack.colorTex;
      flagMat.bumpMap = pack.bumpTex;
      flagUniforms.uZoneMask.value = pack.maskTex;
      flagUniforms.uHasZoneMask.value = 1;
      flagMat.needsUpdate = true;
      flagMesh.visible = true;
      disposables.push(pack);
    });

    // --- Left Male Chef & Right Female Chef ---
    const maleGroup = new THREE.Group();
    const femaleGroup = new THREE.Group();
    stageGroup.add(maleGroup);
    stageGroup.add(femaleGroup);

    const chefMaterials: THREE.MeshStandardMaterial[] = [];
    const mouthMeshes: Array<{ mesh: THREE.Mesh; baseScaleY: number; phaseOffset: number }> = [];

    const setupChef = (
      side: 'left' | 'right',
      chefCfg: ChefWelcomeCharacterConfig,
      targetGroup: THREE.Group
    ) => {
      if (!chefCfg.enabled) {
        targetGroup.visible = false;
        return;
      }

      const defaultX = side === 'left' ? -(poleSpanX + 0.62) : poleSpanX + 0.62;
      const finalX = Number.isFinite(chefCfg.positionX)
        ? chefCfg.positionX
        : defaultX;
      targetGroup.position.set(finalX, chefCfg.positionY, chefCfg.depthZ);
      targetGroup.scale.setScalar(chefCfg.scale);

      const attachStudioPortrait = () => {
        const planeH = 3.55;
        const planeW = planeH * (720 / 960);
        const geo = new THREE.PlaneGeometry(planeW, planeH, 1, 1);
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#FFFFFF'),
          roughness: 0.72,
          metalness: 0.03,
          transparent: true,
          opacity: 0.01,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        targetGroup.add(mesh);
        chefMaterials.push(mat);
        disposables.push(geo, mat);

        // Subtle anatomical speaking cadence highlight over the mouth region (active ONLY during voice playback)
        const mouthGeo = new THREE.CircleGeometry(0.036, 16);
        const mouthMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color('#7B3630'),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
        // Calibrated precisely to the male and female executive chef studio portraits' smile coordinates
        mouthMesh.position.set(side === 'left' ? 0.17 : -0.07, side === 'left' ? 0.58 : 0.55, 0.02);
        mouthMesh.scale.set(1.15, 0.3, 1);
        targetGroup.add(mouthMesh);
        mouthMeshes.push({
          mesh: mouthMesh,
          baseScaleY: 0.3,
          phaseOffset: side === 'left' ? 0 : 1.1,
        });
        disposables.push(mouthGeo, mouthMat);

        void loadHtmlImage(chefCfg.studioImageUrl).then((img) => {
          if (disposed || !img) return;
          const tex = buildFeatheredChefTexture(img, side, chefCfg.uniformAppearance);
          tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
          mat.map = tex;
          mat.needsUpdate = true;
          mesh.visible = true;
          disposables.push(tex);
        });
      };

      if (chefCfg.modelMode === 'glb_3d' && chefCfg.model3dUrl) {
        const loader = new GLTFLoader();
        loader.load(
          chefCfg.model3dUrl,
          (gltf) => {
            if (disposed) return;
            const root = gltf.scene;
            const box = new THREE.Box3().setFromObject(root);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const maxDim = Math.max(size.y, 0.001);
            const normScale = 3.2 / maxDim;
            root.scale.setScalar(normScale);
            root.position.set(
              -center.x * normScale,
              -box.min.y * normScale - 1.7,
              -center.z * normScale
            );
            // Face gently toward viewer & center banner
            root.rotation.y = side === 'left' ? 0.22 : -0.22;

            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                const dict = m.morphTargetDictionary;
                if (dict) {
                  const mouthKey = Object.keys(dict).find((k) =>
                    /mouthopen|jawopen|viseme_aa|open|speak/i.test(k)
                  );
                  if (mouthKey !== undefined) {
                    gltfMorphTargets.push({ mesh: m, index: dict[mouthKey] });
                  }
                }
              }
            });

            targetGroup.add(root);
            if (gltf.animations && gltf.animations.length > 0) {
              const mixer = new THREE.AnimationMixer(root);
              mixer.clipAction(gltf.animations[0]).play();
              mixers.push(mixer);
            }
          },
          undefined,
          () => {
            if (!disposed) {
              attachStudioPortrait();
            }
          }
        );
      } else {
        attachStudioPortrait();
      }
    };

    setupChef('left', config.maleChef, maleGroup);
    setupChef('right', config.femaleChef, femaleGroup);

    // Subtle soft radial stage floor glow (no hard rectangular edges)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 256;
    floorCanvas.height = 256;
    const fCtx = floorCanvas.getContext('2d');
    if (fCtx) {
      const fGrad = fCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
      fGrad.addColorStop(0, 'rgba(7, 131, 75, 0.24)');
      fGrad.addColorStop(0.55, 'rgba(7, 23, 47, 0.28)');
      fGrad.addColorStop(1, 'rgba(7, 23, 47, 0)');
      fCtx.fillStyle = fGrad;
      fCtx.fillRect(0, 0, 256, 256);
    }
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    const floorGeo = new THREE.PlaneGeometry(11.5, 4.5);
    const floorMat = new THREE.MeshBasicMaterial({
      map: floorTex,
      transparent: true,
      depthWrite: false,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -1.9, 0.1);
    stageGroup.add(floorMesh);
    disposables.push(floorTex, floorGeo, floorMat);

    // Responsive sizing & aspect-safe camera framing (Desktop, Tablet, Mobile portrait)
    let baseCameraZ = 7.6;
    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const aspect = w / h;
      camera.aspect = aspect;

      // Scene spans roughly [-4.1, +4.1] horizontally (both chefs + both poles + full flag)
      const desiredHalfWidth = 4.25;
      if (aspect < 0.78) {
        // Mobile portrait: dynamically compute distance so BOTH chefs + full center flag fit cleanly
        camera.fov = 44;
        const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const stageScale = 0.88;
        const requiredZ = (desiredHalfWidth * stageScale) / Math.max(0.25, halfFovTan * aspect);
        baseCameraZ = Math.max(12.2, Math.min(20.5, requiredZ));
        stageGroup.scale.setScalar(stageScale);
        stageGroup.position.y = 0.35;
      } else if (aspect < 1.2) {
        // Tablet
        camera.fov = 40;
        const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const stageScale = 0.94;
        const requiredZ = (desiredHalfWidth * stageScale) / Math.max(0.35, halfFovTan * aspect);
        baseCameraZ = Math.max(9.2, Math.min(13.5, requiredZ));
        stageGroup.scale.setScalar(stageScale);
        stageGroup.position.y = 0.14;
      } else {
        // Desktop widescreen
        camera.fov = 38;
        baseCameraZ = 7.5;
        stageGroup.scale.setScalar(1.0);
        stageGroup.position.y = 0.05;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // WebGL Context Loss safety
    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    // Software WebGL GPU-paced scheduling helper
    const afterDraw = (fn: () => void) => {
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(fn);
        return;
      }
      const gl2 = gl as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          if (!sync || gl2.clientWaitSync(sync, 0, 0) !== gl2.TIMEOUT_EXPIRED) {
            if (sync) gl2.deleteSync(sync);
            softwareTimerId = window.setTimeout(() => {
              if (!disposed) rafId = requestAnimationFrame(fn);
            }, 60);
          } else {
            softwareTimerId = window.setTimeout(poll, 20);
          }
        };
        poll();
      } else {
        softwareTimerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(fn);
        }, 65);
      }
    };

    let simTime = 0;
    let lastStamp = performance.now();
    const maleTargetX = config.maleChef.positionX;
    const femaleTargetX = config.femaleChef.positionX;

    const renderFrame = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastStamp) / 1000));
      lastStamp = now;

      if (!isPausedRef.current && !reducedMotion) {
        simTime += dt;
      }

      const progress = Math.max(0, Math.min(1, progressRef.current));
      const entryT = Math.min(1, progress / 0.22);
      const smoothEntry = 1 - Math.pow(1 - entryT, 3);
      const flagRevealT = Math.min(1, Math.max(0, (progress - 0.08) / 0.22));
      const smoothFlag = 1 - Math.pow(1 - flagRevealT, 3);

      // 1. Chef entrance & natural breathing animation
      const entryOffset =
        config.animation.chefEntryAnimation === 'fade_glide'
          ? (1 - smoothEntry) * 0.9
          : config.animation.chefEntryAnimation === 'curtain_reveal'
          ? (1 - smoothEntry) * 1.35
          : 0;

      const breathMale = reducedMotion ? 0 : Math.sin(simTime * 1.9) * 0.012;
      const breathFemale = reducedMotion ? 0 : Math.sin(simTime * 1.9 + 0.9) * 0.012;

      maleGroup.position.x = maleTargetX - entryOffset;
      maleGroup.position.y = config.maleChef.positionY + breathMale;
      femaleGroup.position.x = femaleTargetX + entryOffset;
      femaleGroup.position.y = config.femaleChef.positionY + breathFemale;

      const entryZoomScale =
        config.animation.chefEntryAnimation === 'cinematic_zoom'
          ? 0.86 + smoothEntry * 0.14
          : 1;
      maleGroup.scale.setScalar(config.maleChef.scale * entryZoomScale);
      femaleGroup.scale.setScalar(config.femaleChef.scale * entryZoomScale);

      for (const mat of chefMaterials) {
        mat.opacity = reducedMotion ? 1 : Math.min(1, smoothEntry * 1.08);
      }

      // 2. Flag reveal, real-time 3D fabric waving physics & GPU cinematic light-sweep clock
      flagMat.opacity = reducedMotion ? 1 : smoothFlag;
      flagGroup.position.y = 0.42 - (1 - smoothFlag) * 0.35;
      flagUniforms.uTime.value = reducedMotion ? 0 : simTime;

      const waveEnabled = config.flag.animationEnabled && !reducedMotion;
      const posAttr = flagGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const wavePhase = simTime * config.flag.waveSpeed * (config.animation.flagWaveSpeed || 1);
      const amp = waveEnabled ? config.flag.waveIntensity * 0.24 : 0;
      const totalSpan = poleSpanX * 2;

      for (let i = 0; i < posAttr.count; i++) {
        const ix = i * 3;
        const bx = basePositions[ix];
        const by = basePositions[ix + 1];
        const u = (bx + poleSpanX) / totalSpan; // 0 at left pole, 1 at right pole
        const v = (by + flagH / 2) / flagH;

        // Smooth pinning to both vertical poles at u = 0 and u = 1
        const pin = Math.sin(Math.max(0, Math.min(1, u)) * Math.PI);

        if (amp > 0.001) {
          // Gentle readability stabilization in the center logo zone dampens only high-frequency crease ripples
          const du = u - 0.5;
          const dv = v - 0.5;
          const logoZoneStability = 1 - 0.48 * Math.exp(-(du * du * 14 + dv * dv * 9));

          const primaryWave = Math.sin(u * 4.4 - wavePhase * 2.25);
          const secondaryRipple =
            Math.sin(u * 8.2 + v * 2.6 - wavePhase * 3.2) * 0.24 * logoZoneStability;
          const drapeY = -pin * 0.048 * (1 - v) - Math.abs(primaryWave) * pin * 0.016;
          arr[ix] = bx;
          arr[ix + 1] = by + drapeY;
          arr[ix + 2] = pin * amp * (primaryWave * (0.78 + 0.22 * logoZoneStability) + secondaryRipple);
        } else {
          arr[ix] = bx;
          arr[ix + 1] = by;
          arr[ix + 2] = pin * 0.04;
        }
      }
      posAttr.needsUpdate = true;
      flagGeo.computeVertexNormals();

      // 3. Synchronized mouth movement & subtle welcoming nod while speaking voice plays
      const speaking = isSpeakingRef.current && !isPausedRef.current && !reducedMotion;
      if (speaking) {
        maleGroup.rotation.z = Math.sin(simTime * 3.8) * 0.012;
        femaleGroup.rotation.z = Math.sin(simTime * 3.8 + 1.2) * 0.012;
      } else {
        maleGroup.rotation.z *= 0.9;
        femaleGroup.rotation.z *= 0.9;
      }
      for (const m of mouthMeshes) {
        const mat = m.mesh.material as THREE.MeshBasicMaterial;
        if (speaking) {
          const cadence =
            0.45 +
            0.35 * Math.sin(simTime * 14.5 + m.phaseOffset) +
            0.2 * Math.sin(simTime * 21.5 + m.phaseOffset * 1.7);
          const openness = Math.max(0.1, Math.min(1, cadence));
          m.mesh.scale.y = m.baseScaleY + openness * 0.52;
          mat.opacity = 0.16 + openness * 0.18;
        } else {
          m.mesh.scale.y = m.baseScaleY;
          mat.opacity = Math.max(0, mat.opacity - dt * 4.5);
        }
      }

      for (const target of gltfMorphTargets) {
        if (target.mesh.morphTargetInfluences) {
          const val = speaking
            ? Math.max(0, Math.min(0.85, 0.4 + 0.4 * Math.sin(simTime * 14)))
            : 0;
          target.mesh.morphTargetInfluences[target.index] = val;
        }
      }

      // 4. GLTF animation mixers
      for (const mixer of mixers) {
        if (!isPausedRef.current && !reducedMotion) {
          mixer.update(dt);
        }
      }

      // 5. Subtle cinematic camera choreography
      const depthFactor = (config.animation.depth3dIntensity || 75) / 100;
      if (!reducedMotion && config.animation.cameraMovement === 'subtle_push') {
        camera.position.z = baseCameraZ + (1 - progress) * 0.55 * depthFactor;
        camera.position.x = Math.sin(simTime * 0.35) * 0.12 * depthFactor;
        camera.position.y = 0.16 + Math.cos(simTime * 0.3) * 0.05;
      } else if (!reducedMotion && config.animation.cameraMovement === 'pan_sweep') {
        camera.position.z = baseCameraZ + 0.15;
        camera.position.x = Math.sin(progress * Math.PI - Math.PI / 2) * 0.55 * depthFactor;
        camera.position.y = 0.18;
      } else {
        camera.position.set(0, 0.16, baseCameraZ);
      }
      camera.lookAt(0, 0.12, 0);

      if (!contextLost) {
        renderer.render(scene, camera);
      }
      afterDraw(renderFrame);
    };

    renderFrame();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (softwareTimerId) clearTimeout(softwareTimerId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => mat.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      });
      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [configKey, companyLogoUrl, progressRef, isPausedRef, isSpeakingRef, reducedMotion]);

  return <div ref={containerRef} className="w-full h-full relative" />;
};
