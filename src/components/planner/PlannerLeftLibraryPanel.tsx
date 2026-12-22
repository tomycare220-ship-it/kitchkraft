import React from 'react';
import {
  Box,
  DoorOpen,
  Droplets,
  PenTool,
  Plus,
  Search,
  Shapes,
  Waypoints,
} from 'lucide-react';
import {
  CustomShapeKind,
  KitchenType,
  PlannerCadAdminSettings,
  PlannerShapePreset,
  PlannerUnit,
  PlannerUtilityStyleConfig,
  Product,
  RoomConfig,
  UtilityPointType,
  UtilityRouteType,
} from '../../types';
import {
  clamp,
  formatLength,
  getUnitStep,
  metresToUnit,
  unitToMetres,
} from '../../utils/plannerMath';
import {
  ARCHITECTURAL_CATALOG,
  ArchitecturalItemSpec,
  UTILITY_POINT_CATALOG,
} from '../../utils/plannerCad';
import type { PlannerDrawingStyle, PlannerDrawToolId } from '../../types';
import { PlannerDrawingPenPanel } from './PlannerDrawingPenPanel';

export type LeftLibraryTab = 'site' | 'utilities' | 'shapes' | 'drawing' | 'equipment';

export interface DrawingPenPanelProps {
  activeTool: PlannerDrawToolId | null;
  onSelectTool: (tool: PlannerDrawToolId) => void;
  style: PlannerDrawingStyle;
  onChangeStyle: (patch: Partial<PlannerDrawingStyle>) => void;
  numeric: {
    length: number | '';
    width: number | '';
    radius: number | '';
    diameter: number | '';
    angle: number | '';
    wallThicknessMm: number | '';
    offsetDistance: number | '';
    height: number | '';
    sides: number | '';
  };
  onChangeNumeric: (patch: Partial<DrawingPenPanelProps['numeric']>) => void;
  onApplyNumeric: () => void;
  selectedDrawing: import('../../types').PlannerDrawing | null;
  onEditSelected: (patch: Partial<import('../../types').PlannerDrawing>) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onToggleLockSelected: () => void;
  onRotateSelected: () => void;
  onToggleExtrudeSelected: () => void;
  drawingCount: number;
}

interface PlannerLeftLibraryPanelProps {
  activeTab: LeftLibraryTab;
  onChangeTab: (tab: LeftLibraryTab) => void;
  room: RoomConfig;
  kitchenType: KitchenType;
  unit: PlannerUnit;
  onChangeKitchenType: (kt: KitchenType) => void;
  onUpdateRoomDims: (patch: Partial<Pick<RoomConfig, 'lengthM' | 'widthM' | 'heightM'>>) => void;
  onInsertArchitectural: (spec: ArchitecturalItemSpec) => void;
  onInsertUtilityPoint: (type: UtilityPointType) => void;
  activeRouteType: UtilityRouteType;
  onStartDrawRoute: (routeType: UtilityRouteType) => void;
  utilityStyles: PlannerUtilityStyleConfig[];
  shapePresets: PlannerShapePreset[];
  activeShapeKind: CustomShapeKind;
  onInsertCustomShape: (preset: PlannerShapePreset) => void;
  onStartDrawShape: (kind: CustomShapeKind) => void;
  // Equipment Catalog Props
  equipSearch: string;
  onChangeEquipSearch: (q: string) => void;
  equipCatFilter: string;
  onChangeEquipCatFilter: (cat: string) => void;
  plannerCategories: Array<{ name: string; count: number }>;
  filteredLibrary: Array<{
    product: Product;
    plannerCategory: string;
    resolvedDims: { lengthM: number; widthM: number; heightM: number; dimensionsVerified: boolean };
  }>;
  onPlaceProduct: (product: Product) => void;
  cadSettings: PlannerCadAdminSettings;
  canEdit?: boolean;
  /** DRAWING PEN panel props (rendered in its own tab). */
  drawingPen: DrawingPenPanelProps;
}

const KITCHEN_TYPES: KitchenType[] = [
  'Restaurant Kitchen',
  'Hotel Kitchen',
  'Industrial Canteen',
  'Commercial Kitchen',
  'Bakery Setup',
  'Fast Food Kitchen',
  'Custom Kitchen',
];

