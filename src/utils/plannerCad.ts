import {
  CustomShapeKind,
  CustomShapeMaterial,
  PlacedEquipmentItem,
  PlannerCadAdminSettings,
  PlannerCustomShape,
  PlannerLayerConfig,
  PlannerLayerId,
  PlannerShapePreset,
  PlannerSnapSettings,
  PlannerUtilityRoute,
  PlannerUtilityStyleConfig,
  PlannerValidationRules,
  RoomConfig,
  RoomCustomWall,
  RoomOpening,
  RoomOpeningSubType,
  RoomPillar,
  RoomPillarKind,
  RoomPillarShape,
  RoomUtilityPoint,
  UtilityPointType,
  UtilityRouteType,
  WallSide,
} from '../types/index.ts';
import {
  clamp,
  getEffectiveFootprint,
  getOpeningClearanceRect,
  Rect2D,
  rectsOverlap,
  roundTo,
} from './plannerMath.ts';

export type CadEntityKind =
  | 'equipment'
  | 'opening'
  | 'pillar'
  | 'customWall'
  | 'utilityPoint'
  | 'customShape'
  | 'utilityRoute';

export interface CadEntityRef {
  kind: CadEntityKind;
  id: string;
}

export type PlannerActiveTool =
  | 'select'
  | 'move'
  | 'rotate'
  | 'resize'
  | 'pan'
  | 'draw_wall'
  | 'place_door'
  | 'place_window'
  | 'place_pillar'
  | 'draw_shape'
  | 'draw_route'
  | 'measure';

export interface PlannerCadSnapshot {
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  customShapes: PlannerCustomShape[];
  utilityRoutes: PlannerUtilityRoute[];
  /** Free-form CAD drawing pen objects. */
  drawings?: import('../types/index.ts').PlannerDrawing[];
  layers: PlannerLayerConfig[];
}

export interface SnapGuideLine {
  orientation: 'vertical' | 'horizontal';
  coordM: number;
  label?: string;
  color: string;
}

export interface CadValidationIssue {
  id: string;
  severity: 'critical' | 'warning';
  code:
    | 'EQUIPMENT_PILLAR_OVERLAP'
    | 'DOOR_SWING_BLOCKED'
    | 'OUT_OF_ROOM'
    | 'UTILITY_HIDDEN'
    | 'PIPELINE_OBSTRUCTION'
    | 'EXHAUST_BEAM_CONFLICT'
    | 'MAINTENANCE_CLEARANCE'
    | 'AISLE_BLOCKED'
    | 'CUSTOM_SHAPE_OVERLAP'
    | 'WALL_ATTACHMENT_INVALID'
    | 'EQUIPMENT_OVERLAP';
  entityRefs: CadEntityRef[];
  message: string;
  recommendation?: string;
}

export interface CadValidationCheckResult {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'critical';
  detail: string;
}

export interface CadValidationSummary {
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  issues: CadValidationIssue[];
  checks: CadValidationCheckResult[];
  disclaimer: string;
}

// ==========================================
// DEFAULT CONFIGURATIONS & CATALOGS
// ==========================================

export const DEFAULT_PLANNER_LAYERS: PlannerLayerConfig[] = [
  { id: 'walls_structure', name: 'Walls & Room Structure', visible: true, locked: false, selectable: true, colorHex: '#0f172a', opacity: 1, printable: true },
  { id: 'doors_windows', name: 'Doors & Windows', visible: true, locked: false, selectable: true, colorHex: '#16a34a', opacity: 1, printable: true },
  { id: 'pillars_beams', name: 'Pillars & Beams', visible: true, locked: false, selectable: true, colorHex: '#475569', opacity: 1, printable: true },
  { id: 'kitchen_equipment', name: 'Kitchen Equipment', visible: true, locked: false, selectable: true, colorHex: '#0284c7', opacity: 1, printable: true },
  { id: 'custom_shapes', name: 'Custom Shapes & Fabrication', visible: true, locked: false, selectable: true, colorHex: '#7c3aed', opacity: 0.95, printable: true },
  { id: 'water_supply', name: 'Water Supply', visible: true, locked: false, selectable: true, colorHex: '#2563eb', opacity: 1, printable: true },
  { id: 'gas_pipeline', name: 'Gas Pipeline', visible: true, locked: false, selectable: true, colorHex: '#eab308', opacity: 1, printable: true },
  { id: 'drainage', name: 'Drainage & Grease Trap', visible: true, locked: false, selectable: true, colorHex: '#475569', opacity: 1, printable: true },
  { id: 'exhaust_fresh_air', name: 'Exhaust & Fresh Air', visible: true, locked: false, selectable: true, colorHex: '#16a34a', opacity: 1, printable: true },
  { id: 'electrical', name: 'Electrical & 3-Phase', visible: true, locked: false, selectable: true, colorHex: '#f97316', opacity: 1, printable: true },
  { id: 'fire_safety', name: 'Fire Safety & Suppression', visible: true, locked: false, selectable: true, colorHex: '#dc2626', opacity: 1, printable: true },
  { id: 'dimensions_annotations', name: 'Dimensions & Annotations', visible: true, locked: false, selectable: true, colorHex: '#1e3a8a', opacity: 1, printable: true },
];

export const DEFAULT_UTILITY_STYLES: PlannerUtilityStyleConfig[] = [
  { routeType: 'water_supply', label: 'Water Supply Line', colorHex: '#2563eb', lineStyle: 'solid', defaultDiameterMm: 25, defaultElevationM: 0.75, layerId: 'water_supply' },
  { routeType: 'hot_water', label: 'Hot Water Line', colorHex: '#ea580c', lineStyle: 'dashed', defaultDiameterMm: 20, defaultElevationM: 0.85, layerId: 'water_supply' },
  { routeType: 'drainage', label: 'Drainage Line', colorHex: '#475569', lineStyle: 'solid', defaultDiameterMm: 100, defaultElevationM: 0.05, layerId: 'drainage' },
  { routeType: 'gas_line', label: 'Gas Pipeline', colorHex: '#eab308', lineStyle: 'solid', defaultDiameterMm: 32, defaultElevationM: 0.9, layerId: 'gas_pipeline' },
  { routeType: 'exhaust_duct', label: 'Exhaust Duct', colorHex: '#16a34a', lineStyle: 'solid', defaultDiameterMm: 350, defaultDuctWidthMm: 450, defaultDuctHeightMm: 300, defaultElevationM: 2.45, layerId: 'exhaust_fresh_air' },
  { routeType: 'electrical', label: 'Electrical Line', colorHex: '#f97316', lineStyle: 'dashed', defaultDiameterMm: 25, defaultElevationM: 1.2, layerId: 'electrical' },
  { routeType: 'fresh_air', label: 'Fresh Air Duct', colorHex: '#06b6d4', lineStyle: 'dashed', defaultDiameterMm: 300, defaultDuctWidthMm: 350, defaultDuctHeightMm: 250, defaultElevationM: 2.55, layerId: 'exhaust_fresh_air' },
  { routeType: 'fire_suppression', label: 'Fire Suppression Line', colorHex: '#dc2626', lineStyle: 'dotted', defaultDiameterMm: 32, defaultElevationM: 2.75, layerId: 'fire_safety' },
];

