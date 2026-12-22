import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut, Check, X } from 'lucide-react';
import {
  CustomShapeKind,
  PlacedEquipmentItem,
  PlannerCustomShape,
  PlannerDrawing,
  PlannerDrawingStyle,
  PlannerDrawToolId,
  PlannerLayerConfig,
  PlannerSnapSettings,
  PlannerUnit,
  PlannerUtilityRoute,
  PlannerUtilityStyleConfig,
  RoomConfig,
  RoomCustomWall,
  RoomOpening,
  RoomPillar,
  RoomUtilityPoint,
  UtilityPointType,
  UtilityRouteType,
  WallSide,
} from '../../types';
import {
  clamp,
  formatLength,
  getEffectiveFootprint,
  LayoutWarning,
  Rect2D,
  roundTo,
} from '../../utils/plannerMath';
import {
  CadEntityRef,
  CadValidationIssue,
  computeUtilityRouteMetrics,
  DEFAULT_PLANNER_LAYERS,
  DEFAULT_SNAP_SETTINGS,
  DEFAULT_UTILITY_STYLES,
  getDefaultLayerIdForRoute,
  getDefaultLayerIdForUtilityPoint,
  getEntityBounds,
  getLayerConfig,
  getOpeningCenterCoords,
  getShapeWorldPolygon,
  getUtilityPointMeta,
  getUtilityStyle,
  isEntityLocked,
  isEntitySelectable,
  isEntityVisible,
  PlannerActiveTool,
  PlannerCadSnapshot,
  SnapGuideLine,
  snapAngleDeg,
  snapOpeningToWall,
  snapPositionWithGuides,
  snapRoutePointFromPrevious,
} from '../../utils/plannerCad';
import {
  DRAW_TOOL_META,
  buildArcPoints,
  buildCirclePoints,
  buildEllipsePoints,
  buildParallelLine,
  buildRectanglePoints,
  buildSmoothCurvePoints,
  constrainAngle,
  distanceBetween,
  DEFAULT_DRAWING_STYLE,
  snapDrawingPoint,
  getDefaultStyleForTool,
} from '../../utils/plannerDrawing';

export interface Planner2DCanvasHandle {
  exportPngDataUrl: (designName?: string, options?: { utilityOnly?: boolean }) => string;
}

export interface CanvasDragMovePayload {
  deltas: Array<{ ref: CadEntityRef; xM?: number; zM?: number; dxM?: number; dzM?: number; wall?: WallSide; offsetM?: number }>;
}

interface Planner2DCanvasProps {
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  unit: PlannerUnit;
  selectedItemId: string | null;
  warnings: LayoutWarning[];
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, xM: number, zM: number) => void;
  onDropProductAt: (productId: string, xM: number, zM: number) => void;
  // Extended CAD Props
  customShapes?: PlannerCustomShape[];
  utilityRoutes?: PlannerUtilityRoute[];
  drawings?: PlannerDrawing[];
  layers?: PlannerLayerConfig[];
  utilityStyles?: PlannerUtilityStyleConfig[];
  snapSettings?: PlannerSnapSettings;
  activeTool?: PlannerActiveTool;
  activeShapeKind?: CustomShapeKind;
  activeRouteType?: UtilityRouteType;
  activeDrawTool?: PlannerDrawToolId | null;
  drawingStyle?: PlannerDrawingStyle;
  onSelectDrawing?: (drawingId: string | null) => void;
  onAddDrawing?: (drawing: PlannerDrawing) => void;
  onUpdateDrawing?: (drawingId: string, patch: Partial<PlannerDrawing>) => void;
  onDeleteDrawing?: (drawingId: string) => void;
  selectedRefs?: CadEntityRef[];
  cadIssues?: CadValidationIssue[];
  onSelectRefs?: (refs: CadEntityRef[]) => void;
  onBeginMutation?: () => void;
  onMoveEntities?: (payload: CanvasDragMovePayload) => void;
  onResizeEntity?: (ref: CadEntityRef, dims: { lengthM?: number; widthM?: number; depthM?: number; xM?: number; zM?: number }) => void;
  onRotateEntity?: (ref: CadEntityRef, rotationDeg: number) => void;
  onUpdateRoutePoint?: (routeId: string, pointIndex: number, xM: number, zM: number) => void;
  onUpdateCustomWallEndpoint?: (wallId: string, end: 'start' | 'end', xM: number, zM: number) => void;
  onCreateCustomWall?: (x1M: number, z1M: number, x2M: number, z2M: number) => void;
  onCreateDrawnShape?: (params: {
    shapeType: CustomShapeKind;
    xM: number;
    zM: number;
    lengthM: number;
    widthM: number;
    points?: Array<{ xM: number; zM: number }>;
  }) => void;
  onCreateUtilityRoute?: (routeType: UtilityRouteType, points: Array<{ xM: number; zM: number }>) => void;
  onQuickPlaceOnCanvas?: (kind: 'door' | 'window' | 'pillar', xM: number, zM: number) => void;
  onDropCadAsset?: (payload: { kind: 'arch' | 'utility' | 'shape'; value: string; xM: number; zM: number }) => void;
}

function getCategoryFill(plannerCategory: string): { fill: string; stroke: string } {
  const c = plannerCategory.toLowerCase();
  if (c.includes('cook') || c.includes('chinese')) return { fill: '#ffedd5', stroke: '#ea580c' };
  if (c.includes('sink') || c.includes('wash')) return { fill: '#e0f2fe', stroke: '#0284c7' };
  if (c.includes('refrig') || c.includes('freezer')) return { fill: '#dbeafe', stroke: '#1d4ed8' };
  if (c.includes('exhaust') || c.includes('hood')) return { fill: '#f1f5f9', stroke: '#475569' };
  if (c.includes('display') || c.includes('serving')) return { fill: '#fef3c7', stroke: '#d97706' };
  if (c.includes('bakery') || c.includes('ice cream')) return { fill: '#fce7f3', stroke: '#db2777' };
  if (c.includes('storage') || c.includes('rack')) return { fill: '#e2e8f0', stroke: '#334155' };
  return { fill: '#ecfdf5', stroke: '#059669' };
}

function getDrawingBoundsForShape(s: PlannerCustomShape): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const halfL = Math.max(0.05, s.lengthM / 2);
  const halfW = Math.max(0.05, s.widthM / 2);
  return { minX: s.xM - halfL, maxX: s.xM + halfL, minZ: s.zM - halfW, maxZ: s.zM + halfW };
}

function getDashArray(style: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '8 5';
  if (style === 'dotted') return '3 4';
  return undefined;
}

type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

type ActiveInteraction =
  | {
      mode: 'drag_entities';
      refs: CadEntityRef[];
      startPointerXM: number;
      startPointerZM: number;
      primaryRef: CadEntityRef;
      primaryStartXM: number;
      primaryStartZM: number;
      primarySizeX: number;
      primarySizeZ: number;
      initialPositions: Map<string, { xM: number; zM: number; wall?: WallSide; offsetM?: number }>;
    }
  | {
      mode: 'drag_opening';
      openingId: string;
    }
  | {
      mode: 'drag_route_vertex';
      routeId: string;
      pointIndex: number;
    }
  | {
      mode: 'drag_wall_end';
      wallId: string;
      end: 'start' | 'end';
    }
  | {
      mode: 'resize';
      ref: CadEntityRef;
      handle: ResizeHandleId;
      centerXM: number;
      centerZM: number;
      startLengthM: number;
      startWidthM: number;
      startPointerXM: number;
      startPointerZM: number;
      keepSquare: boolean;
    }
  | {
      mode: 'rotate';
      ref: CadEntityRef;
      centerXM: number;
      centerZM: number;
    }
  | {
      mode: 'marquee';
      startXM: number;
      startZM: number;
      currentXM: number;
      currentZM: number;
    }
  | {
      mode: 'pan';
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      mode: 'draw_shape_box';
      shapeType: CustomShapeKind;
      startXM: number;
      startZM: number;
      currentXM: number;
      currentZM: number;
    };

