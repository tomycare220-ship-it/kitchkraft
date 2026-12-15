import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, Check, ChevronDown, ChevronLeft, ChevronRight, Footprints, Layers, RotateCcw } from 'lucide-react';
import {
  PlacedEquipmentItem,
  PlannerCustomShape,
  PlannerFinishOption,
  PlannerLayerConfig,
  PlannerSnapSettings,
  PlannerUnit,
  PlannerUtilityRoute,
  PlannerUtilityStyleConfig,
  RoomConfig,
  WallSide,
  WallVisibilityState,
} from '../../types';
import {
  clamp,
  inferEquipmentArchetype,
  LayoutWarning,
  roundTo,
  sanitizeAssetUrl,
} from '../../utils/plannerMath';
import {
  CadEntityRef,
  CadValidationIssue,
  DEFAULT_PLANNER_LAYERS,
  DEFAULT_SNAP_SETTINGS,
  DEFAULT_UTILITY_STYLES,
  getDefaultLayerIdForRoute,
  getDefaultLayerIdForUtilityPoint,
  getLayerConfig,
  isEntityLocked,
  isEntitySelectable,
  isEntityVisible,
  snapOpeningToWall,
} from '../../utils/plannerCad';
import {
  buildCommercialEquipment3D,
  buildDimensionGuides3D,
  disposeObject3D,
  loadCachedGltfModel,
} from '../../three/equipmentLibrary3D';
import {
  createPlannerFloorMaterial,
  cycleFloorFinish,
  getFloorFinishUiMeta,
  updateFloorMeshMaterial,
} from '../../three/plannerFloorMaterials';
import {
  buildCustomShape3D,
  buildCustomWall3D,
  buildPillarOrObstruction3D,
  buildUtilityPoint3D,
  buildUtilityRoute3D,
  buildWallWithDetailedOpenings3D,
} from '../../three/plannerCad3D';

export interface Planner3DViewportHandle {
  capturePngDataUrl: () => string | null;
}

export interface MoveEntity3DPatch {
  xM?: number;
  zM?: number;
  wall?: WallSide;
  offsetM?: number;
  dxM?: number;
  dzM?: number;
}

interface Planner3DViewportProps {
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  unit: PlannerUnit;
  wallFinish: PlannerFinishOption;
  floorFinish: PlannerFinishOption;
  floorFinishes?: PlannerFinishOption[];
  onChangeFloorFinish?: (finishId: string) => void;
  wallVisibility: WallVisibilityState;
  selectedItemId: string | null;
  warnings: LayoutWarning[];
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, xM: number, zM: number) => void;
  // Extended CAD Props
  customShapes?: PlannerCustomShape[];
  utilityRoutes?: PlannerUtilityRoute[];
  layers?: PlannerLayerConfig[];
  utilityStyles?: PlannerUtilityStyleConfig[];
  snapSettings?: PlannerSnapSettings;
  selectedRefs?: CadEntityRef[];
  cadIssues?: CadValidationIssue[];
  onSelectRef?: (ref: CadEntityRef | null, additive?: boolean) => void;
  onMoveEntity3D?: (ref: CadEntityRef, patch: MoveEntity3DPatch) => void;
  onDragStart3D?: () => void;
}

type ViewPreset = 'perspective' | 'front' | 'side' | 'top' | 'walkthrough';