export const DEFAULT_CUSTOM_SHAPE_PRESETS: PlannerShapePreset[] = [
  { id: 'shp-rect', name: 'Rectangle Box', shapeType: 'rectangle', lengthM: 1.5, widthM: 0.8, heightM: 0.85, elevationM: 0, material: 'stainless_steel', fillColor: '#cbd5e1', strokeColor: '#334155', description: 'Rectangular structural or fabrication block' },
  { id: 'shp-square', name: 'Square Box', shapeType: 'square', lengthM: 1.0, widthM: 1.0, heightM: 0.85, elevationM: 0, material: 'stainless_steel', fillColor: '#cbd5e1', strokeColor: '#334155', description: 'Equal-side square block or column base' },
  { id: 'shp-circle', name: 'Round / Circular Shape', shapeType: 'circle', lengthM: 1.1, widthM: 1.1, heightM: 0.85, elevationM: 0, material: 'stainless_steel', fillColor: '#bae6fd', strokeColor: '#0369a1', description: 'Circular counter, tandoor plinth, or column pad' },
  { id: 'shp-oval', name: 'Oval / Ellipse', shapeType: 'oval', lengthM: 1.6, widthM: 0.9, heightM: 0.85, elevationM: 0, material: 'granite', fillColor: '#ddd6fe', strokeColor: '#5b21b6', description: 'Elliptical island or service desk' },
  { id: 'shp-lshape', name: 'L-Shape Counter', shapeType: 'l_shape', lengthM: 2.2, widthM: 1.8, heightM: 0.85, elevationM: 0, material: 'stainless_steel', fillColor: '#d1fae5', strokeColor: '#047857', description: 'L-shaped corner fabrication counter' },
  { id: 'shp-ushape', name: 'U-Shape Station', shapeType: 'u_shape', lengthM: 2.6, widthM: 1.8, heightM: 0.85, elevationM: 0, material: 'stainless_steel', fillColor: '#ccfbf1', strokeColor: '#0f766e', description: 'U-shaped prep or pass-through station' },
  { id: 'shp-polygon', name: 'Polygon Block', shapeType: 'polygon', lengthM: 1.4, widthM: 1.4, heightM: 0.9, elevationM: 0, material: 'concrete', fillColor: '#e2e8f0', strokeColor: '#475569', description: 'Multi-sided custom polygon geometry' },
  { id: 'shp-freeform', name: 'Freeform Drawing', shapeType: 'freeform', lengthM: 1.6, widthM: 1.2, heightM: 0.85, elevationM: 0, material: 'custom', fillColor: '#fef3c7', strokeColor: '#b45309', description: 'Click vertices on 2D plan to draw custom footprint' },
  { id: 'shp-counter', name: 'Custom Counter / Platform', shapeType: 'counter', lengthM: 2.0, widthM: 0.75, heightM: 0.9, elevationM: 0, material: 'granite', fillColor: '#e2e8f0', strokeColor: '#1e293b', description: 'Raised commercial service counter or civil platform' },
  { id: 'shp-partition', name: 'Custom Partition', shapeType: 'partition', lengthM: 2.0, widthM: 0.12, heightM: 2.2, elevationM: 0, material: 'glass', fillColor: '#e0f2fe', strokeColor: '#0284c7', description: 'Hygienic divider or sneeze-guard partition' },
  { id: 'shp-storage', name: 'Custom Storage Block', shapeType: 'storage_block', lengthM: 1.5, widthM: 0.6, heightM: 1.8, elevationM: 0, material: 'stainless_steel', fillColor: '#cbd5e1', strokeColor: '#334155', description: 'Dry store shelving or custom cabinet enclosure' },
  { id: 'shp-fab-table', name: 'Custom Fabrication Table', shapeType: 'fabrication_table', lengthM: 1.8, widthM: 0.75, heightM: 0.86, elevationM: 0, material: 'stainless_steel', fillColor: '#dbeafe', strokeColor: '#1d4ed8', description: 'SS-304 custom-sized fabrication work table with undershelf' },
  { id: 'shp-island', name: 'Custom Island Counter', shapeType: 'island_counter', lengthM: 2.4, widthM: 1.1, heightM: 0.88, elevationM: 0, material: 'stainless_steel', fillColor: '#dcfce7', strokeColor: '#15803d', description: 'Central island prep & hot-line pass counter' },
  { id: 'shp-eq-base', name: 'Custom Equipment Base', shapeType: 'equipment_base', lengthM: 1.2, widthM: 0.85, heightM: 0.25, elevationM: 0, material: 'concrete', fillColor: '#94a3b8', strokeColor: '#1e293b', description: 'Civil masonry plinth or heavy equipment curb' },
  { id: 'shp-service', name: 'Custom Service Block', shapeType: 'service_block', lengthM: 1.4, widthM: 0.7, heightM: 1.05, elevationM: 0, material: 'tile', fillColor: '#fde68a', strokeColor: '#b45309', description: 'Pick-up counter, cashier station, or utility chase' },
];

export const DEFAULT_SNAP_SETTINGS: PlannerSnapSettings = {
  enabled: true,
  gridVisible: true,
  gridSizeM: 0.25,
  snapToGrid: true,
  snapToWall: true,
  snapToCorner: true,
  snapToEdge: true,
  snapToCenter: true,
  snapToUtility: true,
  angleSnapDeg: 15,
};

export const DEFAULT_VALIDATION_RULES: PlannerValidationRules = {
  minAisleWidthM: 0.9,
  doorClearanceM: 0.95,
  beamMinHeadroomM: 2.1,
  maintenanceClearanceM: 0.45,
  checkUtilityHidden: true,
  checkPipelineObstructions: true,
  checkCustomShapeOverlaps: true,
};

export const DEFAULT_PLANNER_CAD_SETTINGS: PlannerCadAdminSettings = {
  enabledToolCategories: {
    architectural: true,
    utilities: true,
    customShapes: true,
    utilityRouting: true,
    equipment: true,
    dimensions: true,
    clashValidation: true,
  },
  utilityStyles: DEFAULT_UTILITY_STYLES,
  customShapePresets: DEFAULT_CUSTOM_SHAPE_PRESETS,
  defaultGridSizeM: 0.25,
  defaultUnit: 'ft',
  defaultSnapSettings: DEFAULT_SNAP_SETTINGS,
  validationRules: DEFAULT_VALIDATION_RULES,
  layerDefaults: DEFAULT_PLANNER_LAYERS,
  rolePermissions: {
    sales_manager: {
      canEditProjects: true,
      canSaveProjects: true,
      canManageSettings: false,
    },
    accountant: {
      canEditProjects: false,
      canSaveProjects: false,
      canManageSettings: false,
    },
  },
};

export interface ArchitecturalItemSpec {
  id: string;
  label: string;
  category: 'door' | 'window' | 'pillar' | 'wall' | 'obstruction';
  openingType?: RoomOpening['type'];
  openingSubType?: RoomOpeningSubType;
  pillarKind?: RoomPillarKind;
  pillarShape?: RoomPillarShape;
  wallType?: RoomCustomWall['wallType'];
  defaultWidthM: number;
  defaultDepthM: number;
  defaultHeightM: number;
  defaultElevationM: number;
}

export const ARCHITECTURAL_CATALOG: ArchitecturalItemSpec[] = [
  { id: 'arch-door-single', label: 'Single Door', category: 'door', openingType: 'door', openingSubType: 'single_door', defaultWidthM: 1.0, defaultDepthM: 0.12, defaultHeightM: 2.1, defaultElevationM: 0 },
  { id: 'arch-door-double', label: 'Double Door', category: 'door', openingType: 'door', openingSubType: 'double_door', defaultWidthM: 1.6, defaultDepthM: 0.12, defaultHeightM: 2.15, defaultElevationM: 0 },
  { id: 'arch-door-sliding', label: 'Sliding Door', category: 'door', openingType: 'door', openingSubType: 'sliding_door', defaultWidthM: 1.4, defaultDepthM: 0.12, defaultHeightM: 2.1, defaultElevationM: 0 },
  { id: 'arch-win-sliding', label: 'Sliding Window', category: 'window', openingType: 'window', openingSubType: 'sliding_window', defaultWidthM: 1.4, defaultDepthM: 0.12, defaultHeightM: 1.1, defaultElevationM: 1.05 },
  { id: 'arch-win-fixed', label: 'Fixed Window', category: 'window', openingType: 'window', openingSubType: 'fixed_window', defaultWidthM: 1.2, defaultDepthM: 0.12, defaultHeightM: 1.0, defaultElevationM: 1.1 },
  { id: 'arch-win-vent', label: 'Ventilator', category: 'window', openingType: 'window', openingSubType: 'ventilator', defaultWidthM: 0.8, defaultDepthM: 0.12, defaultHeightM: 0.5, defaultElevationM: 2.2 },
  { id: 'arch-win-exhaust', label: 'Exhaust Opening', category: 'window', openingType: 'window', openingSubType: 'exhaust_opening', defaultWidthM: 0.65, defaultDepthM: 0.12, defaultHeightM: 0.65, defaultElevationM: 2.15 },
  { id: 'arch-open-wall', label: 'Wall Opening', category: 'door', openingType: 'opening', openingSubType: 'wall_opening', defaultWidthM: 1.5, defaultDepthM: 0.12, defaultHeightM: 2.15, defaultElevationM: 0 },
  { id: 'arch-open-service', label: 'Service Pass-Through', category: 'door', openingType: 'opening', openingSubType: 'service_opening', defaultWidthM: 1.6, defaultDepthM: 0.12, defaultHeightM: 1.0, defaultElevationM: 0.95 },
  { id: 'arch-pillar-sq', label: 'Square Pillar', category: 'pillar', pillarKind: 'pillar', pillarShape: 'square', defaultWidthM: 0.4, defaultDepthM: 0.4, defaultHeightM: 3.048, defaultElevationM: 0 },
  { id: 'arch-pillar-rect', label: 'Rectangular Column', category: 'pillar', pillarKind: 'pillar', pillarShape: 'rectangular', defaultWidthM: 0.6, defaultDepthM: 0.35, defaultHeightM: 3.048, defaultElevationM: 0 },
  { id: 'arch-pillar-round', label: 'Round Column', category: 'pillar', pillarKind: 'pillar', pillarShape: 'round', defaultWidthM: 0.45, defaultDepthM: 0.45, defaultHeightM: 3.048, defaultElevationM: 0 },
  { id: 'arch-wall-straight', label: 'Straight Wall', category: 'wall', wallType: 'straight', defaultWidthM: 2.2, defaultDepthM: 0.14, defaultHeightM: 3.048, defaultElevationM: 0 },
  { id: 'arch-wall-partition', label: 'Partition Wall', category: 'wall', wallType: 'partition', defaultWidthM: 1.8, defaultDepthM: 0.1, defaultHeightM: 2.1, defaultElevationM: 0 },
  { id: 'arch-wall-custom', label: 'Draw Custom Wall', category: 'wall', wallType: 'custom', defaultWidthM: 2.0, defaultDepthM: 0.12, defaultHeightM: 2.8, defaultElevationM: 0 },
  { id: 'arch-beam', label: 'Ceiling Beam', category: 'obstruction', pillarKind: 'beam', pillarShape: 'rectangular', defaultWidthM: 2.4, defaultDepthM: 0.35, defaultHeightM: 0.4, defaultElevationM: 2.6 },
  { id: 'arch-staircase', label: 'Staircase / Site Obstruction', category: 'obstruction', pillarKind: 'staircase', pillarShape: 'rectangular', defaultWidthM: 1.2, defaultDepthM: 2.2, defaultHeightM: 2.4, defaultElevationM: 0 },
];

