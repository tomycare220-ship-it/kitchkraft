import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Copy,
  Grid,
  History,
  Info,
  Link2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  CustomShapeKind,
  KitchenPlannerDesign,
  KitchenType,
  PlacedEquipmentItem,
  PlannerCadAdminSettings,
  PlannerCustomShape,
  PlannerDesignVersionSnapshot,
  PlannerLayerConfig,
  PlannerLayerId,
  PlannerMaterialsConfig,
  PlannerShapePreset,
  PlannerSnapSettings,
  PlannerUnit,
  PlannerUtilityRoute,
  Product,
  RoomConfig,
  RoomCustomWall,
  RoomOpening,
  RoomPillar,
  RoomUtilityPoint,
  UserSession,
  UtilityPointType,
  UtilityRouteType,
  WallVisibilityState,
  WebsiteSettings,
} from '../types';
import {
  clamp,
  detectLayoutWarnings,
  EQUIPMENT_LIBRARY_GROUPS,
  formatLength,
  inferEquipmentArchetype,
  inferPlannerCategory,
  resolveEquipmentDimensionsM,
  roundTo,
  unitToMetres,
} from '../utils/plannerMath';
import {
  AlignmentAction,
  ARCHITECTURAL_CATALOG,
  ArchitecturalItemSpec,
  CadEntityRef,
  computeAlignmentDeltas,
  createHistoryState,
  DEFAULT_PLANNER_CAD_SETTINGS,
  DEFAULT_PLANNER_LAYERS,
  DEFAULT_SNAP_SETTINGS,
  getDefaultLayerIdForRoute,
  getDefaultLayerIdForUtilityPoint,
  getUtilityPointMeta,
  getUtilityStyle,
  inferCustomShapePresetDefaults,
  normalizePlannerLayers,
  PlannerActiveTool,
  PlannerCadSnapshot,
  PlannerHistoryState,
  pushHistorySnapshot,
  redoHistorySnapshot,
  runCadDesignValidation,
  snapOpeningToWall,
  undoHistorySnapshot,
} from '../utils/plannerCad';
import {
  export2DBlueprintPdf,
  exportCompleteProjectReportPdf,
  exportDataUrlPng,
  exportEquipmentListCsv,
} from '../utils/plannerExports';
import { api } from '../utils/api';
import { CanvasDragMovePayload, Planner2DCanvas, Planner2DCanvasHandle } from '../components/planner/Planner2DCanvas';
import { MoveEntity3DPatch, Planner3DViewport, Planner3DViewportHandle } from '../components/planner/Planner3DViewport';
import { PlannerTopToolbar } from '../components/planner/PlannerTopToolbar';
import { LeftLibraryTab, PlannerLeftLibraryPanel } from '../components/planner/PlannerLeftLibraryPanel';
import { PlannerRightPropertiesPanel, RightInspectorTab } from '../components/planner/PlannerRightPropertiesPanel';
import { PlannerBottomDrawer } from '../components/planner/PlannerBottomDrawer';
import { PlannerQuoteModal } from '../components/planner/PlannerQuoteModal';
import { CORE_FLOOR_FINISHES, ensureCoreFloorFinishes } from '../three/plannerFloorMaterials';
import {
  buildCirclePoints,
  buildEllipsePoints,
  buildRectanglePoints,
  DEFAULT_DRAWING_STYLE,
  distanceBetween,
  getDefaultStyleForTool,
} from '../utils/plannerDrawing';
import type { PlannerDrawing, PlannerDrawingStyle, PlannerDrawToolId } from '../types';

interface SetupPlannerViewProps {
  products: Product[];
  categories?: Category[];
  settings: WebsiteSettings;
  currentUser: UserSession | null;
  initialDesign?: KitchenPlannerDesign | null;
  initialProductToAdd?: Product | null;
  initialProductDimsM?: { lengthM: number; widthM: number; heightM: number } | null;
  embedded?: boolean;
  onRequireLogin: () => void;
  onNotify: (message: string, type?: 'success' | 'info' | 'error') => void;
  onOpenCustomerDesigns?: () => void;
}

const DEFAULT_MATERIALS: PlannerMaterialsConfig = {
  wallFinishes: [
    { id: 'wall-white-tile', name: 'Hygienic White Glazed Tile', colorHex: '#f4f6f8', roughness: 0.35, metalness: 0.05, pattern: 'tile' },
    { id: 'wall-warm-ivory', name: 'Warm Cream Commercial Plaster', colorHex: '#efe9dc', roughness: 0.65, metalness: 0.0, pattern: 'solid' },
    { id: 'wall-cool-grey', name: 'Industrial Cool Grey', colorHex: '#d5dde5', roughness: 0.55, metalness: 0.05, pattern: 'solid' },
    { id: 'wall-ss-cladding', name: 'SS-304 Brushed Cladding', colorHex: '#c7cfd8', roughness: 0.32, metalness: 0.72, pattern: 'steel' },
    { id: 'wall-slate-blue', name: 'Architectural Slate Accent', colorHex: '#475569', roughness: 0.6, metalness: 0.08, pattern: 'solid' },
  ],
  floorFinishes: CORE_FLOOR_FINISHES,
  defaultWallFinishId: 'wall-white-tile',
  defaultFloorFinishId: 'floor-antiskid-tile',
};

const DEFAULT_ROOM: RoomConfig = {
  lengthM: 6.096, // 20 ft
  widthM: 4.572, // 15 ft
  heightM: 3.048, // 10 ft
  openings: [
    {
      id: 'op-default-door',
      type: 'door',
      subType: 'single_door',
      wall: 'south',
      offsetM: 2.5,
      widthM: 1.05,
      heightM: 2.1,
      label: 'Main Entry Door',
    },
    {
      id: 'op-default-win',
      type: 'window',
      subType: 'sliding_window',
      wall: 'east',
      offsetM: 1.5,
      widthM: 1.4,
      heightM: 1.1,
      sillHeightM: 1.1,
      label: 'Service Window',
    },
  ],
  pillars: [],
  customWalls: [],
  utilities: [],
};

