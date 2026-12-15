import React from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Paintbrush,
  Printer,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  CustomShapeMaterial,
  PlacedEquipmentItem,
  PlannerCustomShape,
  PlannerLayerConfig,
  PlannerLayerId,
  PlannerMaterialsConfig,
  PlannerUnit,
  PlannerUtilityRoute,
  RoomConfig,
  RoomCustomWall,
  RoomOpening,
  RoomPillar,
  RoomUtilityPoint,
  WallSide,
  WallVisibilityState,
} from '../../types';
import {
  clamp,
  formatLength,
  getUnitStep,
  metresToUnit,
  roundTo,
  unitToMetres,
} from '../../utils/plannerMath';
import {
  CadEntityRef,
  computeUtilityRouteMetrics,
  getUtilityPointMeta,
  SHAPE_MATERIAL_META,
} from '../../utils/plannerCad';

export type RightInspectorTab = 'properties' | 'layers' | 'finishes';

interface PlannerRightPropertiesPanelProps {
  activeTab: RightInspectorTab;
  onChangeTab: (tab: RightInspectorTab) => void;
  unit: PlannerUnit;
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  customShapes: PlannerCustomShape[];
  utilityRoutes: PlannerUtilityRoute[];
  selectedRefs: CadEntityRef[];
  layers: PlannerLayerConfig[];
  onUpdateLayer: (layerId: PlannerLayerId, patch: Partial<PlannerLayerConfig>) => void;
  onIsolateUtilities: () => void;
  onShowAllLayers: () => void;
  // Entity Update Callbacks
  onUpdateEquipment: (id: string, patch: Partial<PlacedEquipmentItem>) => void;
  onResetEquipmentSize: (id: string) => void;
  onUpdateOpening: (id: string, patch: Partial<RoomOpening>) => void;
  onUpdatePillar: (id: string, patch: Partial<RoomPillar>) => void;
  onUpdateCustomWall: (id: string, patch: Partial<RoomCustomWall>) => void;
  onUpdateUtilityPoint: (id: string, patch: Partial<RoomUtilityPoint>) => void;
  onUpdateCustomShape: (id: string, patch: Partial<PlannerCustomShape>) => void;
  onUpdateUtilityRoute: (id: string, patch: Partial<PlannerUtilityRoute>) => void;
  onDuplicateSelected: () => void;
  onRequestDeleteSelected: () => void;
  onToggleLockSelected: () => void;
  onToggleHideSelected: () => void;
  // Finishes & Wall Cutaway
  materials: PlannerMaterialsConfig;
  wallFinishId: string;
  floorFinishId: string;
  onChangeWallFinish: (id: string) => void;
  onChangeFloorFinish: (id: string) => void;
  wallVisibility: WallVisibilityState;
  onChangeWallVisibility: (patch: Partial<WallVisibilityState>) => void;
  // Super Admin conversion
  isSuperAdmin?: boolean;
  onConvertShapeToProduct?: (shape: PlannerCustomShape) => void;
  canEdit?: boolean;
}