export interface UtilityPointSpec {
  type: UtilityPointType;
  label: string;
  shortTag: string;
  colorHex: string;
  layerId: PlannerLayerId;
  defaultElevationM: number;
  defaultDiameterMm: number;
  mount: 'floor' | 'wall' | 'ceiling';
}

export const UTILITY_POINT_CATALOG: UtilityPointSpec[] = [
  { type: 'water_inlet', label: 'Water Inlet Point', shortTag: 'H2O', colorHex: '#2563eb', layerId: 'water_supply', defaultElevationM: 0.75, defaultDiameterMm: 25, mount: 'wall' },
  { type: 'hot_water', label: 'Hot Water Point', shortTag: 'HOT', colorHex: '#ea580c', layerId: 'water_supply', defaultElevationM: 0.85, defaultDiameterMm: 20, mount: 'wall' },
  { type: 'cold_water', label: 'Cold Water Point', shortTag: 'CLD', colorHex: '#0284c7', layerId: 'water_supply', defaultElevationM: 0.75, defaultDiameterMm: 25, mount: 'wall' },
  { type: 'drainage', label: 'Drainage Point', shortTag: 'DRN', colorHex: '#475569', layerId: 'drainage', defaultElevationM: 0.0, defaultDiameterMm: 100, mount: 'floor' },
  { type: 'floor_drain', label: 'Floor Drain Grate', shortTag: 'FD', colorHex: '#334155', layerId: 'drainage', defaultElevationM: 0.0, defaultDiameterMm: 150, mount: 'floor' },
  { type: 'grease_trap', label: 'Grease Trap', shortTag: 'GT', colorHex: '#64748b', layerId: 'drainage', defaultElevationM: 0.0, defaultDiameterMm: 450, mount: 'floor' },
  { type: 'gas_inlet', label: 'Gas Inlet Point', shortTag: 'GAS', colorHex: '#ca8a04', layerId: 'gas_pipeline', defaultElevationM: 0.85, defaultDiameterMm: 32, mount: 'wall' },
  { type: 'exhaust_outlet', label: 'Exhaust Outlet', shortTag: 'EXH', colorHex: '#16a34a', layerId: 'exhaust_fresh_air', defaultElevationM: 2.55, defaultDiameterMm: 350, mount: 'ceiling' },
  { type: 'fresh_air_inlet', label: 'Fresh Air Inlet', shortTag: 'FA', colorHex: '#06b6d4', layerId: 'exhaust_fresh_air', defaultElevationM: 2.55, defaultDiameterMm: 300, mount: 'ceiling' },
  { type: 'electrical_point', label: 'Electrical Point', shortTag: 'ELC', colorHex: '#f97316', layerId: 'electrical', defaultElevationM: 1.2, defaultDiameterMm: 25, mount: 'wall' },
  { type: 'power_socket', label: 'Power Socket (16A)', shortTag: 'SOC', colorHex: '#fb923c', layerId: 'electrical', defaultElevationM: 1.15, defaultDiameterMm: 20, mount: 'wall' },
  { type: 'three_phase', label: '3-Phase Connection', shortTag: '3PH', colorHex: '#c2410c', layerId: 'electrical', defaultElevationM: 1.35, defaultDiameterMm: 40, mount: 'wall' },
  { type: 'fire_suppression', label: 'Fire Suppression Point', shortTag: 'FIR', colorHex: '#dc2626', layerId: 'fire_safety', defaultElevationM: 2.8, defaultDiameterMm: 32, mount: 'ceiling' },
];

export function getUtilityPointMeta(type: UtilityPointType): UtilityPointSpec {
  // Map legacy utility point types cleanly
  if (type === 'water') return UTILITY_POINT_CATALOG[0];
  if (type === 'gas') return UTILITY_POINT_CATALOG.find((u) => u.type === 'gas_inlet')!;
  if (type === 'exhaust') return UTILITY_POINT_CATALOG.find((u) => u.type === 'exhaust_outlet')!;
  if (type === 'power') return UTILITY_POINT_CATALOG.find((u) => u.type === 'three_phase')!;
  return UTILITY_POINT_CATALOG.find((u) => u.type === type) || UTILITY_POINT_CATALOG[0];
}

export function getUtilityStyle(
  routeType: UtilityRouteType,
  styles: PlannerUtilityStyleConfig[] = DEFAULT_UTILITY_STYLES
): PlannerUtilityStyleConfig {
  return styles.find((s) => s.routeType === routeType) || DEFAULT_UTILITY_STYLES[0];
}

// ==========================================
// LAYER HELPERS & BACKWARD COMPATIBILITY
// ==========================================

export function normalizePlannerLayers(saved?: PlannerLayerConfig[] | null): PlannerLayerConfig[] {
  const byId = new Map<PlannerLayerId, PlannerLayerConfig>();
  for (const def of DEFAULT_PLANNER_LAYERS) {
    byId.set(def.id, { ...def });
  }
  if (Array.isArray(saved)) {
    for (const layer of saved) {
      if (layer && byId.has(layer.id)) {
        const base = byId.get(layer.id)!;
        byId.set(layer.id, {
          ...base,
          ...layer,
          opacity: clamp(Number(layer.opacity ?? base.opacity), 0.1, 1),
        });
      }
    }
  }
  return DEFAULT_PLANNER_LAYERS.map((d) => byId.get(d.id)!);
}

export function getDefaultLayerIdForUtilityPoint(type: UtilityPointType): PlannerLayerId {
  return getUtilityPointMeta(type).layerId;
}

export function getDefaultLayerIdForRoute(routeType: UtilityRouteType): PlannerLayerId {
  return getUtilityStyle(routeType).layerId;
}

export function getLayerConfig(layers: PlannerLayerConfig[], layerId: PlannerLayerId): PlannerLayerConfig {
  return layers.find((l) => l.id === layerId) || DEFAULT_PLANNER_LAYERS[0];
}

export function isEntityVisible(
  entity: { hidden?: boolean; layerId?: PlannerLayerId },
  defaultLayerId: PlannerLayerId,
  layers: PlannerLayerConfig[]
): boolean {
  if (entity.hidden) return false;
  const layer = getLayerConfig(layers, entity.layerId || defaultLayerId);
  return layer.visible;
}

export function isEntityLocked(
  entity: { locked?: boolean; layerId?: PlannerLayerId },
  defaultLayerId: PlannerLayerId,
  layers: PlannerLayerConfig[]
): boolean {
  if (entity.locked) return true;
  const layer = getLayerConfig(layers, entity.layerId || defaultLayerId);
  return layer.locked;
}

export function isEntitySelectable(
  entity: { hidden?: boolean; locked?: boolean; layerId?: PlannerLayerId },
  defaultLayerId: PlannerLayerId,
  layers: PlannerLayerConfig[]
): boolean {
  if (entity.hidden) return false;
  const layer = getLayerConfig(layers, entity.layerId || defaultLayerId);
  return layer.visible && layer.selectable;
}

// ==========================================
// SHAPE GEOMETRY & ENTITY BOUNDS
// ==========================================

