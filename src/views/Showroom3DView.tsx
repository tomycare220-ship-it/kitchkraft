import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CinematicHeading, CinematicSubtitle } from '../components/common/CinematicPageHeader';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  ArrowLeft,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  GitCompare,
  Heart,
  Layers,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  Ruler,
  Search,
  Send,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import {
  Category,
  KitchenPlannerDesign,
  PlannerUnit,
  Product,
  UserSession,
  WebsitePageContent,
  WebsiteSettings,
} from '../types';
import {
  applyEquipmentExplodeFactor,
  buildCommercialEquipment3D,
  buildDimensionGuides3D,
  disposeObject3D,
} from '../three/equipmentLibrary3D';
import {
  computeCameraFollowLightPosition,
  createShowroomLightingRig,
  SHOWROOM_LIGHTING_PRESETS,
  ShowroomLightingPreset,
  ShowroomLightingRig,
} from '../three/showroomLighting';
import {
  applyShowroomPbrMaterials,
  enforceImportedStainlessSteelPbr,
  StainlessSteelFinish,
} from '../three/showroomPbrMaterials';
import {
  buildSampleEquipmentGlbBuffer,
  loadEquipmentGlbFromUrl,
  parseEquipmentGlbBuffer,
  prepareLoadedGltfEquipment,
  validateGlbModelUrl,
  validateLocalGlbFile,
} from '../three/showroomGltfPipeline';
import {
  computeShowroomCameraPose,
  SHOWROOM_CAMERA_PRESETS,
  ShowroomCameraPresetId,
  ShowroomCameraTransition,
} from '../three/showroomCameraPresets';
import {
  ARCHETYPE_LABELS,
  EQUIPMENT_LIBRARY_GROUPS,
  formatArea,
  formatLength,
  getProduct3DIntegrityStatus,
  getUnitStep,
  inferEquipmentArchetype,
  inferPlannerCategory,
  metresToUnit,
  resolveEquipmentDimensionsM,
  sanitizeAssetUrl,
  unitToMetres,
  validateEquipmentDimensionM,
} from '../utils/plannerMath';
import { api } from '../utils/api';
import { Logo } from '../components/brand/Logo';
import { SetupPlannerView } from './SetupPlannerView';
import { CinematicHeroVideoLayer } from '../components/common/CinematicHeroVideoLayer';
import { HeaderUserControls } from '../components/profile/HeaderUserControls';

interface Showroom3DViewProps {
  products: Product[];
  categories: Category[];
  settings: WebsiteSettings;
  pageContent?: WebsitePageContent | null;
  currentUser: UserSession | null;
  wishlistIds: string[];
  compareIds: string[];
  initialTab?: 'explore' | 'planner';
  initialDesign?: KitchenPlannerDesign | null;
  initialProductToAdd?: Product | null;
  onAddToCart: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  onToggleCompare: (product: Product) => void;
  onRequireLogin: () => void;
  onOpenCustomerDesigns?: () => void;
  onOpenInPlanner?: (product: Product) => void;
  onExit: () => void;
  onNotify?: (message: string, type?: 'success' | 'info' | 'error') => void;
  onLogout?: () => void;
  onOpenProfile?: () => void;
}

type ShowroomSection = 'explore' | 'planner';

const PLANNER_UNITS: PlannerUnit[] = ['mm', 'cm', 'ft', 'in', 'm'];