export const Planner2DCanvas = forwardRef<Planner2DCanvasHandle, Planner2DCanvasProps>(
  (
    {
      room,
      items,
      unit,
      selectedItemId,
      warnings,
      onSelectItem,
      onMoveItem,
      onDropProductAt,
      customShapes = [],
      utilityRoutes = [],
      drawings = [],
      layers = DEFAULT_PLANNER_LAYERS,
      utilityStyles = DEFAULT_UTILITY_STYLES,
      snapSettings = DEFAULT_SNAP_SETTINGS,
      activeTool = 'select',
      activeShapeKind = 'rectangle',
      activeRouteType = 'gas_line',
      activeDrawTool = null,
      drawingStyle = DEFAULT_DRAWING_STYLE,
      onSelectDrawing,
      onAddDrawing,
      onUpdateDrawing,
      onDeleteDrawing,
      selectedRefs,
      cadIssues = [],
      onSelectRefs,
      onBeginMutation,
      onMoveEntities,
      onResizeEntity,
      onRotateEntity,
      onUpdateRoutePoint,
      onUpdateCustomWallEndpoint,
      onCreateCustomWall,
      onCreateDrawnShape,
      onCreateUtilityRoute,
      onQuickPlaceOnCanvas,
      onDropCadAsset,
    },
    ref
  ) => {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [interaction, setInteraction] = useState<ActiveInteraction | null>(null);
    const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
    const [liveHudBadge, setLiveHudBadge] = useState<string | null>(null);

    // Multi-click drawing states (wall, route, freeform/polygon shape, measure)
    const [draftWallStart, setDraftWallStart] = useState<{ xM: number; zM: number } | null>(null);
    const [draftRoutePts, setDraftRoutePts] = useState<Array<{ xM: number; zM: number }>>([]);
    const [draftPolyPts, setDraftPolyPts] = useState<Array<{ xM: number; zM: number }>>([]);
    const [measurePts, setMeasurePts] = useState<{ a: { xM: number; zM: number }; b: { xM: number; zM: number } } | null>(null);
    const [cursorMeters, setCursorMeters] = useState<{ xM: number; zM: number } | null>(null);

    // DRAWING PEN state: accumulated click points, box-drag start, freehand samples, selected drawing
    const [drawPts, setDrawPts] = useState<Array<{ xM: number; zM: number }>>([]);
    const [drawDragStart, setDrawDragStart] = useState<{ xM: number; zM: number } | null>(null);
    const [drawCursor, setDrawCursor] = useState<{ xM: number; zM: number } | null>(null);
    const [freehandPts, setFreehandPts] = useState<Array<{ xM: number; zM: number }>>([]);
    const [isDrawingFreehand, setIsDrawingFreehand] = useState(false);
    const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
    const [drawDragDrawing, setDrawDragDrawing] = useState<{ id: string; startX: number; startZ: number; origPoints: Array<{ xM: number; zM: number }>; origCenterX?: number; origCenterZ?: number } | null>(null);

    // Keyboard handling for drawing tools: Esc cancel, Enter finish multi-point, Delete remove drawing
    useEffect(() => {
      const onKey = (ev: KeyboardEvent) => {
        const target = ev.target as HTMLElement | null;
        if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
        if (!activeDrawTool) return;
        if (ev.key === 'Escape') {
          setDrawPts([]);
          setDrawDragStart(null);
          setDrawCursor(null);
          setFreehandPts([]);
          setIsDrawingFreehand(false);
          setLiveHudBadge(null);
          ev.preventDefault();
        } else if (ev.key === 'Enter') {
          if (drawPts.length >= 2) {
            finishDrawingTool(drawPts, drawDragStart, drawCursor, freehandPts);
            ev.preventDefault();
          }
        } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedDrawingId) {
          onDeleteDrawing?.(selectedDrawingId);
          setSelectedDrawingId(null);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [activeDrawTool, drawPts, drawDragStart, drawCursor, freehandPts, selectedDrawingId, onDeleteDrawing]);

    // Clear active drafts when tool changes
    useEffect(() => {
      setDraftWallStart(null);
      setDraftRoutePts([]);
      setDraftPolyPts([]);
      if (activeTool !== 'measure') setMeasurePts(null);
      setDrawPts([]);
      setDrawDragStart(null);
      setDrawCursor(null);
      setFreehandPts([]);
      setIsDrawingFreehand(false);
      setDrawDragDrawing(null);
      setLiveHudBadge(null);
    }, [activeTool, activeRouteType, activeShapeKind, activeDrawTool]);

    // Helper: create a PlannerDrawing from tool + collected geometry
    const emitDrawing = (drawing: PlannerDrawing) => {
      onAddDrawing?.(drawing);
      setSelectedDrawingId(drawing.id);
      onSelectDrawing?.(drawing.id);
    };

    const baseStyle = (tool: PlannerDrawToolId): PlannerDrawingStyle => {
      const toolDefault = getDefaultStyleForTool(tool);
      if (drawingStyle) {
        // If the user explicitly changed the style via the panel, honour it.
        const isDefault = drawingStyle.strokeColor === DEFAULT_DRAWING_STYLE.strokeColor && drawingStyle.strokeWidthMm === DEFAULT_DRAWING_STYLE.strokeWidthMm;
        if (!isDefault) return { ...drawingStyle };
        return { ...toolDefault, ...drawingStyle, strokeColor: drawingStyle.strokeColor };
      }
      return toolDefault;
    };

    const drawId = () => `drw-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const effectiveSelectedRefs = useMemo<CadEntityRef[]>(() => {
      if (selectedRefs) return selectedRefs;
      if (selectedItemId) return [{ kind: 'equipment', id: selectedItemId }];
      return [];
    }, [selectedRefs, selectedItemId]);

    const selectedKeySet = useMemo(
      () => new Set(effectiveSelectedRefs.map((r) => `${r.kind}:${r.id}`)),
      [effectiveSelectedRefs]
    );

    const issueKeySet = useMemo(() => {
      const set = new Set<string>();
      warnings.forEach((w) => w.itemIds.forEach((id) => set.add(`equipment:${id}`)));
      cadIssues.forEach((iss) => iss.entityRefs.forEach((r) => set.add(`${r.kind}:${r.id}`)));
      return set;
    }, [warnings, cadIssues]);

    const snapshot: PlannerCadSnapshot = useMemo(
      () => ({ room, items, customShapes, utilityRoutes, drawings, layers }),
      [room, items, customShapes, utilityRoutes, drawings, layers]
    );

    // Coordinate layout inside SVG viewBox
    const pad = 76;
    const drawW = 780;
    const drawH = 540;
    const baseScale = Math.min(drawW / Math.max(room.lengthM, 1), drawH / Math.max(room.widthM, 1));
    const roomPxW = room.lengthM * baseScale;
    const roomPxH = room.widthM * baseScale;
    const originX = pad + (drawW - roomPxW) / 2;
    const originY = pad + (drawH - roomPxH) / 2;
    const baseViewBoxW = drawW + pad * 2;
    const baseViewBoxH = drawH + pad * 2;

    const vbW = baseViewBoxW / zoom;
    const vbH = baseViewBoxH / zoom;
    const vbX = (baseViewBoxW - vbW) / 2 - pan.x;
    const vbY = (baseViewBoxH - vbH) / 2 - pan.y;

    const toPxX = (xM: number) => originX + xM * baseScale;
    const toPxY = (zM: number) => originY + zM * baseScale;

    const clientToRoomMeters = (clientX: number, clientY: number): { xM: number; zM: number } => {
      const svg = svgRef.current;
      if (!svg) return { xM: room.lengthM / 2, zM: room.widthM / 2 };
      const rect = svg.getBoundingClientRect();
      const svgX = vbX + ((clientX - rect.left) / Math.max(1, rect.width)) * vbW;
      const svgY = vbY + ((clientY - rect.top) / Math.max(1, rect.height)) * vbH;
      return {
        xM: (svgX - originX) / baseScale,
        zM: (svgY - originY) / baseScale,
      };
    };

    const setSelection = (refs: CadEntityRef[]) => {
      if (onSelectRefs) {
        onSelectRefs(refs);
      } else {
        const eq = refs.find((r) => r.kind === 'equipment');
        onSelectItem(eq ? eq.id : null);
      }
    };

    const toggleOrSelectRef = (refObj: CadEntityRef, additive: boolean): CadEntityRef[] => {
      const key = `${refObj.kind}:${refObj.id}`;
      if (!additive) {
        if (selectedKeySet.has(key) && effectiveSelectedRefs.length > 1) {
          // Keep current multi-selection so user can drag multiple selected items together
          return effectiveSelectedRefs;
        }
        const next = [refObj];
        setSelection(next);
        return next;
      }
      const exists = effectiveSelectedRefs.some((r) => r.kind === refObj.kind && r.id === refObj.id);
      const next = exists
        ? effectiveSelectedRefs.filter((r) => !(r.kind === refObj.kind && r.id === refObj.id))
        : [...effectiveSelectedRefs, refObj];
      setSelection(next);
      return next;
    };

    const allOtherRects = useMemo(() => {
      const rects: Array<{ id: string; rect: Rect2D }> = [];
      items.forEach((it) => {
        const b = getEntityBounds({ kind: 'equipment', id: it.id }, snapshot);
        if (b) rects.push({ id: it.id, rect: b });
      });
      (room.pillars || []).forEach((p) => {
        const b = getEntityBounds({ kind: 'pillar', id: p.id }, snapshot);
        if (b) rects.push({ id: p.id, rect: b });
      });
      customShapes.forEach((sh) => {
        const b = getEntityBounds({ kind: 'customShape', id: sh.id }, snapshot);
        if (b) rects.push({ id: sh.id, rect: b });
      });
      return rects;
    }, [items, room.pillars, customShapes, snapshot]);

    const startDraggingEntity = (
      e: React.PointerEvent,
      refObj: CadEntityRef,
      locked: boolean,
      selectable: boolean
    ) => {
      if (activeTool === 'draw_wall' || activeTool === 'draw_route' || activeTool === 'draw_shape' || activeTool === 'measure' || activeTool === 'pan') {
        return;
      }
      e.stopPropagation();
      if (!selectable) return;
      const additive = e.ctrlKey || e.metaKey || e.shiftKey;
      const nextSelection = toggleOrSelectRef(refObj, additive);

      if (locked || additive) return;
      if (refObj.kind === 'opening') {
        onBeginMutation?.();
        setInteraction({ mode: 'drag_opening', openingId: refObj.id });
        return;
      }
      if (refObj.kind === 'utilityRoute') return;

      const pt = clientToRoomMeters(e.clientX, e.clientY);
      const draggableRefs = nextSelection.filter((r) => {
        if (r.kind === 'equipment') {
          const it = items.find((x) => x.id === r.id);
          return Boolean(it && !isEntityLocked(it, 'kitchen_equipment', layers));
        }
        if (r.kind === 'pillar') {
          const p = (room.pillars || []).find((x) => x.id === r.id);
          return Boolean(p && !isEntityLocked(p, 'pillars_beams', layers));
        }
        if (r.kind === 'utilityPoint') {
          const u = (room.utilities || []).find((x) => x.id === r.id);
          return Boolean(u && !isEntityLocked(u, getDefaultLayerIdForUtilityPoint(u.type), layers));
        }
        if (r.kind === 'customShape') {
          const s = customShapes.find((x) => x.id === r.id);
          return Boolean(s && !isEntityLocked(s, 'custom_shapes', layers));
        }
        if (r.kind === 'customWall') {
          const cw = (room.customWalls || []).find((x) => x.id === r.id);
          return Boolean(cw && !isEntityLocked(cw, 'walls_structure', layers));
        }
        return false;
      });

      if (draggableRefs.length === 0) return;

      const initialPositions = new Map<string, { xM: number; zM: number }>();
      let primaryStartXM = pt.xM;
      let primaryStartZM = pt.zM;
      let primarySizeX = 0.5;
      let primarySizeZ = 0.5;

      for (const r of draggableRefs) {
        const b = getEntityBounds(r, snapshot);
        if (!b) continue;
        const cx = (b.minX + b.maxX) / 2;
        const cz = (b.minZ + b.maxZ) / 2;
        initialPositions.set(`${r.kind}:${r.id}`, { xM: cx, zM: cz });
        if (r.kind === refObj.kind && r.id === refObj.id) {
          primaryStartXM = cx;
          primaryStartZM = cz;
          primarySizeX = Math.max(0.1, b.maxX - b.minX);
          primarySizeZ = Math.max(0.1, b.maxZ - b.minZ);
        }
      }

      onBeginMutation?.();
      setInteraction({
        mode: 'drag_entities',
        refs: draggableRefs,
        startPointerXM: pt.xM,
        startPointerZM: pt.zM,
        primaryRef: refObj,
        primaryStartXM,
        primaryStartZM,
        primarySizeX,
        primarySizeZ,
        initialPositions,
      });
    };

    const finishDraftRoute = (pts = draftRoutePts) => {
      if (pts.length >= 2) {
        onCreateUtilityRoute?.(activeRouteType, pts);
      }
      setDraftRoutePts([]);
      setLiveHudBadge(null);
    };

    const finishDraftPolygon = (pts = draftPolyPts) => {
      if (pts.length >= 3) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        pts.forEach((p) => {
          if (p.xM < minX) minX = p.xM;
          if (p.xM > maxX) maxX = p.xM;
          if (p.zM < minZ) minZ = p.zM;
          if (p.zM > maxZ) maxZ = p.zM;
        });
        const cx = roundTo((minX + maxX) / 2, 3);
        const cz = roundTo((minZ + maxZ) / 2, 3);
        const localPts = pts.map((p) => ({ xM: roundTo(p.xM - cx, 3), zM: roundTo(p.zM - cz, 3) }));
        onCreateDrawnShape?.({
          shapeType: activeShapeKind,
          xM: cx,
          zM: cz,
          lengthM: Math.max(0.25, roundTo(maxX - minX, 3)),
          widthM: Math.max(0.25, roundTo(maxZ - minZ, 3)),
          points: localPts,
        });
      }
      setDraftPolyPts([]);
      setLiveHudBadge(null);
    };

    // -------- DRAWING PEN geometry helpers --------
    const collectionPoints = useMemo<Array<{ xM: number; zM: number }>>(() => {
      const pts: Array<{ xM: number; zM: number }> = [];
      items.forEach((it) => pts.push({ xM: it.xM, zM: it.zM }));
      (room.pillars || []).forEach((p) => pts.push({ xM: p.xM, zM: p.zM }));
      customShapes.forEach((s) => pts.push({ xM: s.xM, zM: s.zM }));
      drawings.forEach((d) => {
        pts.push(...d.points);
        if (d.centerXM !== undefined && d.centerZM !== undefined) pts.push({ xM: d.centerXM, zM: d.centerZM });
      });
      return pts;
    }, [items, room.pillars, customShapes, drawings]);

    const shapeRects = useMemo(
      () =>
        customShapes.map((s) => {
          const b = getDrawingBoundsForShape(s);
          return b;
        }),
      [customShapes]
    );

    const snapDrawPoint = (raw: { xM: number; zM: number }, e: { ctrlKey?: boolean; metaKey?: boolean }, alignTo?: { xM: number; zM: number } | null) => {
      return snapDrawingPoint(raw, {
        snapSettings,
        disableSnap: Boolean(e.ctrlKey || e.metaKey),
        existingPoints: collectionPoints,
        centers: drawings
          .filter((d) => d.centerXM !== undefined && d.centerZM !== undefined)
          .map((d) => ({ xM: d.centerXM as number, zM: d.centerZM as number })),
        shapes: shapeRects,
        alignTo: alignTo || null,
        room,
      });
    };

    const finishDrawingTool = (pts = drawPts, start = drawDragStart, cursor = drawCursor, free = freehandPts) => {
      if (!activeDrawTool) return;
      const meta = DRAW_TOOL_META[activeDrawTool];
      const style = baseStyle(activeDrawTool);
      const id = drawId();
      const tool = activeDrawTool;

      // Drag / two-point tools
      if (tool === 'pen_line' || tool === 'pen_polyline' || tool === 'pen_dimension' || tool === 'pen_centerline' || tool === 'pen_guideline' || tool === 'pen_parallel' || tool === 'pen_offset') {
        if (pts.length >= 2) {
          const p1 = pts[0];
          const p2 = pts[pts.length - 1];
          if (distanceBetween(p1, p2) < 0.03) return;
          if (tool === 'pen_parallel') {
            const spacing = 0.5; // default; can be adjusted later
            const [a, b] = buildParallelLine(p1, p2, spacing);
            emitDrawing({ id, kind: 'line', points: [a, b], style: { ...style }, createdAt: new Date().toISOString() });
            const [c, d] = buildParallelLine(p1, p2, -spacing);
            emitDrawing({ id: drawId(), kind: 'line', points: [c, d], style: { ...style }, createdAt: new Date().toISOString() });
          } else if (tool === 'pen_offset') {
            const [a, b] = buildParallelLine(p1, p2, 0.5);
            emitDrawing({ id, kind: 'line', points: [a, b], style: { ...style }, createdAt: new Date().toISOString() });
          } else if (tool === 'pen_polyline' || meta.points === 'multi') {
            emitDrawing({ id, kind: 'polyline', points: pts.map((p) => ({ ...p })), style, createdAt: new Date().toISOString() });
          } else {
            const kind = tool === 'pen_dimension' ? 'dimension' : tool === 'pen_centerline' ? 'centerline' : tool === 'pen_guideline' ? 'guideline' : 'line';
            emitDrawing({ id, kind, points: [p1, p2], style, createdAt: new Date().toISOString() });
          }
        }
        setDrawPts([]);
        setDrawDragStart(null);
        setDrawCursor(null);
        setLiveHudBadge(null);
        return;
      }

      // Two-point box tools (rectangle/square/circle/ellipse) use start + cursor
      const a = start || pts[0] || null;
      const b = cursor || pts[pts.length - 1] || null;
      if (tool === 'pen_rectangle' || tool === 'pen_square') {
        if (a && b) {
          let end = b;
          if (tool === 'pen_square') {
            const dx = b.xM - a.xM;
            const dz = b.zM - a.zM;
            const side = Math.max(Math.abs(dx), Math.abs(dz));
            end = { xM: a.xM + Math.sign(dx || 1) * side, zM: a.zM + Math.sign(dz || 1) * side };
          }
          const rectPts = buildRectanglePoints(a, end);
          emitDrawing({ id, kind: 'rectangle', points: rectPts, style, createdAt: new Date().toISOString() });
        }
      } else if (tool === 'pen_circle') {
        if (a && b) {
          const radiusM = distanceBetween(a, b);
          if (radiusM > 0.02) {
            emitDrawing({ id, kind: 'circle', centerXM: a.xM, centerZM: a.zM, radiusM, points: buildCirclePoints(a, radiusM), style, createdAt: new Date().toISOString() });
          }
        }
      } else if (tool === 'pen_ellipse') {
        if (a && b) {
          const rx = Math.abs(b.xM - a.xM);
          const rz = Math.abs(b.zM - a.zM);
          if (rx > 0.02 && rz > 0.02) {
            emitDrawing({ id, kind: 'ellipse', centerXM: a.xM, centerZM: a.zM, radiusXM: rx, radiusZM: rz, points: buildEllipsePoints(a, rx, rz), style, createdAt: new Date().toISOString() });
          }
        }
      } else if (tool === 'pen_arc' || tool === 'pen_doorswing') {
        if (pts.length >= 3) {
          const center = pts[0];
          const startPt = pts[1];
          const endPt = pts[2];
          const radiusM = distanceBetween(center, startPt);
          const startDeg = (Math.atan2(startPt.zM - center.zM, startPt.xM - center.xM) * 180) / Math.PI;
          const endDeg = (Math.atan2(endPt.zM - center.zM, endPt.xM - center.xM) * 180) / Math.PI;
          emitDrawing({
            id,
            kind: tool === 'pen_doorswing' ? 'doorswing' : 'arc',
            centerXM: center.xM,
            centerZM: center.zM,
            radiusM,
            startAngleDeg: startDeg,
            endAngleDeg: endDeg,
            points: buildArcPoints(center, radiusM, startDeg, endDeg),
            style,
            createdAt: new Date().toISOString(),
          });
        }
      } else if (tool === 'pen_curve') {
        if (pts.length >= 2) {
          const curvePts = pts.length >= 3 ? buildSmoothCurvePoints(pts) : pts;
          emitDrawing({ id, kind: 'curve', points: curvePts, style, createdAt: new Date().toISOString() });
        }
      } else if (tool === 'pen_polygon' || tool === 'pen_customshape') {
        if (pts.length >= 3) {
          emitDrawing({ id, kind: 'polygon', points: pts.map((p) => ({ ...p })), style, createdAt: new Date().toISOString() });
        }
      } else if (tool === 'pen_wall' || tool === 'pen_partition') {
        if (a && b) {
          emitDrawing({
            id,
            kind: 'wall',
            points: [a, b],
            thicknessM: tool === 'pen_partition' ? 0.1 : 0.12,
            heightM: room.heightM,
            extruded3D: true,
            style: { ...style, presetId: tool === 'pen_partition' ? 'partition' : 'wall' },
            createdAt: new Date().toISOString(),
          });
        }
      } else if (tool === 'pen_freehand') {
        if (free.length >= 2) {
          emitDrawing({ id, kind: 'freehand', points: free.map((p) => ({ ...p })), style, createdAt: new Date().toISOString() });
        }
      }
      setDrawPts([]);
      setDrawDragStart(null);
      setDrawCursor(null);
      setFreehandPts([]);
      setIsDrawingFreehand(false);
      setLiveHudBadge(null);
    };

    const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
      const pt = clientToRoomMeters(e.clientX, e.clientY);

      // DRAWING PEN tool takes precedence when active
      if (activeDrawTool) {
        if (!selectedDrawingId) setSelectedDrawingId(null);
        const tool = activeDrawTool;
        const snap = snapDrawPoint(pt, e, drawPts.length > 0 ? drawPts[drawPts.length - 1] : null);
        const p = { xM: clamp(snap.xM, 0, room.lengthM), zM: clamp(snap.zM, 0, room.widthM) };

        if (tool === 'pen_freehand') {
          // Freehand: accumulate points while pointer held
          setIsDrawingFreehand(true);
          setFreehandPts([p]);
          setDrawDragStart(p);
          return;
        }

        if (tool === 'pen_arc' || tool === 'pen_doorswing') {
          setDrawPts((curr) => [...curr, p]);
          return;
        }

        if (tool === 'pen_polyline' || tool === 'pen_curve' || tool === 'pen_polygon' || tool === 'pen_customshape') {
          setDrawPts((curr) => [...curr, p]);
          return;
        }

        // two-click box/line tools
        if (!drawDragStart) {
          setDrawDragStart(p);
          setDrawPts([p]);
          setDrawCursor(p);
        } else {
          // second click completes the shape
          let end = p;
          if (e.shiftKey) end = constrainAngle(drawDragStart, p, 45);
          setDrawCursor(end);
          finishDrawingTool([drawDragStart, end], drawDragStart, end, freehandPts);
        }
        return;
      }

      if (activeTool === 'pan' || e.button === 1) {
        setInteraction({
          mode: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPanX: pan.x,
          startPanY: pan.y,
        });
        return;
      }

      if (e.button !== 0) return;

      if (activeTool === 'place_door' || activeTool === 'place_window' || activeTool === 'place_pillar') {
        const kind = activeTool === 'place_door' ? 'door' : activeTool === 'place_window' ? 'window' : 'pillar';
        onQuickPlaceOnCanvas?.(kind, clamp(roundTo(pt.xM, 2), 0, room.lengthM), clamp(roundTo(pt.zM, 2), 0, room.widthM));
        return;
      }

      if (activeTool === 'draw_wall') {
        const snapped = snapRoutePointFromPrevious(draftWallStart, pt, snapSettings, e.shiftKey);
        if (!draftWallStart) {
          setDraftWallStart({
            xM: clamp(snapped.xM, 0, room.lengthM),
            zM: clamp(snapped.zM, 0, room.widthM),
          });
        } else {
          const endX = clamp(snapped.xM, 0, room.lengthM);
          const endZ = clamp(snapped.zM, 0, room.widthM);
          if (Math.hypot(endX - draftWallStart.xM, endZ - draftWallStart.zM) >= 0.15) {
            onCreateCustomWall?.(draftWallStart.xM, draftWallStart.zM, endX, endZ);
          }
          setDraftWallStart(null);
        }
        return;
      }

      if (activeTool === 'draw_route') {
        const prev = draftRoutePts.length > 0 ? draftRoutePts[draftRoutePts.length - 1] : null;
        const snapped = snapRoutePointFromPrevious(prev, pt, snapSettings, e.shiftKey || snapSettings.angleSnapDeg === 90);
        const clamped = {
          xM: clamp(snapped.xM, 0, room.lengthM),
          zM: clamp(snapped.zM, 0, room.widthM),
        };
        // Avoid accidental duplicate double-click vertex
        if (prev && Math.hypot(clamped.xM - prev.xM, clamped.zM - prev.zM) < 0.08) {
          return;
        }
        setDraftRoutePts((curr) => [...curr, clamped]);
        return;
      }

      if (activeTool === 'draw_shape') {
        const g = snapSettings.enabled && snapSettings.snapToGrid ? Math.min(snapSettings.gridSizeM, 0.25) : 0.05;
        const sx = clamp(roundTo(Math.round(pt.xM / g) * g, 3), 0, room.lengthM);
        const sz = clamp(roundTo(Math.round(pt.zM / g) * g, 3), 0, room.widthM);

        if (activeShapeKind === 'polygon' || activeShapeKind === 'freeform') {
          setDraftPolyPts((curr) => [...curr, { xM: sx, zM: sz }]);
          return;
        }
        setInteraction({
          mode: 'draw_shape_box',
          shapeType: activeShapeKind,
          startXM: sx,
          startZM: sz,
          currentXM: sx,
          currentZM: sz,
        });
        return;
      }

      if (activeTool === 'measure') {
        const p = { xM: roundTo(pt.xM, 3), zM: roundTo(pt.zM, 3) };
        if (!measurePts || (measurePts.a.xM !== measurePts.b.xM || measurePts.a.zM !== measurePts.b.zM)) {
          setMeasurePts({ a: p, b: p });
        } else {
          setMeasurePts({ a: measurePts.a, b: p });
        }
        return;
      }

      // Empty floor drag starts Marquee Multi-Selection
      setSelection([]);
      setInteraction({
        mode: 'marquee',
        startXM: pt.xM,
        startZM: pt.zM,
        currentXM: pt.xM,
        currentZM: pt.zM,
      });
    };

    const handleCanvasDoubleClick = () => {
      if (activeDrawTool && DRAW_TOOL_META[activeDrawTool].points === 'multi' && drawPts.length >= 2) {
        finishDrawingTool(drawPts, drawDragStart, drawCursor, freehandPts);
        return;
      }
      if (activeTool === 'draw_route' && draftRoutePts.length >= 2) {
        finishDraftRoute(draftRoutePts);
      } else if (activeTool === 'draw_shape' && (activeShapeKind === 'polygon' || activeShapeKind === 'freeform') && draftPolyPts.length >= 3) {
        finishDraftPolygon(draftPolyPts);
      }
    };

    const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
      const pt = clientToRoomMeters(e.clientX, e.clientY);
      setCursorMeters(pt);

      // DRAWING PEN live preview tracking
      if (activeDrawTool) {
        if (activeDrawTool === 'pen_freehand' && isDrawingFreehand) {
          setFreehandPts((curr) => [...curr, { xM: clamp(pt.xM, 0, room.lengthM), zM: clamp(pt.zM, 0, room.widthM) }]);
          return;
        }
        const last = drawPts.length > 0 ? drawPts[drawPts.length - 1] : drawDragStart;
        const snap = snapDrawPoint(pt, e, last);
        let next = { xM: clamp(snap.xM, 0, room.lengthM), zM: clamp(snap.zM, 0, room.widthM) };
        if (e.shiftKey && last) next = constrainAngle(last, next, 45);
        setDrawCursor(next);
        // Live HUD measurement
        const meta = DRAW_TOOL_META[activeDrawTool];
        if (activeDrawTool === 'pen_circle' && drawDragStart) {
          const r = distanceBetween(drawDragStart, next);
          setLiveHudBadge(`R: ${formatLength(r, unit)} · Ø ${formatLength(r * 2, unit)}`);
        } else if ((activeDrawTool === 'pen_rectangle' || activeDrawTool === 'pen_square') && drawDragStart) {
          const w = Math.abs(next.xM - drawDragStart.xM);
          const h = Math.abs(next.zM - drawDragStart.zM);
          setLiveHudBadge(`${formatLength(activeDrawTool === 'pen_square' ? Math.max(w, h) : w, unit)} × ${formatLength(activeDrawTool === 'pen_square' ? Math.max(w, h) : h, unit)}`);
        } else if (activeDrawTool === 'pen_ellipse' && drawDragStart) {
          setLiveHudBadge(`${formatLength(Math.abs(next.xM - drawDragStart.xM), unit)} × ${formatLength(Math.abs(next.zM - drawDragStart.zM), unit)}`);
        } else if (last && (activeDrawTool === 'pen_line' || activeDrawTool === 'pen_dimension' || activeDrawTool === 'pen_wall' || activeDrawTool === 'pen_partition' || activeDrawTool === 'pen_centerline' || activeDrawTool === 'pen_guideline' || activeDrawTool === 'pen_parallel' || activeDrawTool === 'pen_offset')) {
          setLiveHudBadge(`${formatLength(distanceBetween(last, next), unit)} · ${Math.round((Math.atan2(next.zM - last.zM, next.xM - last.xM) * 180) / Math.PI)}°`);
        } else if ((activeDrawTool === 'pen_arc' || activeDrawTool === 'pen_doorswing') && drawPts.length >= 1) {
          const c = drawPts[0];
          const r = drawPts.length >= 2 ? distanceBetween(c, drawPts[1]) : distanceBetween(c, next);
          setLiveHudBadge(`R: ${formatLength(r, unit)}`);
        } else if (meta.points === 'multi' && drawPts.length >= 1) {
          setLiveHudBadge(`${formatLength(distanceBetween(last || next, next), unit)} · ${drawPts.length + 1} pts`);
        }
        return;
      }

      // DRAWING move: drag an existing drawing
      if (drawDragDrawing) {
        const dx = pt.xM - drawDragDrawing.startX;
        const dz = pt.zM - drawDragDrawing.startZ;
        onUpdateDrawing?.(drawDragDrawing.id, {
          points: drawDragDrawing.origPoints.map((p) => ({ xM: roundTo(p.xM + dx, 4), zM: roundTo(p.zM + dz, 4) })),
          centerXM: drawDragDrawing.origCenterX !== undefined ? roundTo(drawDragDrawing.origCenterX + dx, 4) : undefined,
          centerZM: drawDragDrawing.origCenterZ !== undefined ? roundTo(drawDragDrawing.origCenterZ + dz, 4) : undefined,
        });
        return;
      }

      if (activeTool === 'measure' && measurePts && e.buttons === 1) {
        setMeasurePts({ a: measurePts.a, b: { xM: roundTo(pt.xM, 3), zM: roundTo(pt.zM, 3) } });
      }

      if (!interaction) return;

      if (interaction.mode === 'pan') {
        const svg = svgRef.current;
        if (!svg) return;
        const rect = svg.getBoundingClientRect();
        const scaleX = vbW / Math.max(1, rect.width);
        const scaleY = vbH / Math.max(1, rect.height);
        setPan({
          x: interaction.startPanX + (e.clientX - interaction.startClientX) * scaleX,
          y: interaction.startPanY + (e.clientY - interaction.startClientY) * scaleY,
        });
        return;
      }

      if (interaction.mode === 'marquee') {
        setInteraction({ ...interaction, currentXM: pt.xM, currentZM: pt.zM });
        return;
      }

      if (interaction.mode === 'draw_shape_box') {
        const g = snapSettings.enabled && snapSettings.snapToGrid ? Math.min(snapSettings.gridSizeM, 0.25) : 0.05;
        const cx = clamp(roundTo(Math.round(pt.xM / g) * g, 3), 0, room.lengthM);
        const cz = clamp(roundTo(Math.round(pt.zM / g) * g, 3), 0, room.widthM);
        setInteraction({ ...interaction, currentXM: cx, currentZM: cz });
        const len = Math.abs(cx - interaction.startXM);
        const wid = interaction.shapeType === 'square' || interaction.shapeType === 'circle' ? len : Math.abs(cz - interaction.startZM);
        setLiveHudBadge(`${formatLength(len, unit)} × ${formatLength(wid, unit)}`);
        return;
      }

      if (interaction.mode === 'drag_opening') {
        const op = (room.openings || []).find((o) => o.id === interaction.openingId);
        if (!op) return;
        const snapped = snapOpeningToWall(room, pt.xM, pt.zM, op, snapSettings, e.shiftKey);
        setLiveHudBadge(
          `${snapped.wall.toUpperCase()} wall · Corner offset: ${formatLength(snapped.nearestCornerDistanceM, unit)}`
        );
        onMoveEntities?.({
          deltas: [{ ref: { kind: 'opening', id: op.id }, wall: snapped.wall, offsetM: snapped.offsetM }],
        });
        return;
      }

      if (interaction.mode === 'drag_route_vertex') {
        const g = snapSettings.enabled && snapSettings.snapToGrid ? Math.min(snapSettings.gridSizeM, 0.25) : 0.05;
        const sx = clamp(roundTo(Math.round(pt.xM / g) * g, 3), 0, room.lengthM);
        const sz = clamp(roundTo(Math.round(pt.zM / g) * g, 3), 0, room.widthM);
        onUpdateRoutePoint?.(interaction.routeId, interaction.pointIndex, sx, sz);
        setLiveHudBadge(`Vertex (${formatLength(sx, unit)}, ${formatLength(sz, unit)})`);
        return;
      }

      if (interaction.mode === 'drag_wall_end') {
        const g = snapSettings.enabled && snapSettings.snapToGrid ? Math.min(snapSettings.gridSizeM, 0.25) : 0.05;
        const sx = clamp(roundTo(Math.round(pt.xM / g) * g, 3), 0, room.lengthM);
        const sz = clamp(roundTo(Math.round(pt.zM / g) * g, 3), 0, room.widthM);
        onUpdateCustomWallEndpoint?.(interaction.wallId, interaction.end, sx, sz);
        return;
      }

      if (interaction.mode === 'rotate') {
        const rawDeg = (Math.atan2(pt.zM - interaction.centerZM, pt.xM - interaction.centerXM) * 180) / Math.PI + 90;
        const snappedDeg = snapAngleDeg(rawDeg, snapSettings.enabled ? snapSettings.angleSnapDeg : 0);
        setLiveHudBadge(`Rotation: ${snappedDeg}°`);
        onRotateEntity?.(interaction.ref, snappedDeg);
        return;
      }

      if (interaction.mode === 'resize') {
        const dx = pt.xM - interaction.startPointerXM;
        const dz = pt.zM - interaction.startPointerZM;
        let nextL = interaction.startLengthM;
        let nextW = interaction.startWidthM;
        if (interaction.handle.includes('e')) nextL = interaction.startLengthM + dx * 2;
        if (interaction.handle.includes('w')) nextL = interaction.startLengthM - dx * 2;
        if (interaction.handle.includes('s')) nextW = interaction.startWidthM + dz * 2;
        if (interaction.handle.includes('n')) nextW = interaction.startWidthM - dz * 2;

        const step = snapSettings.enabled && snapSettings.snapToGrid ? Math.min(snapSettings.gridSizeM, 0.1) : 0.05;
        nextL = clamp(roundTo(Math.round(nextL / step) * step, 3), 0.15, room.lengthM);
        nextW = clamp(roundTo(Math.round(nextW / step) * step, 3), 0.15, room.widthM);
        if (interaction.keepSquare) {
          const s = Math.max(nextL, nextW);
          nextL = s;
          nextW = s;
        }
        setLiveHudBadge(`Size: ${formatLength(nextL, unit)} × ${formatLength(nextW, unit)}`);
        if (interaction.ref.kind === 'pillar') {
          onResizeEntity?.(interaction.ref, { widthM: nextL, depthM: nextW });
        } else {
          onResizeEntity?.(interaction.ref, { lengthM: nextL, widthM: nextW });
        }
        return;
      }

      if (interaction.mode === 'drag_entities') {
        const rawDx = pt.xM - interaction.startPointerXM;
        const rawDz = pt.zM - interaction.startPointerZM;
        const rawPrimaryX = interaction.primaryStartXM + rawDx;
        const rawPrimaryZ = interaction.primaryStartZM + rawDz;
        const excludeIds = new Set(interaction.refs.map((r) => r.id));

        const snapped = snapPositionWithGuides({
          rawXM: rawPrimaryX,
          rawZM: rawPrimaryZ,
          sizeX: interaction.primarySizeX,
          sizeZ: interaction.primarySizeZ,
          room,
          snapSettings,
          otherRects: allOtherRects,
          utilityPoints: room.utilities || [],
          excludeIds,
        });

        setSnapGuides(snapped.guides);
        const finalDx = snapped.xM - interaction.primaryStartXM;
        const finalDz = snapped.zM - interaction.primaryStartZM;

        const wallLeft = Math.max(0, snapped.xM - interaction.primarySizeX / 2);
        const wallTop = Math.max(0, snapped.zM - interaction.primarySizeZ / 2);
        const wallRight = Math.max(0, room.lengthM - (snapped.xM + interaction.primarySizeX / 2));
        const wallBottom = Math.max(0, room.widthM - (snapped.zM + interaction.primarySizeZ / 2));
        setLiveHudBadge(
          `W: ${formatLength(wallLeft, unit)} · N: ${formatLength(wallTop, unit)} · E: ${formatLength(wallRight, unit)} · S: ${formatLength(wallBottom, unit)}`
        );

        const deltas = interaction.refs.map((r) => {
          const init = interaction.initialPositions.get(`${r.kind}:${r.id}`);
          const nextX = clamp(roundTo((init?.xM ?? snapped.xM) + finalDx, 3), -0.5, room.lengthM + 0.5);
          const nextZ = clamp(roundTo((init?.zM ?? snapped.zM) + finalDz, 3), -0.5, room.widthM + 0.5);
          return {
            ref: r,
            xM: nextX,
            zM: nextZ,
            dxM: roundTo(finalDx, 3),
            dzM: roundTo(finalDz, 3),
          };
        });

        if (onMoveEntities) {
          onMoveEntities({ deltas });
        } else if (deltas.length === 1 && deltas[0].ref.kind === 'equipment' && deltas[0].xM !== undefined && deltas[0].zM !== undefined) {
          onMoveItem(deltas[0].ref.id, deltas[0].xM, deltas[0].zM);
        }
      }
    };

    const handleCanvasPointerUp = () => {
      if (activeDrawTool === 'pen_freehand' && isDrawingFreehand) {
        finishDrawingTool(drawPts, drawDragStart, drawCursor, freehandPts);
        return;
      }
      if (drawDragDrawing) {
        setDrawDragDrawing(null);
        return;
      }
      if (!interaction) return;

      if (interaction.mode === 'marquee') {
        const minX = Math.min(interaction.startXM, interaction.currentXM);
        const maxX = Math.max(interaction.startXM, interaction.currentXM);
        const minZ = Math.min(interaction.startZM, interaction.currentZM);
        const maxZ = Math.max(interaction.startZM, interaction.currentZM);
        if (maxX - minX > 0.12 || maxZ - minZ > 0.12) {
          const picked: CadEntityRef[] = [];
          const inBox = (b: Rect2D | null) =>
            b !== null && b.maxX >= minX && b.minX <= maxX && b.maxZ >= minZ && b.minZ <= maxZ;

          items.forEach((it) => {
            if (isEntitySelectable(it, 'kitchen_equipment', layers) && inBox(getEntityBounds({ kind: 'equipment', id: it.id }, snapshot))) {
              picked.push({ kind: 'equipment', id: it.id });
            }
          });
          (room.pillars || []).forEach((p) => {
            if (isEntitySelectable(p, 'pillars_beams', layers) && inBox(getEntityBounds({ kind: 'pillar', id: p.id }, snapshot))) {
              picked.push({ kind: 'pillar', id: p.id });
            }
          });
          customShapes.forEach((s) => {
            if (isEntitySelectable(s, 'custom_shapes', layers) && inBox(getEntityBounds({ kind: 'customShape', id: s.id }, snapshot))) {
              picked.push({ kind: 'customShape', id: s.id });
            }
          });
          (room.utilities || []).forEach((u) => {
            const dl = getDefaultLayerIdForUtilityPoint(u.type);
            if (isEntitySelectable(u, dl, layers) && inBox(getEntityBounds({ kind: 'utilityPoint', id: u.id }, snapshot))) {
              picked.push({ kind: 'utilityPoint', id: u.id });
            }
          });
          setSelection(picked);
        }
      } else if (interaction.mode === 'draw_shape_box') {
        const minX = Math.min(interaction.startXM, interaction.currentXM);
        const maxX = Math.max(interaction.startXM, interaction.currentXM);
        const minZ = Math.min(interaction.startZM, interaction.currentZM);
        const maxZ = Math.max(interaction.startZM, interaction.currentZM);
        let lengthM = Math.max(0.35, roundTo(maxX - minX, 3));
        let widthM = Math.max(0.35, roundTo(maxZ - minZ, 3));
        if (interaction.shapeType === 'square' || interaction.shapeType === 'circle') {
          const s = Math.max(lengthM, widthM);
          lengthM = s;
          widthM = s;
        }
        const xM = roundTo((minX + maxX) / 2, 3);
        const zM = roundTo((minZ + maxZ) / 2, 3);
        onCreateDrawnShape?.({
          shapeType: interaction.shapeType,
          xM: clamp(xM, lengthM / 2, Math.max(lengthM / 2, room.lengthM - lengthM / 2)),
          zM: clamp(zM, widthM / 2, Math.max(widthM / 2, room.widthM - widthM / 2)),
          lengthM,
          widthM,
        });
      }

      setInteraction(null);
      setSnapGuides([]);
      setLiveHudBadge(null);
    };

    const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };

    const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      const pt = clientToRoomMeters(e.clientX, e.clientY);
      const xM = roundTo(clamp(pt.xM, 0.25, Math.max(0.25, room.lengthM - 0.25)), 2);
      const zM = roundTo(clamp(pt.zM, 0.25, Math.max(0.25, room.widthM - 0.25)), 2);

      const productId = e.dataTransfer.getData('text/kitchkraft-product-id');
      if (productId) {
        onDropProductAt(productId, xM, zM);
        return;
      }
      const archId = e.dataTransfer.getData('text/kitchkraft-arch-id');
      if (archId) {
        onDropCadAsset?.({ kind: 'arch', value: archId, xM, zM });
        return;
      }
      const utilType = e.dataTransfer.getData('text/kitchkraft-utility-type');
      if (utilType) {
        onDropCadAsset?.({ kind: 'utility', value: utilType, xM, zM });
        return;
      }
      const shapeKind = e.dataTransfer.getData('text/kitchkraft-shape-preset');
      if (shapeKind) {
        onDropCadAsset?.({ kind: 'shape', value: shapeKind, xM, zM });
      }
    };

    // High-resolution PNG export for 2D CAD Blueprint & Utility Layout PDF/PNG
    useImperativeHandle(ref, () => ({
      exportPngDataUrl: (designName = 'KitchKraft 2D Kitchen Layout', options) => {
        const utilityOnly = Boolean(options?.utilityOnly);
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 1080;
        const ctx = canvas.getContext('2d')!;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Blueprint Header Banner
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, 78);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.fillText(
          `KITCHKRAFT INDUSTRIES PVT. LTD. — ${designName}${utilityOnly ? ' (MEP UTILITY LAYOUT)' : ''}`,
          32,
          36
        );
        ctx.fillStyle = '#94a3b8';
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillText(
          `Room: ${formatLength(room.lengthM, unit)} × ${formatLength(room.widthM, unit)} × ${formatLength(room.heightM, unit)} | Equipment: ${items.length} | Custom Shapes: ${customShapes.length} | Utility Lines: ${utilityRoutes.length}`,
          32,
          60
        );

        const cPadX = 110;
        const cPadY = 140;
        const cAreaW = 1380;
        const cAreaH = 780;
        const cScale = Math.min(cAreaW / Math.max(room.lengthM, 1), cAreaH / Math.max(room.widthM, 1));
        const rW = room.lengthM * cScale;
        const rH = room.widthM * cScale;
        const ox = cPadX + (cAreaW - rW) / 2;
        const oy = cPadY + (cAreaH - rH) / 2;

        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(ox, oy, rW, rH);

        // Grid
        const gStep = Math.max(0.25, snapSettings.gridSizeM || 0.5);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        for (let gx = gStep; gx < room.lengthM; gx += gStep) {
          ctx.beginPath();
          ctx.moveTo(ox + gx * cScale, oy);
          ctx.lineTo(ox + gx * cScale, oy + rH);
          ctx.stroke();
        }
        for (let gz = gStep; gz < room.widthM; gz += gStep) {
          ctx.beginPath();
          ctx.moveTo(ox, oy + gz * cScale);
          ctx.lineTo(ox + rW, oy + gz * cScale);
          ctx.stroke();
        }

        // Exterior Walls
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 7;
        ctx.strokeRect(ox, oy, rW, rH);

        // Dimension Labels
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Length: ${formatLength(room.lengthM, unit)}`, ox + rW / 2, oy - 24);
        ctx.save();
        ctx.translate(ox - 34, oy + rH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(`Width: ${formatLength(room.widthM, unit)}`, 0, 0);
        ctx.restore();

        const layerPrintable = (id: PlannerLayerConfig['id']) => {
          const l = getLayerConfig(layers, id);
          return l.visible && l.printable;
        };

        // Custom Walls
        if (layerPrintable('walls_structure')) {
          for (const cw of room.customWalls || []) {
            if (cw.hidden) continue;
            ctx.strokeStyle = cw.wallType === 'partition' ? '#475569' : '#0f172a';
            ctx.lineWidth = Math.max(4, (cw.thicknessM || 0.12) * cScale);
            ctx.beginPath();
            ctx.moveTo(ox + cw.x1M * cScale, oy + cw.z1M * cScale);
            ctx.lineTo(ox + cw.x2M * cScale, oy + cw.z2M * cScale);
            ctx.stroke();
          }
        }

        // Openings
        if (layerPrintable('doors_windows')) {
          for (const op of room.openings || []) {
            if (op.hidden) continue;
            const color = op.type === 'door' ? '#16a34a' : op.type === 'window' ? '#0284c7' : '#d97706';
            ctx.strokeStyle = color;
            ctx.lineWidth = 9;
            ctx.beginPath();
            if (op.wall === 'north') {
              ctx.moveTo(ox + op.offsetM * cScale, oy);
              ctx.lineTo(ox + (op.offsetM + op.widthM) * cScale, oy);
            } else if (op.wall === 'south') {
              ctx.moveTo(ox + op.offsetM * cScale, oy + rH);
              ctx.lineTo(ox + (op.offsetM + op.widthM) * cScale, oy + rH);
            } else if (op.wall === 'west') {
              ctx.moveTo(ox, oy + op.offsetM * cScale);
              ctx.lineTo(ox, oy + (op.offsetM + op.widthM) * cScale);
            } else {
              ctx.moveTo(ox + rW, oy + op.offsetM * cScale);
              ctx.lineTo(ox + rW, oy + (op.offsetM + op.widthM) * cScale);
            }
            ctx.stroke();
          }
        }

        // Pillars
        if (layerPrintable('pillars_beams')) {
          for (const p of room.pillars || []) {
            if (p.hidden) continue;
            ctx.save();
            ctx.translate(ox + p.xM * cScale, oy + p.zM * cScale);
            ctx.rotate(((p.rotationDeg || 0) * Math.PI) / 180);
            ctx.fillStyle = p.kind === 'beam' ? 'rgba(71,85,105,0.28)' : p.kind === 'obstruction' ? '#b45309' : '#475569';
            if (p.shape === 'round') {
              ctx.beginPath();
              ctx.arc(0, 0, (Math.max(p.widthM, p.depthM) * cScale) / 2, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillRect((-p.widthM * cScale) / 2, (-p.depthM * cScale) / 2, p.widthM * cScale, p.depthM * cScale);
            }
            ctx.restore();
          }
        }

        // Custom Shapes (dimmed if utilityOnly)
        if (layerPrintable('custom_shapes')) {
          ctx.save();
          if (utilityOnly) ctx.globalAlpha = 0.25;
          for (const sh of customShapes) {
            if (sh.hidden) continue;
            const pts = getShapeWorldPolygon(sh);
            if (pts.length < 3) continue;
            ctx.beginPath();
            ctx.moveTo(ox + pts[0].xM * cScale, oy + pts[0].zM * cScale);
            for (let i = 1; i < pts.length; i++) {
              ctx.lineTo(ox + pts[i].xM * cScale, oy + pts[i].zM * cScale);
            }
            ctx.closePath();
            ctx.fillStyle = sh.fillColor || '#cbd5e1';
            ctx.fill();
            ctx.strokeStyle = sh.strokeColor || '#334155';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.restore();
        }

        // Equipment (dimmed if utilityOnly)
        if (layerPrintable('kitchen_equipment')) {
          ctx.save();
          if (utilityOnly) ctx.globalAlpha = 0.28;
          items.forEach((item, index) => {
            if (item.hidden) return;
            const style = getCategoryFill(item.plannerCategory);
            ctx.save();
            ctx.translate(ox + item.xM * cScale, oy + item.zM * cScale);
            ctx.rotate(((item.rotationDeg || 0) * Math.PI) / 180);
            const iw = item.lengthM * cScale;
            const ih = item.widthM * cScale;
            ctx.fillStyle = style.fill;
            ctx.fillRect(-iw / 2, -ih / 2, iw, ih);
            ctx.strokeStyle = issueKeySet.has(`equipment:${item.id}`) ? '#dc2626' : style.stroke;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(-iw / 2, -ih / 2, iw, ih);
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 12px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`#${index + 1} ${item.productName.slice(0, 18)}`, 0, -2);
            ctx.fillStyle = '#475569';
            ctx.font = '10px system-ui, sans-serif';
            ctx.fillText(`${formatLength(item.lengthM, unit)} × ${formatLength(item.widthM, unit)}`, 0, 12);
            ctx.restore();
          });
          ctx.restore();
        }

        // Utility Pipelines & Exhaust Ducts
        for (const route of utilityRoutes) {
          const dl = route.layerId || getDefaultLayerIdForRoute(route.routeType);
          if (route.hidden || !layerPrintable(dl) || route.points.length < 2) continue;
          const style = getUtilityStyle(route.routeType, utilityStyles);
          ctx.save();
          ctx.strokeStyle = route.colorHex || style.colorHex;
          ctx.lineWidth = route.routeType === 'exhaust_duct' || route.routeType === 'fresh_air' ? 10 : 5;
          if (style.lineStyle === 'dashed') ctx.setLineDash([12, 8]);
          if (style.lineStyle === 'dotted') ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(ox + route.points[0].xM * cScale, oy + route.points[0].zM * cScale);
          for (let i = 1; i < route.points.length; i++) {
            ctx.lineTo(ox + route.points[i].xM * cScale, oy + route.points[i].zM * cScale);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Utility Points
        for (const u of room.utilities || []) {
          const dl = u.layerId || getDefaultLayerIdForUtilityPoint(u.type);
          if (u.hidden || !layerPrintable(dl)) continue;
          const meta = getUtilityPointMeta(u.type);
          const ux = ox + u.xM * cScale;
          const uy = oy + u.zM * cScale;
          ctx.beginPath();
          ctx.arc(ux, uy, 11, 0, Math.PI * 2);
          ctx.fillStyle = meta.colorHex;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(meta.shortTag, ux, uy + 3);
        }

        ctx.fillStyle = '#475569';
        ctx.font = '12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          'Indicative commercial kitchen CAD layout generated via KitchKraft 3D Setup Planner. Final fabrication & MEP safety compliance must be verified by qualified engineers.',
          32,
          canvas.height - 24
        );

        return canvas.toDataURL('image/png');
      },
    }));

    // Grid lines
    const gridStepM = Math.max(0.1, snapSettings.gridSizeM || 0.25);
    const verticalGridLines: number[] = [];
    for (let gx = gridStepM; gx < room.lengthM - 0.005; gx += gridStepM) verticalGridLines.push(gx);
    const horizontalGridLines: number[] = [];
    for (let gz = gridStepM; gz < room.widthM - 0.005; gz += gridStepM) horizontalGridLines.push(gz);

    const dimsLayer = getLayerConfig(layers, 'dimensions_annotations');
    const wallsLayer = getLayerConfig(layers, 'walls_structure');
    const openingsLayer = getLayerConfig(layers, 'doors_windows');
    const pillarsLayer = getLayerConfig(layers, 'pillars_beams');
    const equipLayer = getLayerConfig(layers, 'kitchen_equipment');
    const shapesLayer = getLayerConfig(layers, 'custom_shapes');

    // Compute single-selected transform gizmo (resize handles + rotation knob)
    const singleTransformBox = useMemo(() => {
      if (effectiveSelectedRefs.length !== 1) return null;
      const sel = effectiveSelectedRefs[0];
      if (sel.kind === 'equipment') {
        const it = items.find((x) => x.id === sel.id);
        if (!it || isEntityLocked(it, 'kitchen_equipment', layers)) return null;
        return {
          ref: sel,
          xM: it.xM,
          zM: it.zM,
          lengthM: it.lengthM,
          widthM: it.widthM,
          rotationDeg: it.rotationDeg || 0,
          canResize: it.allowResize !== false,
          keepSquare: false,
        };
      }
      if (sel.kind === 'pillar') {
        const p = (room.pillars || []).find((x) => x.id === sel.id);
        if (!p || isEntityLocked(p, 'pillars_beams', layers)) return null;
        return {
          ref: sel,
          xM: p.xM,
          zM: p.zM,
          lengthM: p.widthM,
          widthM: p.depthM,
          rotationDeg: p.rotationDeg || 0,
          canResize: true,
          keepSquare: p.shape === 'round' || p.shape === 'square',
        };
      }
      if (sel.kind === 'customShape') {
        const s = customShapes.find((x) => x.id === sel.id);
        if (!s || isEntityLocked(s, 'custom_shapes', layers)) return null;
        return {
          ref: sel,
          xM: s.xM,
          zM: s.zM,
          lengthM: s.lengthM,
          widthM: s.shapeType === 'square' || s.shapeType === 'circle' ? s.lengthM : s.widthM,
          rotationDeg: s.rotationDeg || 0,
          canResize: true,
          keepSquare: s.shapeType === 'square' || s.shapeType === 'circle',
        };
      }
      return null;
    }, [effectiveSelectedRefs, items, room.pillars, customShapes, layers]);

    const cursorClass = activeDrawTool
      ? 'cursor-crosshair'
      : activeTool === 'pan'
        ? 'cursor-grab'
        : activeTool === 'draw_wall' || activeTool === 'draw_route' || activeTool === 'draw_shape' || activeTool === 'measure' || activeTool.startsWith('place_')
        ? 'cursor-crosshair'
        : 'cursor-default';

    return (
      <div
        className="w-full h-full bg-slate-100 relative select-none overflow-hidden flex items-center justify-center"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Top-Right Zoom & Fit HUD */}
        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setZoom((z) => clamp(roundTo(z - 0.25, 2), 0.5, 3))}
            title="Zoom Out"
            className="p-1 text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono font-bold text-slate-700 px-1 min-w-[38px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => clamp(roundTo(z + 0.25, 2), 0.5, 3))}
            title="Zoom In"
            className="p-1 text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title="Fit Room to View"
            className="p-1 text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Active Drawing Prompt Bar */}
        {activeDrawTool && (
          <div
            data-testid="draw-pen-prompt"
            className="absolute top-2.5 left-2.5 z-20 bg-blue-950 text-white border border-blue-700 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-2 shadow-sm"
          >
            <span>{DRAW_TOOL_META[activeDrawTool].label}</span>
            <span className="text-blue-200 font-normal">
              {DRAW_TOOL_META[activeDrawTool].points === 'multi'
                ? `Click points (${drawPts.length}) · Enter / double-click to finish · Esc cancel`
                : DRAW_TOOL_META[activeDrawTool].points === 3
                ? `Click ${drawPts.length === 0 ? 'centre' : drawPts.length === 1 ? 'start point' : 'end point'}${drawPts.length >= 2 ? ` (${drawPts.length})` : ''} · Esc cancel`
                : drawDragStart
                ? 'Click to finish · Shift = 45° · Esc cancel'
                : 'Click on floor plan to start · Shift = 45° · Ctrl = no snap'}
            </span>
            {drawPts.length >= 2 && (
              <button
                type="button"
                data-testid="finish-draw-btn"
                onClick={() => finishDrawingTool(drawPts, drawDragStart, drawCursor, freehandPts)}
                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" /> Finish
              </button>
            )}
            {(drawPts.length > 0 || drawDragStart) && (
              <button
                type="button"
                onClick={() => {
                  setDrawPts([]);
                  setDrawDragStart(null);
                  setDrawCursor(null);
                  setFreehandPts([]);
                  setLiveHudBadge(null);
                }}
                className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
                title="Cancel (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        {(activeTool === 'draw_route' || activeTool === 'draw_wall' || activeTool === 'draw_shape' || activeTool === 'measure' || activeTool.startsWith('place_')) && (
          <div className="absolute top-2.5 left-2.5 z-20 bg-slate-900 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-2 shadow-sm">
            {activeTool === 'draw_route' && (
              <>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: getUtilityStyle(activeRouteType, utilityStyles).colorHex }} />
                <span>
                  Drawing {getUtilityStyle(activeRouteType, utilityStyles).label}: Click points ({draftRoutePts.length}) · Double-click or Finish
                </span>
                {draftRoutePts.length >= 2 && (
                  <button
                    type="button"
                    data-testid="finish-draft-route-btn"
                    onClick={() => finishDraftRoute()}
                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3 h-3" /> Finish Route
                  </button>
                )}
                {draftRoutePts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftRoutePts([])}
                    className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
                    title="Clear Draft"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
            {activeTool === 'draw_wall' && (
              <span>{draftWallStart ? 'Click end point to place interior wall (Shift for 90°)' : 'Click start point on floor to draw wall'}</span>
            )}
            {activeTool === 'draw_shape' && (
              <>
                <span>
                  {activeShapeKind === 'polygon' || activeShapeKind === 'freeform'
                    ? `Click vertices (${draftPolyPts.length}) · Double-click or Finish to create ${activeShapeKind}`
                    : `Click and drag on plan to draw ${activeShapeKind.replace(/_/g, ' ')}`}
                </span>
                {(activeShapeKind === 'polygon' || activeShapeKind === 'freeform') && draftPolyPts.length >= 3 && (
                  <button
                    type="button"
                    data-testid="finish-draft-shape-btn"
                    onClick={() => finishDraftPolygon()}
                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3 h-3" /> Finish Shape
                  </button>
                )}
              </>
            )}
            {activeTool === 'measure' && (
              <span>
                {measurePts
                  ? `Distance: ${formatLength(Math.hypot(measurePts.b.xM - measurePts.a.xM, measurePts.b.zM - measurePts.a.zM), unit)}`
                  : 'Click and drag between any two points to measure distance'}
              </span>
            )}
            {activeTool.startsWith('place_') && (
              <span>Click on a wall or floor to place {activeTool.replace('place_', '')}</span>
            )}
          </div>
        )}

        {/* Live Measurement / Snap Callout HUD */}
        {liveHudBadge && (
          <div
            data-testid="cad-live-hud"
            className="absolute bottom-10 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-emerald-300 border border-slate-700 rounded-md px-2.5 py-1 text-[11px] font-mono font-bold shadow-md pointer-events-none"
          >
            {liveHudBadge}
          </div>
        )}

        <svg
          ref={svgRef}
          data-testid="planner-2d-svg"
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          className={`w-full h-full max-h-[680px] ${cursorClass}`}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onDoubleClick={handleCanvasDoubleClick}
        >
          {/* Blueprint paper */}
          <rect x={vbX - 200} y={vbY - 200} width={vbW + 400} height={vbH + 400} fill="#f1f5f9" />

          {/* Room Floor */}
          <rect
            x={originX}
            y={originY}
            width={roomPxW}
            height={roomPxH}
            fill="#ffffff"
            stroke={wallsLayer.visible ? '#0f172a' : '#cbd5e1'}
            strokeWidth={6}
            strokeOpacity={wallsLayer.opacity}
          />

          {/* Dynamic Grid */}
          {snapSettings.gridVisible && (
            <g pointerEvents="none">
              {verticalGridLines.map((gx, i) => (
                <line
                  key={`vx-${i}`}
                  x1={toPxX(gx)}
                  y1={originY}
                  x2={toPxX(gx)}
                  y2={originY + roomPxH}
                  stroke={i % 4 === 3 ? '#cbd5e1' : '#e2e8f0'}
                  strokeWidth={i % 4 === 3 ? 1.2 : 0.8}
                />
              ))}
              {horizontalGridLines.map((gz, i) => (
                <line
                  key={`hz-${i}`}
                  x1={originX}
                  y1={toPxY(gz)}
                  x2={originX + roomPxW}
                  y2={toPxY(gz)}
                  stroke={i % 4 === 3 ? '#cbd5e1' : '#e2e8f0'}
                  strokeWidth={i % 4 === 3 ? 1.2 : 0.8}
                />
              ))}
            </g>
          )}

          {/* Room Dimensions & Compass Annotations */}
          {dimsLayer.visible && (
            <g opacity={dimsLayer.opacity} pointerEvents="none">
              <line x1={originX} y1={originY - 26} x2={originX + roomPxW} y2={originY - 26} stroke="#1e3a8a" strokeWidth={1.5} />
              <line x1={originX} y1={originY - 34} x2={originX} y2={originY - 18} stroke="#1e3a8a" strokeWidth={1.5} />
              <line x1={originX + roomPxW} y1={originY - 34} x2={originX + roomPxW} y2={originY - 18} stroke="#1e3a8a" strokeWidth={1.5} />
              <rect x={originX + roomPxW / 2 - 68} y={originY - 40} width={136} height={22} rx={5} fill="#1e3a8a" />
              <text x={originX + roomPxW / 2} y={originY - 25} textAnchor="middle" fill="#ffffff" fontSize={12} fontWeight="bold">
                L: {formatLength(room.lengthM, unit)}
              </text>

              <line x1={originX - 26} y1={originY} x2={originX - 26} y2={originY + roomPxH} stroke="#1e3a8a" strokeWidth={1.5} />
              <line x1={originX - 34} y1={originY} x2={originX - 18} y2={originY} stroke="#1e3a8a" strokeWidth={1.5} />
              <line x1={originX - 34} y1={originY + roomPxH} x2={originX - 18} y2={originY + roomPxH} stroke="#1e3a8a" strokeWidth={1.5} />
              <g transform={`translate(${originX - 42}, ${originY + roomPxH / 2}) rotate(-90)`}>
                <rect x={-66} y={-11} width={132} height={22} rx={5} fill="#1e3a8a" />
                <text x={0} y={4} textAnchor="middle" fill="#ffffff" fontSize={12} fontWeight="bold">
                  B: {formatLength(room.widthM, unit)}
                </text>
              </g>

              <text x={originX + roomPxW / 2} y={originY + 14} textAnchor="middle" fill="#94a3b8" fontSize={9.5} fontWeight="bold">
                NORTH WALL
              </text>
              <text x={originX + roomPxW / 2} y={originY + roomPxH - 6} textAnchor="middle" fill="#94a3b8" fontSize={9.5} fontWeight="bold">
                SOUTH WALL
              </text>
            </g>
          )}

          {/* Custom Interior Walls & Partitions */}
          {wallsLayer.visible &&
            (room.customWalls || []).map((cw) => {
              if (!isEntityVisible(cw, 'walls_structure', layers)) return null;
              const isSelected = selectedKeySet.has(`customWall:${cw.id}`);
              const locked = isEntityLocked(cw, 'walls_structure', layers);
              const selectable = isEntitySelectable(cw, 'walls_structure', layers);
              const x1 = toPxX(cw.x1M);
              const y1 = toPxY(cw.z1M);
              const x2 = toPxX(cw.x2M);
              const y2 = toPxY(cw.z2M);
              const wallLen = Math.hypot(cw.x2M - cw.x1M, cw.z2M - cw.z1M);
              return (
                <g
                  key={cw.id}
                  opacity={wallsLayer.opacity}
                  data-testid={`cad-wall-${cw.id}`}
                  onPointerDown={(e) => startDraggingEntity(e, { kind: 'customWall', id: cw.id }, locked, selectable)}
                  style={{ cursor: locked ? 'not-allowed' : 'move' }}
                >
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isSelected ? '#2563eb' : cw.wallType === 'partition' ? '#475569' : '#0f172a'}
                    strokeWidth={Math.max(5, (cw.thicknessM || 0.12) * baseScale)}
                    strokeLinecap="round"
                  />
                  {dimsLayer.visible && (
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 8}
                      textAnchor="middle"
                      fill="#0f172a"
                      fontSize={9}
                      fontWeight="bold"
                      pointerEvents="none"
                    >
                      {cw.label || 'Wall'} ({formatLength(wallLen, unit)})
                    </text>
                  )}
                  {isSelected && !locked && (
                    <>
                      <circle
                        cx={x1}
                        cy={y1}
                        r={6}
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth={2}
                        style={{ cursor: 'crosshair' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onBeginMutation?.();
                          setInteraction({ mode: 'drag_wall_end', wallId: cw.id, end: 'start' });
                        }}
                      />
                      <circle
                        cx={x2}
                        cy={y2}
                        r={6}
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth={2}
                        style={{ cursor: 'crosshair' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onBeginMutation?.();
                          setInteraction({ mode: 'drag_wall_end', wallId: cw.id, end: 'end' });
                        }}
                      />
                    </>
                  )}
                </g>
              );
            })}

          {/* Doors, Windows, Ventilators & Service Openings (Wall-Attached & Draggable) */}
          {openingsLayer.visible &&
            (room.openings || []).map((op) => {
              if (!isEntityVisible(op, 'doors_windows', layers)) return null;
              const isSelected = selectedKeySet.has(`opening:${op.id}`);
              const hasIssue = issueKeySet.has(`opening:${op.id}`);
              const locked = isEntityLocked(op, 'doors_windows', layers);
              const selectable = isEntitySelectable(op, 'doors_windows', layers);
              const isDoor = op.type === 'door';
              const isWin = op.type === 'window';
              const color = hasIssue ? '#dc2626' : isSelected ? '#2563eb' : isDoor ? '#16a34a' : isWin ? '#0284c7' : '#d97706';
              const clearanceDepthPx = (isDoor ? 0.95 : op.type === 'opening' ? 0.75 : 0.35) * baseScale;
              const startPx = op.offsetM * baseScale;
              const lenPx = op.widthM * baseScale;

              let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
              let cx = 0, cy = 0, cw = 0, ch = 0;

              if (op.wall === 'north') {
                x1 = originX + startPx; y1 = originY; x2 = x1 + lenPx; y2 = originY;
                cx = x1; cy = originY; cw = lenPx; ch = clearanceDepthPx;
              } else if (op.wall === 'south') {
                x1 = originX + startPx; y1 = originY + roomPxH; x2 = x1 + lenPx; y2 = originY + roomPxH;
                cx = x1; cy = originY + roomPxH - clearanceDepthPx; cw = lenPx; ch = clearanceDepthPx;
              } else if (op.wall === 'west') {
                x1 = originX; y1 = originY + startPx; x2 = originX; y2 = y1 + lenPx;
                cx = originX; cy = y1; cw = clearanceDepthPx; ch = lenPx;
              } else {
                x1 = originX + roomPxW; y1 = originY + startPx; x2 = originX + roomPxW; y2 = y1 + lenPx;
                cx = originX + roomPxW - clearanceDepthPx; cy = y1; cw = clearanceDepthPx; ch = lenPx;
              }

              return (
                <g
                  key={op.id}
                  opacity={openingsLayer.opacity}
                  data-testid={`cad-opening-${op.id}`}
                  onPointerDown={(e) => startDraggingEntity(e, { kind: 'opening', id: op.id }, locked, selectable)}
                  style={{ cursor: locked ? 'not-allowed' : 'grab' }}
                >
                  <rect
                    x={cx}
                    y={cy}
                    width={cw}
                    height={ch}
                    fill={color}
                    fillOpacity={isSelected ? 0.22 : isDoor ? 0.12 : 0.08}
                    stroke={color}
                    strokeWidth={isSelected ? 2 : 1}
                    strokeDasharray="4 4"
                  />
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={isSelected ? 11 : 8} strokeLinecap="round" />
                  <text
                    x={cx + cw / 2}
                    y={cy + ch / 2 + 3}
                    textAnchor="middle"
                    fill={color}
                    fontSize={9.5}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {op.label || op.type.toUpperCase()} ({formatLength(op.widthM, unit)})
                  </text>
                </g>
              );
            })}

          {/* Structural Pillars, Round Columns, Ceiling Beams & Staircases */}
          {pillarsLayer.visible &&
            (room.pillars || []).map((pillar) => {
              if (!isEntityVisible(pillar, 'pillars_beams', layers)) return null;
              const isSelected = selectedKeySet.has(`pillar:${pillar.id}`);
              const hasIssue = issueKeySet.has(`pillar:${pillar.id}`);
              const locked = isEntityLocked(pillar, 'pillars_beams', layers);
              const selectable = isEntitySelectable(pillar, 'pillars_beams', layers);
              const cx = toPxX(pillar.xM);
              const cy = toPxY(pillar.zM);
              const pw = pillar.widthM * baseScale;
              const ph = pillar.depthM * baseScale;
              const kind = pillar.kind || 'pillar';
              const fill =
                kind === 'beam'
                  ? 'rgba(51,65,85,0.22)'
                  : kind === 'staircase'
                  ? '#a8a29e'
                  : kind === 'obstruction'
                  ? '#b45309'
                  : '#475569';
              const stroke = hasIssue ? '#dc2626' : isSelected ? '#2563eb' : '#0f172a';

              return (
                <g
                  key={pillar.id}
                  opacity={pillarsLayer.opacity}
                  data-testid={`cad-pillar-${pillar.id}`}
                  transform={`translate(${cx}, ${cy}) rotate(${pillar.rotationDeg || 0})`}
                  onPointerDown={(e) => startDraggingEntity(e, { kind: 'pillar', id: pillar.id }, locked, selectable)}
                  style={{ cursor: locked ? 'not-allowed' : 'grab' }}
                >
                  {pillar.shape === 'round' ? (
                    <circle
                      cx={0}
                      cy={0}
                      r={Math.max(pw, ph) / 2}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected || hasIssue ? 3 : 2}
                    />
                  ) : (
                    <>
                      <rect
                        x={-pw / 2}
                        y={-ph / 2}
                        width={pw}
                        height={ph}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isSelected || hasIssue ? 3 : 2}
                        strokeDasharray={kind === 'beam' ? '6 4' : undefined}
                      />
                      {kind === 'staircase' ? (
                        Array.from({ length: 6 }).map((_, si) => (
                          <line
                            key={si}
                            x1={-pw / 2}
                            y1={-ph / 2 + ((si + 1) * ph) / 7}
                            x2={pw / 2}
                            y2={-ph / 2 + ((si + 1) * ph) / 7}
                            stroke="#44403c"
                            strokeWidth={1.2}
                          />
                        ))
                      ) : (
                        <>
                          <line x1={-pw / 2} y1={-ph / 2} x2={pw / 2} y2={ph / 2} stroke="#cbd5e1" strokeWidth={1} />
                          <line x1={pw / 2} y1={-ph / 2} x2={-pw / 2} y2={ph / 2} stroke="#cbd5e1" strokeWidth={1} />
                        </>
                      )}
                    </>
                  )}
                  <text
                    x={0}
                    y={-ph / 2 - 5}
                    textAnchor="middle"
                    fill={hasIssue ? '#dc2626' : '#334155'}
                    fontSize={9}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {pillar.label || kind.toUpperCase()}
                  </text>
                </g>
              );
            })}

          {/* Custom Shapes & Site Fabrication Geometry (All 15 Types) */}
          {shapesLayer.visible &&
            customShapes.map((shape) => {
              if (!isEntityVisible(shape, 'custom_shapes', layers)) return null;
              const isSelected = selectedKeySet.has(`customShape:${shape.id}`);
              const hasIssue = issueKeySet.has(`customShape:${shape.id}`);
              const locked = isEntityLocked(shape, 'custom_shapes', layers);
              const selectable = isEntitySelectable(shape, 'custom_shapes', layers);
              const worldPts = getShapeWorldPolygon(shape);
              const polyPointsStr = worldPts.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ');
              const cx = toPxX(shape.xM);
              const cy = toPxY(shape.zM);
              const layerCfg = getLayerConfig(layers, shape.layerId || 'custom_shapes');

              return (
                <g
                  key={shape.id}
                  opacity={layerCfg.opacity}
                  data-testid={`cad-shape-${shape.id}`}
                  onPointerDown={(e) => startDraggingEntity(e, { kind: 'customShape', id: shape.id }, locked, selectable)}
                  style={{ cursor: locked ? 'not-allowed' : 'grab' }}
                >
                  <polygon
                    points={polyPointsStr}
                    fill={hasIssue ? '#fee2e2' : shape.fillColor || '#cbd5e1'}
                    fillOpacity={0.78}
                    stroke={hasIssue ? '#dc2626' : isSelected ? '#2563eb' : shape.strokeColor || '#334155'}
                    strokeWidth={isSelected || hasIssue ? 3 : 1.75}
                  />
                  <text
                    x={cx}
                    y={cy - 2}
                    textAnchor="middle"
                    fill="#0f172a"
                    fontSize={9.5}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {shape.name.slice(0, 18)}
                  </text>
                  <text
                    x={cx}
                    y={cy + 10}
                    textAnchor="middle"
                    fill="#475569"
                    fontSize={8.5}
                    fontWeight="600"
                    pointerEvents="none"
                  >
                    {formatLength(shape.lengthM, unit)}×{formatLength(shape.widthM, unit)}
                  </text>
                </g>
              );
            })}

          {/* PROFESSIONAL CAD DRAWING PEN — vector drawings */}
          {drawings.map((d) => {
            if (d.hidden) return null;
            const isSelected = selectedDrawingId === d.id;
            const strokeW = Math.max(1, ((d.style.strokeWidthMm ?? 1.5) / 1000) * baseScale);
            const dash = getDashArray(d.style.strokeStyle);
            const stroke = isSelected ? '#2563eb' : d.style.strokeColor;
            const opacity = d.style.opacity ?? 1;
            const fill = d.style.fillTransparent ? 'none' : d.style.fillColor || 'none';
            const ptsStr = d.points.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ');

            const activateDrawing = (e: React.PointerEvent) => {
              if (activeDrawTool) return;
              e.stopPropagation();
              setSelectedDrawingId(d.id);
              onSelectDrawing?.(d.id);
              if (!d.locked && e.button === 0) {
                const pt = clientToRoomMeters(e.clientX, e.clientY);
                setDrawDragDrawing({
                  id: d.id,
                  startX: pt.xM,
                  startZ: pt.zM,
                  origPoints: d.points.map((p) => ({ ...p })),
                  origCenterX: d.centerXM,
                  origCenterZ: d.centerZM,
                });
              }
            };

            const commonProps = {
              stroke,
              strokeWidth: isSelected ? strokeW + 1.5 : strokeW,
              strokeDasharray: dash,
              strokeLinecap: d.style.lineCap || 'round',
              opacity,
              fill,
              style: { cursor: activeDrawTool ? 'crosshair' : d.locked ? 'not-allowed' : 'move' } as React.CSSProperties,
            };

            const isClosedShape = ['rectangle', 'polygon', 'circle', 'ellipse'].includes(d.kind);

            return (
              <g key={d.id} data-testid={`cad-drawing-${d.id}`} onPointerDown={activateDrawing}>
                {d.kind === 'circle' && d.centerXM !== undefined && d.radiusM !== undefined ? (
                  <circle
                    cx={toPxX(d.centerXM)}
                    cy={toPxY(d.centerZM ?? 0)}
                    r={d.radiusM * baseScale}
                    {...commonProps}
                  />
                ) : d.kind === 'ellipse' && d.centerXM !== undefined ? (
                  <ellipse
                    cx={toPxX(d.centerXM)}
                    cy={toPxY(d.centerZM ?? 0)}
                    rx={(d.radiusXM ?? 0.1) * baseScale}
                    ry={(d.radiusZM ?? 0.1) * baseScale}
                    {...commonProps}
                  />
                ) : isClosedShape ? (
                  <polygon points={ptsStr} {...commonProps} />
                ) : (
                  <polyline points={ptsStr} {...commonProps} fill="none" />
                )}
                {d.kind === 'dimension' && d.points.length >= 2 && (
                  <text
                    x={(toPxX(d.points[0].xM) + toPxX(d.points[1].xM)) / 2}
                    y={(toPxY(d.points[0].zM) + toPxY(d.points[1].zM)) / 2 - 6}
                    textAnchor="middle"
                    fill={stroke}
                    fontSize={10}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {formatLength(distanceBetween(d.points[0], d.points[1]), unit)}
                  </text>
                )}
                {d.kind === 'wall' && d.points.length >= 2 && (
                  <text
                    x={(toPxX(d.points[0].xM) + toPxX(d.points[1].xM)) / 2}
                    y={(toPxY(d.points[0].zM) + toPxY(d.points[1].zM)) / 2 - 6}
                    textAnchor="middle"
                    fill={stroke}
                    fontSize={8.5}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {d.name || (d.extruded3D ? '3D Wall' : 'Wall')}
                  </text>
                )}
                {d.kind === 'centerline' && d.points.length >= 2 && (
                  <text
                    x={(toPxX(d.points[0].xM) + toPxX(d.points[1].xM)) / 2}
                    y={(toPxY(d.points[0].zM) + toPxY(d.points[1].zM)) / 2 - 6}
                    textAnchor="middle"
                    fill={stroke}
                    fontSize={8}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    CL
                  </text>
                )}
                {isSelected && (
                  <circle
                    cx={toPxX(d.points[0]?.xM ?? d.centerXM ?? 0)}
                    cy={toPxY(d.points[0]?.zM ?? d.centerZM ?? 0)}
                    r={4.5}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth={1.5}
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}

          {/* Live Drawing Preview (while a tool is active) */}
          {activeDrawTool && (() => {
            const meta = DRAW_TOOL_META[activeDrawTool];
            const style = baseStyle(activeDrawTool);
            const cursor = drawCursor;
            const sw = Math.max(1, (style.strokeWidthMm / 1000) * baseScale);
            const dash = getDashArray(style.strokeStyle);
            const previewColor = style.strokeColor;

            if (activeDrawTool === 'pen_freehand' && freehandPts.length >= 1) {
              return (
                <polyline
                  points={freehandPts.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ')}
                  fill="none"
                  stroke={previewColor}
                  strokeWidth={sw}
                  strokeDasharray={dash}
                  opacity={0.8}
                  pointerEvents="none"
                />
              );
            }

            const anchor = drawPts.length > 0 ? drawPts[drawPts.length - 1] : drawDragStart;
            if (!anchor || !cursor) return null;

            if (activeDrawTool === 'pen_circle') {
              const r = distanceBetween(anchor, cursor);
              return (
                <g pointerEvents="none">
                  <circle cx={toPxX(anchor.xM)} cy={toPxY(anchor.zM)} r={r * baseScale} fill={style.fillTransparent ? 'none' : style.fillColor || 'none'} fillOpacity={0.25} stroke={previewColor} strokeWidth={sw} strokeDasharray="6 4" />
                  <line x1={toPxX(anchor.xM)} y1={toPxY(anchor.zM)} x2={toPxX(cursor.xM)} y2={toPxY(cursor.zM)} stroke={previewColor} strokeWidth={1} strokeDasharray="2 3" />
                </g>
              );
            }
            if (activeDrawTool === 'pen_ellipse') {
              const rx = Math.abs(cursor.xM - anchor.xM);
              const rz = Math.abs(cursor.zM - anchor.zM);
              return (
                <ellipse cx={toPxX(anchor.xM)} cy={toPxY(anchor.zM)} rx={rx * baseScale} ry={rz * baseScale} fill="none" stroke={previewColor} strokeWidth={sw} strokeDasharray="6 4" pointerEvents="none" />
              );
            }
            if (activeDrawTool === 'pen_rectangle' || activeDrawTool === 'pen_square') {
              const rectPts = buildRectanglePoints(anchor, cursor);
              return (
                <polygon
                  points={rectPts.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ')}
                  fill={style.fillTransparent ? 'none' : style.fillColor || 'none'}
                  fillOpacity={0.25}
                  stroke={previewColor}
                  strokeWidth={sw}
                  strokeDasharray="6 4"
                  pointerEvents="none"
                />
              );
            }
            if (activeDrawTool === 'pen_arc' || activeDrawTool === 'pen_doorswing') {
              if (drawPts.length >= 1) {
                const c = drawPts[0];
                if (drawPts.length === 1) {
                  const r = distanceBetween(c, cursor);
                  return (
                    <g pointerEvents="none">
                      <circle cx={toPxX(c.xM)} cy={toPxY(c.zM)} r={r * baseScale} fill="none" stroke={previewColor} strokeWidth={1} strokeDasharray="2 4" />
                    </g>
                  );
                }
                const startPt = drawPts[1];
                const r = distanceBetween(c, startPt);
                const sDeg = (Math.atan2(startPt.zM - c.zM, startPt.xM - c.xM) * 180) / Math.PI;
                const eDeg = (Math.atan2(cursor.zM - c.zM, cursor.xM - c.xM) * 180) / Math.PI;
                const arcPts = buildArcPoints(c, r, sDeg, eDeg);
                return (
                  <polyline points={arcPts.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ')} fill="none" stroke={previewColor} strokeWidth={sw} strokeDasharray="5 4" pointerEvents="none" />
                );
              }
            }
            if (meta.points === 'multi') {
              const all = [...drawPts, cursor];
              const ptsStr = all.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ');
              return (
                <g pointerEvents="none">
                  <polyline points={ptsStr} fill="none" stroke={previewColor} strokeWidth={sw} strokeDasharray="6 4" />
                  {all.map((p, i) => (
                    <circle key={i} cx={toPxX(p.xM)} cy={toPxY(p.zM)} r={3} fill="#ffffff" stroke={previewColor} strokeWidth={1.5} />
                  ))}
                </g>
              );
            }
            // default line-like preview
            return (
              <line x1={toPxX(anchor.xM)} y1={toPxY(anchor.zM)} x2={toPxX(cursor.xM)} y2={toPxY(cursor.zM)} stroke={previewColor} strokeWidth={sw} strokeDasharray={dash || "6 4"} pointerEvents="none" />
            );
          })()}

          {/* Placed KitchKraft Equipment Items */}
          {equipLayer.visible &&
            items.map((item, idx) => {
              if (!isEntityVisible(item, 'kitchen_equipment', layers)) return null;
              const isSelected = selectedKeySet.has(`equipment:${item.id}`) || selectedItemId === item.id;
              const hasWarning = issueKeySet.has(`equipment:${item.id}`);
              const locked = isEntityLocked(item, 'kitchen_equipment', layers);
              const selectable = isEntitySelectable(item, 'kitchen_equipment', layers);
              const cx = toPxX(item.xM);
              const cy = toPxY(item.zM);
              const iw = Math.max(22, item.lengthM * baseScale);
              const ih = Math.max(22, item.widthM * baseScale);
              const palette = getCategoryFill(item.plannerCategory);

              return (
                <g
                  key={item.id}
                  opacity={equipLayer.opacity}
                  data-testid={`cad-equipment-${item.id}`}
                  transform={`translate(${cx}, ${cy}) rotate(${item.rotationDeg || 0})`}
                  onPointerDown={(e) => startDraggingEntity(e, { kind: 'equipment', id: item.id }, locked, selectable)}
                  style={{ cursor: locked ? 'not-allowed' : 'grab' }}
                >
                  <rect
                    x={-iw / 2}
                    y={-ih / 2}
                    width={iw}
                    height={ih}
                    rx={4}
                    fill={hasWarning ? '#fee2e2' : palette.fill}
                    stroke={hasWarning ? '#dc2626' : isSelected ? '#2563eb' : palette.stroke}
                    strokeWidth={isSelected || hasWarning ? 3 : 1.75}
                  />
                  {/* Front indicator bar */}
                  <line
                    x1={-iw / 2 + 4}
                    y1={ih / 2 - 4}
                    x2={iw / 2 - 4}
                    y2={ih / 2 - 4}
                    stroke={hasWarning ? '#dc2626' : '#0f172a'}
                    strokeWidth={2.5}
                    strokeOpacity={0.55}
                  />
                  <text
                    x={0}
                    y={-3}
                    textAnchor="middle"
                    fill="#0f172a"
                    fontSize={iw < 64 ? 8.5 : 10.5}
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    #{idx + 1} {item.productName.slice(0, iw < 70 ? 10 : 18)}
                  </text>
                  <text
                    x={0}
                    y={10}
                    textAnchor="middle"
                    fill="#475569"
                    fontSize={8.5}
                    fontWeight="600"
                    pointerEvents="none"
                  >
                    {formatLength(item.lengthM, unit)}×{formatLength(item.widthM, unit)}
                  </text>
                </g>
              );
            })}

          {/* MEP Utility Pipelines & Exhaust Ducts */}
          {utilityRoutes.map((route) => {
            const defaultLayer = getDefaultLayerIdForRoute(route.routeType);
            if (!isEntityVisible(route, defaultLayer, layers) || route.points.length < 2) return null;
            const layerCfg = getLayerConfig(layers, route.layerId || defaultLayer);
            const style = getUtilityStyle(route.routeType, utilityStyles);
            const isSelected = selectedKeySet.has(`utilityRoute:${route.id}`);
            const hasIssue = issueKeySet.has(`utilityRoute:${route.id}`);
            const locked = isEntityLocked(route, defaultLayer, layers);
            const selectable = isEntitySelectable(route, defaultLayer, layers);
            const isDuct = route.routeType === 'exhaust_duct' || route.routeType === 'fresh_air';
            const color = hasIssue ? '#dc2626' : route.colorHex || style.colorHex;
            const ptsStr = route.points.map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`).join(' ');
            const metrics = computeUtilityRouteMetrics(route.points);
            const midPt = route.points[Math.floor(route.points.length / 2)];

            return (
              <g
                key={route.id}
                opacity={layerCfg.opacity}
                data-testid={`cad-route-${route.id}`}
                onPointerDown={(e) => {
                  if (!selectable) return;
                  e.stopPropagation();
                  toggleOrSelectRef({ kind: 'utilityRoute', id: route.id }, e.ctrlKey || e.metaKey || e.shiftKey);
                }}
                style={{ cursor: selectable ? 'pointer' : 'default' }}
              >
                {/* Wider invisible click hit area */}
                <polyline points={ptsStr} fill="none" stroke="transparent" strokeWidth={16} />
                <polyline
                  points={ptsStr}
                  fill="none"
                  stroke={color}
                  strokeWidth={isDuct ? Math.max(8, ((route.ductWidthMm || 400) / 1000) * baseScale * 0.45) : isSelected ? 6 : 4}
                  strokeOpacity={isDuct ? 0.55 : 0.95}
                  strokeDasharray={getDashArray(route.lineStyle || style.lineStyle)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {isSelected && (
                  <polyline
                    points={ptsStr}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    pointerEvents="none"
                  />
                )}
                {/* Flow arrows at segment midpoints */}
                {route.showArrows !== false &&
                  metrics.segments.map((seg, si) => {
                    if (seg.lengthM < 0.35) return null;
                    const mx = toPxX((seg.from.xM + seg.to.xM) / 2);
                    const my = toPxY((seg.from.zM + seg.to.zM) / 2);
                    return (
                      <polygon
                        key={si}
                        points="-5,-4 6,0 -5,4"
                        fill={color}
                        transform={`translate(${mx}, ${my}) rotate(${seg.angleDeg})`}
                        pointerEvents="none"
                      />
                    );
                  })}
                {route.showLabel !== false && (
                  <g pointerEvents="none">
                    <rect
                      x={toPxX(midPt.xM) - 48}
                      y={toPxY(midPt.zM) - 21}
                      width={96}
                      height={15}
                      rx={3}
                      fill="#0f172a"
                      fillOpacity={0.85}
                    />
                    <text
                      x={toPxX(midPt.xM)}
                      y={toPxY(midPt.zM) - 10}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={8.5}
                      fontWeight="bold"
                    >
                      {route.name.slice(0, 12)} · {formatLength(metrics.totalLengthM, unit)}
                    </text>
                  </g>
                )}
                {/* Draggable route vertices when selected */}
                {isSelected &&
                  !locked &&
                  route.points.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={toPxX(pt.xM)}
                      cy={toPxY(pt.zM)}
                      r={6}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth={2}
                      style={{ cursor: 'move' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onBeginMutation?.();
                        setInteraction({ mode: 'drag_route_vertex', routeId: route.id, pointIndex: idx });
                      }}
                    />
                  ))}
              </g>
            );
          })}

          {/* MEP Utility Points (Draggable) */}
          {(room.utilities || []).map((u) => {
            const defaultLayer = getDefaultLayerIdForUtilityPoint(u.type);
            if (!isEntityVisible(u, defaultLayer, layers)) return null;
            const layerCfg = getLayerConfig(layers, u.layerId || defaultLayer);
            const meta = getUtilityPointMeta(u.type);
            const isSelected = selectedKeySet.has(`utilityPoint:${u.id}`);
            const hasIssue = issueKeySet.has(`utilityPoint:${u.id}`);
            const locked = isEntityLocked(u, defaultLayer, layers);
            const selectable = isEntitySelectable(u, defaultLayer, layers);
            const ux = toPxX(u.xM);
            const uy = toPxY(u.zM);

            return (
              <g
                key={u.id}
                opacity={layerCfg.opacity}
                data-testid={`cad-utility-${u.id}`}
                onPointerDown={(e) => startDraggingEntity(e, { kind: 'utilityPoint', id: u.id }, locked, selectable)}
                style={{ cursor: locked ? 'not-allowed' : 'grab' }}
              >
                <circle
                  cx={ux}
                  cy={uy}
                  r={isSelected ? 13 : 11}
                  fill={hasIssue ? '#dc2626' : meta.colorHex}
                  stroke={isSelected ? '#2563eb' : '#ffffff'}
                  strokeWidth={isSelected ? 3 : 2}
                />
                <text x={ux} y={uy + 3} textAnchor="middle" fill="#ffffff" fontSize={7.5} fontWeight="bold" pointerEvents="none">
                  {meta.shortTag}
                </text>
                <text x={ux} y={uy - 14} textAnchor="middle" fill={meta.colorHex} fontSize={8.5} fontWeight="bold" pointerEvents="none">
                  {u.label || meta.shortTag}
                </text>
              </g>
            );
          })}

          {/* Transform Gizmo (Resize Handles + Rotation Handle) for Single Selected Entity */}
          {singleTransformBox && (
            <g
              transform={`translate(${toPxX(singleTransformBox.xM)}, ${toPxY(singleTransformBox.zM)}) rotate(${singleTransformBox.rotationDeg})`}
            >
              {(() => {
                const hw = (singleTransformBox.lengthM * baseScale) / 2;
                const hh = (singleTransformBox.widthM * baseScale) / 2;
                const handles: Array<{ id: ResizeHandleId; x: number; y: number; cursor: string }> = [
                  { id: 'nw', x: -hw, y: -hh, cursor: 'nwse-resize' },
                  { id: 'n', x: 0, y: -hh, cursor: 'ns-resize' },
                  { id: 'ne', x: hw, y: -hh, cursor: 'nesw-resize' },
                  { id: 'e', x: hw, y: 0, cursor: 'ew-resize' },
                  { id: 'se', x: hw, y: hh, cursor: 'nwse-resize' },
                  { id: 's', x: 0, y: hh, cursor: 'ns-resize' },
                  { id: 'sw', x: -hw, y: hh, cursor: 'nesw-resize' },
                  { id: 'w', x: -hw, y: 0, cursor: 'ew-resize' },
                ];
                return (
                  <>
                    <rect
                      x={-hw - 2}
                      y={-hh - 2}
                      width={hw * 2 + 4}
                      height={hh * 2 + 4}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      pointerEvents="none"
                    />
                    {/* Rotation stem & knob */}
                    <line x1={0} y1={-hh - 2} x2={0} y2={-hh - 22} stroke="#2563eb" strokeWidth={1.5} />
                    <circle
                      cx={0}
                      cy={-hh - 24}
                      r={6}
                      fill="#2563eb"
                      stroke="#ffffff"
                      strokeWidth={2}
                      data-testid="cad-rotate-handle"
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onBeginMutation?.();
                        setInteraction({
                          mode: 'rotate',
                          ref: singleTransformBox.ref,
                          centerXM: singleTransformBox.xM,
                          centerZM: singleTransformBox.zM,
                        });
                      }}
                    />
                    {/* 8 Resize handles */}
                    {singleTransformBox.canResize &&
                      handles.map((h) => (
                        <rect
                          key={h.id}
                          x={h.x - 4.5}
                          y={h.y - 4.5}
                          width={9}
                          height={9}
                          rx={1.5}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth={1.8}
                          data-testid={`cad-resize-${h.id}`}
                          style={{ cursor: h.cursor }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onBeginMutation?.();
                            const pt = clientToRoomMeters(e.clientX, e.clientY);
                            setInteraction({
                              mode: 'resize',
                              ref: singleTransformBox.ref,
                              handle: h.id,
                              centerXM: singleTransformBox.xM,
                              centerZM: singleTransformBox.zM,
                              startLengthM: singleTransformBox.lengthM,
                              startWidthM: singleTransformBox.widthM,
                              startPointerXM: pt.xM,
                              startPointerZM: pt.zM,
                              keepSquare: singleTransformBox.keepSquare,
                            });
                          }}
                        />
                      ))}
                  </>
                );
              })()}
            </g>
          )}

          {/* Live Snap Alignment Guides */}
          {snapGuides.map((g, i) =>
            g.orientation === 'vertical' ? (
              <line
                key={`sg-${i}`}
                x1={toPxX(g.coordM)}
                y1={originY - 12}
                x2={toPxX(g.coordM)}
                y2={originY + roomPxH + 12}
                stroke={g.color}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                pointerEvents="none"
              />
            ) : (
              <line
                key={`sg-${i}`}
                x1={originX - 12}
                y1={toPxY(g.coordM)}
                x2={originX + roomPxW + 12}
                y2={toPxY(g.coordM)}
                stroke={g.color}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                pointerEvents="none"
              />
            )
          )}

          {/* Marquee Multi-Selection Box */}
          {interaction?.mode === 'marquee' && (
            <rect
              x={toPxX(Math.min(interaction.startXM, interaction.currentXM))}
              y={toPxY(Math.min(interaction.startZM, interaction.currentZM))}
              width={Math.abs(interaction.currentXM - interaction.startXM) * baseScale}
              height={Math.abs(interaction.currentZM - interaction.startZM) * baseScale}
              fill="#2563eb"
              fillOpacity={0.12}
              stroke="#2563eb"
              strokeWidth={1.5}
              strokeDasharray="5 3"
              pointerEvents="none"
            />
          )}

          {/* Live Cursor-Drawn Shape Box Preview */}
          {interaction?.mode === 'draw_shape_box' && (
            <rect
              x={toPxX(Math.min(interaction.startXM, interaction.currentXM))}
              y={toPxY(Math.min(interaction.startZM, interaction.currentZM))}
              width={Math.max(4, Math.abs(interaction.currentXM - interaction.startXM) * baseScale)}
              height={Math.max(
                4,
                (interaction.shapeType === 'square' || interaction.shapeType === 'circle'
                  ? Math.abs(interaction.currentXM - interaction.startXM)
                  : Math.abs(interaction.currentZM - interaction.startZM)) * baseScale
              )}
              rx={interaction.shapeType === 'circle' || interaction.shapeType === 'oval' ? 999 : 2}
              fill="#7c3aed"
              fillOpacity={0.22}
              stroke="#7c3aed"
              strokeWidth={2}
              strokeDasharray="6 3"
              pointerEvents="none"
            />
          )}

          {/* Draft Wall Preview */}
          {activeTool === 'draw_wall' && draftWallStart && cursorMeters && (
            <line
              x1={toPxX(draftWallStart.xM)}
              y1={toPxY(draftWallStart.zM)}
              x2={toPxX(clamp(cursorMeters.xM, 0, room.lengthM))}
              y2={toPxY(clamp(cursorMeters.zM, 0, room.widthM))}
              stroke="#2563eb"
              strokeWidth={6}
              strokeDasharray="6 4"
              pointerEvents="none"
            />
          )}

          {/* Draft Utility Pipeline Route Preview */}
          {activeTool === 'draw_route' && draftRoutePts.length > 0 && (
            <g pointerEvents="none">
              <polyline
                points={[
                  ...draftRoutePts,
                  ...(cursorMeters ? [{ xM: clamp(cursorMeters.xM, 0, room.lengthM), zM: clamp(cursorMeters.zM, 0, room.widthM) }] : []),
                ]
                  .map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`)
                  .join(' ')}
                fill="none"
                stroke={getUtilityStyle(activeRouteType, utilityStyles).colorHex}
                strokeWidth={5}
                strokeDasharray="6 4"
              />
              {draftRoutePts.map((p, idx) => (
                <circle key={idx} cx={toPxX(p.xM)} cy={toPxY(p.zM)} r={5} fill="#ffffff" stroke="#0f172a" strokeWidth={2} />
              ))}
            </g>
          )}

          {/* Draft Polygon/Freeform Shape Preview */}
          {activeTool === 'draw_shape' && draftPolyPts.length > 0 && (
            <g pointerEvents="none">
              <polyline
                points={[
                  ...draftPolyPts,
                  ...(cursorMeters ? [{ xM: clamp(cursorMeters.xM, 0, room.lengthM), zM: clamp(cursorMeters.zM, 0, room.widthM) }] : []),
                ]
                  .map((p) => `${toPxX(p.xM)},${toPxY(p.zM)}`)
                  .join(' ')}
                fill="rgba(124, 58, 237, 0.14)"
                stroke="#7c3aed"
                strokeWidth={2.5}
                strokeDasharray="5 3"
              />
              {draftPolyPts.map((p, idx) => (
                <circle key={idx} cx={toPxX(p.xM)} cy={toPxY(p.zM)} r={5} fill="#7c3aed" stroke="#ffffff" strokeWidth={1.5} />
              ))}
            </g>
          )}

          {/* Measurement Tool Overlay */}
          {measurePts && (
            <g pointerEvents="none">
              <line
                x1={toPxX(measurePts.a.xM)}
                y1={toPxY(measurePts.a.zM)}
                x2={toPxX(measurePts.b.xM)}
                y2={toPxY(measurePts.b.zM)}
                stroke="#e11d48"
                strokeWidth={2.5}
                strokeDasharray="4 3"
              />
              <circle cx={toPxX(measurePts.a.xM)} cy={toPxY(measurePts.a.zM)} r={4.5} fill="#e11d48" />
              <circle cx={toPxX(measurePts.b.xM)} cy={toPxY(measurePts.b.zM)} r={4.5} fill="#e11d48" />
              <rect
                x={toPxX((measurePts.a.xM + measurePts.b.xM) / 2) - 42}
                y={toPxY((measurePts.a.zM + measurePts.b.zM) / 2) - 22}
                width={84}
                height={18}
                rx={4}
                fill="#e11d48"
              />
              <text
                x={toPxX((measurePts.a.xM + measurePts.b.xM) / 2)}
                y={toPxY((measurePts.a.zM + measurePts.b.zM) / 2) - 10}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={10}
                fontWeight="bold"
              >
                {formatLength(Math.hypot(measurePts.b.xM - measurePts.a.xM, measurePts.b.zM - measurePts.a.zM), unit)}
              </text>
            </g>
          )}
        </svg>

        {/* Bottom-left Compact CAD Legend */}
        <div className="absolute bottom-2 left-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-[10px] font-semibold text-slate-600 flex flex-wrap items-center gap-2.5 shadow-xs">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" /> Door</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" /> Window</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-slate-600 inline-block" /> Pillar</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-violet-600 inline-block" /> Custom Shape</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block" /> Gas</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Water</span>
          <span className="hidden lg:inline text-slate-400">Drag empty floor to marquee multi-select · Ctrl+Click to add</span>
        </div>
      </div>
    );
  }
);