export function getShapeLocalPolygon(shape: Pick<PlannerCustomShape, 'shapeType' | 'lengthM' | 'widthM' | 'armThicknessM' | 'points'>): Array<{ xM: number; zM: number }> {
  const halfL = Math.max(0.05, shape.lengthM / 2);
  const halfW = Math.max(0.05, shape.widthM / 2);

  if ((shape.shapeType === 'polygon' || shape.shapeType === 'freeform') && Array.isArray(shape.points) && shape.points.length >= 3) {
    return shape.points;
  }

  if (shape.shapeType === 'circle' || shape.shapeType === 'oval') {
    const rx = halfL;
    const rz = shape.shapeType === 'circle' ? halfL : halfW;
    const segs = 28;
    const pts: Array<{ xM: number; zM: number }> = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push({ xM: Math.cos(a) * rx, zM: Math.sin(a) * rz });
    }
    return pts;
  }

  if (shape.shapeType === 'l_shape') {
    const arm = clamp(shape.armThicknessM ?? Math.min(shape.lengthM, shape.widthM) * 0.4, 0.15, Math.min(shape.lengthM, shape.widthM) * 0.85);
    return [
      { xM: -halfL, zM: -halfW },
      { xM: halfL, zM: -halfW },
      { xM: halfL, zM: -halfW + arm },
      { xM: -halfL + arm, zM: -halfW + arm },
      { xM: -halfL + arm, zM: halfW },
      { xM: -halfL, zM: halfW },
    ];
  }

  if (shape.shapeType === 'u_shape') {
    const arm = clamp(shape.armThicknessM ?? Math.min(shape.lengthM, shape.widthM) * 0.32, 0.15, Math.min(shape.lengthM * 0.42, shape.widthM * 0.8));
    return [
      { xM: -halfL, zM: -halfW },
      { xM: halfL, zM: -halfW },
      { xM: halfL, zM: halfW },
      { xM: halfL - arm, zM: halfW },
      { xM: halfL - arm, zM: -halfW + arm },
      { xM: -halfL + arm, zM: -halfW + arm },
      { xM: -halfL + arm, zM: halfW },
      { xM: -halfL, zM: halfW },
    ];
  }

  if (shape.shapeType === 'polygon') {
    // Default hexagon
    const pts: Array<{ xM: number; zM: number }> = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      pts.push({ xM: Math.cos(a) * halfL, zM: Math.sin(a) * halfW });
    }
    return pts;
  }

  // Rectangle, square, and fabrication blocks
  const rx = halfL;
  const rz = shape.shapeType === 'square' ? halfL : halfW;
  return [
    { xM: -rx, zM: -rz },
    { xM: rx, zM: -rz },
    { xM: rx, zM: rz },
    { xM: -rx, zM: rz },
  ];
}

export function getShapeWorldPolygon(shape: PlannerCustomShape): Array<{ xM: number; zM: number }> {
  const local = getShapeLocalPolygon(shape);
  const rad = ((shape.rotationDeg || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return local.map((p) => ({
    xM: shape.xM + p.xM * cos - p.zM * sin,
    zM: shape.zM + p.xM * sin + p.zM * cos,
  }));
}

export function getCustomShapeRect(shape: PlannerCustomShape): Rect2D {
  const pts = getShapeWorldPolygon(shape);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.xM < minX) minX = p.xM;
    if (p.xM > maxX) maxX = p.xM;
    if (p.zM < minZ) minZ = p.zM;
    if (p.zM > maxZ) maxZ = p.zM;
  }
  return { minX, maxX, minZ, maxZ };
}

export function getCustomWallRect(wall: RoomCustomWall): Rect2D {
  const halfT = (wall.thicknessM || 0.12) / 2;
  return {
    minX: Math.min(wall.x1M, wall.x2M) - halfT,
    maxX: Math.max(wall.x1M, wall.x2M) + halfT,
    minZ: Math.min(wall.z1M, wall.z2M) - halfT,
    maxZ: Math.max(wall.z1M, wall.z2M) + halfT,
  };
}

export function getPillarOrientedRect(pillar: RoomPillar): Rect2D {
  const { sizeX, sizeZ } = getEffectiveFootprint({
    lengthM: pillar.widthM,
    widthM: pillar.depthM,
    rotationDeg: pillar.rotationDeg || 0,
  });
  return {
    minX: pillar.xM - sizeX / 2,
    maxX: pillar.xM + sizeX / 2,
    minZ: pillar.zM - sizeZ / 2,
    maxZ: pillar.zM + sizeZ / 2,
  };
}

export function getOpeningCenterCoords(room: RoomConfig, op: RoomOpening): { xM: number; zM: number } {
  const mid = op.offsetM + op.widthM / 2;
  switch (op.wall) {
    case 'north':
      return { xM: mid, zM: 0 };
    case 'south':
      return { xM: mid, zM: room.widthM };
    case 'west':
      return { xM: 0, zM: mid };
    case 'east':
      return { xM: room.lengthM, zM: mid };
  }
}

export function getEntityBounds(ref: CadEntityRef, state: PlannerCadSnapshot): Rect2D | null {
  if (ref.kind === 'equipment') {
    const it = state.items.find((i) => i.id === ref.id);
    if (!it) return null;
    const { sizeX, sizeZ } = getEffectiveFootprint(it);
    return {
      minX: it.xM - sizeX / 2,
      maxX: it.xM + sizeX / 2,
      minZ: it.zM - sizeZ / 2,
      maxZ: it.zM + sizeZ / 2,
    };
  }
  if (ref.kind === 'pillar') {
    const p = (state.room.pillars || []).find((x) => x.id === ref.id);
    return p ? getPillarOrientedRect(p) : null;
  }
  if (ref.kind === 'customShape') {
    const s = state.customShapes.find((x) => x.id === ref.id);
    return s ? getCustomShapeRect(s) : null;
  }
  if (ref.kind === 'utilityPoint') {
    const u = (state.room.utilities || []).find((x) => x.id === ref.id);
    if (!u) return null;
    const r = Math.max(0.14, ((u.diameterMm || 150) / 1000) / 2);
    return { minX: u.xM - r, maxX: u.xM + r, minZ: u.zM - r, maxZ: u.zM + r };
  }
  if (ref.kind === 'customWall') {
    const w = (state.room.customWalls || []).find((x) => x.id === ref.id);
    return w ? getCustomWallRect(w) : null;
  }
  if (ref.kind === 'opening') {
    const op = (state.room.openings || []).find((x) => x.id === ref.id);
    if (!op) return null;
    const c = getOpeningCenterCoords(state.room, op);
    const isH = op.wall === 'north' || op.wall === 'south';
    return {
      minX: c.xM - (isH ? op.widthM / 2 : 0.12),
      maxX: c.xM + (isH ? op.widthM / 2 : 0.12),
      minZ: c.zM - (isH ? 0.12 : op.widthM / 2),
      maxZ: c.zM + (isH ? 0.12 : op.widthM / 2),
    };
  }
  if (ref.kind === 'utilityRoute') {
    const r = state.utilityRoutes.find((x) => x.id === ref.id);
    if (!r || r.points.length === 0) return null;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const pt of r.points) {
      if (pt.xM < minX) minX = pt.xM;
      if (pt.xM > maxX) maxX = pt.xM;
      if (pt.zM < minZ) minZ = pt.zM;
      if (pt.zM > maxZ) maxZ = pt.zM;
    }
    return { minX, maxX, minZ, maxZ };
  }
  return null;
}

// ==========================================
// INTELLIGENT SNAP, WALL ATTACHMENT & ALIGNMENT
// ==========================================

export function snapAngleDeg(angleDeg: number, angleSnapDeg: PlannerSnapSettings['angleSnapDeg']): number {
  const normalized = ((angleDeg % 360) + 360) % 360;
  if (!angleSnapDeg || angleSnapDeg <= 0) return roundTo(normalized, 1);
  return (Math.round(normalized / angleSnapDeg) * angleSnapDeg) % 360;
}