export const Showroom3DView: React.FC<Showroom3DViewProps> = ({
  products,
  categories,
  settings,
  pageContent,
  currentUser,
  wishlistIds,
  compareIds,
  initialTab = 'explore',
  initialDesign = null,
  initialProductToAdd = null,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onRequireLogin,
  onOpenCustomerDesigns,
  onExit,
  onNotify,
  onLogout,
  onOpenProfile,
}) => {
  const [activeSection, setActiveSection] = useState<ShowroomSection>(initialTab);
  const [plannerPendingProduct, setPlannerPendingProduct] = useState<Product | null>(initialProductToAdd);
  const [plannerPendingDimsM, setPlannerPendingDimsM] = useState<{
    lengthM: number;
    widthM: number;
    heightM: number;
  } | null>(null);

  useEffect(() => {
    setActiveSection(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialProductToAdd) {
      setPlannerPendingProduct(initialProductToAdd);
    }
  }, [initialProductToAdd]);

  const showroomProducts = useMemo(
    () =>
      products
        .filter(
          (p) =>
            !p.archived &&
            p.visibility !== 'Unpublished' &&
            p.visibility !== 'Draft' &&
            p.showroomEnabled !== false
        )
        .sort((a, b) => {
          const hasAdminOrderA = typeof a.showroomOrder === 'number';
          const hasAdminOrderB = typeof b.showroomOrder === 'number';
          if (hasAdminOrderA && hasAdminOrderB && a.showroomOrder !== b.showroomOrder) {
            return (a.showroomOrder as number) - (b.showroomOrder as number);
          }
          if (hasAdminOrderA !== hasAdminOrderB) return hasAdminOrderA ? -1 : 1;
          const grpIdxA = EQUIPMENT_LIBRARY_GROUPS.indexOf(inferPlannerCategory(a) as any);
          const grpIdxB = EQUIPMENT_LIBRARY_GROUPS.indexOf(inferPlannerCategory(b) as any);
          if (grpIdxA !== grpIdxB) return (grpIdxA === -1 ? 99 : grpIdxA) - (grpIdxB === -1 ? 99 : grpIdxB);
          const orderA = a.sortOrder ?? 9999;
          const orderB = b.sortOrder ?? 9999;
          if (orderA !== orderB) return orderA - orderB;
          return a.name.localeCompare(b.name);
        }),
    [products]
  );

  // Count per 8 Commercial Kitchen Equipment Library groups
  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of showroomProducts) {
      const grp = inferPlannerCategory(p);
      counts[grp] = (counts[grp] || 0) + 1;
    }
    return counts;
  }, [showroomProducts]);

  // Dynamic DB categories present in showroom
  const activeDbCategories = useMemo(() => {
    const countByCat = new Map<string, number>();
    for (const p of showroomProducts) {
      countByCat.set(p.categoryId, (countByCat.get(p.categoryId) || 0) + 1);
    }
    const list: Array<{ id: string; name: string; count: number }> = [];
    const seen = new Set<string>();
    for (const cat of categories) {
      const count = countByCat.get(cat.id) || 0;
      if (count > 0) {
        seen.add(cat.id);
        list.push({ id: cat.id, name: cat.name, count });
      }
    }
    for (const p of showroomProducts) {
      if (!seen.has(p.categoryId)) {
        seen.add(p.categoryId);
        list.push({
          id: p.categoryId,
          name: p.categoryName || p.categoryId,
          count: countByCat.get(p.categoryId) || 0,
        });
      }
    }
    return list;
  }, [categories, showroomProducts]);

  const [selectedLibraryGroup, setSelectedLibraryGroup] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    const rangeProd = showroomProducts.find((p) => {
      const n = p.name.toLowerCase();
      return n.includes('four burner') || n.includes('4 burner') || n.includes('cooking range');
    });
    return rangeProd?.id || showroomProducts[0]?.id || '';
  });

  // Live 3D Dimension Editing State
  const [unit, setUnit] = useState<PlannerUnit>(() => {
    const raw = pageContent?.showroomDefaultUnit;
    if (raw === 'inch') return 'in';
    if (raw === 'mm' || raw === 'cm' || raw === 'ft' || raw === 'm') return raw;
    return 'mm';
  });
  const [customDimsM, setCustomDimsM] = useState<{
    lengthM: number;
    widthM: number;
    heightM: number;
  }>({ lengthM: 1.2, widthM: 0.75, heightM: 0.85 });
  const [dimError, setDimError] = useState<string | null>(null);
  const [showDimGuides, setShowDimGuides] = useState<boolean>(true);

  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);
  const [exploded, setExploded] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<ShowroomCameraPresetId | null>('perspective45');
  const [lightingPreset, setLightingPreset] = useState<ShowroomLightingPreset>('studio');
  const [cameraFollowLightEnabled, setCameraFollowLightEnabled] = useState<boolean>(true);
  const [metalFinish, setMetalFinish] = useState<StainlessSteelFinish>('polished');
  const [webglError, setWebglError] = useState<string | null>(null);
  const [modelLoadingPct, setModelLoadingPct] = useState<number | null>(null);
  const [loadedModelKind, setLoadedModelKind] = useState<'glb' | 'procedural'>('procedural');
  const [customGlbPreview, setCustomGlbPreview] = useState<{
    name: string;
    cacheKey: string;
  } | null>(null);
  const [glbMeshStats, setGlbMeshStats] = useState<{
    meshCount: number;
    enforcedStainless: boolean;
  } | null>(null);
  const [glbMenuOpen, setGlbMenuOpen] = useState<boolean>(false);
  const [glbUrlInput, setGlbUrlInput] = useState<string>('');
  const [glbLoadError, setGlbLoadError] = useState<string | null>(null);
  const [isDraggingGlb, setIsDraggingGlb] = useState<boolean>(false);
  const [mobileCatalogOpen, setMobileCatalogOpen] = useState<boolean>(false);
  const [failedImgUrls, setFailedImgUrls] = useState<Record<string, boolean>>({});
  const markImgFailed = (url: string) =>
    setFailedImgUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));

  // Inline Enquiry Modal State
  const [enquiryOpen, setEnquiryOpen] = useState<boolean>(false);
  const [enquirySubmitting, setEnquirySubmitting] = useState<boolean>(false);
  const [enquirySuccessId, setEnquirySuccessId] = useState<string | null>(null);
  const [enquiryForm, setEnquiryForm] = useState({
    name: currentUser?.name || '',
    companyName: currentUser?.companyName || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    city: '',
    requirements: '',
  });

  useEffect(() => {
    if (currentUser) {
      setEnquiryForm((prev) => ({
        ...prev,
        name: prev.name || currentUser.name || '',
        companyName: prev.companyName || currentUser.companyName || '',
        phone: prev.phone || currentUser.phone || '',
        email: prev.email || currentUser.email || '',
      }));
    }
  }, [currentUser]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return showroomProducts.filter((p) => {
      if (selectedLibraryGroup !== 'all' && inferPlannerCategory(p) !== selectedLibraryGroup) {
        return false;
      }
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) {
        return false;
      }
      if (q) {
        const arch = ARCHETYPE_LABELS[inferEquipmentArchetype(p)] || '';
        const hay = `${p.name} ${p.sku} ${p.modelNumber} ${p.categoryName} ${p.subcategory || ''} ${inferPlannerCategory(p)} ${arch} ${p.description}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [showroomProducts, selectedLibraryGroup, selectedCategory, searchQuery]);

  const selectedProduct = useMemo(() => {
    return (
      showroomProducts.find((p) => p.id === selectedProductId) ||
      filteredProducts[0] ||
      showroomProducts[0] ||
      null
    );
  }, [showroomProducts, filteredProducts, selectedProductId]);

  const resolvedDefaultDims = useMemo(() => {
    if (!selectedProduct) return null;
    return resolveEquipmentDimensionsM(selectedProduct);
  }, [selectedProduct]);

  const selectedArchetype = useMemo(() => {
    return selectedProduct ? inferEquipmentArchetype(selectedProduct) : 'cooking_range';
  }, [selectedProduct]);

  useEffect(() => {
    if (selectedProduct && selectedProduct.id !== selectedProductId) {
      setSelectedProductId(selectedProduct.id);
    }
  }, [selectedProduct, selectedProductId]);

  // Reset active dimensions, image, custom GLB preview & exploded state whenever selected product changes
  useEffect(() => {
    setActiveImageIdx(0);
    setExploded(0);
    setDimError(null);
    setCustomGlbPreview(null);
    setGlbMeshStats(null);
    setGlbMenuOpen(false);
    setGlbLoadError(null);
    if (selectedProduct) {
      const resolved = resolveEquipmentDimensionsM(selectedProduct);
      setCustomDimsM({
        lengthM: resolved.lengthM,
        widthM: resolved.widthM,
        heightM: resolved.heightM,
      });
    }
  }, [selectedProduct?.id]);

  // Three.js Refs
  const showroomContainerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const gltfLoaderRef = useRef<GLTFLoader | null>(null);
  const gltfSceneCacheRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const cameraDirectionalLightRef = useRef<THREE.DirectionalLight | null>(null);
  const lightingRigRef = useRef<ShowroomLightingRig | null>(null);
  const lightingPresetRef = useRef<ShowroomLightingPreset>(lightingPreset);
  const cameraFollowEnabledRef = useRef<boolean>(cameraFollowLightEnabled);
  const metalFinishRef = useRef<StainlessSteelFinish>(metalFinish);
  const modelRootRef = useRef<THREE.Group | null>(null);
  const guidesRootRef = useRef<THREE.Group | null>(null);
  const plinthRef = useRef<THREE.Mesh | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const cameraTransitionRef = useRef<ShowroomCameraTransition>(new ShowroomCameraTransition(13.5, 0.004));
  const requestRenderRef = useRef<() => void>(() => {});
  const isSoftwareGlRef = useRef<boolean>(false);
  const [stageReady, setStageReady] = useState(0);
  const [gltfLoaderReady, setGltfLoaderReady] = useState(0);

  lightingPresetRef.current = lightingPreset;
  cameraFollowEnabledRef.current = cameraFollowLightEnabled;
  metalFinishRef.current = metalFinish;

  // Initialize Three.js Showroom Stage & GLTFLoader targeting #showroom-view-container
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const showroomContainer =
      showroomContainerRef.current || document.getElementById('showroom-view-container');
    if (!showroomContainer) return;

    const container =
      mountRef.current ||
      showroomContainer.querySelector<HTMLDivElement>('[data-testid="showroom-3d-canvas"]');
    if (!container) return;

    // Detect software WebGL before renderer construction so antialias and shadows match capabilities
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!probeGl) return true;
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const rendererStr = String(
          (dbg ? probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : probeGl.getParameter(probeGl.RENDERER)) || ''
        );
        probeGl.getExtension('WEBGL_lose_context')?.loseContext();
        return /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i.test(rendererStr);
      } catch {
        return true;
      }
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('WebGL is unavailable on this browser. Showing 2D product gallery view.');
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 540, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = SHOWROOM_LIGHTING_PRESETS[lightingPresetRef.current].exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1526);
    scene.fog = new THREE.Fog(0x0d1526, 12, 32);
    sceneRef.current = scene;

    // RoomEnvironment IBL for realistic brushed SS-304 stainless reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 540),
      0.08,
      80
    );
    camera.position.set(2.45, 1.75, 2.75);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.72, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.minDistance = 0.9;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();
    controlsRef.current = controls;

    // Base AmbientLight + Camera-Following DirectionalLight initialized directly in Showroom3DView
    const initialLightingCfg = SHOWROOM_LIGHTING_PRESETS[lightingPresetRef.current];
    const ambientLight = new THREE.AmbientLight(
      initialLightingCfg.ambientColor,
      initialLightingCfg.ambientIntensity
    );
    ambientLight.name = 'showroom_ambient_light';
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const cameraDirectionalLight = new THREE.DirectionalLight(
      initialLightingCfg.cameraFollowColor,
      initialLightingCfg.cameraFollowIntensity
    );
    cameraDirectionalLight.name = 'showroom_camera_follow_light';
    cameraDirectionalLight.castShadow = false;
    computeCameraFollowLightPosition(
      camera.position,
      controls.target,
      cameraDirectionalLight.position
    );
    cameraDirectionalLight.target.position.copy(controls.target);
    scene.add(cameraDirectionalLight);
    scene.add(cameraDirectionalLight.target);
    cameraDirectionalLightRef.current = cameraDirectionalLight;

    // Realistic Studio Lighting Rig (adopts AmbientLight & Camera-Following DirectionalLight + Hemisphere + Key + Rim + Softbox)
    const lightingRig = createShowroomLightingRig(scene, {
      isSoftwareGl,
      initialPreset: lightingPresetRef.current,
      renderer,
      ambientLight,
      cameraFollowLight: cameraDirectionalLight,
    });
    lightingRig.setCameraFollowEnabled(cameraFollowEnabledRef.current);
    lightingRig.updateCameraFollow(camera, controls.target);
    lightingRigRef.current = lightingRig;

    // Initialize GLTFLoader (+ DRACOLoader) scoped to #showroom-view-container for dynamic .glb loading
    THREE.Cache.enabled = true;
    const loadingManager = new THREE.LoadingManager();
    const dracoLoader = new DRACOLoader(loadingManager);
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');

    const gltfLoader = new GLTFLoader(loadingManager);
    gltfLoader.setCrossOrigin('anonymous');
    gltfLoader.setDRACOLoader(dracoLoader);
    gltfLoaderRef.current = gltfLoader;
    showroomContainer.setAttribute('data-gltf-loader', 'ready');

    // Architectural Showroom Floor & Plinth
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(16, 64),
      new THREE.MeshStandardMaterial({ color: 0x111c32, roughness: 0.72, metalness: 0.22 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(22, 32, 0x334155, 0x1b2840);
    grid.position.y = -0.012;
    scene.add(grid);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.62, 0.1, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.68 })
    );
    plinth.position.y = -0.05;
    plinth.receiveShadow = true;
    scene.add(plinth);
    plinthRef.current = plinth;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.54, 0.016, 12, 64),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.8,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);
    ringRef.current = ring;

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);
    modelRootRef.current = modelRoot;

    const guidesRoot = new THREE.Group();
    scene.add(guidesRoot);
    guidesRootRef.current = guidesRoot;

    // On-demand coalesced rendering with non-blocking software-WebGL afterDraw pacing
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let rafId = 0;
    let pollTimerId = 0;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl2.fenceSync !== 'function') {
        pollTimerId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        pollTimerId = window.setTimeout(cb, 80);
        return;
      }
      gl2.flush();
      const poll = () => {
        if (disposed) {
          gl2.deleteSync(sync);
          return;
        }
        const status = gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
        if (status === gl2.UNSIGNALED) {
          pollTimerId = window.setTimeout(poll, 5);
        } else {
          gl2.deleteSync(sync);
          pollTimerId = window.setTimeout(cb, 80);
        }
      };
      pollTimerId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame((frameTimeMs) => {
        if (disposed) return;
        renderDirty = false;
        const wasTransitioning = cameraTransitionRef.current.isActive();
        const stillTransitioning = cameraTransitionRef.current.step(
          camera,
          controls.target,
          frameTimeMs || performance.now()
        );
        if (wasTransitioning || stillTransitioning || controls.enableDamping) {
          controls.update();
        }
        // Keep camera-following DirectionalLight synced to camera position & orbit target to highlight metallic SS-304 surfaces
        if (cameraDirectionalLightRef.current) {
          computeCameraFollowLightPosition(
            camera.position,
            controls.target,
            cameraDirectionalLightRef.current.position
          );
          cameraDirectionalLightRef.current.target.position.copy(controls.target);
          cameraDirectionalLightRef.current.target.updateMatrixWorld();
        } else {
          lightingRig.updateCameraFollow(camera, controls.target);
        }
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || stillTransitioning)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };
    requestRenderRef.current = requestRender;

    const onControlsStart = () => {
      if (cameraTransitionRef.current.isActive()) {
        cameraTransitionRef.current.cancel();
      }
      setCameraPreset(null);
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', onControlsStart);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('3D viewport graphics context was interrupted. Showing 2D product gallery view.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 540;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    ro.observe(container);

    setStageReady((v) => v + 1);
    setGltfLoaderReady((v) => v + 1);
    requestRender();

    return () => {
      disposed = true;
      cameraTransitionRef.current.cancel();
      cancelAnimationFrame(rafId);
      window.clearTimeout(pollTimerId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      showroomContainer.removeAttribute('data-gltf-loader');
      showroomContainer.removeAttribute('data-glb-status');
      showroomContainer.removeAttribute('data-loaded-model-kind');
      if (modelRootRef.current) {
        disposeObject3D(modelRootRef.current);
      }
      if (guidesRootRef.current) {
        disposeObject3D(guidesRootRef.current);
      }
      gltfSceneCacheRef.current.forEach((cachedScene) => {
        disposeObject3D(cachedScene);
      });
      gltfSceneCacheRef.current.clear();
      dracoLoader.dispose();
      gltfLoaderRef.current = null;
      lightingRig.dispose();
      lightingRigRef.current = null;
      ambientLightRef.current = null;
      cameraDirectionalLightRef.current = null;
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      rendererRef.current = null;
      modelRootRef.current = null;
      guidesRootRef.current = null;
    };
  }, [activeSection]);

  // Sync studio lighting preset changes without recreating the WebGL context
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const rig = lightingRigRef.current;
    if (!rig) return;
    rig.applyPreset(lightingPreset, rendererRef.current || undefined);
    requestRenderRef.current();
  }, [lightingPreset, stageReady, activeSection]);

  // Sync camera-following directional light toggle
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const rig = lightingRigRef.current;
    if (!rig) return;
    rig.setCameraFollowEnabled(cameraFollowLightEnabled);
    requestRenderRef.current();
  }, [cameraFollowLightEnabled, stageReady, activeSection]);

  // Frame camera to a predefined inspection angle (Top, Front, 45° Perspective, Side)
  const frameCameraForDims = (
    preset: ShowroomCameraPresetId,
    L: number,
    B: number,
    H: number,
    options: { immediate?: boolean } = {}
  ) => {
    const cam = cameraRef.current;
    const ctrls = controlsRef.current;
    if (!cam || !ctrls) return;

    const pose = computeShowroomCameraPose(
      preset,
      { lengthM: L, widthM: B, heightM: H },
      { fovDeg: cam.fov, aspect: cam.aspect }
    );

    cameraTransitionRef.current.start(cam, ctrls.target, pose, {
      immediate: Boolean(options.immediate),
      nowMs: performance.now(),
    });
    ctrls.update();
    if (cameraDirectionalLightRef.current) {
      computeCameraFollowLightPosition(
        cam.position,
        ctrls.target,
        cameraDirectionalLightRef.current.position
      );
      cameraDirectionalLightRef.current.target.position.copy(ctrls.target);
      cameraDirectionalLightRef.current.target.updateMatrixWorld();
    } else {
      lightingRigRef.current?.updateCameraFollow(cam, ctrls.target);
    }
    requestRenderRef.current();
  };

  // Initialize/use GLTFLoader within #showroom-view-container to dynamically fetch & display .glb equipment models
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const showroomContainer =
      showroomContainerRef.current || document.getElementById('showroom-view-container');
    const modelRoot = modelRootRef.current;
    if (!showroomContainer || !modelRoot || !selectedProduct || webglError) return;

    let cancelled = false;
    let localDracoLoader: DRACOLoader | null = null;
    setModelLoadingPct(null);

    // Ensure GLTFLoader is initialized within #showroom-view-container even if stage init raced
    let loader = gltfLoaderRef.current;
    if (!loader) {
      THREE.Cache.enabled = true;
      const loadingManager = new THREE.LoadingManager();
      localDracoLoader = new DRACOLoader(loadingManager);
      localDracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
      loader = new GLTFLoader(loadingManager);
      loader.setCrossOrigin('anonymous');
      loader.setDRACOLoader(localDracoLoader);
      gltfLoaderRef.current = loader;
      showroomContainer.setAttribute('data-gltf-loader', 'ready');
    }

    while (modelRoot.children.length > 0) {
      const child = modelRoot.children[0];
      modelRoot.remove(child);
      disposeObject3D(child);
    }

    const { lengthM: L, widthM: B, heightM: H } = customDimsM;
    const containerGlbUrl = showroomContainer.getAttribute('data-glb-url');
    const safeGlbUrl = sanitizeAssetUrl(selectedProduct.model3dUrl || containerGlbUrl);
    const archetype = inferEquipmentArchetype(selectedProduct);

    // Scale exhibition plinth & lighting rig (shadow frustum, softbox, contact shadow) to equipment dimensions
    const footprintRadius = Math.max(1.35, Math.hypot(L, B) * 0.62 + 0.35);
    if (plinthRef.current) {
      const s = footprintRadius / 1.5;
      plinthRef.current.scale.set(s, 1, s);
    }
    if (ringRef.current) {
      const s = footprintRadius / 1.5;
      ringRef.current.scale.set(s, s, 1);
    }
    lightingRigRef.current?.fitToEquipment(L, B, H);

    const mountParametricEquipment = (statusAttr: 'procedural' | 'fallback' = 'procedural') => {
      if (cancelled || !modelRootRef.current) return;
      const eqGroup = buildCommercialEquipment3D({
        archetype,
        lengthM: L,
        widthM: B,
        heightM: H,
        isSoftwareGl: isSoftwareGlRef.current,
        studioGrounded: true,
      });
      applyShowroomPbrMaterials(eqGroup, {
        finish: metalFinishRef.current,
        isSoftwareGl: isSoftwareGlRef.current,
        renderer: rendererRef.current || undefined,
      });
      if (exploded > 0) {
        applyEquipmentExplodeFactor(eqGroup, exploded);
      }
      modelRoot.add(eqGroup);
      showroomContainer.setAttribute('data-loaded-model-kind', 'procedural');
      showroomContainer.setAttribute('data-glb-status', statusAttr);
      setLoadedModelKind('procedural');
      setGlbMeshStats(null);
      setModelLoadingPct(null);
      requestRenderRef.current();
    };

    const mountPreparedGltfScene = (sourceScene: THREE.Object3D) => {
      if (cancelled || !modelRootRef.current) return;
      const prepared = prepareLoadedGltfEquipment(sourceScene, {
        targetDims: { lengthM: L, widthM: B, heightM: H },
        preserveAspect: false,
        finish: metalFinishRef.current,
        isSoftwareGl: isSoftwareGlRef.current,
        renderer: rendererRef.current || undefined,
        enforceStainlessSteel: true,
      });
      if (!prepared) {
        setGlbLoadError('Loaded GLB asset contained no valid 3D mesh geometry. Showing parametric 3D model.');
        mountParametricEquipment('fallback');
        return;
      }
      modelRoot.add(prepared.group);
      lightingRigRef.current?.fitToEquipment(
        prepared.fittedDimsM.lengthM,
        prepared.fittedDimsM.widthM,
        prepared.fittedDimsM.heightM
      );
      showroomContainer.setAttribute('data-loaded-model-kind', 'glb');
      showroomContainer.setAttribute('data-glb-status', 'loaded');
      setGlbLoadError(null);
      setLoadedModelKind('glb');
      setGlbMeshStats({
        meshCount: prepared.meshCount,
        enforcedStainless: prepared.enforcedStainless,
      });
      setModelLoadingPct(null);
      requestRenderRef.current();
    };

    // Priority 1: Locally loaded or URL-loaded dynamic .GLB preview inside #showroom-view-container
    if (customGlbPreview) {
      const cachedLocal = gltfSceneCacheRef.current.get(customGlbPreview.cacheKey);
      if (cachedLocal) {
        mountPreparedGltfScene(cachedLocal);
      } else {
        setCustomGlbPreview(null);
        mountParametricEquipment('procedural');
      }
      return () => {
        cancelled = true;
        if (localDracoLoader) {
          localDracoLoader.dispose();
          if (gltfLoaderRef.current === loader) gltfLoaderRef.current = null;
        }
      };
    }

    // Priority 2: Dynamic .GLB equipment asset URL / data URI loaded via GLTFLoader
    if (safeGlbUrl) {
      const cachedRemote = gltfSceneCacheRef.current.get(safeGlbUrl);
      if (cachedRemote) {
        mountPreparedGltfScene(cachedRemote);
      } else {
        showroomContainer.setAttribute('data-glb-status', 'loading');
        setModelLoadingPct(15);
        setGlbLoadError(null);
        void loadEquipmentGlbFromUrl(loader, safeGlbUrl, (pct) => {
          if (!cancelled) setModelLoadingPct(pct);
        })
          .then((gltf) => {
            if (cancelled || !modelRootRef.current) return;
            gltfSceneCacheRef.current.set(safeGlbUrl, gltf.scene);
            mountPreparedGltfScene(gltf.scene);
          })
          .catch(() => {
            if (cancelled) return;
            setGlbLoadError('Could not fetch remote GLB asset. Showing interactive parametric 3D model.');
            mountParametricEquipment('fallback');
          });
      }
    } else {
      mountParametricEquipment('procedural');
    }

    return () => {
      cancelled = true;
      if (localDracoLoader) {
        localDracoLoader.dispose();
        if (gltfLoaderRef.current === loader) gltfLoaderRef.current = null;
      }
    };
  }, [
    activeSection,
    stageReady,
    gltfLoaderReady,
    selectedProduct?.id,
    selectedProduct?.model3dUrl,
    selectedProduct?.model3dArchetype,
    customGlbPreview?.cacheKey,
    customDimsM.lengthM,
    customDimsM.widthM,
    customDimsM.heightM,
    webglError,
  ]);

  // Shared post-parse commit for any dynamically imported .GLB/.GLTF scene
  const commitImportedGlbScene = (gltfScene: THREE.Object3D, displayName: string, cacheKey: string) => {
    const probe = prepareLoadedGltfEquipment(gltfScene, {
      targetDims: customDimsM,
      preserveAspect: true,
      finish: metalFinishRef.current,
      isSoftwareGl: isSoftwareGlRef.current,
      renderer: rendererRef.current || undefined,
      enforceStainlessSteel: true,
    });
    if (!probe) {
      setModelLoadingPct(null);
      setGlbLoadError('GLB file parsed cleanly but had no renderable meshes.');
      onNotify?.('No renderable 3D mesh found in selected GLB file.', 'error');
      return;
    }
    // Dispose the temporary probe group; the mount effect will clone & render from cache cleanly
    disposeObject3D(probe.group);

    gltfSceneCacheRef.current.set(cacheKey, gltfScene);
    setCustomDimsM(probe.fittedDimsM);
    setCustomGlbPreview({ name: displayName, cacheKey });
    setGlbMeshStats({
      meshCount: probe.meshCount,
      enforcedStainless: probe.enforcedStainless,
    });
    setGlbMenuOpen(false);
    setCameraPreset('perspective45');
    frameCameraForDims(
      'perspective45',
      probe.fittedDimsM.lengthM,
      probe.fittedDimsM.widthM,
      probe.fittedDimsM.heightM,
      { immediate: true }
    );
    setModelLoadingPct(null);
    onNotify?.(
      `Loaded ${displayName} (${probe.meshCount} meshes) with enforced high-reflectivity SS-304 PBR materials.`,
      'success'
    );
  };

  // Dynamically load a local .GLB/.GLTF commercial equipment file directly via GLTFLoader.parse
  const handleLocalGlbFile = async (file: File | null) => {
    if (!file) return;
    const check = validateLocalGlbFile(file);
    if (!check.valid) {
      const msg = check.error || 'Invalid 3D file format.';
      setGlbLoadError(msg);
      onNotify?.(msg, 'error');
      return;
    }

    const loader = gltfLoaderRef.current;
    if (!loader) {
      setGlbLoadError('3D viewport loader is not ready yet. Please try again.');
      return;
    }

    setGlbLoadError(null);
    setModelLoadingPct(20);
    try {
      const buffer = await file.arrayBuffer();
      setModelLoadingPct(65);
      const gltf = await parseEquipmentGlbBuffer(loader, buffer, '');
      commitImportedGlbScene(gltf.scene, file.name, `local:${file.name}:${file.size}:${Date.now()}`);
    } catch {
      setModelLoadingPct(null);
      setGlbLoadError(`Failed to parse "${file.name}". Please ensure it is a valid binary .GLB or .GLTF file.`);
      onNotify?.(`Unable to parse ${file.name} as a valid GLB/GLTF model.`, 'error');
    }
  };

  // Dynamically fetch and load a remote .GLB/.GLTF equipment asset URL via GLTFLoader.load
  const handleRemoteGlbUrl = async (rawUrl: string) => {
    const check = validateGlbModelUrl(rawUrl);
    if (!check.valid || !check.normalizedUrl) {
      const msg = check.error || 'Please provide a valid .glb or .gltf URL.';
      setGlbLoadError(msg);
      onNotify?.(msg, 'error');
      return;
    }

    const loader = gltfLoaderRef.current;
    if (!loader) {
      setGlbLoadError('3D viewport loader is not ready yet. Please try again.');
      return;
    }

    const url = check.normalizedUrl;
    const label = decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || 'equipment.glb');
    setGlbLoadError(null);
    setModelLoadingPct(15);

    try {
      const cached = gltfSceneCacheRef.current.get(url);
      if (cached) {
        commitImportedGlbScene(cached, label, url);
        return;
      }
      const gltf = await loadEquipmentGlbFromUrl(loader, url, (pct) => setModelLoadingPct(pct));
      commitImportedGlbScene(gltf.scene, label, url);
    } catch {
      setModelLoadingPct(null);
      setGlbLoadError(`Could not load "${label}" from URL. Verify CORS access and valid .GLB/.GLTF format.`);
      onNotify?.(`Failed to fetch ${label} via GLTFLoader.`, 'error');
    }
  };

  // Generate an in-memory binary .GLB from the active equipment (with raw matte CAD surfaces)
  // and round-trip it through GLTFLoader.parse -> custom SS-304 PBR material helper.
  const handleLoadSampleGlb = async () => {
    const loader = gltfLoaderRef.current;
    const modelRoot = modelRootRef.current;
    if (!loader || !modelRoot || modelRoot.children.length === 0) {
      setGlbLoadError('3D viewport loader is not ready yet. Please try again.');
      return;
    }
    setGlbLoadError(null);
    setModelLoadingPct(25);
    try {
      const glbBuffer = await buildSampleEquipmentGlbBuffer(modelRoot);
      setModelLoadingPct(70);
      const gltf = await parseEquipmentGlbBuffer(loader, glbBuffer, '');
      const slug = (selectedProduct?.sku || selectedArchetype || 'equipment')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      const fileName = `${slug}-ss304.glb`;
      commitImportedGlbScene(gltf.scene, fileName, `sample:${fileName}:${Date.now()}`);
    } catch {
      setModelLoadingPct(null);
      setGlbLoadError('Unable to synthesize sample binary .GLB equipment asset.');
    }
  };

  // Re-apply PBR stainless steel finish live without recreating geometry or camera
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const modelRoot = modelRootRef.current;
    if (!modelRoot || modelRoot.children.length === 0) return;
    if (loadedModelKind === 'glb') {
      enforceImportedStainlessSteelPbr(modelRoot, {
        finish: metalFinish,
        isSoftwareGl: isSoftwareGlRef.current,
        renderer: rendererRef.current || undefined,
      });
    } else {
      applyShowroomPbrMaterials(modelRoot, {
        finish: metalFinish,
        isSoftwareGl: isSoftwareGlRef.current,
        renderer: rendererRef.current || undefined,
      });
    }
    requestRenderRef.current();
  }, [metalFinish, loadedModelKind, activeSection]);

  // Reframe camera cleanly when selecting a new product
  useEffect(() => {
    if (activeSection !== 'explore' || !selectedProduct || webglError) return;
    const resolved = resolveEquipmentDimensionsM(selectedProduct);
    setCameraPreset('perspective45');
    frameCameraForDims('perspective45', resolved.lengthM, resolved.widthM, resolved.heightM, {
      immediate: true,
    });
  }, [activeSection, stageReady, selectedProduct?.id, webglError]);

  // Rebuild Live 3D Dimension Guides whenever L/B/H, unit, or toggle changes
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const guidesRoot = guidesRootRef.current;
    if (!guidesRoot || !selectedProduct || webglError) return;

    while (guidesRoot.children.length > 0) {
      const child = guidesRoot.children[0];
      guidesRoot.remove(child);
      disposeObject3D(child);
    }

    if (showDimGuides) {
      const guides = buildDimensionGuides3D(
        customDimsM.lengthM,
        customDimsM.widthM,
        customDimsM.heightM,
        unit,
        0.04
      );
      guidesRoot.add(guides);
    }
    requestRenderRef.current();
  }, [
    activeSection,
    stageReady,
    selectedProduct?.id,
    customDimsM.lengthM,
    customDimsM.widthM,
    customDimsM.heightM,
    unit,
    showDimGuides,
    webglError,
  ]);

  // Apply exploded view offset for procedural 3D equipment models
  useEffect(() => {
    if (activeSection !== 'explore') return;
    const modelRoot = modelRootRef.current;
    if (!modelRoot || loadedModelKind !== 'procedural') return;
    modelRoot.children.forEach((child) => {
      if (child instanceof THREE.Group) {
        applyEquipmentExplodeFactor(child, exploded);
      }
    });
    requestRenderRef.current();
  }, [exploded, loadedModelKind, activeSection]);

  // Snap camera smoothly to a predefined angle (Top, Front, 45° Perspective, Side)
  const applyCameraPreset = (preset: ShowroomCameraPresetId) => {
    setCameraPreset(preset);
    frameCameraForDims(preset, customDimsM.lengthM, customDimsM.widthM, customDimsM.heightM, {
      immediate: false,
    });
  };

  // Keyboard shortcuts (1: Front, 2: Back, 3: Left, 4: Right, 5: Top, 6: 45° Perspective, R: Reset)
  useEffect(() => {
    if (activeSection !== 'explore' || webglError) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (ev.key === '1') {
        applyCameraPreset('front');
      } else if (ev.key === '2') {
        applyCameraPreset('back');
      } else if (ev.key === '3') {
        applyCameraPreset('left');
      } else if (ev.key === '4') {
        applyCameraPreset('right');
      } else if (ev.key === '5') {
        applyCameraPreset('top');
      } else if (ev.key === '6' || ev.key === 'r' || ev.key === 'R') {
        applyCameraPreset('perspective45');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, webglError, customDimsM.lengthM, customDimsM.widthM, customDimsM.heightM]);

  // Update a single L / B / H axis with live validation against admin bounds
  const handleDimChange = (axis: 'lengthM' | 'widthM' | 'heightM', rawDisplayVal: string) => {
    if (!selectedProduct || !resolvedDefaultDims) return;
    if (!resolvedDefaultDims.allowResize) {
      setDimError('Dimensions for this equipment are locked by KitchKraft engineering.');
      return;
    }
    const parsed = parseFloat(rawDisplayVal);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDimError('Please enter a positive non-zero measurement.');
      return;
    }
    const meters = unitToMetres(parsed, unit);
    const check = validateEquipmentDimensionM(meters, axis, resolvedDefaultDims);
    if (!check.valid) {
      setDimError(check.error || 'Value out of allowed manufacturing range.');
      return;
    }
    setDimError(null);
    setCustomDimsM((prev) => ({
      ...prev,
      [axis]: Number(check.clampedM.toFixed(4)),
    }));
  };

  const handleResetDimensions = () => {
    if (!resolvedDefaultDims) return;
    setDimError(null);
    setCustomDimsM({
      lengthM: resolvedDefaultDims.lengthM,
      widthM: resolvedDefaultDims.widthM,
      heightM: resolvedDefaultDims.heightM,
    });
    const activePreset = cameraPreset || 'perspective45';
    setCameraPreset(activePreset);
    frameCameraForDims(
      activePreset,
      resolvedDefaultDims.lengthM,
      resolvedDefaultDims.widthM,
      resolvedDefaultDims.heightM,
      { immediate: false }
    );
  };

  const handlePlaceInSetupPlanner = (product: Product) => {
    setPlannerPendingProduct(product);
    setPlannerPendingDimsM({ ...customDimsM });
    setActiveSection('planner');
    onNotify?.(
      `${product.name} (${formatLength(customDimsM.lengthM, unit)} × ${formatLength(customDimsM.widthM, unit)} × ${formatLength(customDimsM.heightM, unit)}) placed in 3D Kitchen Setup Planner.`,
      'success'
    );
  };

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!enquiryForm.name.trim() || !enquiryForm.phone.trim() || !enquiryForm.email.trim()) {
      onNotify?.('Please enter your name, phone number, and email address.', 'error');
      return;
    }
    setEnquirySubmitting(true);
    const dimSummary = `L ${formatLength(customDimsM.lengthM, unit)} × B ${formatLength(customDimsM.widthM, unit)} × H ${formatLength(customDimsM.heightM, unit)}`;
    try {
      const res = await api.submitProductInquiry({
        name: enquiryForm.name.trim(),
        companyName: enquiryForm.companyName.trim(),
        email: enquiryForm.email.trim(),
        phone: enquiryForm.phone.trim(),
        city: enquiryForm.city.trim(),
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        equipmentInterest: selectedProduct.name,
        source: '3D Showroom Enquiry',
        requirements:
          enquiryForm.requirements.trim() ||
          `3D Showroom Quotation Request for ${selectedProduct.name} (${selectedProduct.sku}) — Configured Size: ${dimSummary}`,
      });
      setEnquirySuccessId(res.leadId || 'KK-SR-REGISTERED');
      onNotify?.(`Enquiry submitted for ${selectedProduct.name}`, 'success');
    } catch (err: any) {
      onNotify?.(err?.message || 'Failed to submit enquiry.', 'error');
    } finally {
      setEnquirySubmitting(false);
    }
  };

  const isWishlisted = selectedProduct ? wishlistIds.includes(selectedProduct.id) : false;
  const isCompared = selectedProduct ? compareIds.includes(selectedProduct.id) : false;

  const activeSpecs = useMemo(() => {
    if (!selectedProduct) return [];
    const list: Array<{ label: string; value: string }> = [];
    if (selectedProduct.sku) list.push({ label: 'SKU / Code', value: selectedProduct.sku });
    if (selectedProduct.modelNumber) list.push({ label: 'Model', value: selectedProduct.modelNumber });
    list.push({ label: '3D Equipment Class', value: ARCHETYPE_LABELS[inferEquipmentArchetype(selectedProduct)] });
    if (selectedProduct.materialGrade) list.push({ label: 'Material', value: selectedProduct.materialGrade });
    if (selectedProduct.finish) list.push({ label: 'Finish', value: selectedProduct.finish });
    if (selectedProduct.dimensions) list.push({ label: 'Catalog Size', value: selectedProduct.dimensions });
    if (selectedProduct.capacity) list.push({ label: 'Capacity', value: selectedProduct.capacity });
    if (selectedProduct.powerFuelType) list.push({ label: 'Power / Fuel', value: selectedProduct.powerFuelType });
    if (selectedProduct.sheetThickness) list.push({ label: 'Sheet Gauge', value: selectedProduct.sheetThickness });
    if (selectedProduct.warrantyMonths > 0) {
      list.push({ label: 'Warranty', value: `${selectedProduct.warrantyMonths} Months` });
    }
    Object.entries(selectedProduct.specifications || {}).forEach(([k, v]) => {
      if (v && !list.some((item) => item.label.toLowerCase() === k.toLowerCase())) {
        list.push({ label: k, value: String(v) });
      }
    });
    return list;
  }, [selectedProduct]);

  const inputStep = getUnitStep(unit);
  const displayL = Number(metresToUnit(customDimsM.lengthM, unit).toFixed(unit === 'mm' ? 0 : unit === 'cm' || unit === 'in' ? 1 : 2));
  const displayB = Number(metresToUnit(customDimsM.widthM, unit).toFixed(unit === 'mm' ? 0 : unit === 'cm' || unit === 'in' ? 1 : 2));
  const displayH = Number(metresToUnit(customDimsM.heightM, unit).toFixed(unit === 'mm' ? 0 : unit === 'cm' || unit === 'in' ? 1 : 2));

  return (
    <div
      id="showroom-view-container"
      ref={showroomContainerRef}
      className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col ${
        activeSection === 'explore' ? 'lg:h-screen lg:overflow-hidden' : ''
      }`}
    >
      {/* Unified 3D Showroom Top Bar with Integrated 2-Section Switcher */}
      <header className="relative overflow-hidden shrink-0 bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 z-20">
        <CinematicHeroVideoLayer pageKey="3d-showroom" />
        <div className="relative z-10 flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Website</span>
          </button>
          <div className="hidden sm:block h-6 w-px bg-slate-800" />
          <div className="flex items-center gap-2.5">
            <Logo size="sm" variant="white" />
            <div>
              <div className="flex items-center gap-2">
                <Box className="w-4 h-4 text-sky-400 shrink-0" />
                <CinematicHeading
                  pageKey="3d-showroom"
                  sectionKey="showroom.hero"
                  as="h1"
                  tone="dark"
                  data-testid="showroom-hero-heading"
                  className="text-sm sm:text-base font-extrabold text-white tracking-tight"
                  text={pageContent?.headline?.trim() || 'KitchKraft 3D Showroom'}
                />
              </div>
              <CinematicSubtitle
                pageKey="3d-showroom"
                sectionKey="showroom.hero"
                tone="dark"
                data-testid="showroom-hero-subtitle"
                className="text-[11px] text-slate-400"
                text={
                  pageContent?.subheadline?.trim() ||
                  `${showroomProducts.length} Live 3D Commercial Kitchen Equipment Models & Setup Planner`
                }
              />
            </div>
          </div>
        </div>

        {/* Two Integrated Showroom Sections */}
        <div
          role="tablist"
          aria-label="3D Showroom Sections"
          className="inline-flex items-center bg-slate-950 border border-slate-700 p-1 rounded-xl gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'explore'}
            onClick={() => setActiveSection('explore')}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSection === 'explore'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>1. Explore 3D Equipment</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'planner'}
            onClick={() => setActiveSection('planner')}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSection === 'planner'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>2. 3D Kitchen Setup Planner</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeSection === 'explore' && (
            <>
              <button
                type="button"
                onClick={() => setMobileCatalogOpen((v) => !v)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Library ({filteredProducts.length})</span>
              </button>
              {selectedProduct && (
                <button
                  type="button"
                  onClick={() => handlePlaceInSetupPlanner(selectedProduct)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Place in 3D Setup Planner</span>
                  <span className="sm:hidden">Place in Planner</span>
                </button>
              )}
            </>
          )}
          {currentUser && onLogout && (
            <div className="relative z-10 pl-2 border-l border-slate-700">
              <HeaderUserControls
                user={currentUser}
                variant="dark"
                compact
                onProfileClick={() => onOpenProfile?.()}
                onLogout={onLogout}
              />
            </div>
          )}
        </div>
      </header>

      {/* SECTION 2: INTEGRATED 3D KITCHEN SETUP PLANNER */}
      {activeSection === 'planner' ? (
        <div className="flex-1 bg-slate-100 text-slate-900">
          <SetupPlannerView
            embedded
            products={products}
            categories={categories}
            settings={settings}
            currentUser={currentUser}
            initialDesign={initialDesign}
            initialProductToAdd={plannerPendingProduct}
            initialProductDimsM={plannerPendingDimsM}
            onRequireLogin={onRequireLogin}
            onNotify={onNotify || (() => {})}
            onOpenCustomerDesigns={onOpenCustomerDesigns}
          />
        </div>
      ) : (
        /* SECTION 1: EXPLORE 3D COMMERCIAL KITCHEN EQUIPMENT */
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 lg:overflow-hidden">
          {/* LEFT SIDEBAR: Complete Live Commercial Kitchen Equipment Library */}
          <aside
            className={`${
              mobileCatalogOpen ? 'block' : 'hidden'
            } lg:flex lg:col-span-3 flex-col bg-slate-900 border-r border-slate-800 lg:h-full overflow-hidden`}
          >
            {/* Search & 8-Group Commercial Equipment Filter */}
            <div className="p-3 border-b border-slate-800 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search burner, sink, fridge, oven, hood..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 8 Commercial Kitchen Equipment Library Groups */}
              <div>
                <label htmlFor="showroom-group-filter" className="sr-only">
                  Filter by Equipment Group
                </label>
                <select
                  id="showroom-group-filter"
                  value={selectedLibraryGroup}
                  onChange={(e) => {
                    setSelectedLibraryGroup(e.target.value);
                    setSelectedCategory('all');
                  }}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-950 border border-slate-700 rounded-lg text-sky-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="all">All 8 Equipment Groups ({showroomProducts.length} Models)</option>
                  {EQUIPMENT_LIBRARY_GROUPS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp} ({groupCounts[grp] || 0})
                    </option>
                  ))}
                </select>
              </div>

              {/* Catalog Category Sub-filter */}
              <select
                aria-label="Filter showroom by product category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3 py-1.5 text-[11px] font-semibold bg-slate-950 border border-slate-800 rounded-lg text-slate-300 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Catalog Categories ({filteredProducts.length} shown)</option>
                {activeDbCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Scrollable Live Equipment Library List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {filteredProducts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No matching equipment in the 3D Library. Try clearing search or filters.
                </div>
              ) : (
                filteredProducts.map((product) => {
                  const isActive = selectedProduct?.id === product.id;
                  const integrity = getProduct3DIntegrityStatus(product);
                  const archLabel = ARCHETYPE_LABELS[inferEquipmentArchetype(product)];
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        setSelectedProductId(product.id);
                        setMobileCatalogOpen(false);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center gap-2.5 cursor-pointer ${
                        isActive
                          ? 'bg-sky-950/85 border-sky-500 text-white'
                          : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-lg bg-slate-800/80 overflow-hidden shrink-0 flex items-center justify-center border border-slate-700">
                        {product.images?.[0] && !failedImgUrls[product.images[0]] ? (
                          <img
                            src={product.images[0]}
                            alt={product.name}
                            onError={() => markImgFailed(product.images[0])}
                            className="w-full h-full object-contain bg-white p-1"
                          />
                        ) : (
                          <Box className="w-5 h-5 text-sky-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">{product.name}</div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {product.categoryName} · {archLabel}
                        </div>
                        <div className="flex items-center justify-between mt-1 gap-1">
                          <span className="text-[11px] font-bold text-sky-300 truncate">
                            {product.price > 0 && !product.isQuotationOnly
                              ? `₹${product.price.toLocaleString('en-IN')}`
                              : 'Price on Request'}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {!integrity.hasVerifiedDimensions && (
                              <span
                                title="Dimensions Not Verified — indicative approximate 3D model until Admin approves L/B/H"
                                className="text-[8px] font-bold px-1 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700"
                              >
                                Approx.
                              </span>
                            )}
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                integrity.hasVerified3dModel
                                  ? 'bg-emerald-900/90 text-emerald-300 border border-emerald-700'
                                  : 'bg-amber-950/90 text-amber-300 border border-amber-700'
                              }`}
                            >
                              {integrity.hasVerified3dModel ? 'CAD .GLB' : 'Pending 3D Model'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* CENTER STAGE: Interactive 3D Equipment Stage with Live L/B/H Dimension Guides */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              if (!isDraggingGlb) setIsDraggingGlb(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setIsDraggingGlb(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingGlb(false);
              const droppedFile = e.dataTransfer?.files?.[0] || null;
              if (droppedFile) {
                void handleLocalGlbFile(droppedFile);
              }
            }}
            className="lg:col-span-6 relative bg-slate-950 flex flex-col min-h-[460px] lg:min-h-0 lg:h-full overflow-hidden"
          >
            {/* Hidden file picker for dynamic local .GLB/.GLTF equipment inspection */}
            <input
              ref={glbFileInputRef}
              type="file"
              accept=".glb,.gltf"
              aria-label="Load local GLB 3D equipment model"
              data-testid="showroom-glb-file-input"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                e.target.value = '';
                if (file) void handleLocalGlbFile(file);
              }}
            />

            {/* Top Viewport Overlay Row: Model Provenance + GLB Loader (Left) & Camera Angle Presets (Right) */}
            <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 max-w-full relative">
                <div
                  data-testid="showroom-model-provenance"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold flex items-center gap-1.5 min-w-0 max-w-[290px]"
                >
                  {loadedModelKind === 'glb' ? (
                    <>
                      <Box className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-emerald-300 truncate">
                        {customGlbPreview ? `GLB · ${customGlbPreview.name}` : 'Uploaded CAD (.GLB)'}
                      </span>
                      {glbMeshStats?.enforcedStainless && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-950 border border-sky-600 text-[9px] font-extrabold text-sky-200 shrink-0">
                          SS-304 PBR
                        </span>
                      )}
                      {customGlbPreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomGlbPreview(null);
                            setGlbMeshStats(null);
                            setGlbLoadError(null);
                            if (resolvedDefaultDims) {
                              setCustomDimsM({
                                lengthM: resolvedDefaultDims.lengthM,
                                widthM: resolvedDefaultDims.widthM,
                                heightM: resolvedDefaultDims.heightM,
                              });
                            }
                          }}
                          title="Return to catalog equipment model"
                          className="ml-0.5 p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <Box className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-amber-200 truncate">
                        Pending 3D Model · Parametric {ARCHETYPE_LABELS[selectedArchetype]}
                      </span>
                    </>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    data-testid="showroom-load-glb-toggle"
                    aria-expanded={glbMenuOpen}
                    onClick={() => setGlbMenuOpen((v) => !v)}
                    title="Dynamically load a .GLB or .GLTF commercial equipment file with enforced SS-304 PBR materials"
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      glbMenuOpen
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 hover:border-sky-500 text-slate-200 hover:text-white'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>Load .GLB</span>
                  </button>

                  {glbMenuOpen && (
                    <div
                      data-testid="glb-loader-menu"
                      className="absolute left-0 top-full mt-2 w-80 max-w-[85vw] rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-3 space-y-2.5 z-30"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                          <Box className="w-3.5 h-3.5 text-sky-400" />
                          <span>Dynamic .GLB Equipment Loader</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGlbMenuOpen(false)}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                          aria-label="Close GLB loader menu"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-400 leading-snug">
                        Imports binary <strong className="text-slate-200">.GLB / .GLTF</strong> equipment via Three.js{' '}
                        <code className="text-sky-300">GLTFLoader</code> and enforces high-reflectivity{' '}
                        <strong className="text-slate-200">AISI-304 SS PBR</strong> textures automatically.
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="upload-local-glb-btn"
                          onClick={() => {
                            setGlbMenuOpen(false);
                            glbFileInputRef.current?.click();
                          }}
                          className="px-2.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>Upload .GLB</span>
                        </button>
                        <button
                          type="button"
                          data-testid="load-sample-glb-btn"
                          onClick={() => void handleLoadSampleGlb()}
                          className="px-2.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>Test Sample .GLB</span>
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRemoteGlbUrl(glbUrlInput);
                        }}
                        className="pt-2 border-t border-slate-800 space-y-1.5"
                      >
                        <label
                          htmlFor="showroom-glb-url-input"
                          className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400"
                        >
                          <Link2 className="w-3 h-3 text-sky-400" />
                          <span>Load .GLB from URL</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="showroom-glb-url-input"
                            data-testid="showroom-glb-url-input"
                            type="text"
                            value={glbUrlInput}
                            onChange={(e) => setGlbUrlInput(e.target.value)}
                            placeholder="https://.../equipment.glb"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                          />
                          <button
                            type="submit"
                            data-testid="load-glb-url-submit"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-white cursor-pointer shrink-0"
                          >
                            Load
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>

                {modelLoadingPct !== null && (
                  <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-sky-700 text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading GLB ({modelLoadingPct}%)</span>
                  </div>
                )}

                {glbLoadError && (
                  <div className="px-2.5 py-1 rounded-lg bg-amber-950 border border-amber-700 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                    <span>{glbLoadError}</span>
                    <button
                      type="button"
                      onClick={() => setGlbLoadError(null)}
                      className="text-amber-300 hover:text-white cursor-pointer"
                      aria-label="Dismiss GLB load notice"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Camera Angle Snap Preset Buttons (Top, Front, 45° Perspective, Side) & Dimension Guides */}
              <div
                role="group"
                aria-label="Camera angle presets"
                className="pointer-events-auto ml-auto flex flex-wrap items-center gap-1 bg-slate-900 border border-slate-700 p-1 rounded-lg shadow-sm"
              >
                <span className="hidden 2xl:inline-flex items-center gap-1 px-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <Camera className="w-3 h-3 text-sky-400" />
                  View
                </span>
                {SHOWROOM_CAMERA_PRESETS.map((preset) => {
                  const isActive = cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`camera-preset-${preset.id}`}
                      aria-pressed={isActive}
                      title={`${preset.label} (${preset.hotkey}) — ${preset.description}`}
                      onClick={() => applyCameraPreset(preset.id)}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1 ${
                        isActive
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span>{preset.shortLabel}</span>
                    </button>
                  );
                })}
                <div className="w-px h-4 bg-slate-700 mx-0.5" />
                <button
                  type="button"
                  onClick={() => setShowDimGuides((v) => !v)}
                  title="Toggle 3D Dimension Guides"
                  className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    showDimGuides
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Ruler className="w-3 h-3" />
                  <span className="hidden xl:inline">Dims</span>
                </button>
                <button
                  type="button"
                  data-testid="camera-preset-reset"
                  onClick={() => applyCameraPreset('perspective45')}
                  title="Reset Camera to 45° Perspective (R)"
                  className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {isDraggingGlb && (
              <div className="absolute inset-4 z-20 rounded-2xl border-2 border-dashed border-sky-400 bg-slate-950/90 flex flex-col items-center justify-center text-center pointer-events-none">
                <Upload className="w-8 h-8 text-sky-400 mb-2" />
                <p className="text-sm font-extrabold text-white">Drop .GLB / .GLTF Equipment Model</p>
                <p className="text-xs text-slate-300 mt-1">
                  Auto-grounded with Polished SS-304 PBR materials &amp; studio lighting
                </p>
              </div>
            )}

            {/* WebGL Canvas OR Graceful 2D Fallback */}
            {webglError ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
                  <div className="text-xs font-semibold text-amber-300 bg-amber-950/60 border border-amber-700 px-3 py-2 rounded-lg">
                    {webglError}
                  </div>
                  {selectedProduct?.images?.[activeImageIdx] && (
                    <img
                      src={selectedProduct.images[activeImageIdx]}
                      alt={selectedProduct.name}
                      className="w-full h-64 object-contain bg-white rounded-xl p-3"
                    />
                  )}
                  <p className="text-sm font-bold text-white">{selectedProduct?.name}</p>
                </div>
              </div>
            ) : (
              <div className="relative flex-1 w-full min-h-[420px] lg:min-h-0 overflow-hidden">
                <div
                  ref={mountRef}
                  data-testid="showroom-3d-canvas"
                  className="w-full h-full min-h-[420px] lg:min-h-0"
                />
                {modelLoadingPct !== null && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="showroom-glb-loading-overlay"
                    className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/75 pointer-events-none"
                  >
                    <div className="bg-slate-900 border border-sky-600 rounded-2xl px-6 py-4 shadow-2xl flex flex-col items-center gap-2.5 min-w-[230px]">
                      <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
                      <div className="text-xs font-extrabold text-white">
                        Loading 3D Equipment Model ({modelLoadingPct}%)
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-sky-500 transition-all duration-150"
                          style={{ width: `${Math.min(100, Math.max(8, modelLoadingPct))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bottom Viewport Controls Bar */}
            <div className="shrink-0 bg-slate-900 border-t border-slate-800 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Camera className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[11px] hidden xl:inline">Drag to Orbit · Scroll to Zoom · Right-Drag to Pan</span>
                <span className="text-[11px] xl:hidden">Orbit · Zoom · Pan</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Studio Lighting Preset & Camera-Following Specular Highlight Control */}
                <div
                  className="inline-flex items-center gap-1 bg-slate-950 border border-slate-800 p-0.5 rounded-lg"
                  role="group"
                  aria-label="3D Studio Lighting Controls"
                >
                  <Sun className="w-3.5 h-3.5 text-amber-400 ml-1.5 mr-0.5 shrink-0" />
                  {(['studio', 'bright', 'warm'] as ShowroomLightingPreset[]).map((presetKey) => (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => setLightingPreset(presetKey)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize cursor-pointer transition-colors ${
                        lightingPreset === presetKey
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {presetKey}
                    </button>
                  ))}
                  <div className="w-px h-3.5 bg-slate-800 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setCameraFollowLightEnabled((v) => !v)}
                    title="Toggle camera-following directional specular highlight for stainless steel"
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                      cameraFollowLightEnabled
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    Cam Light {cameraFollowLightEnabled ? 'On' : 'Off'}
                  </button>
                </div>

                {/* Stainless Steel PBR Finish Switcher */}
                <div
                  className="inline-flex items-center gap-1 bg-slate-950 border border-slate-800 p-0.5 rounded-lg"
                  role="group"
                  aria-label="Stainless Steel PBR Finish"
                >
                  <Sparkles className="w-3.5 h-3.5 text-sky-400 ml-1.5 mr-0.5 shrink-0" />
                  {(['polished', 'satin', 'brushed'] as StainlessSteelFinish[]).map((finishKey) => (
                    <button
                      key={finishKey}
                      type="button"
                      onClick={() => setMetalFinish(finishKey)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize cursor-pointer transition-colors ${
                        metalFinish === finishKey
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {finishKey}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] font-mono font-bold text-emerald-300 bg-slate-950 border border-slate-800 px-2 py-1 rounded-md">
                  L {formatLength(customDimsM.lengthM, unit)} × B {formatLength(customDimsM.widthM, unit)} × H{' '}
                  {formatLength(customDimsM.heightM, unit)}
                </span>

                {loadedModelKind === 'procedural' && (
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-sky-400" />
                    <label htmlFor="exploded-slider" className="text-[11px] font-bold text-slate-300">
                      Explode
                    </label>
                    <input
                      id="exploded-slider"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={exploded}
                      onChange={(e) => setExploded(parseFloat(e.target.value))}
                      className="w-16 sm:w-20 accent-sky-500"
                    />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* RIGHT PANEL: Live L/B/H Dimension Editor, Details, Gallery & Actions */}
          <aside className="lg:col-span-3 bg-slate-900 border-l border-slate-800 lg:h-full overflow-y-auto p-4 space-y-4">
            {selectedProduct ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      {selectedProduct.categoryName}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      {selectedProduct.availability || 'Made to Order'}
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold text-white leading-snug">{selectedProduct.name}</h2>
                  <div className="pt-1 flex items-baseline gap-2">
                    {selectedProduct.price > 0 && !selectedProduct.isQuotationOnly ? (
                      <>
                        <span className="text-xl font-extrabold text-emerald-400">
                          ₹{selectedProduct.price.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-slate-400">+ {selectedProduct.gstRate}% GST</span>
                      </>
                    ) : (
                      <span className="text-base font-extrabold text-amber-300">Price on Request</span>
                    )}
                  </div>
                </div>

                {/* LIVE EDITABLE 3D DIMENSIONS PANEL (L / B / H in mm, cm, ft, in, m) */}
                <div className="bg-slate-950 border border-sky-800/70 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5" />
                      <span>Live 3D Dimensions</span>
                    </h3>
                    <div className="flex items-center gap-0.5 bg-slate-900 border border-slate-700 rounded-md p-0.5">
                      {PLANNER_UNITS.map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => {
                            setUnit(u);
                            setDimError(null);
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            unit === u
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>

                  {resolvedDefaultDims && !resolvedDefaultDims.dimensionsVerified && (
                    <div
                      data-testid="showroom-dims-unverified-banner"
                      className="text-[10px] font-semibold text-amber-200 bg-amber-950/80 border border-amber-700 rounded-lg px-2.5 py-1.5 leading-snug"
                    >
                      <span className="font-extrabold text-amber-300">Dimensions Not Verified:</span> Indicative
                      approximate 3D model shown until Admin approves exact manufacturing L/B/H.
                    </div>
                  )}

                  {resolvedDefaultDims && resolvedDefaultDims.dimensionsVerified && (
                    <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-800/80 rounded-lg px-2.5 py-1">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>
                          {resolvedDefaultDims.source === 'admin'
                            ? 'Admin Verified Dimensions'
                            : 'Catalog Verified Dimensions'}
                        </span>
                      </span>
                      <span className="text-[9px] text-slate-300">
                        {loadedModelKind === 'glb' ? 'Verified CAD .GLB' : 'Pending 3D Model (Parametric)'}
                      </span>
                    </div>
                  )}

                  {resolvedDefaultDims && !resolvedDefaultDims.allowResize && (
                    <div className="flex items-center gap-1.5 text-[10px] text-amber-300 bg-amber-950/60 border border-amber-800 rounded-lg px-2 py-1">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>Fixed engineering dimensions set by Admin.</span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="showroom-dim-l" className="block text-[10px] font-bold text-sky-300 mb-1">
                        Length (L)
                      </label>
                      <input
                        id="showroom-dim-l"
                        type="number"
                        step={inputStep}
                        disabled={resolvedDefaultDims ? !resolvedDefaultDims.allowResize : false}
                        value={displayL}
                        onChange={(e) => handleDimChange('lengthM', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono font-bold bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-sky-500 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label htmlFor="showroom-dim-b" className="block text-[10px] font-bold text-amber-300 mb-1">
                        Breadth (B)
                      </label>
                      <input
                        id="showroom-dim-b"
                        type="number"
                        step={inputStep}
                        disabled={resolvedDefaultDims ? !resolvedDefaultDims.allowResize : false}
                        value={displayB}
                        onChange={(e) => handleDimChange('widthM', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono font-bold bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label htmlFor="showroom-dim-h" className="block text-[10px] font-bold text-emerald-300 mb-1">
                        Height (H)
                      </label>
                      <input
                        id="showroom-dim-h"
                        type="number"
                        step={inputStep}
                        disabled={resolvedDefaultDims ? !resolvedDefaultDims.allowResize : false}
                        value={displayH}
                        onChange={(e) => handleDimChange('heightM', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono font-bold bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-400 disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {dimError && (
                    <p className="text-[11px] font-semibold text-rose-300 bg-rose-950/60 border border-rose-800 rounded-lg px-2 py-1">
                      {dimError}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-[10px] bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
                    <span className="text-slate-400">Occupied Floor Footprint</span>
                    <span data-testid="showroom-footprint-area" className="font-mono font-bold text-sky-300">
                      {formatArea(customDimsM.lengthM * customDimsM.widthM, unit)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                    <span>
                      Unit: <strong className="text-slate-200">{unit}</strong> · Resizes 3D geometry live
                    </span>
                    <button
                      type="button"
                      onClick={handleResetDimensions}
                      className="text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
                    >
                      Reset Original
                    </button>
                  </div>
                </div>

                {/* Product Photo Gallery */}
                {selectedProduct.images && selectedProduct.images.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      Product Photos ({selectedProduct.images.length})
                    </p>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {selectedProduct.images.map((img, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveImageIdx(idx)}
                          className={`w-16 h-16 rounded-lg bg-slate-800 p-1 border-2 shrink-0 flex items-center justify-center overflow-hidden cursor-pointer ${
                            activeImageIdx === idx ? 'border-sky-400' : 'border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {!failedImgUrls[img] ? (
                            <img
                              src={img}
                              alt={`${selectedProduct.name} view ${idx + 1}`}
                              onError={() => markImgFailed(img)}
                              className="w-full h-full object-contain bg-white rounded"
                            />
                          ) : (
                            <Box className="w-6 h-6 text-sky-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* E-Commerce & Planner Action Buttons */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handlePlaceInSetupPlanner(selectedProduct)}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Compass className="w-4 h-4" />
                    <span>Place in 3D Setup Planner</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    {selectedProduct.price > 0 && !selectedProduct.isQuotationOnly ? (
                      <button
                        type="button"
                        onClick={() => onAddToCart(selectedProduct, 1)}
                        className="col-span-2 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShoppingCart className="w-4 h-4" />
                        <span>Add to Cart</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        setEnquirySuccessId(null);
                        setEnquiryOpen(true);
                      }}
                      className="col-span-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Request Quotation for Custom Size</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleWishlist(selectedProduct)}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        isWishlisted
                          ? 'bg-rose-950/80 border-rose-500 text-rose-300'
                          : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-rose-400'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-rose-500 text-rose-400' : ''}`} />
                      <span>{isWishlisted ? 'Wishlisted' : 'Wishlist'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleCompare(selectedProduct)}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        isCompared
                          ? 'bg-sky-950/80 border-sky-500 text-sky-300'
                          : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-sky-400'
                      }`}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      <span>{isCompared ? 'Comparing' : 'Compare'}</span>
                    </button>
                  </div>
                </div>

                {/* Product Overview */}
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Overview</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {selectedProduct.description ||
                      selectedProduct.shortDescription ||
                      'Commercial-grade stainless steel equipment manufactured by KitchKraft Industries Pvt. Ltd.'}
                  </p>
                </div>

                {/* Technical Specifications from DB */}
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Technical Specifications
                  </h3>
                  {activeSpecs.length > 0 ? (
                    <dl className="divide-y divide-slate-800/80 text-xs">
                      {activeSpecs.map((spec) => (
                        <div key={spec.label} className="py-1.5 flex items-start justify-between gap-3">
                          <dt className="text-slate-400 shrink-0">{spec.label}</dt>
                          <dd className="text-slate-100 font-semibold text-right">{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Detailed specifications available on request from KitchKraft engineering team.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-xs text-slate-400">
                Select an equipment model from the left library to inspect it in 3D.
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Inline Request Quotation Modal */}
      {enquiryOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">Request Showroom Quotation</h3>
                <p className="text-xs text-slate-300 mt-0.5 truncate">
                  {selectedProduct.name} · L {formatLength(customDimsM.lengthM, unit)} × B{' '}
                  {formatLength(customDimsM.widthM, unit)} × H {formatLength(customDimsM.heightM, unit)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnquiryOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {enquirySuccessId ? (
              <div className="p-6 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <div>
                  <h4 className="text-base font-extrabold text-slate-900">Enquiry Registered</h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Reference ID: <span className="font-mono font-bold text-blue-700">{enquirySuccessId}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-2">
                    Our sales team at {settings.companyName} will prepare your formal quotation and reach out via phone or email.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEnquiryOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Return to 3D Showroom
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitEnquiry} className="p-5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={enquiryForm.name}
                      onChange={(e) => setEnquiryForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Company / Hotel Name</label>
                    <input
                      type="text"
                      value={enquiryForm.companyName}
                      onChange={(e) => setEnquiryForm((f) => ({ ...f, companyName: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      placeholder="Business name"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Mobile Number *</label>
                    <input
                      type="tel"
                      required
                      value={enquiryForm.phone}
                      onChange={(e) => setEnquiryForm((f) => ({ ...f, phone: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      placeholder="+91 98XXXXXXXX"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={enquiryForm.email}
                      onChange={(e) => setEnquiryForm((f) => ({ ...f, email: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      placeholder="name@company.com"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City &amp; State</label>
                  <input
                    type="text"
                    value={enquiryForm.city}
                    onChange={(e) => setEnquiryForm((f) => ({ ...f, city: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="e.g., Patna, Bihar"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Requirements / Quantity / Custom Size</label>
                  <textarea
                    rows={3}
                    value={enquiryForm.requirements}
                    onChange={(e) => setEnquiryForm((f) => ({ ...f, requirements: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="Specify required quantity, fuel type, or custom site dimensions..."
                  />
                </div>
                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEnquiryOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={enquirySubmitting}
                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{enquirySubmitting ? 'Submitting...' : 'Submit Enquiry'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