export const PlannerLeftLibraryPanel: React.FC<PlannerLeftLibraryPanelProps> = ({
  activeTab,
  onChangeTab,
  room,
  kitchenType,
  unit,
  onChangeKitchenType,
  onUpdateRoomDims,
  onInsertArchitectural,
  onInsertUtilityPoint,
  activeRouteType,
  onStartDrawRoute,
  utilityStyles,
  shapePresets,
  activeShapeKind,
  onInsertCustomShape,
  onStartDrawShape,
  equipSearch,
  onChangeEquipSearch,
  equipCatFilter,
  onChangeEquipCatFilter,
  plannerCategories,
  filteredLibrary,
  onPlaceProduct,
  cadSettings,
  canEdit = true,
  drawingPen,
}) => {
  const roomStep = getUnitStep(unit, true);
  const enabled = cadSettings.enabledToolCategories;

  return (
    <aside className="bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col overflow-hidden h-full max-h-[calc(100vh-195px)]">
      {/* 5 Primary Library Tabs: Site → Utilities → Shapes → DRAWING PEN → Equipment */}
      <div className="grid grid-cols-5 border-b border-slate-200 bg-slate-50 text-[10px] font-bold shrink-0">
        <button
          type="button"
          data-testid="left-tab-site"
          onClick={() => onChangeTab('site')}
          className={`py-2 px-1 flex flex-col items-center gap-0.5 border-b-2 cursor-pointer ${
            activeTab === 'site' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <DoorOpen className="w-3.5 h-3.5" />
          <span>Site</span>
        </button>
        <button
          type="button"
          data-testid="left-tab-utilities"
          onClick={() => onChangeTab('utilities')}
          className={`py-2 px-1 flex flex-col items-center gap-0.5 border-b-2 cursor-pointer ${
            activeTab === 'utilities' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Droplets className="w-3.5 h-3.5" />
          <span>Utilities</span>
        </button>
        <button
          type="button"
          data-testid="left-tab-shapes"
          onClick={() => onChangeTab('shapes')}
          className={`py-2 px-1 flex flex-col items-center gap-0.5 border-b-2 cursor-pointer ${
            activeTab === 'shapes' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shapes className="w-3.5 h-3.5" />
          <span>Shapes</span>
        </button>
        <button
          type="button"
          data-testid="left-tab-drawing"
          onClick={() => onChangeTab('drawing')}
          className={`py-2 px-1 flex flex-col items-center gap-0.5 border-b-2 cursor-pointer ${
            activeTab === 'drawing' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          <span>Draw</span>
        </button>
        <button
          type="button"
          data-testid="left-tab-equipment"
          onClick={() => onChangeTab('equipment')}
          className={`py-2 px-1 flex flex-col items-center gap-0.5 border-b-2 cursor-pointer ${
            activeTab === 'equipment' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>Equipment</span>
        </button>
      </div>

      {activeTab === 'equipment' && (
        <div className="p-2.5 border-b border-slate-200 bg-white space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              data-testid="planner-equipment-search"
              value={equipSearch}
              onChange={(e) => onChangeEquipSearch(e.target.value)}
              placeholder="Search KitchKraft equipment..."
              className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-blue-600"
            />
          </div>

          <select
            value={equipCatFilter}
            onChange={(e) => onChangeEquipCatFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px] font-semibold"
          >
            <option value="all">All Equipment Groups ({filteredLibrary.length})</option>
            {plannerCategories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-3.5 text-xs">
        {/* TAB 1: SITE ELEMENTS & ROOM CONFIG */}
        {activeTab === 'site' && (
          <>
            <div className="space-y-2 pb-3 border-b border-slate-200">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Room Dimensions ({unit})
              </div>
              <select
                value={kitchenType}
                onChange={(e) => onChangeKitchenType(e.target.value as KitchenType)}
                disabled={!canEdit}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
              >
                {KITCHEN_TYPES.map((kt) => (
                  <option key={kt} value={kt}>{kt}</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Length</label>
                  <input
                    type="number"
                    step={roomStep}
                    disabled={!canEdit}
                    value={metresToUnit(room.lengthM, unit)}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        onUpdateRoomDims({ lengthM: clamp(unitToMetres(v, unit), 2, 35) });
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded font-mono font-bold text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Width</label>
                  <input
                    type="number"
                    step={roomStep}
                    disabled={!canEdit}
                    value={metresToUnit(room.widthM, unit)}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        onUpdateRoomDims({ widthM: clamp(unitToMetres(v, unit), 2, 30) });
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded font-mono font-bold text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Height</label>
                  <input
                    type="number"
                    step={roomStep}
                    disabled={!canEdit}
                    value={metresToUnit(room.heightM, unit)}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        onUpdateRoomDims({ heightM: clamp(unitToMetres(v, unit), 2.2, 8) });
                      }
                    }}
                    className="w-full px-2 py-1 border border-slate-300 rounded font-mono font-bold text-[11px]"
                  />
                </div>
              </div>
            </div>

            {enabled.architectural ? (
              (['door', 'window', 'pillar', 'wall', 'obstruction'] as const).map((cat) => {
                const group = ARCHITECTURAL_CATALOG.filter((a) => a.category === cat);
                const heading =
                  cat === 'door'
                    ? 'Doors & Wall Openings'
                    : cat === 'window'
                    ? 'Windows & Ventilation'
                    : cat === 'pillar'
                    ? 'Pillars & Columns'
                    : cat === 'wall'
                    ? 'Interior & Partition Walls'
                    : 'Ceiling Beams & Obstructions';
                return (
                  <div key={cat} className="space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      {heading}
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {group.map((spec) => (
                        <button
                          key={spec.id}
                          type="button"
                          data-testid={`insert-arch-${spec.id}`}
                          disabled={!canEdit}
                          draggable={canEdit}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/kitchkraft-arch-id', spec.id);
                          }}
                          onClick={() => onInsertArchitectural(spec)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 flex items-center justify-between text-left transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <div>
                            <div className="font-bold text-slate-800 text-[11px]">{spec.label}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {formatLength(spec.defaultWidthM, unit)} × {formatLength(spec.defaultHeightM, unit)}
                            </div>
                          </div>
                          <Plus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-500">Architectural site tools are disabled by Super Admin settings.</p>
            )}
          </>
        )}

        {/* TAB 2: UTILITY POINTS & PIPELINE/DUCT ROUTING */}
        {activeTab === 'utilities' && (
          <>
            {enabled.utilityRouting && (
              <div className="space-y-1.5 pb-3 border-b border-slate-200">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Waypoints className="w-3 h-3 text-blue-600" />
                  <span>Draw Utility Pipeline / Duct</span>
                </div>
                <p className="text-[10px] text-slate-500">
                  Click any line below, then click points on 2D plan to route with bends. Double-click to finish.
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {utilityStyles.map((st) => (
                    <button
                      key={st.routeType}
                      type="button"
                      data-testid={`draw-route-${st.routeType}`}
                      disabled={!canEdit}
                      onClick={() => onStartDrawRoute(st.routeType)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-left cursor-pointer transition-colors ${
                        activeRouteType === st.routeType
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-bold text-[11px]">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                          style={{ backgroundColor: st.colorHex }}
                        />
                        <span>{st.label}</span>
                      </span>
                      <span className="text-[10px] font-mono opacity-75">
                        {st.defaultDuctWidthMm ? `${st.defaultDuctWidthMm}×${st.defaultDuctHeightMm}` : `Ø${st.defaultDiameterMm}mm`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {enabled.utilities && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Utility Connection Points (Drag or Click)
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {UTILITY_POINT_CATALOG.map((u) => (
                    <button
                      key={u.type}
                      type="button"
                      data-testid={`insert-utility-${u.type}`}
                      disabled={!canEdit}
                      draggable={canEdit}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/kitchkraft-utility-type', u.type);
                      }}
                      onClick={() => onInsertUtilityPoint(u.type)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 flex items-center justify-between text-left cursor-pointer disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-6 h-5 rounded text-[9px] font-extrabold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: u.colorHex }}
                        >
                          {u.shortTag}
                        </span>
                        <span className="font-bold text-slate-800 text-[11px]">{u.label}</span>
                      </span>
                      <Plus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 3: CUSTOM SHAPES & SITE FABRICATION */}
        {activeTab === 'shapes' && (
          <>
            {enabled.customShapes ? (
              <div className="space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  15 Custom Shapes &amp; Fabrication Tools
                </div>
                <p className="text-[10px] text-slate-500">
                  Click <strong>+ Add</strong> to place instantly, drag onto plan, or click <strong>Draw</strong> to sketch directly with cursor.
                </p>
                <div className="space-y-1.5">
                  {shapePresets.map((preset) => (
                    <div
                      key={preset.id}
                      draggable={canEdit}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/kitchkraft-shape-preset', preset.shapeType);
                      }}
                      className={`p-2 rounded-lg border transition-colors ${
                        activeShapeKind === preset.shapeType
                          ? 'border-violet-400 bg-violet-50/70'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-xs border shrink-0"
                            style={{ backgroundColor: preset.fillColor, borderColor: preset.strokeColor }}
                          />
                          <span className="font-bold text-slate-800 text-[11px] truncate">{preset.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            data-testid={`draw-shape-${preset.shapeType}`}
                            disabled={!canEdit}
                            onClick={() => onStartDrawShape(preset.shapeType)}
                            title="Draw directly on 2D canvas with mouse"
                            className="px-1.5 py-0.5 rounded bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                          >
                            <PenTool className="w-2.5 h-2.5" /> Draw
                          </button>
                          <button
                            type="button"
                            data-testid={`insert-shape-${preset.shapeType}`}
                            disabled={!canEdit}
                            onClick={() => onInsertCustomShape(preset)}
                            title="Insert preset directly onto floor"
                            className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-2.5 h-2.5" /> Add
                          </button>
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                        {formatLength(preset.lengthM, unit)} × {formatLength(preset.widthM, unit)} × H {formatLength(preset.heightM, unit)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Custom shape tools are disabled by Super Admin settings.</p>
            )}
          </>
        )}

        {/* TAB 3B: PROFESSIONAL CAD DRAWING PEN (between SHAPE TOOLS and EQUIPMENT) */}
        {activeTab === 'drawing' && (
          <PlannerDrawingPenPanel
            activeTool={drawingPen.activeTool}
            onSelectTool={drawingPen.onSelectTool}
            style={drawingPen.style}
            onChangeStyle={drawingPen.onChangeStyle}
            unit={unit}
            canEdit={canEdit}
            numeric={drawingPen.numeric}
            onChangeNumeric={drawingPen.onChangeNumeric}
            onApplyNumeric={drawingPen.onApplyNumeric}
            selectedDrawing={drawingPen.selectedDrawing}
            onEditSelected={drawingPen.onEditSelected}
            onDeleteSelected={drawingPen.onDeleteSelected}
            onDuplicateSelected={drawingPen.onDuplicateSelected}
            onToggleLockSelected={drawingPen.onToggleLockSelected}
            onRotateSelected={drawingPen.onRotateSelected}
            onToggleExtrudeSelected={drawingPen.onToggleExtrudeSelected}
            drawingCount={drawingPen.drawingCount}
          />
        )}

        {/* TAB 4: KITCHKRAFT COMMERCIAL EQUIPMENT CATALOG */}
        {activeTab === 'equipment' && (
          <div className="space-y-1.5">
            {filteredLibrary.slice(0, 60).map(({ product, plannerCategory, resolvedDims }) => (
                <div
                  key={product.id}
                  draggable={canEdit}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/kitchkraft-product-id', product.id);
                  }}
                  className="p-2 rounded-lg border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-[11px] leading-snug line-clamp-2">
                        {product.name}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 truncate">{plannerCategory}</div>
                      <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                        {formatLength(resolvedDims.lengthM, unit)} × {formatLength(resolvedDims.widthM, unit)} × {formatLength(resolvedDims.heightM, unit)}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`place-equipment-${product.id}`}
                      disabled={!canEdit}
                      onClick={() => onPlaceProduct(product)}
                      className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      + Place
                    </button>
                  </div>
                </div>
              ))}
              {filteredLibrary.length === 0 && (
                <p className="text-center text-slate-500 py-6 text-xs">No equipment matches your filter.</p>
              )}
          </div>
        )}
      </div>
    </aside>
  );
};