export function snapOpeningToWall(
  room: RoomConfig,
  pointerXM: number,
  pointerZM: number,
  opening: RoomOpening,
  snapSettings: PlannerSnapSettings,
  lockToCurrentWall = false
): { wall: WallSide; offsetM: number; nearestCornerDistanceM: number; nearestCorner: 'start' | 'end' } {
  let targetWall: WallSide = opening.wall;

  if (!lockToCurrentWall) {
    const dists: Array<{ wall: WallSide; dist: number }> = [
      { wall: 'north', dist: Math.abs(pointerZM) },
      { wall: 'south', dist: Math.abs(room.widthM - pointerZM) },
      { wall: 'west', dist: Math.abs(pointerXM) },
      { wall: 'east', dist: Math.abs(room.lengthM - pointerXM) },
    ];
    dists.sort((a, b) => a.dist - b.dist);
    // Switch wall only when cursor is within 0.65m of another wall
    if (dists[0].dist < 0.65) {
      targetWall = dists[0].wall;
    }
  }

  const wallLen = targetWall === 'north' || targetWall === 'south' ? room.lengthM : room.widthM;
  const rawCenter = targetWall === 'north' || targetWall === 'south' ? pointerXM : pointerZM;
  let offsetM = rawCenter - opening.widthM / 2;

  if (snapSettings.enabled && snapSettings.snapToGrid && snapSettings.gridSizeM > 0) {
    const step = Math.min(snapSettings.gridSizeM, 0.25);
    offsetM = Math.round(offsetM / step) * step;
  }

  // Corner snap within 12cm
  if (snapSettings.enabled && snapSettings.snapToCorner) {
    if (Math.abs(offsetM) <= 0.12) offsetM = 0;
    if (Math.abs(wallLen - opening.widthM - offsetM) <= 0.12) offsetM = wallLen - opening.widthM;
  }

  const maxOffset = Math.max(0, wallLen - opening.widthM);
  offsetM = roundTo(clamp(offsetM, 0, maxOffset), 3);

  const distStart = offsetM;
  const distEnd = roundTo(Math.max(0, wallLen - (offsetM + opening.widthM)), 3);
  return {
    wall: targetWall,
    offsetM,
    nearestCornerDistanceM: Math.min(distStart, distEnd),
    nearestCorner: distStart <= distEnd ? 'start' : 'end',
  };
}

export function snapPositionWithGuides(input: {
  rawXM: number;
  rawZM: number;
  sizeX: number;
  sizeZ: number;
  room: RoomConfig;
  snapSettings: PlannerSnapSettings;
  otherRects: Array<{ id: string; rect: Rect2D }>;
  utilityPoints?: RoomUtilityPoint[];
  excludeIds?: Set<string>;
}): { xM: number; zM: number; guides: SnapGuideLine[] } {
  const { rawXM, rawZM, sizeX, sizeZ, room, snapSettings, otherRects, utilityPoints = [], excludeIds } = input;
  let xM = rawXM;
  let zM = rawZM;
  const guides: SnapGuideLine[] = [];

  if (!snapSettings.enabled) {
    return { xM: roundTo(xM, 3), zM: roundTo(zM, 3), guides };
  }

  const halfX = sizeX / 2;
  const halfZ = sizeZ / 2;
  const threshold = 0.14; // 14cm magnetic snap zone
  let snappedX = false;
  let snappedZ = false;

  // 1. Snap to room wall corners & walls
  if (snapSettings.snapToCorner || snapSettings.snapToWall) {
    if (Math.abs(xM - halfX) <= threshold) {
      xM = halfX;
      snappedX = true;
      guides.push({ orientation: 'vertical', coordM: 0, label: 'West Wall', color: '#0284c7' });
    } else if (Math.abs(room.lengthM - (xM + halfX)) <= threshold) {
      xM = room.lengthM - halfX;
      snappedX = true;
      guides.push({ orientation: 'vertical', coordM: room.lengthM, label: 'East Wall', color: '#0284c7' });
    }

    if (Math.abs(zM - halfZ) <= threshold) {
      zM = halfZ;
      snappedZ = true;
      guides.push({ orientation: 'horizontal', coordM: 0, label: 'North Wall', color: '#0284c7' });
    } else if (Math.abs(room.widthM - (zM + halfZ)) <= threshold) {
      zM = room.widthM - halfZ;
      snappedZ = true;
      guides.push({ orientation: 'horizontal', coordM: room.widthM, label: 'South Wall', color: '#0284c7' });
    }
  }

  // 2. Snap to other object edges & centers
  if (snapSettings.snapToEdge || snapSettings.snapToCenter) {
    for (const other of otherRects) {
      if (excludeIds?.has(other.id)) continue;
      const o = other.rect;
      const oCx = (o.minX + o.maxX) / 2;
      const oCz = (o.minZ + o.maxZ) / 2;

      if (!snappedX && snapSettings.snapToEdge) {
        const candidatesX: Array<{ targetX: number; guideCoord: number }> = [
          { targetX: o.minX - halfX, guideCoord: o.minX },
          { targetX: o.maxX + halfX, guideCoord: o.maxX },
          { targetX: o.minX + halfX, guideCoord: o.minX },
          { targetX: o.maxX - halfX, guideCoord: o.maxX },
        ];
        for (const c of candidatesX) {
          if (Math.abs(xM - c.targetX) <= threshold * 0.8) {
            xM = c.targetX;
            snappedX = true;
            guides.push({ orientation: 'vertical', coordM: c.guideCoord, label: 'Edge Align', color: '#0ea5e9' });
            break;
          }
        }
      }
      if (!snappedX && snapSettings.snapToCenter && Math.abs(xM - oCx) <= threshold * 0.75) {
        xM = oCx;
        snappedX = true;
        guides.push({ orientation: 'vertical', coordM: oCx, label: 'Center', color: '#8b5cf6' });
      }

      if (!snappedZ && snapSettings.snapToEdge) {
        const candidatesZ: Array<{ targetZ: number; guideCoord: number }> = [
          { targetZ: o.minZ - halfZ, guideCoord: o.minZ },
          { targetZ: o.maxZ + halfZ, guideCoord: o.maxZ },
          { targetZ: o.minZ + halfZ, guideCoord: o.minZ },
          { targetZ: o.maxZ - halfZ, guideCoord: o.maxZ },
        ];
        for (const c of candidatesZ) {
          if (Math.abs(zM - c.targetZ) <= threshold * 0.8) {
            zM = c.targetZ;
            snappedZ = true;
            guides.push({ orientation: 'horizontal', coordM: c.guideCoord, label: 'Edge Align', color: '#0ea5e9' });
            break;
          }
        }
      }
      if (!snappedZ && snapSettings.snapToCenter && Math.abs(zM - oCz) <= threshold * 0.75) {
        zM = oCz;
        snappedZ = true;
        guides.push({ orientation: 'horizontal', coordM: oCz, label: 'Center', color: '#8b5cf6' });
      }
    }
  }

  // 3. Snap to utility points
  if (snapSettings.snapToUtility && (!snappedX || !snappedZ)) {
    for (const u of utilityPoints) {
      if (excludeIds?.has(u.id)) continue;
      if (!snappedX && Math.abs(xM - u.xM) <= threshold * 0.75) {
        xM = u.xM;
        snappedX = true;
        guides.push({ orientation: 'vertical', coordM: u.xM, label: u.label || 'Utility', color: '#f59e0b' });
      }
      if (!snappedZ && Math.abs(zM - u.zM) <= threshold * 0.75) {
        zM = u.zM;
        snappedZ = true;
        guides.push({ orientation: 'horizontal', coordM: u.zM, label: u.label || 'Utility', color: '#f59e0b' });
      }
    }
  }

  // 4. Snap to grid fallback
  if (snapSettings.snapToGrid && snapSettings.gridSizeM > 0) {
    const g = snapSettings.gridSizeM;
    if (!snappedX) xM = Math.round(xM / g) * g;
    if (!snappedZ) zM = Math.round(zM / g) * g;
  }

  return {
    xM: roundTo(xM, 3),
    zM: roundTo(zM, 3),
    guides,
  };
}

export type AlignmentAction =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'center_h'
  | 'center_v'
  | 'distribute_h'
  | 'distribute_v';