export const PlannerRightPropertiesPanel: React.FC<PlannerRightPropertiesPanelProps> = ({
  activeTab,
  onChangeTab,
  unit,
  room,
  items,
  customShapes,
  utilityRoutes,
  selectedRefs,
  layers,
  onUpdateLayer,
  onIsolateUtilities,
  onShowAllLayers,
  onUpdateEquipment,
  onResetEquipmentSize,
  onUpdateOpening,
  onUpdatePillar,
  onUpdateCustomWall,
  onUpdateUtilityPoint,
  onUpdateCustomShape,
  onUpdateUtilityRoute,
  onDuplicateSelected,
  onRequestDeleteSelected,
  onToggleLockSelected,
  onToggleHideSelected,
  materials,
  wallFinishId,
  floorFinishId,
  onChangeWallFinish,
  onChangeFloorFinish,
  wallVisibility,
  onChangeWallVisibility,
  isSuperAdmin = false,
  onConvertShapeToProduct,
  canEdit = true,
}) => {
  const step = getUnitStep(unit, false);
  const singleRef = selectedRefs.length === 1 ? selectedRefs[0] : null;

  const selectedEquipment = singleRef?.kind === 'equipment' ? items.find((i) => i.id === singleRef.id) || null : null;
  const selectedOpening = singleRef?.kind === 'opening' ? (room.openings || []).find((o) => o.id === singleRef.id) || null : null;
  const selectedPillar = singleRef?.kind === 'pillar' ? (room.pillars || []).find((p) => p.id === singleRef.id) || null : null;
  const selectedWall = singleRef?.kind === 'customWall' ? (room.customWalls || []).find((w) => w.id === singleRef.id) || null : null;
  const selectedUtilPt = singleRef?.kind === 'utilityPoint' ? (room.utilities || []).find((u) => u.id === singleRef.id) || null : null;
  const selectedShape = singleRef?.kind === 'customShape' ? customShapes.find((s) => s.id === singleRef.id) || null : null;
  const selectedRoute = singleRef?.kind === 'utilityRoute' ? utilityRoutes.find((r) => r.id === singleRef.id) || null : null;

  const parseDim = (val: string): number | null => {
    const n = parseFloat(val);
    if (!Number.isFinite(n)) return null;
    return unitToMetres(n, unit);
  };

  return (
    <aside className="bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col overflow-hidden h-full max-h-[calc(100vh-195px)]">
      {/* 3 Right Inspector Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-[10px] font-bold">
        <button
          type="button"
          data-testid="right-tab-properties"
          onClick={() => onChangeTab('properties')}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
            activeTab === 'properties' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" /> Properties
        </button>
        <button
          type="button"
          data-testid="right-tab-layers"
          onClick={() => onChangeTab('layers')}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
            activeTab === 'layers' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600'
          }`}
        >
          <Layers className="w-3.5 h-3.5" /> Layers
        </button>
        <button
          type="button"
          data-testid="right-tab-finishes"
          onClick={() => onChangeTab('finishes')}
          className={`py-2 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
            activeTab === 'finishes' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600'
          }`}
        >
          <Paintbrush className="w-3.5 h-3.5" /> Finishes
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {/* TAB 1: OBJECT PROPERTIES INSPECTOR */}
        {activeTab === 'properties' && (
          <>
            {selectedRefs.length === 0 && (
              <div className="text-center py-8 px-3 text-slate-500 space-y-1.5">
                <Sliders className="w-6 h-6 mx-auto text-slate-300" />
                <div className="font-bold text-slate-700">No Object Selected</div>
                <p className="text-[11px]">
                  Click any door, window, pillar, utility line, custom shape, or equipment in 2D or 3D to edit exact coordinates, dimensions, rotation, and materials.
                </p>
              </div>
            )}

            {selectedRefs.length > 1 && (
              <div className="space-y-3">
                <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200">
                  <div className="font-extrabold text-blue-900 text-xs">{selectedRefs.length} Objects Selected</div>
                  <p className="text-[11px] text-blue-700 mt-0.5">
                    Drag any selected object on the 2D canvas to move them together, or use Align &amp; Distribute in the top toolbar.
                  </p>
                </div>
                {canEdit && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button type="button" onClick={onDuplicateSelected} className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-800 flex items-center justify-center gap-1 cursor-pointer">
                      <Copy className="w-3.5 h-3.5" /> Duplicate
                    </button>
                    <button type="button" onClick={onToggleLockSelected} className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-800 flex items-center justify-center gap-1 cursor-pointer">
                      <Lock className="w-3.5 h-3.5" /> Toggle Lock
                    </button>
                    <button type="button" onClick={onToggleHideSelected} className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-800 flex items-center justify-center gap-1 cursor-pointer">
                      <EyeOff className="w-3.5 h-3.5" /> Hide
                    </button>
                    <button type="button" onClick={onRequestDeleteSelected} className="px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold flex items-center justify-center gap-1 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" /> Delete All
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Common Action Bar for Single Selection */}
            {singleRef && canEdit && (
              <div className="flex items-center gap-1 pb-2 border-b border-slate-200">
                <button
                  type="button"
                  onClick={onDuplicateSelected}
                  title="Duplicate (Ctrl+D)"
                  className="flex-1 py-1.5 px-2 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Dup
                </button>
                <button
                  type="button"
                  onClick={onToggleLockSelected}
                  title="Lock / Unlock Object"
                  className="flex-1 py-1.5 px-2 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                >
                  <Lock className="w-3 h-3" /> Lock
                </button>
                <button
                  type="button"
                  onClick={onToggleHideSelected}
                  title="Hide Object"
                  className="flex-1 py-1.5 px-2 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" /> Hide
                </button>
                <button
                  type="button"
                  data-testid="prop-delete-btn"
                  onClick={onRequestDeleteSelected}
                  title="Delete (Del)"
                  className="flex-1 py-1.5 px-2 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Del
                </button>
              </div>
            )}

            {/* EQUIPMENT PROPERTIES */}
            {selectedEquipment && (
              <div className="space-y-2.5" data-testid="prop-panel-equipment">
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-blue-700">KitchKraft Equipment</div>
                  <div className="font-bold text-slate-900 text-xs">{selectedEquipment.productName}</div>
                  <div className="text-[10px] text-slate-500">{selectedEquipment.plannerCategory} · SKU: {selectedEquipment.sku}</div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">X ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedEquipment.locked}
                      value={metresToUnit(selectedEquipment.xM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m !== null) onUpdateEquipment(selectedEquipment.id, { xM: clamp(m, -0.5, room.lengthM + 0.5) });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Z / Y ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedEquipment.locked}
                      value={metresToUnit(selectedEquipment.zM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m !== null) onUpdateEquipment(selectedEquipment.id, { zM: clamp(m, -0.5, room.widthM + 0.5) });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Elev ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedEquipment.locked}
                      value={metresToUnit(selectedEquipment.elevationM || 0, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m !== null) onUpdateEquipment(selectedEquipment.id, { elevationM: clamp(m, 0, room.heightM - 0.2) });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Length ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedEquipment.locked || selectedEquipment.allowResize === false}
                      value={metresToUnit(selectedEquipment.lengthM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m > 0.1) onUpdateEquipment(selectedEquipment.id, { lengthM: clamp(m, 0.2, room.lengthM), dimensionSource: 'user' });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Depth ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedEquipment.locked || selectedEquipment.allowResize === false}
                      value={metresToUnit(selectedEquipment.widthM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m > 0.1) onUpdateEquipment(selectedEquipment.id, { widthM: clamp(m, 0.2, room.widthM), dimensionSource: 'user' });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Height ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedEquipment.locked || selectedEquipment.allowResize === false}
                      value={metresToUnit(selectedEquipment.heightM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m > 0.1) onUpdateEquipment(selectedEquipment.id, { heightM: clamp(m, 0.2, room.heightM), dimensionSource: 'user' });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold text-slate-600">Rotation (°)</label>
                    <input
                      type="number"
                      step={15}
                      disabled={!canEdit || selectedEquipment.locked}
                      value={selectedEquipment.rotationDeg}
                      onChange={(e) => {
                        const deg = parseFloat(e.target.value);
                        if (Number.isFinite(deg)) onUpdateEquipment(selectedEquipment.id, { rotationDeg: ((deg % 360) + 360) % 360 });
                      }}
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!canEdit || selectedEquipment.locked}
                    onClick={() => onUpdateEquipment(selectedEquipment.id, { rotationDeg: (selectedEquipment.rotationDeg + 90) % 360 })}
                    className="mt-3.5 px-2.5 py-1 rounded bg-slate-900 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" /> +90°
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit || selectedEquipment.locked}
                    onClick={() => onResetEquipmentSize(selectedEquipment.id)}
                    className="mt-3.5 px-2 py-1 rounded border border-slate-300 text-slate-700 text-[10px] font-bold cursor-pointer"
                    title="Reset to catalog dimensions"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>

                {/* Only show configured utility connections — never invent unconfigured utility requirements */}
                {selectedEquipment.utilityConnections && selectedEquipment.utilityConnections.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase text-slate-500">Configured Utility Points</div>
                    <div className="flex flex-wrap gap-1">
                      {selectedEquipment.utilityConnections.map((uc, idx) => (
                        <span key={idx} className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold capitalize">
                          {uc.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* OPENING (DOOR / WINDOW) PROPERTIES */}
            {selectedOpening && (
              <div className="space-y-2.5" data-testid="prop-panel-opening">
                <div className="text-[10px] font-extrabold uppercase text-emerald-700">Wall Opening ({selectedOpening.subType || selectedOpening.type})</div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Name</label>
                  <input
                    type="text"
                    disabled={!canEdit || selectedOpening.locked}
                    value={selectedOpening.label || ''}
                    onChange={(e) => onUpdateOpening(selectedOpening.id, { label: e.target.value })}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Attached Wall</label>
                    <select
                      disabled={!canEdit || selectedOpening.locked}
                      value={selectedOpening.wall}
                      onChange={(e) => onUpdateOpening(selectedOpening.id, { wall: e.target.value as WallSide })}
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px] font-semibold"
                    >
                      <option value="north">North Wall</option>
                      <option value="south">South Wall</option>
                      <option value="east">East Wall</option>
                      <option value="west">West Wall</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Corner Offset ({unit})</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedOpening.locked}
                      value={metresToUnit(selectedOpening.offsetM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m !== null) {
                          const wallLen = selectedOpening.wall === 'north' || selectedOpening.wall === 'south' ? room.lengthM : room.widthM;
                          onUpdateOpening(selectedOpening.id, { offsetM: clamp(m, 0, Math.max(0, wallLen - selectedOpening.widthM)) });
                        }
                      }}
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Width</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedOpening.locked}
                      value={metresToUnit(selectedOpening.widthM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m >= 0.35) onUpdateOpening(selectedOpening.id, { widthM: clamp(m, 0.35, 6) });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Height</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedOpening.locked}
                      value={metresToUnit(selectedOpening.heightM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m >= 0.3) onUpdateOpening(selectedOpening.id, { heightM: clamp(m, 0.3, room.heightM) });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Sill Elev</label>
                    <input
                      type="number"
                      step={step}
                      disabled={!canEdit || selectedOpening.locked}
                      value={metresToUnit(selectedOpening.sillHeightM ?? 0, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m !== null) onUpdateOpening(selectedOpening.id, { sillHeightM: clamp(m, 0, room.heightM - 0.3) });
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* PILLAR / BEAM / STAIRCASE PROPERTIES */}
            {selectedPillar && (
              <div className="space-y-2.5" data-testid="prop-panel-pillar">
                <div className="text-[10px] font-extrabold uppercase text-slate-700">
                  Structural Element ({selectedPillar.kind || 'pillar'})
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Label</label>
                  <input
                    type="text"
                    disabled={!canEdit || selectedPillar.locked}
                    value={selectedPillar.label || ''}
                    onChange={(e) => onUpdatePillar(selectedPillar.id, { label: e.target.value })}
                    className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">X ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedPillar.locked} value={metresToUnit(selectedPillar.xM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdatePillar(selectedPillar.id, { xM: clamp(m, 0, room.lengthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Z ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedPillar.locked} value={metresToUnit(selectedPillar.zM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdatePillar(selectedPillar.id, { zM: clamp(m, 0, room.widthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Elev ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedPillar.locked} value={metresToUnit(selectedPillar.elevationM ?? 0, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdatePillar(selectedPillar.id, { elevationM: clamp(m, 0, room.heightM - 0.15) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Width</label>
                    <input type="number" step={step} disabled={!canEdit || selectedPillar.locked} value={metresToUnit(selectedPillar.widthM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m && m >= 0.15) onUpdatePillar(selectedPillar.id, { widthM: clamp(m, 0.15, room.lengthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Depth</label>
                    <input type="number" step={step} disabled={!canEdit || selectedPillar.locked} value={metresToUnit(selectedPillar.depthM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m && m >= 0.15) onUpdatePillar(selectedPillar.id, { depthM: clamp(m, 0.15, room.widthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Height</label>
                    <input type="number" step={step} disabled={!canEdit || selectedPillar.locked} value={metresToUnit(selectedPillar.heightM ?? room.heightM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m && m >= 0.15) onUpdatePillar(selectedPillar.id, { heightM: clamp(m, 0.15, room.heightM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Rotation (°)</label>
                    <input type="number" step={15} disabled={!canEdit || selectedPillar.locked} value={selectedPillar.rotationDeg || 0} onChange={(e) => { const deg = parseFloat(e.target.value); if (Number.isFinite(deg)) onUpdatePillar(selectedPillar.id, { rotationDeg: ((deg % 360) + 360) % 360 }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Profile</label>
                    <select disabled={!canEdit || selectedPillar.locked} value={selectedPillar.shape || 'square'} onChange={(e) => onUpdatePillar(selectedPillar.id, { shape: e.target.value as RoomPillar['shape'] })} className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]">
                      <option value="square">Square</option>
                      <option value="rectangular">Rectangular</option>
                      <option value="round">Round</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* CUSTOM WALL PROPERTIES */}
            {selectedWall && (
              <div className="space-y-2.5" data-testid="prop-panel-wall">
                <div className="text-[10px] font-extrabold uppercase text-slate-700">Interior Wall ({selectedWall.wallType})</div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Name</label>
                  <input type="text" disabled={!canEdit || selectedWall.locked} value={selectedWall.label || ''} onChange={(e) => onUpdateCustomWall(selectedWall.id, { label: e.target.value })} className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]" />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Height ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedWall.locked} value={metresToUnit(selectedWall.heightM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m && m >= 0.4) onUpdateCustomWall(selectedWall.id, { heightM: clamp(m, 0.4, room.heightM) }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Thickness (mm)</label>
                    <input type="number" step={10} disabled={!canEdit || selectedWall.locked} value={Math.round((selectedWall.thicknessM || 0.12) * 1000)} onChange={(e) => { const mm = parseFloat(e.target.value); if (Number.isFinite(mm) && mm >= 50) onUpdateCustomWall(selectedWall.id, { thicknessM: clamp(mm / 1000, 0.05, 0.45) }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  Span: {formatLength(Math.hypot(selectedWall.x2M - selectedWall.x1M, selectedWall.z2M - selectedWall.z1M), unit)} (drag endpoints on 2D plan to reshape)
                </div>
              </div>
            )}

            {/* UTILITY POINT PROPERTIES */}
            {selectedUtilPt && (
              <div className="space-y-2.5" data-testid="prop-panel-utility">
                <div className="text-[10px] font-extrabold uppercase text-indigo-700">
                  Utility Point ({getUtilityPointMeta(selectedUtilPt.type).label})
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Label</label>
                  <input type="text" disabled={!canEdit || selectedUtilPt.locked} value={selectedUtilPt.label || ''} onChange={(e) => onUpdateUtilityPoint(selectedUtilPt.id, { label: e.target.value })} className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold" />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">X ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedUtilPt.locked} value={metresToUnit(selectedUtilPt.xM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateUtilityPoint(selectedUtilPt.id, { xM: clamp(m, 0, room.lengthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Z ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedUtilPt.locked} value={metresToUnit(selectedUtilPt.zM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateUtilityPoint(selectedUtilPt.id, { zM: clamp(m, 0, room.widthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Elev ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedUtilPt.locked} value={metresToUnit(selectedUtilPt.elevationM ?? getUtilityPointMeta(selectedUtilPt.type).defaultElevationM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateUtilityPoint(selectedUtilPt.id, { elevationM: clamp(m, 0, room.heightM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Pipe / Collar Size (mm)</label>
                  <input type="number" step={5} disabled={!canEdit || selectedUtilPt.locked} value={selectedUtilPt.diameterMm ?? getUtilityPointMeta(selectedUtilPt.type).defaultDiameterMm} onChange={(e) => { const mm = parseFloat(e.target.value); if (Number.isFinite(mm) && mm > 0) onUpdateUtilityPoint(selectedUtilPt.id, { diameterMm: mm }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                </div>
              </div>
            )}

            {/* CUSTOM SHAPE PROPERTIES */}
            {selectedShape && (
              <div className="space-y-2.5" data-testid="prop-panel-shape">
                <div className="text-[10px] font-extrabold uppercase text-violet-700">
                  Custom Shape ({selectedShape.shapeType.replace(/_/g, ' ')})
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Shape Name</label>
                  <input type="text" disabled={!canEdit || selectedShape.locked} value={selectedShape.name} onChange={(e) => onUpdateCustomShape(selectedShape.id, { name: e.target.value })} className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold" />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">X ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedShape.locked} value={metresToUnit(selectedShape.xM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateCustomShape(selectedShape.id, { xM: clamp(m, 0, room.lengthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Z ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedShape.locked} value={metresToUnit(selectedShape.zM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateCustomShape(selectedShape.id, { zM: clamp(m, 0, room.widthM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Elev ({unit})</label>
                    <input type="number" step={step} disabled={!canEdit || selectedShape.locked} value={metresToUnit(selectedShape.elevationM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateCustomShape(selectedShape.id, { elevationM: clamp(m, 0, room.heightM - 0.1) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Length</label>
                    <input
                      type="number"
                      step={step}
                      data-testid="prop-shape-length"
                      disabled={!canEdit || selectedShape.locked}
                      value={metresToUnit(selectedShape.lengthM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m >= 0.15) {
                          const patch: Partial<PlannerCustomShape> = { lengthM: clamp(m, 0.15, room.lengthM) };
                          if (selectedShape.shapeType === 'square' || selectedShape.shapeType === 'circle') patch.widthM = patch.lengthM;
                          onUpdateCustomShape(selectedShape.id, patch);
                        }
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Width</label>
                    <input
                      type="number"
                      step={step}
                      data-testid="prop-shape-width"
                      disabled={!canEdit || selectedShape.locked}
                      value={metresToUnit(selectedShape.widthM, unit)}
                      onChange={(e) => {
                        const m = parseDim(e.target.value);
                        if (m && m >= 0.15) {
                          const patch: Partial<PlannerCustomShape> = { widthM: clamp(m, 0.15, room.widthM) };
                          if (selectedShape.shapeType === 'square' || selectedShape.shapeType === 'circle') patch.lengthM = patch.widthM;
                          onUpdateCustomShape(selectedShape.id, patch);
                        }
                      }}
                      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Height</label>
                    <input type="number" step={step} disabled={!canEdit || selectedShape.locked} value={metresToUnit(selectedShape.heightM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m && m >= 0.05) onUpdateCustomShape(selectedShape.id, { heightM: clamp(m, 0.05, room.heightM) }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Rotation (°)</label>
                    <input type="number" step={15} disabled={!canEdit || selectedShape.locked} value={selectedShape.rotationDeg} onChange={(e) => { const deg = parseFloat(e.target.value); if (Number.isFinite(deg)) onUpdateCustomShape(selectedShape.id, { rotationDeg: ((deg % 360) + 360) % 360 }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Material</label>
                    <select disabled={!canEdit || selectedShape.locked} value={selectedShape.material} onChange={(e) => { const mat = e.target.value as CustomShapeMaterial; onUpdateCustomShape(selectedShape.id, { material: mat, fillColor: SHAPE_MATERIAL_META[mat].colorHex }); }} className="w-full px-1.5 py-1 border border-slate-300 rounded bg-white text-[11px]">
                      {(Object.keys(SHAPE_MATERIAL_META) as CustomShapeMaterial[]).map((k) => (
                        <option key={k} value={k}>{SHAPE_MATERIAL_META[k].label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Fill Color</label>
                    <input type="color" disabled={!canEdit || selectedShape.locked} value={selectedShape.fillColor || '#cbd5e1'} onChange={(e) => onUpdateCustomShape(selectedShape.id, { fillColor: e.target.value })} className="w-full h-7 rounded border border-slate-300 cursor-pointer" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600">Outline Color</label>
                    <input type="color" disabled={!canEdit || selectedShape.locked} value={selectedShape.strokeColor || '#334155'} onChange={(e) => onUpdateCustomShape(selectedShape.id, { strokeColor: e.target.value })} className="w-full h-7 rounded border border-slate-300 cursor-pointer" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Fabrication Notes</label>
                  <input type="text" disabled={!canEdit || selectedShape.locked} value={selectedShape.description || ''} onChange={(e) => onUpdateCustomShape(selectedShape.id, { description: e.target.value })} placeholder="Site notes or fabrication specs..." className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]" />
                </div>

                {isSuperAdmin && onConvertShapeToProduct && (
                  <button
                    type="button"
                    onClick={() => onConvertShapeToProduct(selectedShape)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Convert to Catalog Product (Super Admin)
                  </button>
                )}
              </div>
            )}

            {/* UTILITY ROUTE (PIPELINE / EXHAUST DUCT) PROPERTIES */}
            {selectedRoute && (
              <div className="space-y-2.5" data-testid="prop-panel-route">
                {(() => {
                  const metrics = computeUtilityRouteMetrics(selectedRoute.points);
                  const isDuct = selectedRoute.routeType === 'exhaust_duct' || selectedRoute.routeType === 'fresh_air';
                  return (
                    <>
                      <div className="text-[10px] font-extrabold uppercase text-amber-700">
                        {selectedRoute.routeType.replace(/_/g, ' ')} · {formatLength(metrics.totalLengthM, unit)} ({metrics.bendCount} bends)
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600">Route Name</label>
                        <input type="text" disabled={!canEdit || selectedRoute.locked} value={selectedRoute.name} onChange={(e) => onUpdateUtilityRoute(selectedRoute.id, { name: e.target.value })} className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold" />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600">Elevation ({unit})</label>
                          <input type="number" step={step} disabled={!canEdit || selectedRoute.locked} value={metresToUnit(selectedRoute.elevationM, unit)} onChange={(e) => { const m = parseDim(e.target.value); if (m !== null) onUpdateUtilityRoute(selectedRoute.id, { elevationM: clamp(m, 0.03, room.heightM) }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                        </div>
                        {isDuct ? (
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">Duct W×H (mm)</label>
                            <div className="flex items-center gap-1">
                              <input type="number" step={25} disabled={!canEdit || selectedRoute.locked} value={selectedRoute.ductWidthMm || 400} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 100) onUpdateUtilityRoute(selectedRoute.id, { ductWidthMm: v }); }} className="w-1/2 px-1 py-1 border border-slate-300 rounded font-mono text-[10px]" />
                              <input type="number" step={25} disabled={!canEdit || selectedRoute.locked} value={selectedRoute.ductHeightMm || 280} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 100) onUpdateUtilityRoute(selectedRoute.id, { ductHeightMm: v }); }} className="w-1/2 px-1 py-1 border border-slate-300 rounded font-mono text-[10px]" />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">Pipe Ø (mm)</label>
                            <input type="number" step={5} disabled={!canEdit || selectedRoute.locked} value={selectedRoute.diameterMm || 32} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 10) onUpdateUtilityRoute(selectedRoute.id, { diameterMm: v }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600">Line Color</label>
                          <input type="color" disabled={!canEdit || selectedRoute.locked} value={selectedRoute.colorHex} onChange={(e) => onUpdateUtilityRoute(selectedRoute.id, { colorHex: e.target.value })} className="w-full h-7 rounded border border-slate-300 cursor-pointer" />
                        </div>
                        {selectedRoute.routeType === 'drainage' && (
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600">Drain Slope (%)</label>
                            <input type="number" step={0.5} disabled={!canEdit || selectedRoute.locked} value={selectedRoute.slopePercent ?? 1.5} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) onUpdateUtilityRoute(selectedRoute.id, { slopePercent: clamp(v, 0, 10) }); }} className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]" />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-700">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input type="checkbox" checked={selectedRoute.showArrows !== false} onChange={(e) => onUpdateUtilityRoute(selectedRoute.id, { showArrows: e.target.checked })} />
                          Flow Arrows
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input type="checkbox" checked={selectedRoute.showLabel !== false} onChange={(e) => onUpdateUtilityRoute(selectedRoute.id, { showLabel: e.target.checked })} />
                          Show Label
                        </label>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Drag any circular vertex handle on the 2D plan to reshape bends.
                      </p>
                    </>
                  );
                })()}
              </div>
            )}
          </>
        )}

        {/* TAB 2: 12-LAYER CAD MANAGEMENT PANEL */}
        {activeTab === 'layers' && (
          <div className="space-y-2.5" data-testid="cad-layers-panel">
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                data-testid="layers-isolate-utilities"
                onClick={onIsolateUtilities}
                className="flex-1 py-1 px-2 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold cursor-pointer"
              >
                Isolate Utilities
              </button>
              <button
                type="button"
                data-testid="layers-show-all"
                onClick={onShowAllLayers}
                className="flex-1 py-1 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
              >
                Show All
              </button>
            </div>

            <div className="space-y-1.5">
              {layers.map((layer) => (
                <div
                  key={layer.id}
                  data-testid={`layer-row-${layer.id}`}
                  className="p-2 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: layer.colorHex }} />
                      <span className={`font-bold text-[11px] truncate ${layer.visible ? 'text-slate-800' : 'text-slate-400 line-through'}`}>
                        {layer.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid={`layer-vis-${layer.id}`}
                        onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible })}
                        title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                        className={`p-1 rounded cursor-pointer ${layer.visible ? 'text-blue-600 bg-blue-50' : 'text-slate-400 bg-slate-200'}`}
                      >
                        {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        data-testid={`layer-lock-${layer.id}`}
                        onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
                        title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                        className={`p-1 rounded cursor-pointer ${layer.locked ? 'text-amber-700 bg-amber-100' : 'text-slate-500 hover:bg-slate-200'}`}
                      >
                        {layer.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateLayer(layer.id, { printable: !layer.printable })}
                        title={layer.printable ? 'Included in Print/PDF' : 'Hidden from Print/PDF'}
                        className={`p-1 rounded cursor-pointer ${layer.printable ? 'text-emerald-700 bg-emerald-50' : 'text-slate-400 bg-slate-200'}`}
                      >
                        <Printer className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span>Opacity</span>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={layer.opacity}
                      onChange={(e) => onUpdateLayer(layer.id, { opacity: roundTo(Number(e.target.value), 2) })}
                      className="flex-1 h-1 accent-blue-600"
                    />
                    <span className="font-mono w-7 text-right">{Math.round(layer.opacity * 100)}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: FINISHES & 3D WALL VISIBILITY */}
        {activeTab === 'finishes' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">3D Wall Cutaway</div>
              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-semibold">
                <span>Auto-Cutaway Facing Walls</span>
                <input
                  type="checkbox"
                  checked={wallVisibility.autoCutaway}
                  onChange={(e) => onChangeWallVisibility({ autoCutaway: e.target.checked })}
                />
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['north', 'south', 'east', 'west'] as const).map((side) => (
                  <label key={side} className="flex items-center justify-between px-2 py-1.5 rounded bg-slate-50 border border-slate-200 capitalize font-semibold cursor-pointer">
                    <span>{side}</span>
                    <input
                      type="checkbox"
                      checked={wallVisibility[side]}
                      onChange={(e) => onChangeWallVisibility({ [side]: e.target.checked })}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Wall Finish</div>
              <div className="space-y-1">
                {materials.wallFinishes.map((wf) => (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => onChangeWallFinish(wf.id)}
                    className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center gap-2 text-left cursor-pointer ${
                      wallFinishId === wf.id ? 'border-blue-600 bg-blue-50 font-bold text-blue-900' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-4 h-4 rounded border border-slate-300 shrink-0" style={{ backgroundColor: wf.colorHex }} />
                    <span className="text-[11px] truncate">{wf.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Floor Finish</div>
              <div className="space-y-1">
                {materials.floorFinishes.map((ff) => (
                  <button
                    key={ff.id}
                    type="button"
                    onClick={() => onChangeFloorFinish(ff.id)}
                    className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center gap-2 text-left cursor-pointer ${
                      floorFinishId === ff.id ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-900' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-4 h-4 rounded border border-slate-300 shrink-0" style={{ backgroundColor: ff.colorHex }} />
                    <span className="text-[11px] truncate">{ff.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