export const SetupPlannerView: React.FC<SetupPlannerViewProps> = ({
  products,
  categories = [],
  settings,
  currentUser,
  initialDesign,
  initialProductToAdd,
  initialProductDimsM,
  embedded = false,
  onRequireLogin,
  onNotify,
  onOpenCustomerDesigns,
}) => {
  const canvas2dRef = useRef<Planner2DCanvasHandle | null>(null);
  const viewport3dRef = useRef<Planner3DViewportHandle | null>(null);

  // Admin CAD Settings
  const [cadSettings, setCadSettings] = useState<PlannerCadAdminSettings>(DEFAULT_PLANNER_CAD_SETTINGS);

  // Project Metadata
  const [designId, setDesignId] = useState<string | undefined>(initialDesign?.id);
  const [designName, setDesignName] = useState<string>(initialDesign?.name || 'Commercial Kitchen Layout #1');
  const [kitchenType, setKitchenType] = useState<KitchenType>(initialDesign?.kitchenType || 'Restaurant Kitchen');
  const [unit, setUnit] = useState<PlannerUnit>(initialDesign?.unit || 'ft');
  const [versionHistory, setVersionHistory] = useState<PlannerDesignVersionSnapshot[]>(initialDesign?.versionHistory || []);

  // Single Source of Truth CAD Snapshot + Undo/Redo History Stack
  const [history, setHistory] = useState<PlannerHistoryState>(() =>
    createHistoryState({
      room: initialDesign?.room || DEFAULT_ROOM,
      items: initialDesign?.items || [],
      customShapes: initialDesign?.customShapes || [],
      utilityRoutes: initialDesign?.utilityRoutes || [],
      drawings: initialDesign?.drawings || [],
      layers: normalizePlannerLayers(initialDesign?.layers),
    })
  );

  const { room, items, customShapes, utilityRoutes, layers } = history.present;
  const drawings = history.present.drawings || [];

  // Selection, Clipboard, Active CAD Tool, Snap
  const [selectedRefs, setSelectedRefs] = useState<CadEntityRef[]>([]);
  const [clipboardShapes, setClipboardShapes] = useState<PlannerCustomShape[]>([]);
  const [activeTool, setActiveTool] = useState<PlannerActiveTool>('select');
  const [activeShapeKind, setActiveShapeKind] = useState<CustomShapeKind>('rectangle');
  const [activeRouteType, setActiveRouteType] = useState<UtilityRouteType>('gas_line');
  const [snapSettings, setSnapSettings] = useState<PlannerSnapSettings>(
    initialDesign?.snapSettings || DEFAULT_SNAP_SETTINGS
  );

  // Professional CAD Drawing Pen state
  const [activeDrawTool, setActiveDrawTool] = useState<PlannerDrawToolId | null>(null);
  const [drawingStyle, setDrawingStyle] = useState<PlannerDrawingStyle>(DEFAULT_DRAWING_STYLE);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [drawingNumeric, setDrawingNumeric] = useState<{
    length: number | '';
    width: number | '';
    radius: number | '';
    diameter: number | '';
    angle: number | '';
    wallThicknessMm: number | '';
    offsetDistance: number | '';
    height: number | '';
    sides: number | '';
  }>({
    length: '',
    width: '',
    radius: '',
    diameter: '',
    angle: '',
    wallThicknessMm: 120,
    offsetDistance: '',
    height: '',
    sides: 6,
  });

  // Materials & Visual Controls
  const [materials, setMaterials] = useState<PlannerMaterialsConfig>(DEFAULT_MATERIALS);
  const [wallFinishId, setWallFinishId] = useState<string>(
    initialDesign?.wallFinishId || DEFAULT_MATERIALS.defaultWallFinishId
  );
  const [floorFinishId, setFloorFinishId] = useState<string>(
    initialDesign?.floorFinishId || DEFAULT_MATERIALS.defaultFloorFinishId
  );
  const [wallVisibility, setWallVisibility] = useState<WallVisibilityState>({
    north: true,
    south: true,
    east: true,
    west: true,
    autoCutaway: true,
  });

  // Workspace UI
  const [viewMode, setViewMode] = useState<'split' | '2d' | '3d'>('split');
  const [leftTab, setLeftTab] = useState<LeftLibraryTab>('site');
  const [rightTab, setRightTab] = useState<RightInspectorTab>('properties');
  const [equipSearch, setEquipSearch] = useState<string>('');
  const [equipCatFilter, setEquipCatFilter] = useState<string>('all');

  // Save / Auto-save / Saved Designs / Modals
  const [savedDesigns, setSavedDesigns] = useState<KitchenPlannerDesign[]>([]);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState<boolean>(false);
  const [savingDesign, setSavingDesign] = useState<boolean>(false);
  const [sharingDesign, setSharingDesign] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(initialDesign?.updatedAt || null);
  const [pendingDeleteConfirm, setPendingDeleteConfirm] = useState<CadEntityRef[] | null>(null);
  const [quoteModalOpen, setQuoteModalOpen] = useState<boolean>(false);
  const [quoteSnapshots, setQuoteSnapshots] = useState<{ layout2d?: string; preview3d?: string }>({});

  // Role permissions from Super Admin CAD Settings
  const isSuperAdmin = currentUser?.role === 'super_admin' || currentUser?.role === 'admin';
  const canEdit = useMemo(() => {
    if (!currentUser || currentUser.role === 'customer' || isSuperAdmin) return true;
    if (currentUser.role === 'sales_manager') return cadSettings.rolePermissions.sales_manager.canEditProjects;
    if (currentUser.role === 'accountant') return cadSettings.rolePermissions.accountant.canEditProjects;
    return true;
  }, [currentUser, isSuperAdmin, cadSettings]);

  const canSave = useMemo(() => {
    if (!currentUser || currentUser.role === 'customer' || isSuperAdmin) return true;
    if (currentUser.role === 'sales_manager') return cadSettings.rolePermissions.sales_manager.canSaveProjects;
    if (currentUser.role === 'accountant') return cadSettings.rolePermissions.accountant.canSaveProjects;
    return true;
  }, [currentUser, isSuperAdmin, cadSettings]);

  // Snapshot mutation helpers (pushHistory for discrete actions, replacePresent for continuous drags)
  const commitSnapshot = useCallback((updater: (prev: PlannerCadSnapshot) => PlannerCadSnapshot) => {
    setHistory((h) => pushHistorySnapshot(h, updater(h.present)));
    setHasUnsavedChanges(true);
  }, []);

  const pushCurrentToHistory = useCallback(() => {
    setHistory((h) => ({
      past: [...h.past, JSON.parse(JSON.stringify(h.present))].slice(-60),
      present: h.present,
      future: [],
    }));
  }, []);

  const updatePresentOnly = useCallback((updater: (prev: PlannerCadSnapshot) => PlannerCadSnapshot) => {
    setHistory((h) => ({
      ...h,
      present: updater(h.present),
    }));
    setHasUnsavedChanges(true);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => undoHistorySnapshot(h));
    setHasUnsavedChanges(true);
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => redoHistorySnapshot(h));
    setHasUnsavedChanges(true);
  }, []);

  // ==========================================
  // DRAWING PEN HANDLERS
  // ==========================================
  const selectedDrawing = useMemo(
    () => drawings.find((d) => d.id === selectedDrawingId) || null,
    [drawings, selectedDrawingId]
  );

  const handleSelectDrawTool = useCallback(
    (tool: PlannerDrawToolId) => {
      if (!canEdit) return;
      setActiveDrawTool((prev) => (prev === tool ? null : tool));
      setActiveTool('select');
      setDrawingStyle(getDefaultStyleForTool(tool));
      setSelectedRefs([]);
      setSelectedDrawingId(null);
    },
    [canEdit]
  );

  const handleAddDrawing = useCallback(
    (drawing: PlannerDrawing) => {
      if (!canEdit) return;
      commitSnapshot((prev) => ({
        ...prev,
        drawings: [...(prev.drawings || []), drawing],
      }));
      setSelectedDrawingId(drawing.id);
    },
    [canEdit, commitSnapshot]
  );

  const handleUpdateDrawing = useCallback(
    (drawingId: string, patch: Partial<PlannerDrawing>) => {
      if (!canEdit) return;
      commitSnapshot((prev) => ({
        ...prev,
        drawings: (prev.drawings || []).map((d) => (d.id === drawingId ? { ...d, ...patch } : d)),
      }));
    },
    [canEdit, commitSnapshot]
  );

  const handleDeleteDrawing = useCallback(
    (drawingId: string) => {
      if (!canEdit) return;
      commitSnapshot((prev) => ({
        ...prev,
        drawings: (prev.drawings || []).filter((d) => d.id !== drawingId),
      }));
      if (selectedDrawingId === drawingId) setSelectedDrawingId(null);
    },
    [canEdit, commitSnapshot, selectedDrawingId]
  );

  const handleDuplicateDrawing = useCallback(() => {
    if (!canEdit || !selectedDrawing) return;
    const offset = 0.3;
    const copy: PlannerDrawing = {
      ...JSON.parse(JSON.stringify(selectedDrawing)),
      id: `drw-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      points: selectedDrawing.points.map((p) => ({ xM: p.xM + offset, zM: p.zM + offset })),
      centerXM: selectedDrawing.centerXM !== undefined ? selectedDrawing.centerXM + offset : undefined,
      centerZM: selectedDrawing.centerZM !== undefined ? selectedDrawing.centerZM + offset : undefined,
      locked: false,
    };
    commitSnapshot((prev) => ({ ...prev, drawings: [...(prev.drawings || []), copy] }));
    setSelectedDrawingId(copy.id);
  }, [canEdit, selectedDrawing, commitSnapshot]);

  const handleToggleLockDrawing = useCallback(() => {
    if (!selectedDrawing) return;
    handleUpdateDrawing(selectedDrawing.id, { locked: !selectedDrawing.locked });
  }, [selectedDrawing, handleUpdateDrawing]);

  const handleRotateDrawing = useCallback(() => {
    if (!selectedDrawing) return;
    const cx = selectedDrawing.centerXM ?? selectedDrawing.points.reduce((s, p) => s + p.xM, 0) / Math.max(1, selectedDrawing.points.length);
    const cz = selectedDrawing.centerZM ?? selectedDrawing.points.reduce((s, p) => s + p.zM, 0) / Math.max(1, selectedDrawing.points.length);
    const rad = (15 * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rotatePt = (p: { xM: number; zM: number }) => {
      const dx = p.xM - cx;
      const dz = p.zM - cz;
      return { xM: Math.round((cx + dx * cos - dz * sin) * 10000) / 10000, zM: Math.round((cz + dx * sin + dz * cos) * 10000) / 10000 };
    };
    handleUpdateDrawing(selectedDrawing.id, {
      points: selectedDrawing.points.map(rotatePt),
      rotationDeg: (selectedDrawing.rotationDeg || 0) + 15,
      startAngleDeg: selectedDrawing.startAngleDeg !== undefined ? selectedDrawing.startAngleDeg + 15 : undefined,
      endAngleDeg: selectedDrawing.endAngleDeg !== undefined ? selectedDrawing.endAngleDeg + 15 : undefined,
    });
  }, [selectedDrawing, handleUpdateDrawing]);

  const handleToggleExtrudeDrawing = useCallback(() => {
    if (!selectedDrawing) return;
    handleUpdateDrawing(selectedDrawing.id, { extruded3D: !selectedDrawing.extruded3D });
  }, [selectedDrawing, handleUpdateDrawing]);

  // Apply numeric exact-dimension inputs to selected drawing or future tool use
  const handleApplyNumeric = useCallback(() => {
    if (!canEdit) return;
    if (!selectedDrawing || !activeDrawTool) {
      onNotify('Select a drawing to edit, or enter dimensions before drawing.', 'info');
      return;
    }
    const n = drawingNumeric;
    const patch: Partial<PlannerDrawing> = {};
    if (selectedDrawing.kind === 'circle' && (n.radius !== '' || n.diameter !== '')) {
      const r = n.diameter !== '' ? unitToMetres(Number(n.diameter), unit) / 2 : unitToMetres(Number(n.radius), unit);
      if (r > 0) {
        patch.radiusM = r;
        patch.points = buildCirclePoints({ xM: selectedDrawing.centerXM ?? 0, zM: selectedDrawing.centerZM ?? 0 }, r);
      }
    } else if (selectedDrawing.kind === 'ellipse' && (n.length !== '' || n.width !== '')) {
      const rx = n.length !== '' ? unitToMetres(Number(n.length), unit) / 2 : (selectedDrawing.radiusXM ?? 0.5);
      const rz = n.width !== '' ? unitToMetres(Number(n.width), unit) / 2 : (selectedDrawing.radiusZM ?? 0.5);
      patch.radiusXM = rx;
      patch.radiusZM = rz;
      patch.points = buildEllipsePoints({ xM: selectedDrawing.centerXM ?? 0, zM: selectedDrawing.centerZM ?? 0 }, rx, rz);
    } else if ((selectedDrawing.kind === 'rectangle' || selectedDrawing.kind === 'polygon') && (n.length !== '' || n.width !== '')) {
      const b = selectedDrawing.points.reduce(
        (acc, p) => ({ minX: Math.min(acc.minX, p.xM), maxX: Math.max(acc.maxX, p.xM), minZ: Math.min(acc.minZ, p.zM), maxZ: Math.max(acc.maxZ, p.zM) }),
        { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
      );
      const w = n.length !== '' ? unitToMetres(Number(n.length), unit) : Math.max(0.05, b.maxX - b.minX);
      const h = n.width !== '' ? unitToMetres(Number(n.width), unit) : Math.max(0.05, b.maxZ - b.minZ);
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      patch.points = buildRectanglePoints({ xM: cx - w / 2, zM: cz - h / 2 }, { xM: cx + w / 2, zM: cz + h / 2 });
    } else if (selectedDrawing.kind === 'line' || selectedDrawing.kind === 'dimension' || selectedDrawing.kind === 'centerline' || selectedDrawing.kind === 'guideline' || selectedDrawing.kind === 'wall') {
      if (selectedDrawing.points.length >= 2) {
        const a = selectedDrawing.points[0];
        const b = selectedDrawing.points[selectedDrawing.points.length - 1];
        const len = n.length !== '' ? unitToMetres(Number(n.length), unit) : distanceBetween(a, b);
        const angDeg = n.angle !== '' ? Number(n.angle) : (Math.atan2(b.zM - a.zM, b.xM - a.xM) * 180) / Math.PI;
        const rad = (angDeg * Math.PI) / 180;
        patch.points = [a, { xM: Math.round((a.xM + Math.cos(rad) * len) * 10000) / 10000, zM: Math.round((a.zM + Math.sin(rad) * len) * 10000) / 10000 }];
      }
      if (n.height !== '') patch.heightM = unitToMetres(Number(n.height), unit);
    }
    if (selectedDrawing.kind === 'wall') {
      if (n.wallThicknessMm !== '') patch.thicknessM = Number(n.wallThicknessMm) / 1000;
      if (n.height !== '') patch.heightM = unitToMetres(Number(n.height), unit);
    }
    if (Object.keys(patch).length === 0) {
      onNotify('No matching numeric field for the selected drawing.', 'info');
      return;
    }
    handleUpdateDrawing(selectedDrawing.id, patch);
    onNotify('Applied exact numeric dimensions.', 'success');
  }, [canEdit, selectedDrawing, activeDrawTool, drawingNumeric, unit, handleUpdateDrawing, onNotify]);

  // Global keyboard shortcuts for Drawing Pen: Ctrl+Z/Y, Delete
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) handleRedo();
        else handleUndo();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        handleRedo();
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedDrawingId && !activeDrawTool) {
        ev.preventDefault();
        handleDeleteDrawing(selectedDrawingId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleDeleteDrawing, selectedDrawingId, activeDrawTool]);

  // Load Materials & Super Admin CAD Settings on mount
  useEffect(() => {
    api
      .getPlannerMaterials()
      .then((m) => {
        if (m && m.wallFinishes?.length && m.floorFinishes?.length) {
          const hydratedFloorFinishes = ensureCoreFloorFinishes(m.floorFinishes);
          setMaterials({ ...m, floorFinishes: hydratedFloorFinishes });
          if (!initialDesign) {
            setWallFinishId(m.defaultWallFinishId || m.wallFinishes[0].id);
            const defaultFloor = hydratedFloorFinishes.some((f) => f.id === m.defaultFloorFinishId)
              ? m.defaultFloorFinishId
              : hydratedFloorFinishes[0].id;
            setFloorFinishId(defaultFloor);
          }
        }
      })
      .catch(() => {});

    api
      .getPlannerCadSettings()
      .then((s) => {
        if (s) {
          setCadSettings(s);
          if (!initialDesign) {
            if (s.defaultUnit) setUnit(s.defaultUnit);
            if (s.defaultSnapSettings) {
              setSnapSettings({ ...s.defaultSnapSettings, gridSizeM: s.defaultGridSizeM || s.defaultSnapSettings.gridSizeM });
            }
            if (s.layerDefaults?.length) {
              setHistory((h) => ({
                ...h,
                present: { ...h.present, layers: normalizePlannerLayers(s.layerDefaults) },
              }));
            }
          }
        }
      })
      .catch(() => {});
  }, [initialDesign]);

  useEffect(() => {
    if (!currentUser) {
      setSavedDesigns([]);
      return;
    }
    api
      .getCustomerPlannerDesigns()
      .then((list) => setSavedDesigns(list))
      .catch(() => {});
  }, [currentUser?.id]);

  // Hydrate when initialDesign changes
  useEffect(() => {
    if (!initialDesign) return;
    setDesignId(initialDesign.id);
    setDesignName(initialDesign.name);
    setKitchenType(initialDesign.kitchenType);
    setUnit(initialDesign.unit);
    setVersionHistory(initialDesign.versionHistory || []);
    setHistory(
      createHistoryState({
        room: { ...DEFAULT_ROOM, ...initialDesign.room, customWalls: initialDesign.room.customWalls || [] },
        items: initialDesign.items || [],
        customShapes: initialDesign.customShapes || [],
        utilityRoutes: initialDesign.utilityRoutes || [],
        drawings: initialDesign.drawings || [],
        layers: normalizePlannerLayers(initialDesign.layers),
      })
    );
    if (initialDesign.snapSettings) setSnapSettings(initialDesign.snapSettings);
    setWallFinishId(initialDesign.wallFinishId || DEFAULT_MATERIALS.defaultWallFinishId);
    setFloorFinishId(initialDesign.floorFinishId || DEFAULT_MATERIALS.defaultFloorFinishId);
    setSelectedRefs([]);
    setHasUnsavedChanges(false);
    setLastSavedAt(initialDesign.updatedAt || null);
  }, [initialDesign?.id]);

  // Dynamic KitchKraft Equipment Library
  const plannerLibraryProducts = useMemo(() => {
    return products
      .filter((p) => !p.archived && p.visibility !== 'Unpublished' && p.visibility !== 'Draft' && p.plannerEnabled !== false)
      .sort((a, b) => {
        const hasAdminA = typeof a.showroomOrder === 'number';
        const hasAdminB = typeof b.showroomOrder === 'number';
        if (hasAdminA && hasAdminB && a.showroomOrder !== b.showroomOrder) return (a.showroomOrder as number) - (b.showroomOrder as number);
        if (hasAdminA !== hasAdminB) return hasAdminA ? -1 : 1;
        const grpA = EQUIPMENT_LIBRARY_GROUPS.indexOf(inferPlannerCategory(a) as any);
        const grpB = EQUIPMENT_LIBRARY_GROUPS.indexOf(inferPlannerCategory(b) as any);
        if (grpA !== grpB) return (grpA === -1 ? 99 : grpA) - (grpB === -1 ? 99 : grpB);
        return a.name.localeCompare(b.name);
      })
      .map((product) => ({
        product,
        plannerCategory: inferPlannerCategory(product),
        resolvedDims: resolveEquipmentDimensionsM(product),
      }));
  }, [products]);

  const plannerCategories = useMemo(() => {
    const counts = new Map<string, number>();
    plannerLibraryProducts.forEach((e) => counts.set(e.plannerCategory, (counts.get(e.plannerCategory) || 0) + 1));
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [plannerLibraryProducts]);

  const filteredLibrary = useMemo(() => {
    const q = equipSearch.trim().toLowerCase();
    return plannerLibraryProducts.filter(({ product, plannerCategory }) => {
      if (equipCatFilter !== 'all' && plannerCategory !== equipCatFilter) return false;
      if (q) {
        return `${product.name} ${product.sku} ${product.categoryName} ${plannerCategory}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [plannerLibraryProducts, equipCatFilter, equipSearch]);

  // Validation Engines
  const warnings = useMemo(() => detectLayoutWarnings(room, items), [room, items]);
  const cadValidation = useMemo(
    () => runCadDesignValidation(history.present, cadSettings.validationRules),
    [history.present, cadSettings.validationRules]
  );

  const activeWallFinish = useMemo(
    () => materials.wallFinishes.find((f) => f.id === wallFinishId) || materials.wallFinishes[0],
    [materials.wallFinishes, wallFinishId]
  );
  const activeFloorFinish = useMemo(
    () => materials.floorFinishes.find((f) => f.id === floorFinishId) || materials.floorFinishes[0],
    [materials.floorFinishes, floorFinishId]
  );

  const selectedEquipmentId = useMemo(
    () => selectedRefs.find((r) => r.kind === 'equipment')?.id || null,
    [selectedRefs]
  );

  // Place KitchKraft Equipment
  const handlePlaceProduct = useCallback(
    (product: Product, dropPos?: { xM: number; zM: number }, overrideDimsM?: { lengthM: number; widthM: number; heightM: number } | null) => {
      if (!canEdit) return;
      const resolved = resolveEquipmentDimensionsM(product);
      const archetype = inferEquipmentArchetype(product);
      const lengthM = overrideDimsM?.lengthM ?? resolved.lengthM;
      const widthM = overrideDimsM?.widthM ?? resolved.widthM;
      const heightM = overrideDimsM?.heightM ?? resolved.heightM;

      // Smart non-overlapping placement along rows when clicked from library
      let defaultX = dropPos ? dropPos.xM : lengthM / 2 + 0.25;
      let defaultZ = dropPos ? dropPos.zM : widthM / 2 + 0.25;
      if (!dropPos) {
        const occupied = [
          ...items.map((it) => ({
            minX: it.xM - it.lengthM / 2 - 0.12,
            maxX: it.xM + it.lengthM / 2 + 0.12,
            minZ: it.zM - it.widthM / 2 - 0.12,
            maxZ: it.zM + it.widthM / 2 + 0.12,
          })),
          ...customShapes.map((sh) => ({
            minX: sh.xM - sh.lengthM / 2 - 0.12,
            maxX: sh.xM + sh.lengthM / 2 + 0.12,
            minZ: sh.zM - sh.widthM / 2 - 0.12,
            maxZ: sh.zM + sh.widthM / 2 + 0.12,
          })),
        ];
        const minX = lengthM / 2 + 0.2;
        const maxX = Math.max(minX, room.lengthM - lengthM / 2 - 0.2);
        const minZ = widthM / 2 + 0.2;
        const maxZ = Math.max(minZ, room.widthM - widthM / 2 - 0.2);
        let found = false;
        for (let cz = minZ; cz <= maxZ + 0.01 && !found; cz += 0.45) {
          for (let cx = minX; cx <= maxX + 0.01 && !found; cx += 0.45) {
            const xC = clamp(cx, minX, maxX);
            const zC = clamp(cz, minZ, maxZ);
            const clashes = occupied.some(
              (b) =>
                xC - lengthM / 2 < b.maxX &&
                xC + lengthM / 2 > b.minX &&
                zC - widthM / 2 < b.maxZ &&
                zC + widthM / 2 > b.minZ
            );
            if (!clashes) {
              defaultX = xC;
              defaultZ = zC;
              found = true;
            }
          }
        }
      }
      defaultX = clamp(defaultX, lengthM / 2 + 0.1, Math.max(lengthM / 2 + 0.1, room.lengthM - lengthM / 2 - 0.1));
      defaultZ = clamp(defaultZ, widthM / 2 + 0.1, Math.max(widthM / 2 + 0.1, room.widthM - widthM / 2 - 0.1));

      const placed: PlacedEquipmentItem = {
        id: `eq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        categoryId: product.categoryId,
        categoryName: product.categoryName,
        plannerCategory: inferPlannerCategory(product),
        xM: roundTo(defaultX, 2),
        zM: roundTo(defaultZ, 2),
        elevationM: 0,
        lengthM,
        widthM,
        heightM,
        originalLengthM: resolved.lengthM,
        originalWidthM: resolved.widthM,
        originalHeightM: resolved.heightM,
        minLengthM: resolved.minLengthM,
        maxLengthM: resolved.maxLengthM,
        minWidthM: resolved.minWidthM,
        maxWidthM: resolved.maxWidthM,
        minHeightM: resolved.minHeightM,
        maxHeightM: resolved.maxHeightM,
        rotationDeg: 0,
        allowResize: resolved.allowResize,
        allowRotate: resolved.allowRotate,
        allowDuplicate: resolved.allowDuplicate,
        dimensionsVerified: resolved.dimensionsVerified,
        operatingClearanceM: resolved.operatingClearanceM,
        dimensionSource: overrideDimsM ? 'user' : resolved.source,
        imageUrl: product.images?.[0],
        model3dUrl: product.model3dUrl,
        model3dArchetype: archetype,
        price: product.price || 0,
        isQuotationOnly: product.isQuotationOnly,
        layerId: 'kitchen_equipment',
      };

      commitSnapshot((prev) => ({ ...prev, items: [...prev.items, placed] }));
      setSelectedRefs([{ kind: 'equipment', id: placed.id }]);
      setRightTab('properties');
      onNotify(`Placed "${product.name}" in layout.`, 'success');
    },
    [canEdit, items, customShapes, room.lengthM, room.widthM, commitSnapshot, onNotify]
  );

  // Place product carried over from Explore 3D Equipment tab
  const addedInitialRef = useRef<string | null>(null);
  useEffect(() => {
    const key = initialProductToAdd
      ? `${initialProductToAdd.id}-${initialProductDimsM?.lengthM || ''}-${initialProductDimsM?.widthM || ''}-${initialProductDimsM?.heightM || ''}`
      : null;
    if (initialProductToAdd && key && addedInitialRef.current !== key) {
      addedInitialRef.current = key;
      handlePlaceProduct(initialProductToAdd, undefined, initialProductDimsM);
    }
  }, [initialProductToAdd?.id, initialProductDimsM?.lengthM, initialProductDimsM?.widthM, initialProductDimsM?.heightM]);

  // Insert Architectural Element
  const handleInsertArchitectural = (spec: ArchitecturalItemSpec, atPos?: { xM: number; zM: number }) => {
    if (!canEdit) return;
    if (spec.wallType === 'custom') {
      setActiveTool('draw_wall');
      onNotify('Click start and end points on the 2D plan to draw a custom wall.', 'info');
      return;
    }

    if (spec.openingType) {
      const baseOp: RoomOpening = {
        id: `op-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        type: spec.openingType,
        subType: spec.openingSubType,
        wall: spec.openingType === 'door' ? 'south' : 'north',
        offsetM: roundTo(Math.max(0.3, room.lengthM / 2 - spec.defaultWidthM / 2), 2),
        widthM: spec.defaultWidthM,
        heightM: spec.defaultHeightM,
        sillHeightM: spec.defaultElevationM,
        label: spec.label,
        layerId: 'doors_windows',
      };
      if (atPos) {
        const snapped = snapOpeningToWall(room, atPos.xM, atPos.zM, baseOp, snapSettings, false);
        baseOp.wall = snapped.wall;
        baseOp.offsetM = snapped.offsetM;
      }
      commitSnapshot((prev) => ({
        ...prev,
        room: { ...prev.room, openings: [...(prev.room.openings || []), baseOp] },
      }));
      setSelectedRefs([{ kind: 'opening', id: baseOp.id }]);
      setRightTab('properties');
      onNotify(`Added ${spec.label} (drag along wall in 2D or 3D to position).`, 'success');
      return;
    }

    if (spec.pillarKind) {
      const p: RoomPillar = {
        id: `pil-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        kind: spec.pillarKind,
        shape: spec.pillarShape || 'square',
        xM: roundTo(atPos?.xM ?? room.lengthM * 0.5, 2),
        zM: roundTo(atPos?.zM ?? room.widthM * 0.5, 2),
        widthM: spec.defaultWidthM,
        depthM: spec.defaultDepthM,
        heightM: spec.defaultHeightM,
        elevationM: spec.defaultElevationM,
        rotationDeg: 0,
        label: spec.label,
        layerId: 'pillars_beams',
      };
      commitSnapshot((prev) => ({
        ...prev,
        room: { ...prev.room, pillars: [...(prev.room.pillars || []), p] },
      }));
      setSelectedRefs([{ kind: 'pillar', id: p.id }]);
      setRightTab('properties');
      onNotify(`Added ${spec.label}.`, 'success');
      return;
    }

    if (spec.wallType) {
      const cx = atPos?.xM ?? room.lengthM * 0.5;
      const cz = atPos?.zM ?? room.widthM * 0.5;
      const half = spec.defaultWidthM / 2;
      const wall: RoomCustomWall = {
        id: `wall-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        wallType: spec.wallType,
        x1M: roundTo(clamp(cx - half, 0.2, room.lengthM - 0.2), 2),
        z1M: roundTo(clamp(cz, 0.2, room.widthM - 0.2), 2),
        x2M: roundTo(clamp(cx + half, 0.2, room.lengthM - 0.2), 2),
        z2M: roundTo(clamp(cz, 0.2, room.widthM - 0.2), 2),
        thicknessM: spec.defaultDepthM,
        heightM: spec.defaultHeightM,
        elevationM: 0,
        label: spec.label,
        layerId: 'walls_structure',
      };
      commitSnapshot((prev) => ({
        ...prev,
        room: { ...prev.room, customWalls: [...(prev.room.customWalls || []), wall] },
      }));
      setSelectedRefs([{ kind: 'customWall', id: wall.id }]);
      setRightTab('properties');
      onNotify(`Added ${spec.label}.`, 'success');
    }
  };

  // Insert Utility Point
  const handleInsertUtilityPoint = (type: UtilityPointType, atPos?: { xM: number; zM: number }) => {
    if (!canEdit) return;
    const meta = getUtilityPointMeta(type);
    const count = (room.utilities || []).filter((u) => u.type === type).length;
    const pt: RoomUtilityPoint = {
      id: `ut-${type}-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      type,
      xM: roundTo(atPos?.xM ?? clamp(0.8 + count * 0.65, 0.4, room.lengthM - 0.4), 2),
      zM: roundTo(atPos?.zM ?? (meta.mount === 'wall' ? 0.35 : room.widthM * 0.45), 2),
      elevationM: meta.defaultElevationM,
      diameterMm: meta.defaultDiameterMm,
      label: `${meta.shortTag} ${count + 1}`,
      layerId: meta.layerId,
    };
    commitSnapshot((prev) => ({
      ...prev,
      room: { ...prev.room, utilities: [...(prev.room.utilities || []), pt] },
    }));
    setSelectedRefs([{ kind: 'utilityPoint', id: pt.id }]);
    setRightTab('properties');
    onNotify(`Placed ${meta.label}.`, 'success');
  };

  // Insert Custom Shape (smart non-overlapping placement when inserted via click)
  const handleInsertCustomShape = (preset: PlannerShapePreset, atPos?: { xM: number; zM: number; lengthM?: number; widthM?: number; points?: Array<{ xM: number; zM: number }> }) => {
    if (!canEdit) return;
    const lenM = atPos?.lengthM ?? preset.lengthM;
    const widM = atPos?.widthM ?? preset.widthM;
    let placeX = atPos?.xM ?? room.lengthM * 0.5;
    let placeZ = atPos?.zM ?? room.widthM * 0.55;
    if (!atPos) {
      const occupied = [
        ...customShapes.map((sh) => ({
          minX: sh.xM - sh.lengthM / 2 - 0.18,
          maxX: sh.xM + sh.lengthM / 2 + 0.18,
          minZ: sh.zM - sh.widthM / 2 - 0.18,
          maxZ: sh.zM + sh.widthM / 2 + 0.18,
        })),
        ...items.map((it) => ({
          minX: it.xM - it.lengthM / 2 - 0.18,
          maxX: it.xM + it.lengthM / 2 + 0.18,
          minZ: it.zM - it.widthM / 2 - 0.18,
          maxZ: it.zM + it.widthM / 2 + 0.18,
        })),
      ];
      const minX = lenM / 2 + 0.25;
      const maxX = Math.max(minX, room.lengthM - lenM / 2 - 0.25);
      const minZ = Math.min(maxX > 0 ? room.widthM * 0.42 : widM / 2 + 0.25, Math.max(widM / 2 + 0.25, room.widthM - widM / 2 - 0.25));
      const maxZ = Math.max(widM / 2 + 0.25, room.widthM - widM / 2 - 0.25);
      let placedFree = false;
      for (let cz = minZ; cz <= maxZ + 0.01 && !placedFree; cz += 0.45) {
        for (let cx = minX; cx <= maxX + 0.01 && !placedFree; cx += 0.45) {
          const xC = clamp(cx, minX, maxX);
          const zC = clamp(cz, widM / 2 + 0.25, maxZ);
          const clashes = occupied.some(
            (b) =>
              xC - lenM / 2 < b.maxX &&
              xC + lenM / 2 > b.minX &&
              zC - widM / 2 < b.maxZ &&
              zC + widM / 2 > b.minZ
          );
          if (!clashes) {
            placeX = xC;
            placeZ = zC;
            placedFree = true;
          }
        }
      }
    }
    const shape: PlannerCustomShape = {
      id: `shp-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      name: preset.name,
      shapeType: preset.shapeType,
      xM: roundTo(clamp(placeX, lenM / 2 + 0.1, Math.max(lenM / 2 + 0.1, room.lengthM - lenM / 2 - 0.1)), 2),
      zM: roundTo(clamp(placeZ, widM / 2 + 0.1, Math.max(widM / 2 + 0.1, room.widthM - widM / 2 - 0.1)), 2),
      elevationM: preset.elevationM || 0,
      lengthM: lenM,
      widthM: widM,
      heightM: preset.heightM,
      rotationDeg: 0,
      points: atPos?.points,
      material: preset.material,
      fillColor: preset.fillColor,
      strokeColor: preset.strokeColor,
      description: preset.description,
      layerId: 'custom_shapes',
    };
    commitSnapshot((prev) => ({
      ...prev,
      customShapes: [...prev.customShapes, shape],
    }));
    setSelectedRefs([{ kind: 'customShape', id: shape.id }]);
    setRightTab('properties');
    onNotify(`Added custom shape "${shape.name}".`, 'success');
  };

  // Create Utility Route from 2D cursor drawing
  const handleCreateUtilityRoute = (routeType: UtilityRouteType, points: Array<{ xM: number; zM: number }>) => {
    if (!canEdit || points.length < 2) return;
    const style = getUtilityStyle(routeType, cadSettings.utilityStyles);
    const count = utilityRoutes.filter((r) => r.routeType === routeType).length;
    const route: PlannerUtilityRoute = {
      id: `rt-${routeType}-${Date.now()}`,
      routeType,
      name: `${style.label} #${count + 1}`,
      points,
      elevationM: style.defaultElevationM,
      diameterMm: style.defaultDiameterMm,
      ductWidthMm: style.defaultDuctWidthMm,
      ductHeightMm: style.defaultDuctHeightMm,
      slopePercent: routeType === 'drainage' ? 1.5 : undefined,
      colorHex: style.colorHex,
      lineStyle: style.lineStyle,
      showArrows: true,
      showLabel: true,
      layerId: style.layerId,
    };
    commitSnapshot((prev) => ({
      ...prev,
      utilityRoutes: [...prev.utilityRoutes, route],
    }));
    setSelectedRefs([{ kind: 'utilityRoute', id: route.id }]);
    setActiveTool('select');
    setRightTab('properties');
    onNotify(`Created ${route.name} with ${points.length} points.`, 'success');
  };

  // Continuous drag updates from 2D Canvas (single & multi-select)
  const handleMoveEntities2D = ({ deltas }: CanvasDragMovePayload) => {
    if (!canEdit) return;
    updatePresentOnly((prev) => {
      let nextItems = prev.items;
      let nextShapes = prev.customShapes;
      let nextOpenings = prev.room.openings || [];
      let nextPillars = prev.room.pillars || [];
      let nextWalls = prev.room.customWalls || [];
      let nextUtils = prev.room.utilities || [];

      for (const d of deltas) {
        if (d.ref.kind === 'equipment' && d.xM !== undefined && d.zM !== undefined) {
          nextItems = nextItems.map((it) => (it.id === d.ref.id ? { ...it, xM: d.xM!, zM: d.zM! } : it));
        } else if (d.ref.kind === 'customShape' && d.xM !== undefined && d.zM !== undefined) {
          nextShapes = nextShapes.map((s) => (s.id === d.ref.id ? { ...s, xM: d.xM!, zM: d.zM! } : s));
        } else if (d.ref.kind === 'pillar' && d.xM !== undefined && d.zM !== undefined) {
          nextPillars = nextPillars.map((p) => (p.id === d.ref.id ? { ...p, xM: d.xM!, zM: d.zM! } : p));
        } else if (d.ref.kind === 'utilityPoint' && d.xM !== undefined && d.zM !== undefined) {
          nextUtils = nextUtils.map((u) => (u.id === d.ref.id ? { ...u, xM: d.xM!, zM: d.zM! } : u));
        } else if (d.ref.kind === 'opening' && d.wall && d.offsetM !== undefined) {
          nextOpenings = nextOpenings.map((o) =>
            o.id === d.ref.id ? { ...o, wall: d.wall!, offsetM: d.offsetM! } : o
          );
        } else if (d.ref.kind === 'customWall' && d.xM !== undefined && d.zM !== undefined) {
          nextWalls = nextWalls.map((w) => {
            if (w.id !== d.ref.id) return w;
            const cx = (w.x1M + w.x2M) / 2;
            const cz = (w.z1M + w.z2M) / 2;
            const shiftX = d.xM! - cx;
            const shiftZ = d.zM! - cz;
            return {
              ...w,
              x1M: roundTo(w.x1M + shiftX, 3),
              z1M: roundTo(w.z1M + shiftZ, 3),
              x2M: roundTo(w.x2M + shiftX, 3),
              z2M: roundTo(w.z2M + shiftZ, 3),
            };
          });
        }
      }

      return {
        ...prev,
        items: nextItems,
        customShapes: nextShapes,
        room: {
          ...prev.room,
          openings: nextOpenings,
          pillars: nextPillars,
          customWalls: nextWalls,
          utilities: nextUtils,
        },
      };
    });
  };

  // Continuous drag updates from 3D Viewport (2D ↔ 3D Live Sync!)
  const handleMoveEntity3D = (ref: CadEntityRef, patch: MoveEntity3DPatch) => {
    if (!canEdit) return;
    if (ref.kind === 'customWall' && patch.dxM !== undefined && patch.dzM !== undefined) {
      updatePresentOnly((prev) => ({
        ...prev,
        room: {
          ...prev.room,
          customWalls: (prev.room.customWalls || []).map((w) =>
            w.id === ref.id
              ? {
                  ...w,
                  x1M: roundTo(w.x1M + patch.dxM!, 3),
                  z1M: roundTo(w.z1M + patch.dzM!, 3),
                  x2M: roundTo(w.x2M + patch.dxM!, 3),
                  z2M: roundTo(w.z2M + patch.dzM!, 3),
                }
              : w
          ),
        },
      }));
      return;
    }
    handleMoveEntities2D({ deltas: [{ ref, ...patch }] });
  };

  // Alignment & Distribution for multi-selected objects
  const handleAlignSelected = (action: AlignmentAction) => {
    if (!canEdit) return;
    const deltas = computeAlignmentDeltas(selectedRefs, history.present, action);
    if (deltas.length === 0) return;
    commitSnapshot((prev) => {
      let nextItems = prev.items;
      let nextShapes = prev.customShapes;
      let nextPillars = prev.room.pillars || [];
      let nextUtils = prev.room.utilities || [];
      for (const d of deltas) {
        if (d.ref.kind === 'equipment') {
          nextItems = nextItems.map((it) => (it.id === d.ref.id ? { ...it, xM: roundTo(it.xM + d.dxM, 3), zM: roundTo(it.zM + d.dzM, 3) } : it));
        } else if (d.ref.kind === 'customShape') {
          nextShapes = nextShapes.map((s) => (s.id === d.ref.id ? { ...s, xM: roundTo(s.xM + d.dxM, 3), zM: roundTo(s.zM + d.dzM, 3) } : s));
        } else if (d.ref.kind === 'pillar') {
          nextPillars = nextPillars.map((p) => (p.id === d.ref.id ? { ...p, xM: roundTo(p.xM + d.dxM, 3), zM: roundTo(p.zM + d.dzM, 3) } : p));
        } else if (d.ref.kind === 'utilityPoint') {
          nextUtils = nextUtils.map((u) => (u.id === d.ref.id ? { ...u, xM: roundTo(u.xM + d.dxM, 3), zM: roundTo(u.zM + d.dzM, 3) } : u));
        }
      }
      return {
        ...prev,
        items: nextItems,
        customShapes: nextShapes,
        room: { ...prev.room, pillars: nextPillars, utilities: nextUtils },
      };
    });
  };

  // Duplicate selected objects
  const handleDuplicateSelected = useCallback(() => {
    if (!canEdit || selectedRefs.length === 0) return;
    const newlyCreated: CadEntityRef[] = [];
    commitSnapshot((prev) => {
      const nextItems = [...prev.items];
      const nextShapes = [...prev.customShapes];
      const nextPillars = [...(prev.room.pillars || [])];
      const nextUtils = [...(prev.room.utilities || [])];
      const nextRoutes = [...prev.utilityRoutes];

      for (const ref of selectedRefs) {
        const suffix = `${Date.now()}-${Math.floor(Math.random() * 999)}`;
        if (ref.kind === 'equipment') {
          const it = prev.items.find((x) => x.id === ref.id);
          if (it && it.allowDuplicate !== false) {
            const copy = { ...it, id: `eq-${suffix}`, xM: roundTo(clamp(it.xM + 0.4, 0.3, prev.room.lengthM - 0.3), 2), zM: roundTo(clamp(it.zM + 0.4, 0.3, prev.room.widthM - 0.3), 2), locked: false };
            nextItems.push(copy);
            newlyCreated.push({ kind: 'equipment', id: copy.id });
          }
        } else if (ref.kind === 'customShape') {
          const s = prev.customShapes.find((x) => x.id === ref.id);
          if (s) {
            const copy = { ...s, id: `shp-${suffix}`, name: `${s.name} Copy`, xM: roundTo(clamp(s.xM + 0.4, 0.3, prev.room.lengthM - 0.3), 2), zM: roundTo(clamp(s.zM + 0.4, 0.3, prev.room.widthM - 0.3), 2), locked: false };
            nextShapes.push(copy);
            newlyCreated.push({ kind: 'customShape', id: copy.id });
          }
        } else if (ref.kind === 'pillar') {
          const p = (prev.room.pillars || []).find((x) => x.id === ref.id);
          if (p) {
            const copy = { ...p, id: `pil-${suffix}`, xM: roundTo(clamp(p.xM + 0.4, 0.3, prev.room.lengthM - 0.3), 2), zM: roundTo(clamp(p.zM + 0.4, 0.3, prev.room.widthM - 0.3), 2), locked: false };
            nextPillars.push(copy);
            newlyCreated.push({ kind: 'pillar', id: copy.id });
          }
        } else if (ref.kind === 'utilityPoint') {
          const u = (prev.room.utilities || []).find((x) => x.id === ref.id);
          if (u) {
            const copy = { ...u, id: `ut-${suffix}`, xM: roundTo(clamp(u.xM + 0.35, 0.3, prev.room.lengthM - 0.3), 2), zM: roundTo(clamp(u.zM + 0.35, 0.3, prev.room.widthM - 0.3), 2), locked: false };
            nextUtils.push(copy);
            newlyCreated.push({ kind: 'utilityPoint', id: copy.id });
          }
        } else if (ref.kind === 'utilityRoute') {
          const r = prev.utilityRoutes.find((x) => x.id === ref.id);
          if (r) {
            const copy = { ...r, id: `rt-${suffix}`, name: `${r.name} Copy`, points: r.points.map((pt) => ({ xM: roundTo(clamp(pt.xM + 0.3, 0.1, prev.room.lengthM - 0.1), 2), zM: roundTo(clamp(pt.zM + 0.3, 0.1, prev.room.widthM - 0.1), 2) })), locked: false };
            nextRoutes.push(copy);
            newlyCreated.push({ kind: 'utilityRoute', id: copy.id });
          }
        }
      }
      return {
        ...prev,
        items: nextItems,
        customShapes: nextShapes,
        utilityRoutes: nextRoutes,
        room: { ...prev.room, pillars: nextPillars, utilities: nextUtils },
      };
    });
    if (newlyCreated.length > 0) setSelectedRefs(newlyCreated);
  }, [canEdit, selectedRefs, commitSnapshot]);

  // Execute deletion of refs
  const executeDeleteRefs = useCallback(
    (refsToDelete: CadEntityRef[]) => {
      if (!canEdit || refsToDelete.length === 0) return;
      const byKind = new Map<string, Set<string>>();
      refsToDelete.forEach((r) => {
        if (!byKind.has(r.kind)) byKind.set(r.kind, new Set());
        byKind.get(r.kind)!.add(r.id);
      });
      commitSnapshot((prev) => ({
        ...prev,
        items: prev.items.filter((x) => !byKind.get('equipment')?.has(x.id)),
        customShapes: prev.customShapes.filter((x) => !byKind.get('customShape')?.has(x.id)),
        utilityRoutes: prev.utilityRoutes.filter((x) => !byKind.get('utilityRoute')?.has(x.id)),
        room: {
          ...prev.room,
          openings: (prev.room.openings || []).filter((x) => !byKind.get('opening')?.has(x.id)),
          pillars: (prev.room.pillars || []).filter((x) => !byKind.get('pillar')?.has(x.id)),
          customWalls: (prev.room.customWalls || []).filter((x) => !byKind.get('customWall')?.has(x.id)),
          utilities: (prev.room.utilities || []).filter((x) => !byKind.get('utilityPoint')?.has(x.id)),
        },
      }));
      setSelectedRefs([]);
      setPendingDeleteConfirm(null);
    },
    [canEdit, commitSnapshot]
  );

  const requestDeleteSelected = useCallback(() => {
    if (!canEdit || selectedRefs.length === 0) return;
    if (selectedRefs.length > 1 || selectedRefs.some((r) => r.kind === 'equipment' || r.kind === 'utilityRoute')) {
      setPendingDeleteConfirm(selectedRefs);
    } else {
      executeDeleteRefs(selectedRefs);
    }
  }, [canEdit, selectedRefs, executeDeleteRefs]);

  const toggleLockSelected = () => {
    if (!canEdit || selectedRefs.length === 0) return;
    const keySet = new Set(selectedRefs.map((r) => `${r.kind}:${r.id}`));
    commitSnapshot((prev) => ({
      ...prev,
      items: prev.items.map((x) => (keySet.has(`equipment:${x.id}`) ? { ...x, locked: !x.locked } : x)),
      customShapes: prev.customShapes.map((x) => (keySet.has(`customShape:${x.id}`) ? { ...x, locked: !x.locked } : x)),
      utilityRoutes: prev.utilityRoutes.map((x) => (keySet.has(`utilityRoute:${x.id}`) ? { ...x, locked: !x.locked } : x)),
      room: {
        ...prev.room,
        openings: (prev.room.openings || []).map((x) => (keySet.has(`opening:${x.id}`) ? { ...x, locked: !x.locked } : x)),
        pillars: (prev.room.pillars || []).map((x) => (keySet.has(`pillar:${x.id}`) ? { ...x, locked: !x.locked } : x)),
        customWalls: (prev.room.customWalls || []).map((x) => (keySet.has(`customWall:${x.id}`) ? { ...x, locked: !x.locked } : x)),
        utilities: (prev.room.utilities || []).map((x) => (keySet.has(`utilityPoint:${x.id}`) ? { ...x, locked: !x.locked } : x)),
      },
    }));
  };

  const toggleHideSelected = () => {
    if (!canEdit || selectedRefs.length === 0) return;
    const keySet = new Set(selectedRefs.map((r) => `${r.kind}:${r.id}`));
    commitSnapshot((prev) => ({
      ...prev,
      items: prev.items.map((x) => (keySet.has(`equipment:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
      customShapes: prev.customShapes.map((x) => (keySet.has(`customShape:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
      utilityRoutes: prev.utilityRoutes.map((x) => (keySet.has(`utilityRoute:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
      room: {
        ...prev.room,
        openings: (prev.room.openings || []).map((x) => (keySet.has(`opening:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
        pillars: (prev.room.pillars || []).map((x) => (keySet.has(`pillar:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
        customWalls: (prev.room.customWalls || []).map((x) => (keySet.has(`customWall:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
        utilities: (prev.room.utilities || []).map((x) => (keySet.has(`utilityPoint:${x.id}`) ? { ...x, hidden: !x.hidden } : x)),
      },
    }));
    setSelectedRefs([]);
  };

  // Global Keyboard Shortcuts (Undo, Redo, Duplicate, Copy/Paste Shapes, Arrow Nudge, Delete, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        const pickedShapes = customShapes.filter((s) => selectedRefs.some((r) => r.kind === 'customShape' && r.id === s.id));
        if (pickedShapes.length > 0) {
          setClipboardShapes(pickedShapes);
          onNotify(`Copied ${pickedShapes.length} custom shape(s).`, 'info');
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboardShapes.length > 0 && canEdit) {
        e.preventDefault();
        const pasted: PlannerCustomShape[] = clipboardShapes.map((s, idx) => ({
          ...s,
          id: `shp-${Date.now()}-${idx}`,
          name: `${s.name} Copy`,
          xM: roundTo(clamp(s.xM + 0.45, 0.2, room.lengthM - 0.2), 2),
          zM: roundTo(clamp(s.zM + 0.45, 0.2, room.widthM - 0.2), 2),
        }));
        commitSnapshot((prev) => ({ ...prev, customShapes: [...prev.customShapes, ...pasted] }));
        setSelectedRefs(pasted.map((s) => ({ kind: 'customShape', id: s.id })));
        return;
      }
      if (e.key === 'Escape') {
        setActiveTool('select');
        setSelectedRefs([]);
        setPendingDeleteConfirm(null);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRefs.length > 0 && canEdit) {
        e.preventDefault();
        requestDeleteSelected();
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedRefs.length > 0 && canEdit) {
        e.preventDefault();
        const stepM = e.shiftKey ? 0.25 : 0.05;
        const dxM = e.key === 'ArrowRight' ? stepM : e.key === 'ArrowLeft' ? -stepM : 0;
        const dzM = e.key === 'ArrowDown' ? stepM : e.key === 'ArrowUp' ? -stepM : 0;
        const keySet = new Set(selectedRefs.map((r) => `${r.kind}:${r.id}`));
        commitSnapshot((prev) => ({
          ...prev,
          items: prev.items.map((x) => (keySet.has(`equipment:${x.id}`) && !x.locked ? { ...x, xM: roundTo(x.xM + dxM, 3), zM: roundTo(x.zM + dzM, 3) } : x)),
          customShapes: prev.customShapes.map((x) => (keySet.has(`customShape:${x.id}`) && !x.locked ? { ...x, xM: roundTo(x.xM + dxM, 3), zM: roundTo(x.zM + dzM, 3) } : x)),
          room: {
            ...prev.room,
            pillars: (prev.room.pillars || []).map((x) => (keySet.has(`pillar:${x.id}`) && !x.locked ? { ...x, xM: roundTo(x.xM + dxM, 3), zM: roundTo(x.zM + dzM, 3) } : x)),
            utilities: (prev.room.utilities || []).map((x) => (keySet.has(`utilityPoint:${x.id}`) && !x.locked ? { ...x, xM: roundTo(x.xM + dxM, 3), zM: roundTo(x.zM + dzM, 3) } : x)),
          },
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleDuplicateSelected, requestDeleteSelected, selectedRefs, customShapes, clipboardShapes, canEdit, commitSnapshot, room.lengthM, room.widthM, onNotify]);

  // Save & Auto-Save (Honest Backend-Confirmed Status)
  const handleSaveDesign = useCallback(
    async (saveAsNewVersion = false, silentAutoSave = false) => {
      if (!canSave) {
        if (!silentAutoSave) onNotify('Your role does not have permission to save planner projects.', 'error');
        return;
      }
      if (!currentUser) {
        if (!silentAutoSave) {
          onNotify('Please sign in to save your kitchen layout to your KitchKraft account.', 'info');
          onRequireLogin();
        }
        return;
      }
      setSavingDesign(true);
      try {
        const layout2dImage = canvas2dRef.current?.exportPngDataUrl(designName);
        const preview3dImage = viewport3dRef.current?.capturePngDataUrl() || undefined;
        const saved = await api.savePlannerDesign({
          id: saveAsNewVersion ? undefined : designId,
          saveAsNewVersion,
          name: designName.trim() || 'Commercial Kitchen Design',
          kitchenType,
          unit,
          room,
          items,
          customShapes,
          utilityRoutes,
          drawings,
          layers,
          snapSettings,
          wallFinishId,
          floorFinishId,
          layout2dImage,
          preview3dImage,
        });
        setDesignId(saved.id);
        setDesignName(saved.name);
        setVersionHistory(saved.versionHistory || []);
        setHasUnsavedChanges(false);
        setLastSavedAt(saved.updatedAt || new Date().toISOString());
        const latest = await api.getCustomerPlannerDesigns();
        setSavedDesigns(latest);
        if (!silentAutoSave) {
          onNotify(`Saved "${saved.name}" (v${saved.version}) to database.`, 'success');
        }
      } catch (err: any) {
        if (!silentAutoSave) onNotify(err?.message || 'Could not save design.', 'error');
      } finally {
        setSavingDesign(false);
      }
    },
    [
      canSave,
      currentUser,
      designId,
      designName,
      kitchenType,
      unit,
      room,
      items,
      customShapes,
      utilityRoutes,
      drawings,
      layers,
      snapSettings,
      wallFinishId,
      floorFinishId,
      onRequireLogin,
      onNotify,
    ]
  );

  // Debounced Auto-Save for already-saved authenticated projects (every 12s after edits)
  useEffect(() => {
    if (!currentUser || !designId || !hasUnsavedChanges || !canSave || savingDesign) return;
    const timer = window.setTimeout(() => {
      void handleSaveDesign(false, true);
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [currentUser, designId, hasUnsavedChanges, canSave, savingDesign, handleSaveDesign]);

  const handleLoadSavedDesign = (d: KitchenPlannerDesign) => {
    setDesignId(d.id);
    setDesignName(d.name);
    setKitchenType(d.kitchenType);
    setUnit(d.unit);
    setVersionHistory(d.versionHistory || []);
    setHistory(
      createHistoryState({
        room: { ...DEFAULT_ROOM, ...d.room, customWalls: d.room.customWalls || [] },
        items: d.items || [],
        customShapes: d.customShapes || [],
        utilityRoutes: d.utilityRoutes || [],
        layers: normalizePlannerLayers(d.layers),
      })
    );
    if (d.snapSettings) setSnapSettings(d.snapSettings);
    setWallFinishId(d.wallFinishId || materials.defaultWallFinishId);
    setFloorFinishId(d.floorFinishId || materials.defaultFloorFinishId);
    setSelectedRefs([]);
    setHasUnsavedChanges(false);
    setLastSavedAt(d.updatedAt);
    setSavedDrawerOpen(false);
    onNotify(`Loaded "${d.name}" (v${d.version}).`, 'info');
  };

  const handleRestoreVersion = async (targetDesignId: string, versionNumber: number) => {
    try {
      const restored = await api.restorePlannerDesignVersion(targetDesignId, versionNumber);
      handleLoadSavedDesign(restored);
      setSavedDesigns(await api.getCustomerPlannerDesigns());
      onNotify(`Restored version v${versionNumber} of "${restored.name}".`, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Could not restore version.', 'error');
    }
  };

  const handleConvertShapeToProduct = async (shape: PlannerCustomShape) => {
    try {
      const res = await api.convertCustomShapeToProduct(shape);
      onNotify(`Converted "${shape.name}" into catalog product "${res.product.name}".`, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Could not convert custom shape to catalog product.', 'error');
    }
  };

  // Exports
  const handleExport2DPng = () => {
    const url = canvas2dRef.current?.exportPngDataUrl(designName);
    if (!url) return onNotify('Switch to Split or 2D view to export 2D plan.', 'info');
    exportDataUrlPng(url, `${designName.replace(/[^a-z0-9-_]+/gi, '_')}_2D_Plan.png`);
    onNotify('Exported 2D CAD Blueprint PNG.', 'success');
  };

  const handleExport2DPdf = () => {
    const url = canvas2dRef.current?.exportPngDataUrl(designName);
    if (!url) return onNotify('Switch to Split or 2D view to export 2D PDF.', 'info');
    export2DBlueprintPdf({ designName, room, unit, plan2dDataUrl: url });
    onNotify('Exported 2D Floor Plan PDF.', 'success');
  };

  const handleExport3DPng = () => {
    const url = viewport3dRef.current?.capturePngDataUrl();
    if (!url) return onNotify('Switch to Split or 3D view to capture 3D PNG.', 'info');
    exportDataUrlPng(url, `${designName.replace(/[^a-z0-9-_]+/gi, '_')}_3D_View.png`);
    onNotify('Exported 3D Kitchen View PNG.', 'success');
  };

  const handleExportUtilityPdf = () => {
    const url = canvas2dRef.current?.exportPngDataUrl(designName, { utilityOnly: true });
    if (!url) return onNotify('Switch to Split or 2D view to export Utility Layout PDF.', 'info');
    export2DBlueprintPdf({ designName, room, unit, plan2dDataUrl: url, utilityOnly: true });
    onNotify('Exported Dedicated Utility Layout PDF.', 'success');
  };

  const handleExportFullReportPdf = () => {
    const plan2dDataUrl = canvas2dRef.current?.exportPngDataUrl(designName);
    const utility2dDataUrl = canvas2dRef.current?.exportPngDataUrl(designName, { utilityOnly: true });
    const preview3dDataUrl = viewport3dRef.current?.capturePngDataUrl();
    exportCompleteProjectReportPdf({
      designName,
      room,
      items,
      customShapes,
      utilityRoutes,
      validation: cadValidation,
      unit,
      plan2dDataUrl,
      preview3dDataUrl,
      utility2dDataUrl,
    });
    onNotify('Exported Complete Kitchen Setup Project Report PDF.', 'success');
  };

  const handleShareDesign = async (targetId?: string) => {
    if (!currentUser) {
      onNotify('Please sign in to generate a shareable kitchen layout link.', 'info');
      onRequireLogin();
      return;
    }
    setSharingDesign(true);
    try {
      let idToShare = targetId || designId;
      if (!idToShare) {
        await handleSaveDesign(false, true);
        idToShare = designId;
      }
      if (!idToShare) {
        onNotify('Please save your design first before sharing.', 'info');
        return;
      }
      const res = await api.sharePlannerDesign(idToShare);
      const fullUrl = `${window.location.origin}${res.sharePath}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        onNotify('Shareable layout link copied to clipboard.', 'success');
      } catch {
        onNotify(`Share link ready: ${fullUrl}`, 'info');
      }
    } catch (err: any) {
      onNotify(err?.message || 'Could not generate share link.', 'error');
    } finally {
      setSharingDesign(false);
    }
  };

  const saveStatusText = savingDesign
    ? 'Saving to database...'
    : hasUnsavedChanges
    ? 'Unsaved changes'
    : lastSavedAt
    ? `Saved ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : '';

  return (
    <div className={`bg-slate-100 text-slate-900 ${embedded ? 'flex-1' : 'min-h-[calc(100vh-110px)]'} flex flex-col`}>
      {/* TOP CAD TOOLBAR */}
      <PlannerTopToolbar
        designName={designName}
        onChangeDesignName={(name) => {
          setDesignName(name);
          setHasUnsavedChanges(true);
        }}
        activeTool={activeTool}
        onSelectTool={(t) => {
          setActiveTool(t);
          // Switching to any standard tool exits the Drawing Pen mode.
          setActiveDrawTool(null);
          if (t === 'draw_shape') setLeftTab('shapes');
          if (t === 'draw_route') setLeftTab('utilities');
        }}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        unit={unit}
        onChangeUnit={setUnit}
        snapSettings={snapSettings}
        onChangeSnapSettings={(patch) => setSnapSettings((s) => ({ ...s, ...patch }))}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        selectedCount={selectedRefs.length}
        onAlignSelected={handleAlignSelected}
        savingDesign={savingDesign}
        saveStatusText={saveStatusText}
        onSaveDesign={(asNew) => void handleSaveDesign(Boolean(asNew))}
        savedDesignsCount={savedDesigns.length}
        onToggleSavedDrawer={() => setSavedDrawerOpen((v) => !v)}
        onExport2DPng={handleExport2DPng}
        onExport2DPdf={handleExport2DPdf}
        onExport3DPng={handleExport3DPng}
        onExportEquipmentCsv={() => {
          exportEquipmentListCsv({ designName, items, customShapes, unit });
          onNotify('Exported Equipment & Fabrication CSV.', 'success');
        }}
        onExportUtilityPdf={handleExportUtilityPdf}
        onExportFullReportPdf={handleExportFullReportPdf}
        onPrint={() => window.print()}
        sharingDesign={sharingDesign}
        onShareLink={() => void handleShareDesign()}
        onRequestQuotation={() => {
          setQuoteSnapshots({
            layout2d: canvas2dRef.current?.exportPngDataUrl(designName),
            preview3d: viewport3dRef.current?.capturePngDataUrl() || undefined,
          });
          setQuoteModalOpen(true);
        }}
        cadSettings={cadSettings}
        canEdit={canEdit}
        canSave={canSave}
      />

      {/* MAIN 3-COLUMN CAD WORKSPACE */}
      <div className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-[540px]">
        {/* LEFT PANEL: Site Elements, Utilities, Custom Shapes, Equipment */}
        <div className="lg:col-span-3 xl:col-span-2">
          <PlannerLeftLibraryPanel
            activeTab={leftTab}
            onChangeTab={setLeftTab}
            room={room}
            kitchenType={kitchenType}
            unit={unit}
            onChangeKitchenType={(kt) => {
              setKitchenType(kt);
              setHasUnsavedChanges(true);
            }}
            onUpdateRoomDims={(patch) => {
              commitSnapshot((prev) => ({ ...prev, room: { ...prev.room, ...patch } }));
            }}
            onInsertArchitectural={(spec) => handleInsertArchitectural(spec)}
            onInsertUtilityPoint={(type) => handleInsertUtilityPoint(type)}
            activeRouteType={activeRouteType}
            onStartDrawRoute={(routeType) => {
              setActiveRouteType(routeType);
              setActiveTool('draw_route');
              if (viewMode === '3d') setViewMode('split');
            }}
            utilityStyles={cadSettings.utilityStyles}
            shapePresets={cadSettings.customShapePresets}
            activeShapeKind={activeShapeKind}
            onInsertCustomShape={(preset) => handleInsertCustomShape(preset)}
            onStartDrawShape={(kind) => {
              setActiveShapeKind(kind);
              setActiveTool('draw_shape');
              if (viewMode === '3d') setViewMode('split');
            }}
            equipSearch={equipSearch}
            onChangeEquipSearch={setEquipSearch}
            equipCatFilter={equipCatFilter}
            onChangeEquipCatFilter={setEquipCatFilter}
            plannerCategories={plannerCategories}
            filteredLibrary={filteredLibrary}
            onPlaceProduct={(prod) => handlePlaceProduct(prod)}
            cadSettings={cadSettings}
            canEdit={canEdit}
            drawingPen={{
              activeTool: activeDrawTool,
              onSelectTool: handleSelectDrawTool,
              style: drawingStyle,
              onChangeStyle: (patch) => setDrawingStyle((s) => ({ ...s, ...patch })),
              numeric: drawingNumeric,
              onChangeNumeric: (patch) => setDrawingNumeric((n) => ({ ...n, ...patch })),
              onApplyNumeric: handleApplyNumeric,
              selectedDrawing,
              onEditSelected: (patch) => {
                if (selectedDrawing) handleUpdateDrawing(selectedDrawing.id, patch);
              },
              onDeleteSelected: () => {
                if (selectedDrawing) handleDeleteDrawing(selectedDrawing.id);
              },
              onDuplicateSelected: handleDuplicateDrawing,
              onToggleLockSelected: handleToggleLockDrawing,
              onRotateSelected: handleRotateDrawing,
              onToggleExtrudeSelected: handleToggleExtrudeDrawing,
              drawingCount: drawings.length,
            }}
          />
        </div>

        {/* CENTER WORKSPACE: Synchronized 2D / 3D / Split Viewports */}
        <section className="lg:col-span-6 xl:col-span-7 flex flex-col gap-2 min-w-0">
          <div className={`flex-1 grid gap-3 ${viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
            {(viewMode === 'split' || viewMode === '2d') && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col shadow-xs min-h-[460px]">
                <div className="px-3 py-1.5 bg-slate-900 text-white text-[11px] font-bold flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Grid className="w-3.5 h-3.5 text-sky-400" />
                    <span>2D CAD Plan View</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-300">
                    {formatLength(room.lengthM, unit)} × {formatLength(room.widthM, unit)} · {activeTool.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-h-[420px]">
                  <Planner2DCanvas
                    ref={canvas2dRef}
                    room={room}
                    items={items}
                    unit={unit}
                    selectedItemId={selectedEquipmentId}
                    warnings={warnings}
                    onSelectItem={(id) => setSelectedRefs(id ? [{ kind: 'equipment', id }] : [])}
                    onMoveItem={(id, xM, zM) => handleMoveEntities2D({ deltas: [{ ref: { kind: 'equipment', id }, xM, zM }] })}
                    onDropProductAt={(productId, xM, zM) => {
                      const prod = products.find((p) => p.id === productId);
                      if (prod) handlePlaceProduct(prod, { xM, zM });
                    }}
                    customShapes={customShapes}
                    utilityRoutes={utilityRoutes}
                    drawings={drawings}
                    layers={layers}
                    utilityStyles={cadSettings.utilityStyles}
                    snapSettings={snapSettings}
                    activeTool={activeTool}
                    activeShapeKind={activeShapeKind}
                    activeRouteType={activeRouteType}
                    activeDrawTool={activeDrawTool}
                    drawingStyle={drawingStyle}
                    onSelectDrawing={(id) => setSelectedDrawingId(id)}
                    onAddDrawing={handleAddDrawing}
                    onUpdateDrawing={handleUpdateDrawing}
                    onDeleteDrawing={handleDeleteDrawing}
                    selectedRefs={selectedRefs}
                    cadIssues={cadValidation.issues}
                    onSelectRefs={(refs) => {
                      setSelectedRefs(refs);
                      if (refs.length > 0) setRightTab('properties');
                    }}
                    onBeginMutation={pushCurrentToHistory}
                    onMoveEntities={handleMoveEntities2D}
                    onResizeEntity={(ref, dims) => {
                      if (!canEdit) return;
                      updatePresentOnly((prev) => {
                        if (ref.kind === 'equipment') {
                          return {
                            ...prev,
                            items: prev.items.map((it) =>
                              it.id === ref.id
                                ? { ...it, lengthM: dims.lengthM ?? it.lengthM, widthM: dims.widthM ?? it.widthM, dimensionSource: 'user' }
                                : it
                            ),
                          };
                        }
                        if (ref.kind === 'pillar') {
                          return {
                            ...prev,
                            room: {
                              ...prev.room,
                              pillars: (prev.room.pillars || []).map((p) =>
                                p.id === ref.id ? { ...p, widthM: dims.widthM ?? p.widthM, depthM: dims.depthM ?? p.depthM } : p
                              ),
                            },
                          };
                        }
                        if (ref.kind === 'customShape') {
                          return {
                            ...prev,
                            customShapes: prev.customShapes.map((s) =>
                              s.id === ref.id ? { ...s, lengthM: dims.lengthM ?? s.lengthM, widthM: dims.widthM ?? s.widthM } : s
                            ),
                          };
                        }
                        return prev;
                      });
                    }}
                    onRotateEntity={(ref, rotationDeg) => {
                      if (!canEdit) return;
                      updatePresentOnly((prev) => {
                        if (ref.kind === 'equipment') {
                          return { ...prev, items: prev.items.map((it) => (it.id === ref.id ? { ...it, rotationDeg } : it)) };
                        }
                        if (ref.kind === 'pillar') {
                          return { ...prev, room: { ...prev.room, pillars: (prev.room.pillars || []).map((p) => (p.id === ref.id ? { ...p, rotationDeg } : p)) } };
                        }
                        if (ref.kind === 'customShape') {
                          return { ...prev, customShapes: prev.customShapes.map((s) => (s.id === ref.id ? { ...s, rotationDeg } : s)) };
                        }
                        return prev;
                      });
                    }}
                    onUpdateRoutePoint={(routeId, pointIndex, xM, zM) => {
                      updatePresentOnly((prev) => ({
                        ...prev,
                        utilityRoutes: prev.utilityRoutes.map((r) =>
                          r.id === routeId
                            ? { ...r, points: r.points.map((pt, idx) => (idx === pointIndex ? { xM, zM } : pt)) }
                            : r
                        ),
                      }));
                    }}
                    onUpdateCustomWallEndpoint={(wallId, end, xM, zM) => {
                      updatePresentOnly((prev) => ({
                        ...prev,
                        room: {
                          ...prev.room,
                          customWalls: (prev.room.customWalls || []).map((w) =>
                            w.id === wallId
                              ? end === 'start'
                                ? { ...w, x1M: xM, z1M: zM }
                                : { ...w, x2M: xM, z2M: zM }
                              : w
                          ),
                        },
                      }));
                    }}
                    onCreateCustomWall={(x1M, z1M, x2M, z2M) => {
                      const w: RoomCustomWall = {
                        id: `wall-${Date.now()}`,
                        wallType: 'custom',
                        x1M,
                        z1M,
                        x2M,
                        z2M,
                        thicknessM: 0.12,
                        heightM: room.heightM,
                        elevationM: 0,
                        label: 'Custom Wall',
                        layerId: 'walls_structure',
                      };
                      commitSnapshot((prev) => ({
                        ...prev,
                        room: { ...prev.room, customWalls: [...(prev.room.customWalls || []), w] },
                      }));
                      setSelectedRefs([{ kind: 'customWall', id: w.id }]);
                      setActiveTool('select');
                    }}
                    onCreateDrawnShape={(params) => {
                      const preset = inferCustomShapePresetDefaults(params.shapeType);
                      handleInsertCustomShape(preset, params);
                      setActiveTool('select');
                    }}
                    onCreateUtilityRoute={handleCreateUtilityRoute}
                    onQuickPlaceOnCanvas={(kind, xM, zM) => {
                      const specId = kind === 'door' ? 'arch-door-single' : kind === 'window' ? 'arch-win-sliding' : 'arch-pillar-sq';
                      const spec = ARCHITECTURAL_CATALOG.find((a) => a.id === specId);
                      if (spec) handleInsertArchitectural(spec, { xM, zM });
                      setActiveTool('select');
                    }}
                    onDropCadAsset={({ kind, value, xM, zM }) => {
                      if (kind === 'arch') {
                        const spec = ARCHITECTURAL_CATALOG.find((a) => a.id === value);
                        if (spec) handleInsertArchitectural(spec, { xM, zM });
                      } else if (kind === 'utility') {
                        handleInsertUtilityPoint(value as UtilityPointType, { xM, zM });
                      } else if (kind === 'shape') {
                        const preset = inferCustomShapePresetDefaults(value as CustomShapeKind);
                        handleInsertCustomShape(preset, { xM, zM });
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {(viewMode === 'split' || viewMode === '3d') && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col shadow-xs min-h-[460px]">
                <div className="px-3 py-1.5 bg-slate-900 text-white text-[11px] font-bold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <Box className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Live 3D Viewport</span>
                  </span>
                  <span className="text-[10px] text-slate-300 truncate">
                    {activeWallFinish.name} · {activeFloorFinish.name}
                  </span>
                </div>
                <div className="flex-1 min-h-[420px]">
                  <Planner3DViewport
                    ref={viewport3dRef}
                    room={room}
                    items={items}
                    unit={unit}
                    wallFinish={activeWallFinish}
                    floorFinish={activeFloorFinish}
                    floorFinishes={materials.floorFinishes}
                    onChangeFloorFinish={setFloorFinishId}
                    wallVisibility={wallVisibility}
                    selectedItemId={selectedEquipmentId}
                    warnings={warnings}
                    onSelectItem={(id) => setSelectedRefs(id ? [{ kind: 'equipment', id }] : [])}
                    onMoveItem={(id, xM, zM) => handleMoveEntities2D({ deltas: [{ ref: { kind: 'equipment', id }, xM, zM }] })}
                    customShapes={customShapes}
                    utilityRoutes={utilityRoutes}
                    drawings={drawings}
                    layers={layers}
                    utilityStyles={cadSettings.utilityStyles}
                    snapSettings={snapSettings}
                    selectedRefs={selectedRefs}
                    cadIssues={cadValidation.issues}
                    onSelectRef={(ref, additive) => {
                      if (!ref) return setSelectedRefs([]);
                      if (additive) {
                        setSelectedRefs((prev) =>
                          prev.some((r) => r.kind === ref.kind && r.id === ref.id)
                            ? prev.filter((r) => !(r.kind === ref.kind && r.id === ref.id))
                            : [...prev, ref]
                        );
                      } else {
                        setSelectedRefs([ref]);
                      }
                      setRightTab('properties');
                    }}
                    onDragStart3D={pushCurrentToHistory}
                    onMoveEntity3D={handleMoveEntity3D}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[10px] text-slate-600 flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>
              <strong>Indicative Commercial Kitchen CAD Plan:</strong> 2D and 3D views share one live coordinate model. Final MEP clearances, gas safety, and exhaust CFM sizing must be approved by qualified engineers.
            </span>
          </div>
        </section>

        {/* RIGHT INSPECTOR PANEL: Properties, 12 Layers, Finishes */}
        <div className="lg:col-span-3 xl:col-span-3">
          <PlannerRightPropertiesPanel
            activeTab={rightTab}
            onChangeTab={setRightTab}
            unit={unit}
            room={room}
            items={items}
            customShapes={customShapes}
            utilityRoutes={utilityRoutes}
            selectedRefs={selectedRefs}
            layers={layers}
            onUpdateLayer={(layerId, patch) => {
              commitSnapshot((prev) => ({
                ...prev,
                layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
              }));
            }}
            onIsolateUtilities={() => {
              const utilityLayers = new Set<PlannerLayerId>([
                'walls_structure',
                'water_supply',
                'gas_pipeline',
                'drainage',
                'exhaust_fresh_air',
                'electrical',
                'fire_safety',
                'dimensions_annotations',
              ]);
              commitSnapshot((prev) => ({
                ...prev,
                layers: prev.layers.map((l) => ({ ...l, visible: utilityLayers.has(l.id) })),
              }));
            }}
            onShowAllLayers={() => {
              commitSnapshot((prev) => ({
                ...prev,
                layers: prev.layers.map((l) => ({ ...l, visible: true })),
              }));
            }}
            onUpdateEquipment={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
              }))
            }
            onResetEquipmentSize={(id) => {
              const it = items.find((x) => x.id === id);
              if (!it) return;
              commitSnapshot((prev) => ({
                ...prev,
                items: prev.items.map((x) =>
                  x.id === id
                    ? {
                        ...x,
                        lengthM: x.originalLengthM ?? x.lengthM,
                        widthM: x.originalWidthM ?? x.widthM,
                        heightM: x.originalHeightM ?? x.heightM,
                      }
                    : x
                ),
              }));
            }}
            onUpdateOpening={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                room: {
                  ...prev.room,
                  openings: (prev.room.openings || []).map((o) => (o.id === id ? { ...o, ...patch } : o)),
                },
              }))
            }
            onUpdatePillar={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                room: {
                  ...prev.room,
                  pillars: (prev.room.pillars || []).map((p) => (p.id === id ? { ...p, ...patch } : p)),
                },
              }))
            }
            onUpdateCustomWall={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                room: {
                  ...prev.room,
                  customWalls: (prev.room.customWalls || []).map((w) => (w.id === id ? { ...w, ...patch } : w)),
                },
              }))
            }
            onUpdateUtilityPoint={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                room: {
                  ...prev.room,
                  utilities: (prev.room.utilities || []).map((u) => (u.id === id ? { ...u, ...patch } : u)),
                },
              }))
            }
            onUpdateCustomShape={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                customShapes: prev.customShapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
              }))
            }
            onUpdateUtilityRoute={(id, patch) =>
              commitSnapshot((prev) => ({
                ...prev,
                utilityRoutes: prev.utilityRoutes.map((r) => (r.id === id ? { ...r, ...patch } : r)),
              }))
            }
            onDuplicateSelected={handleDuplicateSelected}
            onRequestDeleteSelected={requestDeleteSelected}
            onToggleLockSelected={toggleLockSelected}
            onToggleHideSelected={toggleHideSelected}
            materials={materials}
            wallFinishId={wallFinishId}
            floorFinishId={floorFinishId}
            onChangeWallFinish={setWallFinishId}
            onChangeFloorFinish={setFloorFinishId}
            wallVisibility={wallVisibility}
            onChangeWallVisibility={(patch) => setWallVisibility((v) => ({ ...v, ...patch }))}
            isSuperAdmin={isSuperAdmin}
            onConvertShapeToProduct={(sh) => void handleConvertShapeToProduct(sh)}
            canEdit={canEdit}
          />
        </div>
      </div>

      {/* BOTTOM COLLAPSIBLE CAD DRAWER */}
      <PlannerBottomDrawer
        room={room}
        items={items}
        customShapes={customShapes}
        utilityRoutes={utilityRoutes}
        validation={cadValidation}
        unit={unit}
        selectedRefs={selectedRefs}
        onSelectRefs={(refs) => {
          setSelectedRefs(refs);
          if (refs.length > 0) setRightTab('properties');
        }}
      />

      {/* IN-APP DELETE CONFIRMATION MODAL (No window.confirm!) */}
      {pendingDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Delete Selected Object(s)?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  You are removing {pendingDeleteConfirm.length} selected element(s) from the kitchen plan. You can undo anytime with Ctrl+Z.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteConfirm(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-modal-btn"
                onClick={() => executeDeleteRefs(pendingDeleteConfirm)}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAVED DESIGNS & VERSION HISTORY DRAWER */}
      {savedDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col border-l border-slate-200">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">Saved Projects &amp; Version History</h3>
                <p className="text-[11px] text-slate-300">Load, duplicate, share, or restore prior project versions</p>
              </div>
              <button
                type="button"
                onClick={() => setSavedDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 border-b border-slate-200 flex items-center gap-2">
              {canSave && (
                <button
                  type="button"
                  onClick={() => void handleSaveDesign(true)}
                  className="flex-1 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Save as New Project Copy
                </button>
              )}
              {currentUser && onOpenCustomerDesigns && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedDrawerOpen(false);
                    onOpenCustomerDesigns();
                  }}
                  className="py-2 px-3 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  My Profile
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Current Design Version History */}
              {designId && versionHistory.length > 0 && (
                <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/60 space-y-2">
                  <div className="text-[11px] font-extrabold text-blue-900 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    <span>Current Project Version History ({versionHistory.length})</span>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {versionHistory
                      .slice()
                      .reverse()
                      .map((snap) => (
                        <div
                          key={snap.versionNumber}
                          className="p-2 rounded-lg bg-white border border-blue-100 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div>
                            <span className="font-extrabold text-slate-900">v{snap.versionNumber}</span>
                            <span className="text-slate-500 ml-1.5">
                              {new Date(snap.savedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                            </span>
                            <div className="text-[10px] text-slate-500">
                              {snap.items.length} equip · {snap.customShapes.length} shapes · {snap.utilityRoutes.length} lines
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid={`restore-version-${snap.versionNumber}`}
                            onClick={() => void handleRestoreVersion(designId, snap.versionNumber)}
                            className="px-2 py-1 rounded bg-slate-900 hover:bg-blue-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {!currentUser ? (
                <div className="text-center py-8 space-y-3">
                  <p className="text-xs text-slate-600">Sign in to save, version, and reopen your kitchen CAD projects.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSavedDrawerOpen(false);
                      onRequireLogin();
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    Sign In / Register
                  </button>
                </div>
              ) : savedDesigns.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No saved projects yet. Click &quot;Save&quot; in the toolbar to store your current layout.
                </p>
              ) : (
                savedDesigns.map((d) => (
                  <div key={d.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">
                          {d.name} <span className="text-[10px] font-mono text-blue-700">v{d.version}</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {d.kitchenType} · {formatLength(d.room.lengthM, d.unit)} × {formatLength(d.room.widthM, d.unit)} ·{' '}
                          {d.items.length} equip · {(d.customShapes || []).length} shapes · {(d.utilityRoutes || []).length} routes
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.deletePlannerDesign(d.id);
                            setSavedDesigns((prev) => prev.filter((x) => x.id !== d.id));
                            if (designId === d.id) setDesignId(undefined);
                            onNotify('Removed saved project.', 'info');
                          } catch (err: any) {
                            onNotify(err?.message || 'Could not delete project.', 'error');
                          }
                        }}
                        className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                        title="Delete saved project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadSavedDesign(d)}
                        className="col-span-3 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Load &amp; Edit Project
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const copy = await api.duplicatePlannerDesign(d.id);
                            setSavedDesigns((prev) => [copy, ...prev]);
                            onNotify(`Duplicated project as "${copy.name}".`, 'success');
                          } catch (err: any) {
                            onNotify(err?.message || 'Could not duplicate project.', 'error');
                          }
                        }}
                        className="col-span-1 py-1.5 px-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareDesign(d.id)}
                        className="col-span-2 py-1.5 px-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" /> Share Link
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Send Design & Request Quotation Modal */}
      <PlannerQuoteModal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        designId={designId}
        designName={designName}
        kitchenType={kitchenType}
        unit={unit}
        room={room}
        items={items}
        wallFinishId={wallFinishId}
        floorFinishId={floorFinishId}
        layout2dImage={quoteSnapshots.layout2d}
        preview3dImage={quoteSnapshots.preview3d}
        currentUser={currentUser}
        settings={settings}
        onSuccess={(enquiryNo) => {
          onNotify(`Quotation request submitted (Enquiry ID: ${enquiryNo}).`, 'success');
        }}
      />
    </div>
  );
};