export function computeAlignmentDeltas(
  selectedRefs: CadEntityRef[],
  state: PlannerCadSnapshot,
  action: AlignmentAction
): Array<{ ref: CadEntityRef; dxM: number; dzM: number }> {
  const entries = selectedRefs
    .filter((r) => r.kind !== 'opening' && r.kind !== 'utilityRoute')
    .map((ref) => ({ ref, bounds: getEntityBounds(ref, state) }))
    .filter((e): e is { ref: CadEntityRef; bounds: Rect2D } => e.bounds !== null);

  if (entries.length < 2) return [];

  if (action === 'left') {
    const minX = Math.min(...entries.map((e) => e.bounds.minX));
    return entries.map((e) => ({ ref: e.ref, dxM: roundTo(minX - e.bounds.minX, 3), dzM: 0 }));
  }
  if (action === 'right') {
    const maxX = Math.max(...entries.map((e) => e.bounds.maxX));
    return entries.map((e) => ({ ref: e.ref, dxM: roundTo(maxX - e.bounds.maxX, 3), dzM: 0 }));
  }
  if (action === 'top') {
    const minZ = Math.min(...entries.map((e) => e.bounds.minZ));
    return entries.map((e) => ({ ref: e.ref, dxM: 0, dzM: roundTo(minZ - e.bounds.minZ, 3) }));
  }
  if (action === 'bottom') {
    const maxZ = Math.max(...entries.map((e) => e.bounds.maxZ));
    return entries.map((e) => ({ ref: e.ref, dxM: 0, dzM: roundTo(maxZ - e.bounds.maxZ, 3) }));
  }
  if (action === 'center_h') {
    const minX = Math.min(...entries.map((e) => e.bounds.minX));
    const maxX = Math.max(...entries.map((e) => e.bounds.maxX));
    const midX = (minX + maxX) / 2;
    return entries.map((e) => {
      const curMid = (e.bounds.minX + e.bounds.maxX) / 2;
      return { ref: e.ref, dxM: roundTo(midX - curMid, 3), dzM: 0 };
    });
  }
  if (action === 'center_v') {
    const minZ = Math.min(...entries.map((e) => e.bounds.minZ));
    const maxZ = Math.max(...entries.map((e) => e.bounds.maxZ));
    const midZ = (minZ + maxZ) / 2;
    return entries.map((e) => {
      const curMid = (e.bounds.minZ + e.bounds.maxZ) / 2;
      return { ref: e.ref, dxM: 0, dzM: roundTo(midZ - curMid, 3) };
    });
  }

  if (action === 'distribute_h' && entries.length >= 3) {
    const sorted = [...entries].sort((a, b) => a.bounds.minX - b.bounds.minX);
    const totalMin = sorted[0].bounds.minX;
    const totalMax = sorted[sorted.length - 1].bounds.maxX;
    const totalWidths = sorted.reduce((sum, e) => sum + (e.bounds.maxX - e.bounds.minX), 0);
    const gap = (totalMax - totalMin - totalWidths) / (sorted.length - 1);
    let cursor = totalMin;
    return sorted.map((e) => {
      const w = e.bounds.maxX - e.bounds.minX;
      const dxM = roundTo(cursor - e.bounds.minX, 3);
      cursor += w + gap;
      return { ref: e.ref, dxM, dzM: 0 };
    });
  }

  if (action === 'distribute_v' && entries.length >= 3) {
    const sorted = [...entries].sort((a, b) => a.bounds.minZ - b.bounds.minZ);
    const totalMin = sorted[0].bounds.minZ;
    const totalMax = sorted[sorted.length - 1].bounds.maxZ;
    const totalDepths = sorted.reduce((sum, e) => sum + (e.bounds.maxZ - e.bounds.minZ), 0);
    const gap = (totalMax - totalMin - totalDepths) / (sorted.length - 1);
    let cursor = totalMin;
    return sorted.map((e) => {
      const d = e.bounds.maxZ - e.bounds.minZ;
      const dzM = roundTo(cursor - e.bounds.minZ, 3);
      cursor += d + gap;
      return { ref: e.ref, dxM: 0, dzM };
    });
  }

  return [];
}

// ==========================================
// UTILITY PIPELINE & DUCT ROUTE MATH
// ==========================================

export function computeUtilityRouteMetrics(points: Array<{ xM: number; zM: number }>): {
  totalLengthM: number;
  bendCount: number;
  segments: Array<{ from: { xM: number; zM: number }; to: { xM: number; zM: number }; lengthM: number; angleDeg: number }>;
} {
  const segments: Array<{ from: { xM: number; zM: number }; to: { xM: number; zM: number }; lengthM: number; angleDeg: number }> = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.xM - a.xM, b.zM - a.zM);
    const angleDeg = roundTo(((Math.atan2(b.zM - a.zM, b.xM - a.xM) * 180) / Math.PI + 360) % 360, 1);
    segments.push({ from: a, to: b, lengthM: roundTo(len, 3), angleDeg });
    total += len;
  }
  return {
    totalLengthM: roundTo(total, 3),
    bendCount: Math.max(0, points.length - 2),
    segments,
  };
}

export function snapRoutePointFromPrevious(
  prevPt: { xM: number; zM: number } | null,
  rawPt: { xM: number; zM: number },
  snapSettings: PlannerSnapSettings,
  forceOrtho90 = false
): { xM: number; zM: number } {
  let xM = rawPt.xM;
  let zM = rawPt.zM;

  if (prevPt && (forceOrtho90 || (snapSettings.enabled && snapSettings.angleSnapDeg > 0))) {
    const dx = rawPt.xM - prevPt.xM;
    const dz = rawPt.zM - prevPt.zM;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.02) {
      const step = forceOrtho90 ? 90 : snapSettings.angleSnapDeg;
      const rawAngle = (Math.atan2(dz, dx) * 180) / Math.PI;
      const snappedAngle = Math.round(rawAngle / step) * step;
      const rad = (snappedAngle * Math.PI) / 180;
      xM = prevPt.xM + Math.cos(rad) * dist;
      zM = prevPt.zM + Math.sin(rad) * dist;
    }
  } else if (snapSettings.enabled && snapSettings.snapToGrid && snapSettings.gridSizeM > 0) {
    const g = Math.min(snapSettings.gridSizeM, 0.25);
    xM = Math.round(xM / g) * g;
    zM = Math.round(zM / g) * g;
  }

  return { xM: roundTo(xM, 3), zM: roundTo(zM, 3) };
}

function segmentIntersectsRect(
  a: { xM: number; zM: number },
  b: { xM: number; zM: number },
  rect: Rect2D
): boolean {
  // Liang-Barsky line clipping against AABB
  const dx = b.xM - a.xM;
  const dz = b.zM - a.zM;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dz, dz];
  const q = [a.xM - rect.minX, rect.maxX - a.xM, a.zM - rect.minZ, rect.maxZ - a.zM];

  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-8) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

// ==========================================
// COMPREHENSIVE CLASH DETECTION & SITE VALIDATION
// ==========================================

