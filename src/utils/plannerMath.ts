import {
  Category,
  Equipment3DArchetype,
  PlacedEquipmentItem,
  PlannerUnit,
  Product,
  RoomConfig,
  RoomOpening,
  RoomPillar,
} from '../types/index.ts';

export const FEET_TO_METRES = 0.3048;
export const METRES_TO_FEET = 1 / FEET_TO_METRES;
export const INCH_TO_METRES = 0.0254;
export const METRES_TO_INCHES = 1 / INCH_TO_METRES;
export const MM_TO_METRES = 0.001;
export const METRES_TO_MM = 1000;
export const CM_TO_METRES = 0.01;
export const METRES_TO_CM = 100;

export const EQUIPMENT_LIBRARY_GROUPS = [
  'Cooking Equipment',
  'Refrigeration Equipment',
  'Preparation Equipment',
  'Washing Equipment',
  'Storage & Utility Equipment',
  'Display & Serving Equipment',
  'Bakery Equipment',
  'Special Equipment',
] as const;

export type EquipmentLibraryGroup = (typeof EQUIPMENT_LIBRARY_GROUPS)[number];

export const ARCHETYPE_LABELS: Record<Equipment3DArchetype, string> = {
  cooking_range: 'Commercial Gas Cooking Range',
  chinese_wok: 'Chinese Wok Cooking Range',
  tandoor: 'Commercial Stainless Tandoor',
  deep_fryer: 'Deep Fat Fryer',
  griddle_plate: 'Griddle / Dosa / Hot Plate',
  tilting_pan: 'Tilting Boiling Pan / Wet Grinder',
  bain_marie: 'Bain Marie Food Warmer',
  refrigerator_single: 'Single Door Vertical Refrigerator',
  refrigerator_double: 'Multi-Door Commercial Refrigerator',
  deep_freezer: 'Horizontal / Vertical Deep Freezer',
  undercounter_fridge: 'Under-Counter Prep Chiller',
  display_chiller: 'Glass Display Chiller / Cold Room',
  work_table: 'SS Work / Preparation Table',
  prep_machine: 'Food Prep / Mixing / Cutting Machine',
  sink_unit: 'Commercial Sink & Drainboard Unit',
  dishwasher: 'Hood / Pass-Through Dishwasher',
  exhaust_hood: 'Kitchen Exhaust Hood & Baffle Canopy',
  storage_rack: 'Multi-Tier SS Storage Rack',
  wall_shelf: 'SS Wall Shelf / Pot Rack',
  cabinet: 'SS Storage Cabinet / Cupboard',
  trolley: 'Utility / Service / Platform Trolley',
  display_counter: 'Sweet / Cake / Chaat Display Counter',
  bakery_oven: 'Commercial Bakery Deck Oven',
  proofer: 'Bakery Proofer / Rack Cabinet',
  ice_cream_machine: 'Ice Cream / Softy / Dairy Machine',
  food_truck: 'Mobile Food Truck / Container Kitchen',
  train_resto: 'Train Theme Restaurant Track Counter',
  dining_table: 'Canteen Dining Table & Stools',
  industrial_machine: 'Industrial Food Processing Machine',
};

export interface DimensionBoundsMeters {
  minLengthM: number;
  maxLengthM: number;
  minWidthM: number;
  maxWidthM: number;
  minHeightM: number;
  maxHeightM: number;
}

export interface ParsedDimensionsMeters extends DimensionBoundsMeters {
  lengthM: number;
  widthM: number;
  heightM: number;
  source: 'admin' | 'parsed';
  allowResize: boolean;
  allowRotate: boolean;
  allowDuplicate: boolean;
  dimensionsVerified: boolean;
  operatingClearanceM?: number;
}

export interface ResolvedDimensionsMeters extends DimensionBoundsMeters {
  lengthM: number;
  widthM: number;
  heightM: number;
  source: 'admin' | 'parsed' | 'representative';
  allowResize: boolean;
  allowRotate: boolean;
  allowDuplicate: boolean;
  dimensionsVerified: boolean;
  operatingClearanceM?: number;
}

export interface Product3DIntegrityStatus {
  hasVerified3dModel: boolean;
  hasVerifiedDimensions: boolean;
  modelStatus: 'verified_glb' | 'parametric_indicative';
  dimensionStatus: 'verified_admin' | 'verified_catalog' | 'unverified_approximate';
  showroomLinked: boolean;
  plannerLinked: boolean;
}

export interface Category3DIntegrationRow {
  categoryId: string;
  categoryName: string;
  totalProducts: number;
  showroomLinked: number;
  plannerLinked: number;
  verifiedGlbModels: number;
  indicative3dModels: number;
  awaiting3dModels: number;
  verifiedDimensions: number;
  awaitingDimensionVerification: number;
  missingFromShowroom: string[];
  missingFromPlanner: string[];
}

export interface Catalog3DIntegrationReport {
  totalWebsiteProducts: number;
  totalLinkedToShowroom: number;
  totalLinkedToPlanner: number;
  totalVerified3dModels: number;
  totalApproximate3dModels: number;
  totalAwaiting3dModels: number;
  totalVerifiedDimensions: number;
  totalAwaitingDimensionVerification: number;
  duplicateIds: string[];
  missingFromShowroom: Array<{ id: string; name: string; categoryName: string }>;
  missingFromPlanner: Array<{ id: string; name: string; categoryName: string }>;
  byCategory: Category3DIntegrationRow[];
}

export interface EquipmentWallClearances {
  northM: number;
  southM: number;
  westM: number;
  eastM: number;
  nearestEquipmentM: number | null;
  nearestEquipmentName: string | null;
  footprintAreaSqM: number;
}

export interface LayoutWarning {
  id: string;
  severity: 'error' | 'warning';
  code: 'OUT_OF_BOUNDS' | 'EQUIPMENT_OVERLAP' | 'PILLAR_COLLISION' | 'OPENING_BLOCKED' | 'INSUFFICIENT_CLEARANCE';
  itemIds: string[];
  message: string;
}

export interface WorkingSpaceStats {
  roomAreaSqM: number;
  equipmentAreaSqM: number;
  pillarsAreaSqM: number;
  openWorkingAreaSqM: number;
  openWorkingPercent: number;
}