function createSurfaceTexture(finish: PlannerFinishOption): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = finish.colorHex || '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);

  if (finish.pattern === 'tile') {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 3;
    const step = 64;
    for (let x = 0; x <= 256; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  } else if (finish.pattern === 'steel') {
    for (let y = 0; y < 256; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.05)';
      ctx.fillRect(0, y, 256, 1);
    }
  } else if (finish.pattern === 'epoxy') {
    for (let i = 0; i < 180; i++) {
      const rx = (i * 53) % 256;
      const ry = (i * 97) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.1)';
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Planner3DViewport = forwardRef<Planner3DViewportHandle, Planner3DViewportProps>(
  (
    {
      room,
      items,
      unit,
      wallFinish,
      floorFinish,
      floorFinishes,
      onChangeFloorFinish,
      wallVisibility,
      selectedItemId,
      warnings,
      onSelectItem,
      onMoveItem,
      customShapes = [],
      utilityRoutes = [],
      layers = DEFAULT_PLANNER_LAYERS,
      utilityStyles = DEFAULT_UTILITY_STYLES,
      snapSettings = DEFAULT_SNAP_SETTINGS,
      selectedRefs,
      cadIssues = [],
      onSelectRef,
      onMoveEntity3D,
      onDragStart3D,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const roomGroupRef = useRef<THREE.Group | null>(null);
    const floorMeshRef = useRef<THREE.Mesh | null>(null);
    const equipmentGroupRef = useRef<THREE.Group | null>(null);
    const cadOverlayGroupRef = useRef<THREE.Group | null>(null);
    const wallsMapRef = useRef<Partial<Record<WallSide, THREE.Group>>>({});
    const requestRenderRef = useRef<() => void>(() => {});
    const isSoftwareGlRef = useRef<boolean>(false);
    const maxAnisotropyRef = useRef<number>(4);
    const floorMenuRef = useRef<HTMLDivElement | null>(null);

    const [viewPreset, setViewPreset] = useState<ViewPreset>('perspective');
    const [floorMenuOpen, setFloorMenuOpen] = useState<boolean>(false);
    const [webglError, setWebglError] = useState<string | null>(null);

    const effectiveSelectedRefs = useMemo<CadEntityRef[]>(() => {
      if (selectedRefs && selectedRefs.length > 0) return selectedRefs;
      if (selectedItemId) return [{ kind: 'equipment', id: selectedItemId }];
      return [];
    }, [selectedRefs, selectedItemId]);

    const selectedKeys = useMemo(
      () => new Set(effectiveSelectedRefs.map((r) => `${r.kind}:${r.id}`)),
      [effectiveSelectedRefs]
    );

    const issueEntityKeys = useMemo(() => {
      const set = new Set<string>();
      warnings.forEach((w) => w.itemIds.forEach((id) => set.add(`equipment:${id}`)));
      cadIssues.forEach((iss) =>
        iss.entityRefs.forEach((r) => set.add(`${r.kind}:${r.id}`))
      );
      return set;
    }, [warnings, cadIssues]);

    const floorFinishRef = useRef<PlannerFinishOption>(floorFinish);
    floorFinishRef.current = floorFinish;

    const stateRef = useRef({
      room,
      items,
      customShapes,
      utilityRoutes,
      layers,
      snapSettings,
      wallVisibility,
      viewPreset,
      onSelectItem,
      onMoveItem,
      onSelectRef,
      onMoveEntity3D,
      onDragStart3D,
    });
    stateRef.current = {
      room,
      items,
      customShapes,
      utilityRoutes,
      layers,
      snapSettings,
      wallVisibility,
      viewPreset,
      onSelectItem,
      onMoveItem,
      onSelectRef,
      onMoveEntity3D,
      onDragStart3D,
    };

    useEffect(() => {
      if (!floorMenuOpen) return;
      const handleOutsideClick = (ev: MouseEvent) => {
        if (floorMenuRef.current && !floorMenuRef.current.contains(ev.target as Node)) {
          setFloorMenuOpen(false);
        }
      };
      const handleEscape = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') setFloorMenuOpen(false);
      };
      document.addEventListener('mousedown', handleOutsideClick);
      window.addEventListener('keydown', handleEscape);
      return () => {
        document.removeEventListener('mousedown', handleOutsideClick);
        window.removeEventListener('keydown', handleEscape);
      };
    }, [floorMenuOpen]);

    useImperativeHandle(ref, () => ({
      capturePngDataUrl: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        try {
          return renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }));

    const applyCameraPreset = (preset: ViewPreset, r = stateRef.current.room) => {
      setViewPreset(preset);
      const cam = cameraRef.current;
      const ctrls = controlsRef.current;
      if (!cam || !ctrls) return;
      const cx = r.lengthM / 2;
      const cz = r.widthM / 2;
      const span = Math.max(r.lengthM, r.widthM, 4);

      if (preset === 'perspective') {
        ctrls.minDistance = 1.2;
        ctrls.maxPolarAngle = Math.PI / 2 - 0.03;
        cam.position.set(cx + span * 0.85, Math.max(3.8, span * 0.72), cz + span * 0.95);
        ctrls.target.set(cx, 0.75, cz);
      } else if (preset === 'front') {
        ctrls.minDistance = 1.2;
        ctrls.maxPolarAngle = Math.PI / 2 - 0.03;
        cam.position.set(cx, Math.max(1.8, r.heightM * 0.65), r.widthM + span * 0.95);
        ctrls.target.set(cx, 0.9, cz);
      } else if (preset === 'side') {
        ctrls.minDistance = 1.2;
        ctrls.maxPolarAngle = Math.PI / 2 - 0.03;
        cam.position.set(r.lengthM + span * 0.95, Math.max(1.8, r.heightM * 0.65), cz);
        ctrls.target.set(cx, 0.9, cz);
      } else if (preset === 'top') {
        ctrls.minDistance = 1.2;
        ctrls.maxPolarAngle = Math.PI / 2 - 0.03;
        cam.position.set(cx, span * 1.45, cz + 0.01);
        ctrls.target.set(cx, 0, cz);
      } else if (preset === 'walkthrough') {
        ctrls.minDistance = 0.25;
        ctrls.maxPolarAngle = Math.PI * 0.68;
        cam.position.set(
          clamp(r.lengthM * 0.18, 0.55, Math.max(0.55, r.lengthM - 0.55)),
          1.72,
          Math.max(0.7, r.widthM - 0.45)
        );
        ctrls.target.set(r.lengthM * 0.55, 1.05, r.widthM * 0.34);
      }
      ctrls.update();
      requestRenderRef.current();
    };

    const stepWalkthrough = (forwardM: number, strafeM: number) => {
      const cam = cameraRef.current;
      const ctrls = controlsRef.current;
      if (!cam || !ctrls) return;
      const forward = new THREE.Vector3();
      cam.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const delta = forward.multiplyScalar(forwardM).add(right.multiplyScalar(strafeM));
      const r = stateRef.current.room;
      cam.position.x = clamp(cam.position.x + delta.x, 0.25, Math.max(0.5, r.lengthM - 0.25));
      cam.position.z = clamp(cam.position.z + delta.z, 0.25, Math.max(0.5, r.widthM - 0.25));
      ctrls.target.x += delta.x;
      ctrls.target.z += delta.z;
      ctrls.update();
      requestRenderRef.current();
    };

    // Initialize WebGL Scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
      } catch {
        setWebglError('WebGL is unavailable in this browser. Continue designing in the 2D Layout view.');
        return;
      }

      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = String(
        (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''
      );
      const isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(rendererStr);
      isSoftwareGlRef.current = isSoftwareGl;
      maxAnisotropyRef.current = isSoftwareGl ? 1 : Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xe2e8f0);
      sceneRef.current = scene;

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(
        45,
        (container.clientWidth || 640) / Math.max(1, container.clientHeight || 480),
        0.1,
        120
      );
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = true;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
      controls.minDistance = 1.2;
      controls.maxDistance = 42;
      controlsRef.current = controls;

      scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.95));
      const key = new THREE.DirectionalLight(0xfffbeb, 1.85);
      key.position.set(8, 12, 10);
      key.castShadow = !isSoftwareGl;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);

      const fill = new THREE.DirectionalLight(0xdbeafe, 0.72);
      fill.position.set(-7, 6, -6);
      scene.add(fill);

      const roomGroup = new THREE.Group();
      scene.add(roomGroup);
      roomGroupRef.current = roomGroup;

      const equipmentGroup = new THREE.Group();
      scene.add(equipmentGroup);
      equipmentGroupRef.current = equipmentGroup;

      const cadOverlayGroup = new THREE.Group();
      scene.add(cadOverlayGroup);
      cadOverlayGroupRef.current = cadOverlayGroup;

      const updateWallVisibilityFromCamera = () => {
        const wVis = stateRef.current.wallVisibility;
        const wallsLayer = getLayerConfig(stateRef.current.layers, 'walls_structure');
        const r = stateRef.current.room;
        const cx = r.lengthM / 2;
        const cz = r.widthM / 2;
        const dx = camera.position.x - cx;
        const dz = camera.position.z - cz;
        const walls = wallsMapRef.current;
        const isWalk = stateRef.current.viewPreset === 'walkthrough';

        if (walls.north)
          walls.north.visible = wallsLayer.visible && wVis.north && (isWalk || !(wVis.autoCutaway && dz < -r.widthM * 0.35));
        if (walls.south)
          walls.south.visible = wallsLayer.visible && wVis.south && (isWalk || !(wVis.autoCutaway && dz > r.widthM * 0.35));
        if (walls.west)
          walls.west.visible = wallsLayer.visible && wVis.west && (isWalk || !(wVis.autoCutaway && dx < -r.lengthM * 0.35));
        if (walls.east)
          walls.east.visible = wallsLayer.visible && wVis.east && (isWalk || !(wVis.autoCutaway && dx > r.lengthM * 0.35));
      };

      let scheduled = false;
      let disposed = false;
      const renderNow = () => {
        if (disposed) return;
        if (controls.enableDamping) controls.update();
        updateWallVisibilityFromCamera();
        renderer.render(scene, camera);
        if (isSoftwareGl) {
          const gl2 = renderer.getContext() as WebGL2RenderingContext;
          if (typeof gl2.fenceSync === 'function') {
            const fence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (fence) {
              gl2.flush();
              gl2.clientWaitSync(fence, 0, 0);
              gl2.deleteSync(fence);
            }
          }
        }
      };

      const requestRender = () => {
        if (scheduled || disposed) return;
        scheduled = true;
        requestAnimationFrame(() => {
          scheduled = false;
          renderNow();
        });
      };
      requestRenderRef.current = requestRender;

      controls.addEventListener('change', requestRender);

      // Direct 3D Selection & Live Drag Manipulation for ALL CAD Entities
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPoint = new THREE.Vector3();

      let dragContext: {
        ref: CadEntityRef;
        offsetX: number;
        offsetZ: number;
        lastX: number;
        lastZ: number;
      } | null = null;

      const setNdc = (ev: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        pointerNdc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      };

      const isRefDraggable = (refObj: CadEntityRef): boolean => {
        const s = stateRef.current;
        if (refObj.kind === 'equipment') {
          const it = s.items.find((x) => x.id === refObj.id);
          return Boolean(it && !isEntityLocked(it, 'kitchen_equipment', s.layers));
        }
        if (refObj.kind === 'pillar') {
          const p = (s.room.pillars || []).find((x) => x.id === refObj.id);
          return Boolean(p && !isEntityLocked(p, 'pillars_beams', s.layers));
        }
        if (refObj.kind === 'opening') {
          const op = (s.room.openings || []).find((x) => x.id === refObj.id);
          return Boolean(op && !isEntityLocked(op, 'doors_windows', s.layers));
        }
        if (refObj.kind === 'utilityPoint') {
          const u = (s.room.utilities || []).find((x) => x.id === refObj.id);
          return Boolean(u && !isEntityLocked(u, getDefaultLayerIdForUtilityPoint(u.type), s.layers));
        }
        if (refObj.kind === 'customShape') {
          const sh = s.customShapes.find((x) => x.id === refObj.id);
          return Boolean(sh && !isEntityLocked(sh, 'custom_shapes', s.layers));
        }
        if (refObj.kind === 'customWall') {
          const cw = (s.room.customWalls || []).find((x) => x.id === refObj.id);
          return Boolean(cw && !isEntityLocked(cw, 'walls_structure', s.layers));
        }
        return false;
      };

      const onPointerDown = (ev: PointerEvent) => {
        if (ev.button !== 0) return;
        setNdc(ev);
        raycaster.setFromCamera(pointerNdc, camera);
        const targets: THREE.Object3D[] = [];
        if (equipmentGroupRef.current) targets.push(...equipmentGroupRef.current.children);
        if (cadOverlayGroupRef.current) targets.push(...cadOverlayGroupRef.current.children);
        if (roomGroupRef.current) targets.push(...roomGroupRef.current.children);

        const hits = raycaster.intersectObjects(targets, true);
        let foundRef: CadEntityRef | null = null;
        for (const h of hits) {
          let obj: THREE.Object3D | null = h.object;
          while (obj && !obj.userData?.cadRef && !obj.userData?.plannerItemId) {
            obj = obj.parent;
          }
          if (obj?.userData?.cadRef) {
            foundRef = obj.userData.cadRef as CadEntityRef;
            break;
          }
          if (obj?.userData?.plannerItemId) {
            foundRef = { kind: 'equipment', id: obj.userData.plannerItemId as string };
            break;
          }
        }

        if (!foundRef) return;

        const additive = ev.ctrlKey || ev.metaKey || ev.shiftKey;
        if (stateRef.current.onSelectRef) {
          stateRef.current.onSelectRef(foundRef, additive);
        } else if (foundRef.kind === 'equipment') {
          stateRef.current.onSelectItem(foundRef.id);
        }

        if (!isRefDraggable(foundRef)) return;
        if (!raycaster.ray.intersectPlane(floorPlane, hitPoint)) return;

        const s = stateRef.current;
        let baseX = hitPoint.x;
        let baseZ = hitPoint.z;
        if (foundRef.kind === 'equipment') {
          const it = s.items.find((x) => x.id === foundRef!.id);
          if (it) {
            baseX = it.xM;
            baseZ = it.zM;
          }
        } else if (foundRef.kind === 'pillar') {
          const p = (s.room.pillars || []).find((x) => x.id === foundRef!.id);
          if (p) {
            baseX = p.xM;
            baseZ = p.zM;
          }
        } else if (foundRef.kind === 'utilityPoint') {
          const u = (s.room.utilities || []).find((x) => x.id === foundRef!.id);
          if (u) {
            baseX = u.xM;
            baseZ = u.zM;
          }
        } else if (foundRef.kind === 'customShape') {
          const sh = s.customShapes.find((x) => x.id === foundRef!.id);
          if (sh) {
            baseX = sh.xM;
            baseZ = sh.zM;
          }
        }

        s.onDragStart3D?.();
        dragContext = {
          ref: foundRef,
          offsetX: hitPoint.x - baseX,
          offsetZ: hitPoint.z - baseZ,
          lastX: hitPoint.x,
          lastZ: hitPoint.z,
        };
        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (!dragContext) return;
        setNdc(ev);
        raycaster.setFromCamera(pointerNdc, camera);
        if (!raycaster.ray.intersectPlane(floorPlane, hitPoint)) return;

        const s = stateRef.current;
        const r = s.room;
        const snapStep = s.snapSettings.enabled && s.snapSettings.snapToGrid ? Math.min(s.snapSettings.gridSizeM || 0.05, 0.25) : 0.05;
        const snappedX = roundTo(Math.round((hitPoint.x - dragContext.offsetX) / snapStep) * snapStep, 3);
        const snappedZ = roundTo(Math.round((hitPoint.z - dragContext.offsetZ) / snapStep) * snapStep, 3);

        if (dragContext.ref.kind === 'opening') {
          const op = (r.openings || []).find((o) => o.id === dragContext!.ref.id);
          if (op && s.onMoveEntity3D) {
            const snapped = snapOpeningToWall(r, hitPoint.x, hitPoint.z, op, s.snapSettings, false);
            s.onMoveEntity3D(dragContext.ref, { wall: snapped.wall, offsetM: snapped.offsetM });
          }
          return;
        }

        if (dragContext.ref.kind === 'customWall') {
          const dxM = roundTo(hitPoint.x - dragContext.lastX, 3);
          const dzM = roundTo(hitPoint.z - dragContext.lastZ, 3);
          if (Math.abs(dxM) >= 0.02 || Math.abs(dzM) >= 0.02) {
            dragContext.lastX = hitPoint.x;
            dragContext.lastZ = hitPoint.z;
            s.onMoveEntity3D?.(dragContext.ref, { dxM, dzM });
          }
          return;
        }

        const clampedX = clamp(snappedX, -0.5, r.lengthM + 0.5);
        const clampedZ = clamp(snappedZ, -0.5, r.widthM + 0.5);

        if (s.onMoveEntity3D) {
          s.onMoveEntity3D(dragContext.ref, { xM: clampedX, zM: clampedZ });
        } else if (dragContext.ref.kind === 'equipment') {
          s.onMoveItem(dragContext.ref.id, clampedX, clampedZ);
        }
      };

      const onPointerUp = () => {
        if (dragContext) {
          dragContext = null;
          controls.enabled = true;
          renderer.domElement.style.cursor = 'auto';
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setWebglError('3D WebGL context interrupted. Use 2D Layout view or reload.');
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      const ro = new ResizeObserver(() => {
        if (disposed || !container) return;
        const w = container.clientWidth || 640;
        const h = container.clientHeight || 480;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      ro.observe(container);

      applyCameraPreset('perspective', stateRef.current.room);

      return () => {
        disposed = true;
        ro.disconnect();
        controls.removeEventListener('change', requestRender);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        controls.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
    }, []);

    // Rebuild Room Structure, Exterior Walls, Detailed Openings, Custom Walls, Pillars/Beams/Staircases, & Utility Points
    useEffect(() => {
      const roomGroup = roomGroupRef.current;
      if (!roomGroup || webglError) return;

      floorMeshRef.current = null;
      while (roomGroup.children.length > 0) {
        const c = roomGroup.children[0];
        roomGroup.remove(c);
        disposeObject3D(c);
      }

      const floorMat = createPlannerFloorMaterial(
        floorFinishRef.current,
        room.lengthM,
        room.widthM,
        {
          isSoftwareGl: isSoftwareGlRef.current,
          maxAnisotropy: maxAnisotropyRef.current,
        }
      );

      const floorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(room.lengthM + 0.24, 0.08, room.widthM + 0.24),
        floorMat
      );
      floorMesh.name = 'planner-kitchen-floor';
      floorMesh.position.set(room.lengthM / 2, -0.04, room.widthM / 2);
      floorMesh.receiveShadow = true;
      roomGroup.add(floorMesh);
      floorMeshRef.current = floorMesh;

      const wallsLayer = getLayerConfig(layers, 'walls_structure');
      const wallTex = createSurfaceTexture(wallFinish);
      wallTex.anisotropy = maxAnisotropyRef.current;
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: wallFinish.roughness ?? 0.5,
        metalness: wallFinish.metalness ?? 0.05,
        transparent: wallsLayer.opacity < 0.99,
        opacity: wallsLayer.opacity,
      });

      const selectedOpeningIds = new Set(
        effectiveSelectedRefs.filter((r) => r.kind === 'opening').map((r) => r.id)
      );

      const walls: Partial<Record<WallSide, THREE.Group>> = {};
      (['north', 'south', 'east', 'west'] as WallSide[]).forEach((side) => {
        const wg = buildWallWithDetailedOpenings3D({
          side,
          room,
          wallMat,
          isSoftwareGl: isSoftwareGlRef.current,
          layers,
          selectedOpeningIds,
        });
        walls[side] = wg;
        roomGroup.add(wg);
      });
      wallsMapRef.current = walls;

      // Interior custom walls & partitions
      if (wallsLayer.visible) {
        (room.customWalls || []).forEach((cw) => {
          if (!isEntityVisible(cw, 'walls_structure', layers)) return;
          const cwObj = buildCustomWall3D({
            wall: cw,
            roomHeightM: room.heightM,
            wallMat,
            isSelected: selectedKeys.has(`customWall:${cw.id}`),
            layerOpacity: wallsLayer.opacity,
            isSoftwareGl: isSoftwareGlRef.current,
          });
          roomGroup.add(cwObj);
        });
      }

      // Structural pillars, round columns, ceiling beams, staircases & site obstructions
      const pillarLayer = getLayerConfig(layers, 'pillars_beams');
      (room.pillars || []).forEach((p) => {
        if (!isEntityVisible(p, 'pillars_beams', layers)) return;
        const pObj = buildPillarOrObstruction3D({
          pillar: p,
          roomHeightM: room.heightM,
          isSelected: selectedKeys.has(`pillar:${p.id}`),
          hasWarning: issueEntityKeys.has(`pillar:${p.id}`),
          layerOpacity: pillarLayer.opacity,
          isSoftwareGl: isSoftwareGlRef.current,
        });
        roomGroup.add(pObj);
      });

      // MEP Utility Points (15 commercial utility types)
      (room.utilities || []).forEach((u) => {
        const defaultLayer = getDefaultLayerIdForUtilityPoint(u.type);
        if (!isEntityVisible(u, defaultLayer, layers)) return;
        const uLayer = getLayerConfig(layers, u.layerId || defaultLayer);
        const uObj = buildUtilityPoint3D({
          point: u,
          roomHeightM: room.heightM,
          isSelected: selectedKeys.has(`utilityPoint:${u.id}`),
          layerOpacity: uLayer.opacity,
        });
        roomGroup.add(uObj);
      });

      requestRenderRef.current();
    }, [room, wallFinish, layers, selectedKeys, issueEntityKeys, effectiveSelectedRefs, webglError]);

    // Rebuild 3D Custom Shapes & Utility Routes (Live Sync with 2D!)
    useEffect(() => {
      const cadGroup = cadOverlayGroupRef.current;
      if (!cadGroup || webglError) return;

      while (cadGroup.children.length > 0) {
        const c = cadGroup.children[0];
        cadGroup.remove(c);
        disposeObject3D(c);
      }

      // Custom Shapes
      const shapeLayer = getLayerConfig(layers, 'custom_shapes');
      customShapes.forEach((shape) => {
        if (!isEntityVisible(shape, 'custom_shapes', layers)) return;
        const layerCfg = getLayerConfig(layers, shape.layerId || 'custom_shapes');
        const mesh = buildCustomShape3D({
          shape,
          isSelected: selectedKeys.has(`customShape:${shape.id}`),
          hasWarning: issueEntityKeys.has(`customShape:${shape.id}`),
          layerOpacity: layerCfg.opacity ?? shapeLayer.opacity,
          isSoftwareGl: isSoftwareGlRef.current,
        });
        cadGroup.add(mesh);
      });

      // Utility Pipelines & Rectangular Exhaust/Fresh Air Ducts
      utilityRoutes.forEach((route) => {
        const defaultLayer = getDefaultLayerIdForRoute(route.routeType);
        if (!isEntityVisible(route, defaultLayer, layers)) return;
        const layerCfg = getLayerConfig(layers, route.layerId || defaultLayer);
        const routeMesh = buildUtilityRoute3D({
          route,
          styles: utilityStyles,
          isSelected: selectedKeys.has(`utilityRoute:${route.id}`),
          hasWarning: issueEntityKeys.has(`utilityRoute:${route.id}`),
          layerOpacity: layerCfg.opacity,
        });
        cadGroup.add(routeMesh);
      });

      requestRenderRef.current();
    }, [customShapes, utilityRoutes, layers, utilityStyles, selectedKeys, issueEntityKeys, webglError]);

    // Instant in-place floor material update
    useEffect(() => {
      const floorMesh = floorMeshRef.current;
      if (!floorMesh || webglError) return;
      updateFloorMeshMaterial(floorMesh, floorFinish, room.lengthM, room.widthM, {
        isSoftwareGl: isSoftwareGlRef.current,
        maxAnisotropy: maxAnisotropyRef.current,
      });
      requestRenderRef.current();
    }, [floorFinish, room.lengthM, room.widthM, webglError]);

    useEffect(() => {
      requestRenderRef.current();
    }, [wallVisibility, viewPreset]);

    // Sync Placed KitchKraft Equipment Items into 3D Scene
    useEffect(() => {
      const equipGroup = equipmentGroupRef.current;
      if (!equipGroup || webglError) return;

      let cancelled = false;
      const equipLayer = getLayerConfig(layers, 'kitchen_equipment');
      const dimsLayer = getLayerConfig(layers, 'dimensions_annotations');

      while (equipGroup.children.length > 0) {
        const c = equipGroup.children[0];
        equipGroup.remove(c);
        disposeObject3D(c);
      }

      items.forEach((item) => {
        if (!isEntityVisible(item, 'kitchen_equipment', layers)) return;
        const wrapper = new THREE.Group();
        wrapper.userData.plannerItemId = item.id;
        wrapper.userData.cadRef = { kind: 'equipment', id: item.id } as CadEntityRef;
        wrapper.position.set(item.xM, item.elevationM || 0, item.zM);
        wrapper.rotation.y = -(item.rotationDeg * Math.PI) / 180;

        const isSelected = selectedKeys.has(`equipment:${item.id}`) || selectedItemId === item.id;
        const hasWarning = issueEntityKeys.has(`equipment:${item.id}`);
        const archetype =
          item.model3dArchetype ||
          inferEquipmentArchetype({
            name: item.productName,
            categoryId: item.categoryId,
            categoryName: item.categoryName,
          });

        const procMesh = buildCommercialEquipment3D({
          archetype,
          lengthM: item.lengthM,
          widthM: item.widthM,
          heightM: item.heightM,
          productName: item.productName,
          isSelected,
          hasWarning,
          isSoftwareGl: isSoftwareGlRef.current,
          studioGrounded: false,
        });
        if (equipLayer.opacity < 0.99) {
          procMesh.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mat = (child as THREE.Mesh).material;
              if (mat && !Array.isArray(mat)) {
                mat.transparent = true;
                mat.opacity = Math.min(mat.opacity ?? 1, equipLayer.opacity);
              }
            }
          });
        }
        wrapper.add(procMesh);

        if (isSelected && dimsLayer.visible) {
          const yBase = archetype === 'exhaust_hood' ? 1.95 : archetype === 'wall_shelf' ? 1.45 : 0;
          const dimGuides = buildDimensionGuides3D(item.lengthM, item.widthM, item.heightM, unit, yBase);
          wrapper.add(dimGuides);
        }

        equipGroup.add(wrapper);

        const safeGlb = sanitizeAssetUrl(item.model3dUrl);
        if (safeGlb) {
          loadCachedGltfModel(
            safeGlb,
            { lengthM: item.lengthM, widthM: item.widthM, heightM: item.heightM },
            isSoftwareGlRef.current
          ).then((gltfObj) => {
            if (cancelled || !gltfObj) return;
            wrapper.remove(procMesh);
            disposeObject3D(procMesh);
            wrapper.add(gltfObj);
            requestRenderRef.current();
          });
        }
      });

      requestRenderRef.current();
      return () => {
        cancelled = true;
      };
    }, [items, selectedItemId, selectedKeys, issueEntityKeys, layers, unit, webglError]);

    const availableFloorFinishes = floorFinishes && floorFinishes.length > 0 ? floorFinishes : [floorFinish];
    const activeFloorMeta = getFloorFinishUiMeta(floorFinish);
    const activeFloorIndex = Math.max(
      0,
      availableFloorFinishes.findIndex((f) => f.id === floorFinish.id)
    );

    const handleCycleFloor = (direction: 1 | -1) => {
      if (!onChangeFloorFinish || availableFloorFinishes.length <= 1) return;
      const next = cycleFloorFinish(availableFloorFinishes, floorFinish.id, direction);
      onChangeFloorFinish(next.id);
    };

    return (
      <div className="w-full h-full relative bg-slate-200 min-h-[420px] flex flex-col">
        {/* Top Overlay Row: Floor Texture Menu & Camera Presets (solid surfaces, zero backdrop-blur) */}
        <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
          {onChangeFloorFinish && availableFloorFinishes.length > 0 && (
            <div ref={floorMenuRef} className="relative pointer-events-auto">
              <div className="flex items-center gap-0.5 bg-slate-900 text-white border border-slate-700 p-1 rounded-lg shadow-sm">
                <button
                  type="button"
                  data-testid="floor-texture-cycle-prev"
                  aria-label="Previous floor texture"
                  title="Previous Floor Texture"
                  onClick={() => handleCycleFloor(-1)}
                  className="p-1 rounded text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="floor-texture-menu-trigger"
                  aria-haspopup="menu"
                  aria-expanded={floorMenuOpen}
                  onClick={() => setFloorMenuOpen((v) => !v)}
                  className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-800 text-left cursor-pointer max-w-[195px]"
                  title="Select or cycle 3D kitchen floor texture"
                >
                  <span
                    className="w-4 h-4 rounded-xs border border-slate-400 shrink-0"
                    style={activeFloorMeta.swatchStyle}
                  />
                  <span className="text-[11px] font-bold text-white truncate">
                    {floorFinish.name}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {activeFloorIndex + 1}/{availableFloorFinishes.length}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                      floorMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  data-testid="floor-texture-cycle-next"
                  aria-label="Next floor texture"
                  title="Next Floor Texture"
                  onClick={() => handleCycleFloor(1)}
                  className="p-1 rounded text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {floorMenuOpen && (
                <div
                  role="menu"
                  data-testid="floor-texture-menu-list"
                  className="mt-1.5 w-64 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden text-white"
                >
                  <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Layers className="w-3 h-3 text-emerald-400" />
                      Floor Texture
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCycleFloor(1)}
                      className="text-[10px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      Cycle Next →
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
                    {availableFloorFinishes.map((option) => {
                      const meta = getFloorFinishUiMeta(option);
                      const isActive = option.id === floorFinish.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isActive}
                          data-testid={`floor-option-${option.id}`}
                          onClick={() => {
                            onChangeFloorFinish(option.id);
                            setFloorMenuOpen(false);
                          }}
                          className={`w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-emerald-600/25 border border-emerald-500 text-white'
                              : 'border border-transparent text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className="w-7 h-7 rounded-md border border-slate-500 shrink-0"
                            style={meta.swatchStyle}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-bold truncate">{option.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{meta.specTag}</div>
                          </div>
                          {isActive && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Top-Right Camera Presets incl. Walkthrough */}
          <div className="pointer-events-auto flex items-center gap-0.5 bg-slate-900 text-white border border-slate-700 p-1 rounded-lg shadow-sm ml-auto">
            {(['perspective', 'front', 'side', 'top', 'walkthrough'] as ViewPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                data-testid={`camera-preset-${preset}`}
                onClick={() => applyCameraPreset(preset)}
                className={`px-2 py-1 rounded text-[10px] font-bold capitalize cursor-pointer flex items-center gap-1 ${
                  viewPreset === preset
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {preset === 'walkthrough' && <Footprints className="w-3 h-3" />}
                {preset === 'walkthrough' ? 'Walk' : preset}
              </button>
            ))}
            <button
              type="button"
              onClick={() => applyCameraPreset('perspective')}
              title="Reset 3D Camera"
              className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Walkthrough Stepper Controls when in Walkthrough Mode */}
        {viewPreset === 'walkthrough' && (
          <div className="absolute bottom-10 right-2.5 z-20 flex items-center gap-1 bg-slate-900 text-white border border-slate-700 p-1 rounded-lg shadow-sm">
            <button type="button" onClick={() => stepWalkthrough(0, -0.6)} className="px-2 py-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded cursor-pointer">
              ← Left
            </button>
            <button type="button" onClick={() => stepWalkthrough(0.7, 0)} className="px-2 py-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 rounded cursor-pointer">
              ↑ Forward
            </button>
            <button type="button" onClick={() => stepWalkthrough(-0.7, 0)} className="px-2 py-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded cursor-pointer">
              ↓ Back
            </button>
            <button type="button" onClick={() => stepWalkthrough(0, 0.6)} className="px-2 py-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded cursor-pointer">
              Right →
            </button>
          </div>
        )}

        {/* WebGL Canvas OR Clean Fallback */}
        {webglError ? (
          <div className="flex-1 flex items-center justify-center p-6 text-center bg-slate-900 text-slate-200">
            <div className="max-w-sm space-y-2">
              <p className="text-sm font-bold text-amber-300">3D WebGL Preview Unavailable</p>
              <p className="text-xs text-slate-400">{webglError}</p>
            </div>
          </div>
        ) : (
          <div ref={mountRef} className="flex-1 w-full h-full min-h-[420px]" />
        )}

        {/* Bottom 3D Interaction Hint */}
        <div className="absolute bottom-2 left-2 bg-slate-900 text-slate-200 border border-slate-700 rounded-lg px-2.5 py-1 text-[10px] font-semibold flex items-center gap-2">
          <Camera className="w-3 h-3 text-emerald-400" />
          <span>Click &amp; drag equipment, pillars, shapes, or doors in 3D · Drag empty space to orbit</span>
        </div>
      </div>
    );
  }
);