export function runCadDesignValidation(
  state: PlannerCadSnapshot,
  rules: PlannerValidationRules = DEFAULT_VALIDATION_RULES
): CadValidationSummary {
  const { room, items, customShapes, utilityRoutes } = state;
  const issues: CadValidationIssue[] = [];
  const tol = 0.02;

  const isOverheadEquip = (it: PlacedEquipmentItem) =>
    it.model3dArchetype === 'exhaust_hood' ||
    it.model3dArchetype === 'wall_shelf' ||
    (it.elevationM ?? 0) >= 1.4;

  const equipRects = items.map((item) => {
    const { sizeX, sizeZ } = getEffectiveFootprint(item);
    return {
      item,
      overhead: isOverheadEquip(item),
      rect: {
        minX: item.xM - sizeX / 2,
        maxX: item.xM + sizeX / 2,
        minZ: item.zM - sizeZ / 2,
        maxZ: item.zM + sizeZ / 2,
      },
    };
  });

  const shapeRects = customShapes.map((shape) => ({
    shape,
    rect: getCustomShapeRect(shape),
  }));

  // 1. Out of room bounds (equipment & custom shapes)
  let outOfBoundsCount = 0;
  for (const { item, rect } of equipRects) {
    if (
      rect.minX < -tol ||
      rect.minZ < -tol ||
      rect.maxX > room.lengthM + tol ||
      rect.maxZ > room.widthM + tol
    ) {
      outOfBoundsCount++;
      issues.push({
        id: `oob-eq-${item.id}`,
        severity: 'critical',
        code: 'OUT_OF_ROOM',
        entityRefs: [{ kind: 'equipment', id: item.id }],
        message: `"${item.productName}" is placed outside the kitchen room walls.`,
        recommendation: 'Move equipment inside room boundaries or adjust room dimensions.',
      });
    }
  }
  for (const { shape, rect } of shapeRects) {
    if (
      rect.minX < -tol ||
      rect.minZ < -tol ||
      rect.maxX > room.lengthM + tol ||
      rect.maxZ > room.widthM + tol
    ) {
      outOfBoundsCount++;
      issues.push({
        id: `oob-shp-${shape.id}`,
        severity: 'critical',
        code: 'OUT_OF_ROOM',
        entityRefs: [{ kind: 'customShape', id: shape.id }],
        message: `Custom shape "${shape.name}" extends outside room boundaries.`,
      });
    }
  }

  // 2. Equipment-to-equipment overlap
  for (let i = 0; i < equipRects.length; i++) {
    for (let j = i + 1; j < equipRects.length; j++) {
      const a = equipRects[i];
      const b = equipRects[j];
      if (a.overhead !== b.overhead) continue;
      if (rectsOverlap(a.rect, b.rect)) {
        issues.push({
          id: `ovl-eq-${a.item.id}-${b.item.id}`,
          severity: 'critical',
          code: 'EQUIPMENT_OVERLAP',
          entityRefs: [
            { kind: 'equipment', id: a.item.id },
            { kind: 'equipment', id: b.item.id },
          ],
          message: `"${a.item.productName}" overlaps with "${b.item.productName}".`,
        });
      }
    }
  }

  // 3. Equipment overlapping pillars / staircases / structural obstructions
  let pillarConflicts = 0;
  for (const pillar of room.pillars || []) {
    if (pillar.kind === 'beam') continue;
    const pRect = getPillarOrientedRect(pillar);
    for (const { item, rect } of equipRects) {
      if (rectsOverlap(rect, pRect)) {
        pillarConflicts++;
        issues.push({
          id: `pil-eq-${pillar.id}-${item.id}`,
          severity: 'critical',
          code: 'EQUIPMENT_PILLAR_OVERLAP',
          entityRefs: [
            { kind: 'equipment', id: item.id },
            { kind: 'pillar', id: pillar.id },
          ],
          message: `"${item.productName}" overlaps with ${pillar.label || pillar.kind || 'structural pillar'}.`,
        });
      }
    }
  }

  // 4. Door / Window attachment validity + door swing blockage
  let openingIssues = 0;
  let attachmentIssues = 0;
  for (const op of room.openings || []) {
    const wallLen = op.wall === 'north' || op.wall === 'south' ? room.lengthM : room.widthM;
    if (op.offsetM < -0.01 || op.offsetM + op.widthM > wallLen + 0.01) {
      attachmentIssues++;
      issues.push({
        id: `att-${op.id}`,
        severity: 'critical',
        code: 'WALL_ATTACHMENT_INVALID',
        entityRefs: [{ kind: 'opening', id: op.id }],
        message: `${op.label || op.type} exceeds the length of the ${op.wall} wall.`,
        recommendation: 'Reposition opening along the wall or reduce its width.',
      });
    }

    const clearanceRect = getOpeningClearanceRect(room, op);
    // Adjust door clearance depth to configured rule
    const adjustedRect = { ...clearanceRect };
    if (op.type === 'door' && rules.doorClearanceM > 0) {
      const d = rules.doorClearanceM;
      if (op.wall === 'north') adjustedRect.maxZ = d;
      if (op.wall === 'south') adjustedRect.minZ = Math.max(0, room.widthM - d);
      if (op.wall === 'west') adjustedRect.maxX = d;
      if (op.wall === 'east') adjustedRect.minX = Math.max(0, room.lengthM - d);
    }

    for (const { item, rect, overhead } of equipRects) {
      if (overhead) continue;
      if (op.type === 'window' && item.heightM <= (op.sillHeightM ?? 1.05)) continue;
      if (rectsOverlap(rect, adjustedRect)) {
        openingIssues++;
        issues.push({
          id: `opn-${op.id}-${item.id}`,
          severity: op.type === 'door' ? 'critical' : 'warning',
          code: 'DOOR_SWING_BLOCKED',
          entityRefs: [
            { kind: 'opening', id: op.id },
            { kind: 'equipment', id: item.id },
          ],
          message: `"${item.productName}" blocks clearance/swing of ${op.label || op.type} (${op.wall} wall).`,
        });
      }
    }
  }

  // 5. Utility points hidden underneath floor equipment
  let hiddenUtilityCount = 0;
  if (rules.checkUtilityHidden) {
    for (const u of room.utilities || []) {
      const meta = getUtilityPointMeta(u.type);
      if (meta.mount === 'ceiling') continue;
      const uRect: Rect2D = { minX: u.xM - 0.08, maxX: u.xM + 0.08, minZ: u.zM - 0.08, maxZ: u.zM + 0.08 };
      for (const { item, rect, overhead } of equipRects) {
        if (overhead) continue;
        // Check if utility point is buried deep inside equipment footprint (not along back edge)
        const insetRect: Rect2D = {
          minX: rect.minX + 0.12,
          maxX: rect.maxX - 0.12,
          minZ: rect.minZ + 0.12,
          maxZ: rect.maxZ - 0.12,
        };
        if (insetRect.minX < insetRect.maxX && insetRect.minZ < insetRect.maxZ && rectsOverlap(uRect, insetRect, 0)) {
          hiddenUtilityCount++;
          issues.push({
            id: `uth-${u.id}-${item.id}`,
            severity: 'warning',
            code: 'UTILITY_HIDDEN',
            entityRefs: [
              { kind: 'utilityPoint', id: u.id },
              { kind: 'equipment', id: item.id },
            ],
            message: `Utility point "${u.label || meta.label}" is hidden beneath "${item.productName}".`,
            recommendation: 'Verify access panel or shift utility point to an accessible service zone.',
          });
        }
      }
    }
  }

  // 6. Pipelines crossing structural pillars/walls & exhaust ducts conflicting with ceiling beams
  let pipelineConflicts = 0;
  let exhaustConflicts = 0;
  if (rules.checkPipelineObstructions) {
    for (const route of utilityRoutes) {
      if (route.points.length < 2) continue;
      const routeBotY = route.elevationM;
      const routeTopY =
        route.routeType === 'exhaust_duct' || route.routeType === 'fresh_air'
          ? route.elevationM + (route.ductHeightMm || 280) / 1000
          : route.elevationM + (route.diameterMm || 32) / 1000;

      if (routeTopY > room.heightM + 0.02) {
        exhaustConflicts++;
        issues.push({
          id: `ceil-${route.id}`,
          severity: 'critical',
          code: 'EXHAUST_BEAM_CONFLICT',
          entityRefs: [{ kind: 'utilityRoute', id: route.id }],
          message: `"${route.name}" elevation (${routeTopY.toFixed(2)} m) exceeds room ceiling height (${room.heightM.toFixed(2)} m).`,
        });
      }

      for (const pillar of room.pillars || []) {
        const pRect = getPillarOrientedRect(pillar);
        const pBotY = pillar.elevationM ?? 0;
        const pTopY = pBotY + (pillar.heightM ?? room.heightM);
        const yOverlap = routeBotY < pTopY - 0.02 && routeTopY > pBotY + 0.02;
        if (!yOverlap) continue;

        let crosses = false;
        for (let i = 0; i < route.points.length - 1; i++) {
          if (segmentIntersectsRect(route.points[i], route.points[i + 1], pRect)) {
            crosses = true;
            break;
          }
        }
        if (crosses) {
          const isBeamConflict = pillar.kind === 'beam' && (route.routeType === 'exhaust_duct' || route.routeType === 'fresh_air');
          if (isBeamConflict) exhaustConflicts++;
          else pipelineConflicts++;
          issues.push({
            id: `pipe-obs-${route.id}-${pillar.id}`,
            severity: isBeamConflict ? 'critical' : 'warning',
            code: isBeamConflict ? 'EXHAUST_BEAM_CONFLICT' : 'PIPELINE_OBSTRUCTION',
            entityRefs: [
              { kind: 'utilityRoute', id: route.id },
              { kind: 'pillar', id: pillar.id },
            ],
            message: isBeamConflict
              ? `Duct "${route.name}" conflicts with ceiling beam "${pillar.label || 'Beam'}" at ${route.elevationM.toFixed(2)} m elevation.`
              : `Route "${route.name}" crosses through ${pillar.label || pillar.kind || 'structural pillar'}.`,
            recommendation: isBeamConflict
              ? 'Lower duct elevation below beam soffit or route around beam.'
              : 'Add a bend to route pipeline around the obstruction.',
          });
        }
      }
    }
  }

  // 7. Overlapping custom shapes (shape-to-shape & shape-to-equipment)
  let shapeOverlaps = 0;
  if (rules.checkCustomShapeOverlaps) {
    for (let i = 0; i < shapeRects.length; i++) {
      for (let j = i + 1; j < shapeRects.length; j++) {
        const a = shapeRects[i];
        const b = shapeRects[j];
        const yOverlap =
          a.shape.elevationM < b.shape.elevationM + b.shape.heightM - 0.02 &&
          a.shape.elevationM + a.shape.heightM > b.shape.elevationM + 0.02;
        if (yOverlap && rectsOverlap(a.rect, b.rect)) {
          shapeOverlaps++;
          issues.push({
            id: `shp-ovl-${a.shape.id}-${b.shape.id}`,
            severity: 'warning',
            code: 'CUSTOM_SHAPE_OVERLAP',
            entityRefs: [
              { kind: 'customShape', id: a.shape.id },
              { kind: 'customShape', id: b.shape.id },
            ],
            message: `Custom shape "${a.shape.name}" overlaps with "${b.shape.name}".`,
          });
        }
      }
      // Check custom shape vs floor equipment (skip low equipment_base curbs where equipment sits on top)
      if (shapeRects[i].shape.shapeType !== 'equipment_base') {
        for (const { item, rect, overhead } of equipRects) {
          if (overhead) continue;
          const s = shapeRects[i].shape;
          const itemBot = item.elevationM ?? 0;
          const yOverlap = itemBot < s.elevationM + s.heightM - 0.02 && itemBot + item.heightM > s.elevationM + 0.02;
          if (yOverlap && rectsOverlap(shapeRects[i].rect, rect)) {
            shapeOverlaps++;
            issues.push({
              id: `shp-eq-${s.id}-${item.id}`,
              severity: 'warning',
              code: 'CUSTOM_SHAPE_OVERLAP',
              entityRefs: [
                { kind: 'customShape', id: s.id },
                { kind: 'equipment', id: item.id },
              ],
              message: `Custom shape "${s.name}" overlaps with equipment "${item.productName}".`,
            });
          }
        }
      }
    }
  }

  // 8. Maintenance clearance & blocked walking aisles
  let aisleWarnings = 0;
  let maintenanceWarnings = 0;
  const floorEquip = equipRects.filter((e) => !e.overhead);
  for (let i = 0; i < floorEquip.length; i++) {
    const a = floorEquip[i];
    const reqMaint = a.item.operatingClearanceM || 0;
    for (let j = i + 1; j < floorEquip.length; j++) {
      const b = floorEquip[j];
      if (rectsOverlap(a.rect, b.rect)) continue;
      const dx = Math.max(0, b.rect.minX - a.rect.maxX, a.rect.minX - b.rect.maxX);
      const dz = Math.max(0, b.rect.minZ - a.rect.maxZ, a.rect.minZ - b.rect.maxZ);
      const gap = Math.hypot(dx, dz);

      if (reqMaint > 0 && gap < reqMaint - 0.01) {
        maintenanceWarnings++;
        issues.push({
          id: `maint-${a.item.id}-${b.item.id}`,
          severity: 'warning',
          code: 'MAINTENANCE_CLEARANCE',
          entityRefs: [
            { kind: 'equipment', id: a.item.id },
            { kind: 'equipment', id: b.item.id },
          ],
          message: `"${a.item.productName}" maintenance clearance (${Math.round(gap * 1000)} mm) is below configured ${Math.round(reqMaint * 1000)} mm.`,
        });
      }

      // Check narrow aisle between opposing non-adjacent rows (gap between 15cm and minAisleWidthM)
      const facingHorizontally = dx > 0.15 && dx < rules.minAisleWidthM && dz === 0;
      const facingVertically = dz > 0.15 && dz < rules.minAisleWidthM && dx === 0;
      if (facingHorizontally || facingVertically) {
        const aisleGap = facingHorizontally ? dx : dz;
        aisleWarnings++;
        issues.push({
          id: `aisle-${a.item.id}-${b.item.id}`,
          severity: 'warning',
          code: 'AISLE_BLOCKED',
          entityRefs: [
            { kind: 'equipment', id: a.item.id },
            { kind: 'equipment', id: b.item.id },
          ],
          message: `Narrow walking aisle (${Math.round(aisleGap * 1000)} mm) between "${a.item.productName}" and "${b.item.productName}" (configured guideline: ${Math.round(rules.minAisleWidthM * 1000)} mm).`,
        });
      }
    }
  }

  const checks: CadValidationCheckResult[] = [
    {
      id: 'chk-bounds',
      label: 'Room Boundary Containment',
      status: outOfBoundsCount > 0 ? 'critical' : 'pass',
      detail: outOfBoundsCount > 0 ? `${outOfBoundsCount} object(s) outside room walls` : 'All equipment and shapes fit within room walls',
    },
    {
      id: 'chk-pillars',
      label: 'Pillar & Structural Clearance',
      status: pillarConflicts > 0 ? 'critical' : 'pass',
      detail: pillarConflicts > 0 ? `${pillarConflicts} structural collision(s) detected` : 'No equipment collides with pillars or obstructions',
    },
    {
      id: 'chk-openings',
      label: 'Door Swing & Wall Attachment',
      status: attachmentIssues > 0 || openingIssues > 0 ? (attachmentIssues > 0 ? 'critical' : 'warning') : 'pass',
      detail:
        attachmentIssues + openingIssues > 0
          ? `${attachmentIssues} wall attachment, ${openingIssues} clearance conflict(s)`
          : 'All doors and windows properly attached with clear swing zones',
    },
    {
      id: 'chk-utilities',
      label: 'MEP Utility & Duct Routing',
      status: exhaustConflicts > 0 ? 'critical' : pipelineConflicts + hiddenUtilityCount > 0 ? 'warning' : 'pass',
      detail:
        exhaustConflicts + pipelineConflicts + hiddenUtilityCount > 0
          ? `${exhaustConflicts} duct/beam, ${pipelineConflicts} pipe obstruction, ${hiddenUtilityCount} hidden utility point(s)`
          : 'No detected duct/beam conflicts or hidden utility points',
    },
    {
      id: 'chk-shapes-aisles',
      label: 'Custom Shapes & Walking Aisles',
      status: shapeOverlaps + aisleWarnings + maintenanceWarnings > 0 ? 'warning' : 'pass',
      detail:
        shapeOverlaps + aisleWarnings + maintenanceWarnings > 0
          ? `${shapeOverlaps} shape overlap(s), ${aisleWarnings} narrow aisle(s), ${maintenanceWarnings} clearance warning(s)`
          : `Configured aisle guideline (${Math.round(rules.minAisleWidthM * 1000)} mm) and shape spacing clear`,
    },
  ];

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const passedCount = checks.filter((c) => c.status === 'pass').length;

  return {
    criticalCount,
    warningCount,
    passedCount,
    issues,
    checks,
    disclaimer:
      'Validation checks use configurable KitchKraft layout guidelines only and do not certify statutory fire, gas, ventilation, or hygiene compliance. All final commercial kitchen plans must be reviewed by qualified MEP and safety engineers.',
  };
}