export interface Rect2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function metresToUnit(metres: number, unit: PlannerUnit): number {
  if (!Number.isFinite(metres)) return 0;
  switch (unit) {
    case 'mm':
      return Math.round(metres * METRES_TO_MM);
    case 'cm':
      return roundTo(metres * METRES_TO_CM, 1);
    case 'in':
      return roundTo(metres * METRES_TO_INCHES, 1);
    case 'ft':
      return roundTo(metres * METRES_TO_FEET, 2);
    case 'm':
    default:
      return roundTo(metres, 2);
  }
}

export function unitToMetres(value: number, unit: PlannerUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  switch (unit) {
    case 'mm':
      return roundTo(value * MM_TO_METRES, 4);
    case 'cm':
      return roundTo(value * CM_TO_METRES, 4);
    case 'in':
      return roundTo(value * INCH_TO_METRES, 4);
    case 'ft':
      return roundTo(value * FEET_TO_METRES, 4);
    case 'm':
    default:
      return roundTo(value, 4);
  }
}

export function getUnitStep(unit: PlannerUnit, isRoom = false): number {
  switch (unit) {
    case 'mm':
      return isRoom ? 100 : 25;
    case 'cm':
      return isRoom ? 10 : 5;
    case 'in':
      return isRoom ? 6 : 1;
    case 'ft':
      return isRoom ? 0.5 : 0.25;
    case 'm':
    default:
      return isRoom ? 0.25 : 0.05;
  }
}

export function formatLength(metres: number, unit: PlannerUnit): string {
  const v = metresToUnit(metres, unit);
  switch (unit) {
    case 'mm':
      return `${Math.round(v)} mm`;
    case 'cm':
      return `${Number.isInteger(v) ? v : v.toFixed(1)} cm`;
    case 'in':
      return `${Number.isInteger(v) ? v : v.toFixed(1)} in`;
    case 'ft':
      return `${v.toFixed(1)} ft`;
    case 'm':
    default:
      return `${v.toFixed(2)} m`;
  }
}

export function formatArea(sqMetres: number, unit: PlannerUnit): string {
  if (unit === 'ft' || unit === 'in') {
    const sqFt = sqMetres * METRES_TO_FEET * METRES_TO_FEET;
    return `${roundTo(sqFt, 1).toFixed(1)} sq ft`;
  }
  return `${roundTo(sqMetres, 1).toFixed(1)} sq m`;
}

/**
 * Safely validates image or 3D model URLs to prevent unsafe schemes like javascript:.
 */
export function sanitizeAssetUrl(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif|svg\+xml)|model\/gltf-binary|model\/gltf\+json|application\/octet-stream);base64,/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return '';
}

/**
 * Infers the most accurate actual 3D equipment archetype for any KitchKraft product.
 */
export function inferEquipmentArchetype(product: Pick<Product, 'name' | 'categoryId' | 'categoryName' | 'subcategory' | 'model3dArchetype' | 'proceduralModelId'>): Equipment3DArchetype {
  if (product.model3dArchetype) return product.model3dArchetype;
  if (product.proceduralModelId === 'range') return 'cooking_range';
  if (product.proceduralModelId === 'softy') return 'ice_cream_machine';
  if (product.proceduralModelId === 'pulverizer') return 'industrial_machine';

  const nameText = `${product.name} ${product.subcategory || ''}`.toLowerCase();
  const fullText = `${nameText} ${product.categoryName || ''}`.toLowerCase();

  // 1. Explicit signature & name-matched equipment first (so categoryName like "Cooking Range" never overrides a specific product name)
  if (product.categoryId === 'food-truck' || nameText.includes('food truck') || nameText.includes('container commercial kitchen') || nameText.includes('kart')) {
    return 'food_truck';
  }
  if (product.categoryId === 'train-themes-resto' || nameText.includes('bullet train') || nameText.includes('serving train') || nameText.includes('train theme')) {
    return 'train_resto';
  }
  if (nameText.includes('exhaust') || nameText.includes('hood') || nameText.includes('chimney') || nameText.includes('grease filter') || nameText.includes('precipitator') || nameText.includes('scrubber')) {
    return 'exhaust_hood';
  }
  if (nameText.includes('dishwash') || nameText.includes('dish wash')) return 'dishwasher';
  if (nameText.includes('sink') || nameText.includes('pot wash') || nameText.includes('scrapping') || nameText.includes('drain trough')) {
    return 'sink_unit';
  }

  // Refrigeration Equipment (checked on nameText — multi-door / upright vertical freezers first!)
  if (nameText.includes('under-counter') || nameText.includes('undercounter') || nameText.includes('under counter') || nameText.includes('underbar')) {
    return 'undercounter_fridge';
  }
  if (nameText.includes('display chiller') || nameText.includes('visicooler') || nameText.includes('cold room') || nameText.includes('cake display') || nameText.includes('pastry')) {
    return 'display_chiller';
  }
  if (nameText.includes('two-door') || nameText.includes('two door') || nameText.includes('four-door') || nameText.includes('four door') || nameText.includes('double door')) {
    return 'refrigerator_double';
  }
  if (nameText.includes('vertical freezer') || nameText.includes('upright')) {
    return 'refrigerator_single';
  }
  if (nameText.includes('deep freezer') || nameText.includes('horizontal freezer') || nameText.includes('chest freezer') || nameText.includes('hardening')) {
    return 'deep_freezer';
  }
  if (nameText.includes('refrigerator') || nameText.includes('fridge') || nameText.includes('chiller') || nameText.includes('freezer')) {
    return 'refrigerator_single';
  }

  // Cooking Equipment (checked on nameText)
  if (nameText.includes('chinese') || nameText.includes('wok')) return 'chinese_wok';
  if (nameText.includes('tandoor')) return 'tandoor';
  if (nameText.includes('fryer')) return 'deep_fryer';
  if (nameText.includes('griddle') || nameText.includes('dosa') || nameText.includes('hot plate') || nameText.includes('chapati') || nameText.includes('puffer plate')) {
    return 'griddle_plate';
  }
  if (nameText.includes('tilting') || nameText.includes('boiling pan') || nameText.includes('wet grinder') || nameText.includes('bratt pan') || nameText.includes('stock pot')) {
    return 'tilting_pan';
  }
  if (nameText.includes('bain marie') || nameText.includes('bain-marie') || nameText.includes('buffet') || nameText.includes('chafer') || nameText.includes('food warmer')) {
    return 'bain_marie';
  }
  if (nameText.includes('burner') || nameText.includes('cooking range') || nameText.includes('gas range') || nameText.includes('bhatti')) {
    return 'cooking_range';
  }

  // Bakery Equipment
  if (nameText.includes('deck oven') || nameText.includes('rotary oven') || nameText.includes('convection oven') || nameText.includes('pizza oven') || nameText.includes('oven')) {
    return 'bakery_oven';
  }
  if (nameText.includes('proofer') || nameText.includes('cooling rack')) {
    return 'proofer';
  }

  // Ice cream & Dairy
  if (
    product.categoryId === 'ice-cream-machine' ||
    nameText.includes('ice cream') ||
    nameText.includes('softy') ||
    nameText.includes('soft serve') ||
    nameText.includes('pasteuriz') ||
    nameText.includes('homogeniz') ||
    nameText.includes('ageing vat') ||
    nameText.includes('mixing vat') ||
    nameText.includes('mixing tank')
  ) {
    return 'ice_cream_machine';
  }

  // Preparation Machines
  if (
    nameText.includes('peeler') ||
    nameText.includes('vegetable cut') ||
    nameText.includes('dough kneader') ||
    nameText.includes('planetary mixer') ||
    nameText.includes('spiral') ||
    nameText.includes('mixer grinder') ||
    nameText.includes('mincer') ||
    nameText.includes('slicer') ||
    nameText.includes('food processor') ||
    nameText.includes('sugarcane')
  ) {
    return 'prep_machine';
  }

  // Display & Serving Counters
  if (
    nameText.includes('display') ||
    nameText.includes('sweet') ||
    nameText.includes('chaat') ||
    nameText.includes('chat counter') ||
    nameText.includes('pani puri') ||
    nameText.includes('fast food') ||
    nameText.includes('juice counter') ||
    nameText.includes('serving counter')
  ) {
    return 'display_counter';
  }

  // Storage & Utility
  if (nameText.includes('trolley') || nameText.includes('trolly')) return 'trolley';
  if (nameText.includes('wall shelf') || nameText.includes('pot rack') || nameText.includes('plate rack')) return 'wall_shelf';
  if (nameText.includes('cabinet') || nameText.includes('cupboard') || nameText.includes('almirah')) return 'cabinet';
  if (nameText.includes('rack') || nameText.includes('shelv')) return 'storage_rack';
  if (nameText.includes('dining') || nameText.includes('canteen')) return 'dining_table';
  if (nameText.includes('work table') || nameText.includes('prep table') || nameText.includes('landing table') || nameText.includes('table')) {
    return 'work_table';
  }

  // 2. Category-level fallbacks
  if (product.categoryId === 'refrigerator-range') return 'refrigerator_single';
  if (product.categoryId === 'cooking-range') return 'cooking_range';
  if (product.categoryId === 'washing-range') return 'sink_unit';
  if (product.categoryId === 'bakery-range') return 'bakery_oven';
  if (product.categoryId === 'storage-range') return 'storage_rack';
  if (product.categoryId === 'dining-range') return 'dining_table';
  if (product.categoryId === 'display-range' || product.categoryId === 'fastfood-chat-counter' || product.categoryId === 'food-serving-range') {
    return 'display_counter';
  }
  if (product.categoryId === 'table-trolly-range' || product.categoryId === 'bar-range') return 'work_table';
  if (product.categoryId === 'industrial-machinery' || product.categoryId === 'custom-fabrication') {
    return 'industrial_machine';
  }
  if (fullText.includes('cooking range')) return 'cooking_range';

  return 'work_table';
}

export function getRepresentativeDefaultDimensionsM(archetype: Equipment3DArchetype): {
  lengthM: number;
  widthM: number;
  heightM: number;
} {
  switch (archetype) {
    case 'cooking_range':
      return { lengthM: 1.22, widthM: 0.81, heightM: 0.86 };
    case 'chinese_wok':
      return { lengthM: 1.52, widthM: 0.81, heightM: 0.86 };
    case 'tandoor':
      return { lengthM: 0.85, widthM: 0.85, heightM: 0.92 };
    case 'deep_fryer':
      return { lengthM: 0.65, widthM: 0.72, heightM: 0.86 };
    case 'griddle_plate':
      return { lengthM: 1.22, widthM: 0.65, heightM: 0.86 };
    case 'tilting_pan':
      return { lengthM: 1.05, widthM: 0.85, heightM: 0.95 };
    case 'bain_marie':
      return { lengthM: 1.52, widthM: 0.72, heightM: 1.28 };
    case 'refrigerator_single':
      return { lengthM: 0.76, widthM: 0.81, heightM: 1.98 };
    case 'refrigerator_double':
      return { lengthM: 1.32, widthM: 0.81, heightM: 1.98 };
    case 'deep_freezer':
      return { lengthM: 1.32, widthM: 0.76, heightM: 0.92 };
    case 'undercounter_fridge':
      return { lengthM: 1.83, widthM: 0.76, heightM: 0.86 };
    case 'display_chiller':
      return { lengthM: 1.22, widthM: 0.72, heightM: 1.25 };
    case 'work_table':
      return { lengthM: 1.52, widthM: 0.76, heightM: 0.86 };
    case 'prep_machine':
      return { lengthM: 0.78, widthM: 0.56, heightM: 0.96 };
    case 'sink_unit':
      return { lengthM: 1.52, widthM: 0.71, heightM: 0.86 };
    case 'dishwasher':
      return { lengthM: 0.72, widthM: 0.81, heightM: 1.48 };
    case 'exhaust_hood':
      return { lengthM: 2.1, widthM: 1.05, heightM: 0.55 };
    case 'storage_rack':
      return { lengthM: 1.22, widthM: 0.5, heightM: 1.83 };
    case 'wall_shelf':
      return { lengthM: 1.2, widthM: 0.35, heightM: 0.38 };
    case 'cabinet':
      return { lengthM: 1.22, widthM: 0.6, heightM: 1.8 };
    case 'trolley':
      return { lengthM: 0.86, widthM: 0.52, heightM: 0.92 };
    case 'display_counter':
      return { lengthM: 1.52, widthM: 0.76, heightM: 1.28 };
    case 'bakery_oven':
      return { lengthM: 1.32, widthM: 0.91, heightM: 1.35 };
    case 'proofer':
      return { lengthM: 0.75, widthM: 0.85, heightM: 1.75 };
    case 'ice_cream_machine':
      return { lengthM: 0.76, widthM: 0.78, heightM: 1.42 };
    case 'food_truck':
      return { lengthM: 4.2, widthM: 2.1, heightM: 2.45 };
    case 'train_resto':
      return { lengthM: 3.2, widthM: 1.15, heightM: 1.1 };
    case 'dining_table':
      return { lengthM: 1.83, widthM: 0.91, heightM: 0.76 };
    case 'industrial_machine':
    default:
      return { lengthM: 1.22, widthM: 0.91, heightM: 1.37 };
  }
}