// ==========================================
// UNDO / REDO HISTORY STACK
// ==========================================

export interface PlannerHistoryState {
  past: PlannerCadSnapshot[];
  present: PlannerCadSnapshot;
  future: PlannerCadSnapshot[];
}

export function cloneCadSnapshot(s: PlannerCadSnapshot): PlannerCadSnapshot {
  return JSON.parse(JSON.stringify(s));
}

export function createHistoryState(initial: PlannerCadSnapshot): PlannerHistoryState {
  return { past: [], present: cloneCadSnapshot(initial), future: [] };
}

export function pushHistorySnapshot(
  history: PlannerHistoryState,
  next: PlannerCadSnapshot,
  maxEntries = 60
): PlannerHistoryState {
  const past = [...history.past, cloneCadSnapshot(history.present)].slice(-maxEntries);
  return {
    past,
    present: cloneCadSnapshot(next),
    future: [],
  };
}

export function undoHistorySnapshot(history: PlannerHistoryState): PlannerHistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: cloneCadSnapshot(previous),
    future: [cloneCadSnapshot(history.present), ...history.future].slice(0, 60),
  };
}

export function redoHistorySnapshot(history: PlannerHistoryState): PlannerHistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, cloneCadSnapshot(history.present)].slice(-60),
    present: cloneCadSnapshot(next),
    future: history.future.slice(1),
  };
}

export function inferCustomShapePresetDefaults(kind: CustomShapeKind): PlannerShapePreset {
  return DEFAULT_CUSTOM_SHAPE_PRESETS.find((p) => p.shapeType === kind) || DEFAULT_CUSTOM_SHAPE_PRESETS[0];
}

export const SHAPE_MATERIAL_META: Record<CustomShapeMaterial, { label: string; colorHex: string; roughness: number; metalness: number }> = {
  stainless_steel: { label: 'SS-304 Brushed Steel', colorHex: '#cbd5e1', roughness: 0.28, metalness: 0.85 },
  concrete: { label: 'Civil Concrete / Masonry', colorHex: '#94a3b8', roughness: 0.82, metalness: 0.05 },
  granite: { label: 'Polished Granite Top', colorHex: '#334155', roughness: 0.22, metalness: 0.12 },
  tile: { label: 'Hygienic Ceramic Tile', colorHex: '#e2e8f0', roughness: 0.42, metalness: 0.04 },
  wood: { label: 'Commercial Laminate / Wood', colorHex: '#b48257', roughness: 0.62, metalness: 0.04 },
  glass: { label: 'Tempered Clear Glass', colorHex: '#bae6fd', roughness: 0.12, metalness: 0.08 },
  custom: { label: 'Custom Finish', colorHex: '#fef3c7', roughness: 0.55, metalness: 0.1 },
};