export function getDefaultBoundsM(base: { lengthM: number; widthM: number; heightM: number }): DimensionBoundsMeters {
  return {
    minLengthM: roundTo(clamp(Math.min(0.3, base.lengthM * 0.45), 0.2, 2.0), 3),
    maxLengthM: roundTo(clamp(Math.max(4.5, base.lengthM * 2.5), 1.5, 16.0), 3),
    minWidthM: roundTo(clamp(Math.min(0.25, base.widthM * 0.45), 0.2, 1.5), 3),
    maxWidthM: roundTo(clamp(Math.max(2.5, base.widthM * 2.5), 1.0, 8.0), 3),
    minHeightM: roundTo(clamp(Math.min(0.2, base.heightM * 0.45), 0.15, 1.0), 3),
    maxHeightM: roundTo(clamp(Math.max(2.8, base.heightM * 2.0), 1.0, 5.0), 3),
  };
}

/**
 * Parses actual equipment dimensions from either admin-configured plannerDimensions
 * or the product's existing dimensions text field (e.g., "48 x 30 x 34 inches",
 * "1200 x 850 x 850 mm", or "38\" Diameter x 52\" Height").
 * Returns null if no explicit dimensions exist in the DB record.
 */
export function parseProductDimensionsMeters(product: Product): ParsedDimensionsMeters | null {
  const adminDims = product.plannerDimensions;
  if (
    adminDims &&
    typeof adminDims.lengthM === 'number' &&
    typeof adminDims.widthM === 'number' &&
    adminDims.lengthM > 0.1 &&
    adminDims.widthM > 0.1
  ) {
    const lengthM = roundTo(clamp(adminDims.lengthM, 0.2, 20), 3);
    const widthM = roundTo(clamp(adminDims.widthM, 0.2, 20), 3);
    const heightM = roundTo(
      clamp(typeof adminDims.heightM === 'number' && adminDims.heightM > 0.05 ? adminDims.heightM : 0.85, 0.1, 6),
      3
    );
    const fallbackBounds = getDefaultBoundsM({ lengthM, widthM, heightM });
    return {
      lengthM,
      widthM,
      heightM,
      minLengthM:
        typeof adminDims.minLengthM === 'number' && adminDims.minLengthM > 0.1
          ? Math.min(adminDims.minLengthM, lengthM)
          : fallbackBounds.minLengthM,
      maxLengthM:
        typeof adminDims.maxLengthM === 'number' && adminDims.maxLengthM >= lengthM
          ? adminDims.maxLengthM
          : fallbackBounds.maxLengthM,
      minWidthM:
        typeof adminDims.minWidthM === 'number' && adminDims.minWidthM > 0.1
          ? Math.min(adminDims.minWidthM, widthM)
          : fallbackBounds.minWidthM,
      maxWidthM:
        typeof adminDims.maxWidthM === 'number' && adminDims.maxWidthM >= widthM
          ? adminDims.maxWidthM
          : fallbackBounds.maxWidthM,
      minHeightM:
        typeof adminDims.minHeightM === 'number' && adminDims.minHeightM > 0.05
          ? Math.min(adminDims.minHeightM, heightM)
          : fallbackBounds.minHeightM,
      maxHeightM:
        typeof adminDims.maxHeightM === 'number' && adminDims.maxHeightM >= heightM
          ? adminDims.maxHeightM
          : fallbackBounds.maxHeightM,
      source: 'admin',
      allowResize: adminDims.allowResize !== false,
      allowRotate: adminDims.allowRotate !== false,
      allowDuplicate: adminDims.allowDuplicate !== false,
      dimensionsVerified: adminDims.dimensionsVerified !== false,
      operatingClearanceM:
        typeof adminDims.operatingClearanceM === 'number' && adminDims.operatingClearanceM > 0
          ? roundTo(adminDims.operatingClearanceM, 3)
          : undefined,
    };
  }

  const rawText = (product.dimensions || product.size || '').trim();
  if (!rawText) return null;

  const resolveScale = (unitToken: string, fullText: string): number => {
    const u = unitToken.toLowerCase();
    if (u === 'mm' || u.startsWith('millimet')) return MM_TO_METRES;
    if (u === 'cm' || u.startsWith('centimet')) return CM_TO_METRES;
    if (u === 'in' || u.startsWith('inch') || u === '"') return INCH_TO_METRES;
    if (u === 'ft' || u === 'feet' || u === 'foot' || u === "'") return FEET_TO_METRES;
    if (u === 'm' || u.startsWith('meter') || u.startsWith('metre')) return 1;
    const lowerAll = fullText.toLowerCase();
    if (lowerAll.includes('mm')) return MM_TO_METRES;
    if (lowerAll.includes('inch') || lowerAll.includes('"')) return INCH_TO_METRES;
    if (lowerAll.includes('cm')) return CM_TO_METRES;
    if (lowerAll.includes('ft') || lowerAll.includes('feet') || lowerAll.includes("'")) return FEET_TO_METRES;
    return 0;
  };

  // Support cylindrical specs like "38\" Diameter x 52\" Height"
  const diaRegex = /(\d+(?:\.\d+)?)\s*(mm|cm|inches|inch|in|"|ft|feet|'|m)?\s*(?:dia(?:meter)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|inches|inch|in|"|ft|feet|'|m)?\s*(?:h(?:eight)?)?/i;
  const diaMatch = rawText.match(diaRegex);
  if (diaMatch) {
    const dia = parseFloat(diaMatch[1]);
    const h = parseFloat(diaMatch[3]);
    const scale = resolveScale(diaMatch[2] || diaMatch[4] || '', rawText);
    if (Number.isFinite(dia) && Number.isFinite(h) && dia > 0 && h > 0 && scale > 0) {
      const lengthM = roundTo(clamp(dia * scale, 0.2, 20), 3);
      const widthM = lengthM;
      const heightM = roundTo(clamp(h * scale, 0.15, 6), 3);
      return {
        lengthM,
        widthM,
        heightM,
        ...getDefaultBoundsM({ lengthM, widthM, heightM }),
        source: 'parsed',
        allowResize: product.plannerDimensions?.allowResize !== false,
        allowRotate: product.plannerDimensions?.allowRotate !== false,
        allowDuplicate: product.plannerDimensions?.allowDuplicate !== false,
        dimensionsVerified: product.plannerDimensions?.dimensionsVerified !== false,
        operatingClearanceM:
          typeof product.plannerDimensions?.operatingClearanceM === 'number' &&
          product.plannerDimensions.operatingClearanceM > 0
            ? roundTo(product.plannerDimensions.operatingClearanceM, 3)
            : undefined,
      };
    }
  }

  // Standard L x B x H parser (grouped-unit or per-axis-unit)
  const unitPat = '(?:mm|millimeters?|millimetres?|cm|centimeters?|centimetres?|inches|inch|in|"|ft|feet|foot|\'|meters?|metres?|m)';
  const axisPat = '(?:length|width|breadth|depth|height|l|w|b|d|h)';
  const partPat = `(\\d+(?:\\.\\d+)?)\\s*(${unitPat})?(?:\\s*${axisPat}\\b)?`;
  const dimRegex = new RegExp(
    `${partPat}\\s*[x×*]\\s*${partPat}(?:\\s*[x×*]\\s*${partPat})?`,
    'i'
  );
  const match = rawText.match(dimRegex);

  if (!match) return null;

  const d1 = parseFloat(match[1]);
  const u1 = (match[2] || '').toLowerCase();
  const d2 = parseFloat(match[3]);
  const u2 = (match[4] || '').toLowerCase();
  const d3 = match[5] ? parseFloat(match[5]) : NaN;
  const u3 = (match[6] || '').toLowerCase();
  const unitToken = u3 || u2 || u1 || '';

  if (!Number.isFinite(d1) || !Number.isFinite(d2) || d1 <= 0 || d2 <= 0) {
    return null;
  }

  const scale = resolveScale(unitToken, rawText);
  if (scale <= 0) return null;

  const lengthM = roundTo(d1 * scale, 3);
  const widthM = roundTo(d2 * scale, 3);
  const heightM = Number.isFinite(d3) && d3 > 0 ? roundTo(d3 * scale, 3) : 0.85;

  if (lengthM < 0.15 || widthM < 0.15 || lengthM > 25 || widthM > 25) {
    return null;
  }

  const clampedHeight = clamp(heightM, 0.15, 6);
  return {
    lengthM,
    widthM,
    heightM: clampedHeight,
    ...getDefaultBoundsM({ lengthM, widthM, heightM: clampedHeight }),
    source: 'parsed',
    allowResize: product.plannerDimensions?.allowResize !== false,
    allowRotate: product.plannerDimensions?.allowRotate !== false,
    allowDuplicate: product.plannerDimensions?.allowDuplicate !== false,
    dimensionsVerified: product.plannerDimensions?.dimensionsVerified !== false,
    operatingClearanceM:
      typeof product.plannerDimensions?.operatingClearanceM === 'number' &&
      product.plannerDimensions.operatingClearanceM > 0
        ? roundTo(product.plannerDimensions.operatingClearanceM, 3)
        : undefined,
  };
}

/**
 * Always resolves usable 3D dimensions for any product:
 * Admin configured -> Parsed from catalog dimensions -> Representative default for archetype.
 * Clearly flags representative defaults as dimensionsVerified: false unless explicitly approved.
 */
export function resolveEquipmentDimensionsM(product: Product): ResolvedDimensionsMeters {
  const parsed = parseProductDimensionsMeters(product);
  if (parsed) return parsed;
  const archetype = inferEquipmentArchetype(product);
  const rep = getRepresentativeDefaultDimensionsM(archetype);
  return {
    ...rep,
    ...getDefaultBoundsM(rep),
    source: 'representative',
    allowResize: product.plannerDimensions?.allowResize !== false,
    allowRotate: product.plannerDimensions?.allowRotate !== false,
    allowDuplicate: product.plannerDimensions?.allowDuplicate !== false,
    dimensionsVerified: false,
    operatingClearanceM:
      typeof product.plannerDimensions?.operatingClearanceM === 'number' &&
      product.plannerDimensions.operatingClearanceM > 0
        ? roundTo(product.plannerDimensions.operatingClearanceM, 3)
        : undefined,
  };
}

/**
 * Computes honest 3D model and dimension verification status for any product record.
 */
export function getProduct3DIntegrityStatus(product: Product): Product3DIntegrityStatus {
  const resolved = resolveEquipmentDimensionsM(product);
  const hasVerified3dModel = Boolean(sanitizeAssetUrl(product.model3dUrl));
  const hasVerifiedDimensions = resolved.dimensionsVerified;
  const isPublishedActive =
    !product.archived && product.visibility !== 'Unpublished' && product.visibility !== 'Draft';

  return {
    hasVerified3dModel,
    hasVerifiedDimensions,
    modelStatus: hasVerified3dModel ? 'verified_glb' : 'parametric_indicative',
    dimensionStatus:
      resolved.source === 'admin' && hasVerifiedDimensions
        ? 'verified_admin'
        : resolved.source === 'parsed' && hasVerifiedDimensions
        ? 'verified_catalog'
        : 'unverified_approximate',
    showroomLinked: isPublishedActive && product.showroomEnabled !== false,
    plannerLinked: isPublishedActive && product.plannerEnabled !== false,
  };
}

/**
 * Computes exact distances from each room wall and the nearest neighboring floor equipment.
 */
export function getEquipmentWallClearances(
  room: RoomConfig,
  item: PlacedEquipmentItem,
  allItems: PlacedEquipmentItem[]
): EquipmentWallClearances {
  const rect = getEquipmentRect(item);
  const westM = roundTo(rect.minX, 3);
  const eastM = roundTo(room.lengthM - rect.maxX, 3);
  const northM = roundTo(rect.minZ, 3);
  const southM = roundTo(room.widthM - rect.maxZ, 3);
  const footprintAreaSqM = roundTo(item.lengthM * item.widthM, 3);

  const isOverhead = item.model3dArchetype === 'exhaust_hood' || item.model3dArchetype === 'wall_shelf';
  let nearestDist: number | null = null;
  let nearestName: string | null = null;

  for (const other of allItems) {
    if (other.id === item.id) continue;
    const otherOverhead = other.model3dArchetype === 'exhaust_hood' || other.model3dArchetype === 'wall_shelf';
    if (isOverhead !== otherOverhead) continue;
    const oRect = getEquipmentRect(other);
    const dx = Math.max(0, oRect.minX - rect.maxX, rect.minX - oRect.maxX);
    const dz = Math.max(0, oRect.minZ - rect.maxZ, rect.minZ - oRect.maxZ);
    const gap = Math.hypot(dx, dz);
    if (nearestDist === null || gap < nearestDist) {
      nearestDist = roundTo(gap, 3);
      nearestName = other.productName;
    }
  }

  return {
    northM,
    southM,
    westM,
    eastM,
    nearestEquipmentM: nearestDist,
    nearestEquipmentName: nearestName,
    footprintAreaSqM,
  };
}

/**
 * Runs a full category-wise audit comparing the unified website product catalog
 * against 3D Showroom and 3D Setup Planner availability, .GLB model status, and dimension verification.
 */
export function buildCatalog3DIntegrationReport(
  products: Product[],
  categories: Category[] = []
): Catalog3DIntegrationReport {
  const activeProducts = products.filter((p) => !p.archived);
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  const missingFromShowroom: Array<{ id: string; name: string; categoryName: string }> = [];
  const missingFromPlanner: Array<{ id: string; name: string; categoryName: string }> = [];

  const catNameById = new Map<string, string>();
  for (const c of categories) {
    catNameById.set(c.id, c.name);
  }

  const byCatMap = new Map<string, Category3DIntegrationRow>();
  for (const c of categories) {
    byCatMap.set(c.id, {
      categoryId: c.id,
      categoryName: c.name,
      totalProducts: 0,
      showroomLinked: 0,
      plannerLinked: 0,
      verifiedGlbModels: 0,
      indicative3dModels: 0,
      awaiting3dModels: 0,
      verifiedDimensions: 0,
      awaitingDimensionVerification: 0,
      missingFromShowroom: [],
      missingFromPlanner: [],
    });
  }

  let totalLinkedToShowroom = 0;
  let totalLinkedToPlanner = 0;
  let totalVerified3dModels = 0;
  let totalApproximate3dModels = 0;
  let totalVerifiedDimensions = 0;
  let totalAwaitingDimensionVerification = 0;

  for (const p of activeProducts) {
    if (seenIds.has(p.id)) {
      duplicateIds.push(p.id);
    } else {
      seenIds.add(p.id);
    }

    const catId = p.categoryId || 'uncategorized';
    const catName = p.categoryName || catNameById.get(catId) || catId;
    if (!byCatMap.has(catId)) {
      byCatMap.set(catId, {
        categoryId: catId,
        categoryName: catName,
        totalProducts: 0,
        showroomLinked: 0,
        plannerLinked: 0,
        verifiedGlbModels: 0,
        indicative3dModels: 0,
        awaiting3dModels: 0,
        verifiedDimensions: 0,
        awaitingDimensionVerification: 0,
        missingFromShowroom: [],
        missingFromPlanner: [],
      });
    }
    const row = byCatMap.get(catId)!;
    const status = getProduct3DIntegrityStatus(p);

    row.totalProducts += 1;
    if (status.showroomLinked) {
      row.showroomLinked += 1;
      totalLinkedToShowroom += 1;
    } else {
      row.missingFromShowroom.push(p.name);
      missingFromShowroom.push({ id: p.id, name: p.name, categoryName: catName });
    }

    if (status.plannerLinked) {
      row.plannerLinked += 1;
      totalLinkedToPlanner += 1;
    } else {
      row.missingFromPlanner.push(p.name);
      missingFromPlanner.push({ id: p.id, name: p.name, categoryName: catName });
    }

    if (status.hasVerified3dModel) {
      row.verifiedGlbModels += 1;
      totalVerified3dModels += 1;
    } else {
      row.indicative3dModels += 1;
      row.awaiting3dModels += 1;
      totalApproximate3dModels += 1;
    }

    if (status.hasVerifiedDimensions) {
      row.verifiedDimensions += 1;
      totalVerifiedDimensions += 1;
    } else {
      row.awaitingDimensionVerification += 1;
      totalAwaitingDimensionVerification += 1;
    }
  }

  return {
    totalWebsiteProducts: activeProducts.length,
    totalLinkedToShowroom,
    totalLinkedToPlanner,
    totalVerified3dModels,
    totalApproximate3dModels,
    totalAwaiting3dModels: totalApproximate3dModels,
    totalVerifiedDimensions,
    totalAwaitingDimensionVerification,
    duplicateIds,
    missingFromShowroom,
    missingFromPlanner,
    byCategory: Array.from(byCatMap.values()).filter((r) => r.totalProducts > 0),
  };
}

/**
 * Validates and clamps a customer-entered dimension in metres against admin min/max bounds.
 */
export function validateEquipmentDimensionM(
  valueM: number,
  axis: 'lengthM' | 'widthM' | 'heightM',
  bounds?: Partial<DimensionBoundsMeters>
): { valid: boolean; clampedM: number; error?: string } {
  if (!Number.isFinite(valueM) || valueM <= 0) {
    return { valid: false, clampedM: 0, error: 'Dimension must be greater than zero.' };
  }
  const minVal =
    axis === 'lengthM'
      ? bounds?.minLengthM ?? 0.2
      : axis === 'widthM'
      ? bounds?.minWidthM ?? 0.2
      : bounds?.minHeightM ?? 0.15;
  const maxVal =
    axis === 'lengthM'
      ? bounds?.maxLengthM ?? 16
      : axis === 'widthM'
      ? bounds?.maxWidthM ?? 8
      : bounds?.maxHeightM ?? 5;

  if (valueM < minVal - 0.001) {
    return {
      valid: false,
      clampedM: roundTo(minVal, 3),
      error: `Below minimum allowed size (${minVal.toFixed(2)}m).`,
    };
  }
  if (valueM > maxVal + 0.001) {
    return {
      valid: false,
      clampedM: roundTo(maxVal, 3),
      error: `Exceeds maximum allowed size (${maxVal.toFixed(2)}m).`,
    };
  }
  return { valid: true, clampedM: roundTo(clamp(valueM, minVal, maxVal), 3) };
}

/**
 * Computes effective footprint size along X and Z taking 90°/270° rotation into account.
 */
export function getEffectiveFootprint(item: Pick<PlacedEquipmentItem, 'lengthM' | 'widthM' | 'rotationDeg'>): {
  sizeX: number;
  sizeZ: number;
} {
  const norm = ((item.rotationDeg % 360) + 360) % 360;
  if (norm === 0 || norm === 180) {
    return { sizeX: item.lengthM, sizeZ: item.widthM };
  }
  if (norm === 90 || norm === 270) {
    return { sizeX: item.widthM, sizeZ: item.lengthM };
  }
  const rad = (norm * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    sizeX: roundTo(item.lengthM * c + item.widthM * s, 4),
    sizeZ: roundTo(item.lengthM * s + item.widthM * c, 4),
  };
}

export function getEquipmentRect(item: Pick<PlacedEquipmentItem, 'xM' | 'zM' | 'lengthM' | 'widthM' | 'rotationDeg'>): Rect2D {
  const { sizeX, sizeZ } = getEffectiveFootprint(item);
  return {
    minX: item.xM - sizeX / 2,
    maxX: item.xM + sizeX / 2,
    minZ: item.zM - sizeZ / 2,
    maxZ: item.zM + sizeZ / 2,
  };
}

export function getPillarRect(pillar: RoomPillar): Rect2D {
  return {
    minX: pillar.xM - pillar.widthM / 2,
    maxX: pillar.xM + pillar.widthM / 2,
    minZ: pillar.zM - pillar.depthM / 2,
    maxZ: pillar.zM + pillar.depthM / 2,
  };
}

/**
 * Returns the indoor clearance zone rectangle in front of a door, window, or wall opening.
 */
export function getOpeningClearanceRect(room: RoomConfig, opening: RoomOpening): Rect2D {
  const clearanceDepth = opening.type === 'door' ? 0.95 : opening.type === 'opening' ? 0.75 : 0.35;
  const start = Math.max(0, opening.offsetM);
  const end =
    opening.wall === 'north' || opening.wall === 'south'
      ? Math.min(room.lengthM, start + opening.widthM)
      : Math.min(room.widthM, start + opening.widthM);

  switch (opening.wall) {
    case 'north':
      return { minX: start, maxX: end, minZ: 0, maxZ: clearanceDepth };
    case 'south':
      return { minX: start, maxX: end, minZ: Math.max(0, room.widthM - clearanceDepth), maxZ: room.widthM };
    case 'west':
      return { minX: 0, maxX: clearanceDepth, minZ: start, maxZ: end };
    case 'east':
      return { minX: Math.max(0, room.lengthM - clearanceDepth), maxX: room.lengthM, minZ: start, maxZ: end };
  }
}

export function rectsOverlap(a: Rect2D, b: Rect2D, tolerance = 0.015): boolean {
  return (
    a.minX < b.maxX - tolerance &&
    a.maxX > b.minX + tolerance &&
    a.minZ < b.maxZ - tolerance &&
    a.maxZ > b.minZ + tolerance
  );
}

/**
 * Detects real-time layout issues:
 * 1. Equipment outside room boundaries
 * 2. Equipment-to-equipment overlaps (skips overhead exhaust hoods colliding with floor cooking ranges)
 * 3. Equipment overlapping pillars or room obstructions
 * 4. Equipment blocking doors, windows, or wall openings
 */
export function detectLayoutWarnings(
  room: RoomConfig,
  items: PlacedEquipmentItem[]
): LayoutWarning[] {
  const warnings: LayoutWarning[] = [];
  const boundaryTolerance = 0.02;

  const isOverheadItem = (item: PlacedEquipmentItem) =>
    item.model3dArchetype === 'exhaust_hood' ||
    item.model3dArchetype === 'wall_shelf' ||
    `${item.plannerCategory} ${item.productName}`.toLowerCase().includes('exhaust hood');

  const itemRects = items.map((item) => ({
    item,
    rect: getEquipmentRect(item),
    overhead: isOverheadItem(item),
  }));

  // 1. Out of bounds
  for (const { item, rect } of itemRects) {
    if (
      rect.minX < -boundaryTolerance ||
      rect.minZ < -boundaryTolerance ||
      rect.maxX > room.lengthM + boundaryTolerance ||
      rect.maxZ > room.widthM + boundaryTolerance
    ) {
      warnings.push({
        id: `oob-${item.id}`,
        severity: 'error',
        code: 'OUT_OF_BOUNDS',
        itemIds: [item.id],
        message: `"${item.productName}" extends outside the room walls.`,
      });
    }
  }

  // 2. Equipment-to-equipment overlap
  for (let i = 0; i < itemRects.length; i++) {
    for (let j = i + 1; j < itemRects.length; j++) {
      const a = itemRects[i];
      const b = itemRects[j];
      // Allow an overhead exhaust hood / wall shelf above floor-mounted equipment
      if (a.overhead !== b.overhead) continue;
      if (rectsOverlap(a.rect, b.rect)) {
        warnings.push({
          id: `ovl-${a.item.id}-${b.item.id}`,
          severity: 'error',
          code: 'EQUIPMENT_OVERLAP',
          itemIds: [a.item.id, b.item.id],
          message: `"${a.item.productName}" overlaps with "${b.item.productName}".`,
        });
      }
    }
  }

  // 3. Pillar / room obstruction collision
  for (const pillar of room.pillars || []) {
    const pRect = getPillarRect(pillar);
    for (const { item, rect } of itemRects) {
      if (rectsOverlap(rect, pRect)) {
        const obsLabel =
          pillar.label || (pillar.kind === 'obstruction' ? 'room obstruction' : 'structural pillar');
        warnings.push({
          id: `pil-${pillar.id}-${item.id}`,
          severity: 'error',
          code: 'PILLAR_COLLISION',
          itemIds: [item.id],
          message: `"${item.productName}" collides with ${obsLabel}.`,
        });
      }
    }
  }

  // 4. Door / Window / Wall Opening clearance obstruction
  for (const opening of room.openings || []) {
    const oRect = getOpeningClearanceRect(room, opening);
    for (const { item, rect, overhead } of itemRects) {
      if (overhead) continue;
      if (rectsOverlap(rect, oRect)) {
        const openingName =
          opening.label ||
          (opening.type === 'door' ? 'Door' : opening.type === 'window' ? 'Window' : 'Wall Opening');
        if (opening.type === 'window') {
          const sill = opening.sillHeightM ?? 1.05;
          if (item.heightM <= sill) continue;
        }
        warnings.push({
          id: `opn-${opening.id}-${item.id}`,
          severity: opening.type === 'door' ? 'error' : 'warning',
          code: 'OPENING_BLOCKED',
          itemIds: [item.id],
          message: `"${item.productName}" blocks clearance in front of ${openingName} (${opening.wall} wall).`,
        });
      }
    }
  }

  // 5. Manufacturer-approved operating/maintenance clearance warnings (only when explicitly configured)
  for (let i = 0; i < itemRects.length; i++) {
    const a = itemRects[i];
    const reqClearance = a.item.operatingClearanceM;
    if (!reqClearance || reqClearance <= 0 || a.overhead) continue;
    for (let j = 0; j < itemRects.length; j++) {
      if (i === j) continue;
      const b = itemRects[j];
      if (b.overhead) continue;
      if (rectsOverlap(a.rect, b.rect)) continue; // Already flagged as EQUIPMENT_OVERLAP
      const dx = Math.max(0, b.rect.minX - a.rect.maxX, a.rect.minX - b.rect.maxX);
      const dz = Math.max(0, b.rect.minZ - a.rect.maxZ, a.rect.minZ - b.rect.maxZ);
      const gap = Math.hypot(dx, dz);
      if (gap < reqClearance - 0.01) {
        warnings.push({
          id: `clr-${a.item.id}-${b.item.id}`,
          severity: 'warning',
          code: 'INSUFFICIENT_CLEARANCE',
          itemIds: [a.item.id, b.item.id],
          message: `"${a.item.productName}" requires ${Math.round(reqClearance * 1000)} mm configured clearance (current gap to "${b.item.productName}": ${Math.round(gap * 1000)} mm).`,
        });
      }
    }
  }

  return warnings;
}

/**
 * Calculates indicative working & walking floor space statistics.
 */
export function calculateWorkingSpaceStats(
  room: RoomConfig,
  items: PlacedEquipmentItem[]
): WorkingSpaceStats {
  const roomAreaSqM = Math.max(0.1, room.lengthM * room.widthM);
  const equipmentAreaSqM = items.reduce((sum, item) => {
    if (item.model3dArchetype === 'exhaust_hood' || item.model3dArchetype === 'wall_shelf') return sum;
    return sum + item.lengthM * item.widthM;
  }, 0);
  const pillarsAreaSqM = (room.pillars || []).reduce((sum, p) => sum + p.widthM * p.depthM, 0);
  const occupied = Math.min(roomAreaSqM, equipmentAreaSqM + pillarsAreaSqM);
  const openWorkingAreaSqM = Math.max(0, roomAreaSqM - occupied);
  const openWorkingPercent = roundTo((openWorkingAreaSqM / roomAreaSqM) * 100, 1);

  return {
    roomAreaSqM: roundTo(roomAreaSqM, 2),
    equipmentAreaSqM: roundTo(equipmentAreaSqM, 2),
    pillarsAreaSqM: roundTo(pillarsAreaSqM, 2),
    openWorkingAreaSqM: roundTo(openWorkingAreaSqM, 2),
    openWorkingPercent,
  };
}

/**
 * Maps every KitchKraft product cleanly to one of the 8 Commercial Kitchen Equipment Library groups.
 */
export function inferPlannerCategory(product: Product): string {
  if (product.plannerCategory && product.plannerCategory.trim()) {
    return product.plannerCategory.trim();
  }
  const arch = inferEquipmentArchetype(product);
  switch (arch) {
    case 'cooking_range':
    case 'chinese_wok':
    case 'tandoor':
    case 'deep_fryer':
    case 'griddle_plate':
    case 'tilting_pan':
    case 'bain_marie':
      return 'Cooking Equipment';
    case 'refrigerator_single':
    case 'refrigerator_double':
    case 'deep_freezer':
    case 'undercounter_fridge':
    case 'display_chiller':
      return 'Refrigeration Equipment';
    case 'work_table':
    case 'prep_machine':
      return 'Preparation Equipment';
    case 'sink_unit':
    case 'dishwasher':
    case 'exhaust_hood':
      return 'Washing Equipment';
    case 'storage_rack':
    case 'wall_shelf':
    case 'cabinet':
    case 'trolley':
    case 'dining_table':
      return 'Storage & Utility Equipment';
    case 'display_counter':
      return 'Display & Serving Equipment';
    case 'bakery_oven':
    case 'proofer':
      return 'Bakery Equipment';
    case 'ice_cream_machine':
    case 'food_truck':
    case 'train_resto':
    case 'industrial_machine':
    default:
      return 'Special Equipment';
  }
}

export const SPECIAL_SHOWROOM_CATEGORY_IDS = new Set([
  'food-truck',
  'train-themes-resto',
  'ice-cream-machine',
  'industrial-machinery',
  'custom-fabrication',
]);

export function getShowroomGroup(categoryId: string): 'Commercial Kitchen Equipment' | 'Special Products' {
  return SPECIAL_SHOWROOM_CATEGORY_IDS.has(categoryId)
    ? 'Special Products'
    : 'Commercial Kitchen Equipment';
}
