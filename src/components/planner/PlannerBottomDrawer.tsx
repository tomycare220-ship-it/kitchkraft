import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  List,
  Ruler,
  ShieldAlert,
  Waypoints,
} from 'lucide-react';
import {
  PlacedEquipmentItem,
  PlannerCustomShape,
  PlannerUnit,
  PlannerUtilityRoute,
  RoomConfig,
} from '../../types';
import {
  calculateWorkingSpaceStats,
  formatArea,
  formatLength,
} from '../../utils/plannerMath';
import {
  CadEntityRef,
  CadValidationSummary,
  computeUtilityRouteMetrics,
  getUtilityPointMeta,
} from '../../utils/plannerCad';

type BottomTab = 'objects' | 'utilities' | 'warnings' | 'measurements';

interface PlannerBottomDrawerProps {
  room: RoomConfig;
  items: PlacedEquipmentItem[];
  customShapes: PlannerCustomShape[];
  utilityRoutes: PlannerUtilityRoute[];
  validation: CadValidationSummary;
  unit: PlannerUnit;
  selectedRefs: CadEntityRef[];
  onSelectRefs: (refs: CadEntityRef[]) => void;
}

export const PlannerBottomDrawer: React.FC<PlannerBottomDrawerProps> = ({
  room,
  items,
  customShapes,
  utilityRoutes,
  validation,
  unit,
  selectedRefs,
  onSelectRefs,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<BottomTab>('warnings');

  const totalObjects =
    items.length +
    customShapes.length +
    (room.openings?.length || 0) +
    (room.pillars?.length || 0) +
    (room.customWalls?.length || 0) +
    (room.utilities?.length || 0) +
    utilityRoutes.length;

  const spaceStats = calculateWorkingSpaceStats(room, items);
  const shapesAreaSqM = customShapes.reduce((sum, s) => sum + s.lengthM * s.widthM, 0);
  const totalRouteLengthM = utilityRoutes.reduce(
    (sum, r) => sum + computeUtilityRouteMetrics(r.points).totalLengthM,
    0
  );

  const selectedKeys = new Set(selectedRefs.map((r) => `${r.kind}:${r.id}`));

  return (
    <div className="bg-white border-t border-slate-200 shadow-xs">
      {/* Collapsible Header Bar */}
      <div className="px-3 sm:px-4 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-testid="bottom-tab-warnings"
            onClick={() => { setActiveTab('warnings'); setExpanded(true); }}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'warnings' && expanded ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            <span>Design Validation</span>
            {validation.criticalCount > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[10px]">
                {validation.criticalCount} Critical
              </span>
            )}
            {validation.warningCount > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-amber-500 text-white text-[10px]">
                {validation.warningCount} Warn
              </span>
            )}
            {validation.criticalCount === 0 && validation.warningCount === 0 && (
              <span className="px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[10px]">
                {validation.passedCount} Passed
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="bottom-tab-objects"
            onClick={() => { setActiveTab('objects'); setExpanded(true); }}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
              activeTab === 'objects' && expanded ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Object List ({totalObjects})</span>
          </button>

          <button
            type="button"
            data-testid="bottom-tab-utilities"
            onClick={() => { setActiveTab('utilities'); setExpanded(true); }}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
              activeTab === 'utilities' && expanded ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Waypoints className="w-3.5 h-3.5" />
            <span>Utility Schedule ({utilityRoutes.length + (room.utilities?.length || 0)})</span>
          </button>

          <button
            type="button"
            data-testid="bottom-tab-measurements"
            onClick={() => { setActiveTab('measurements'); setExpanded(true); }}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
              activeTab === 'measurements' && expanded ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>Project Measurements</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-2 py-1 rounded text-slate-600 hover:bg-slate-200 flex items-center gap-1 cursor-pointer"
        >
          <span>{expanded ? 'Collapse' : 'Expand'}</span>
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expanded Drawer Content */}
      {expanded && (
        <div className="max-h-48 overflow-y-auto px-4 py-2.5 text-xs">
          {/* TAB 1: CLASH DETECTION & SITE VALIDATION */}
          {activeTab === 'warnings' && (
            <div className="space-y-2" data-testid="validation-panel-content">
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                {validation.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className={`p-2 rounded-lg border text-[11px] ${
                      chk.status === 'critical'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : chk.status === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1">
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            chk.status === 'critical' ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                      )}
                      <span className="truncate">{chk.label}</span>
                    </div>
                    <div className="text-[10px] opacity-85 mt-0.5">{chk.detail}</div>
                  </div>
                ))}
              </div>

              {validation.issues.length > 0 && (
                <div className="space-y-1">
                  {validation.issues.map((iss) => (
                    <button
                      key={iss.id}
                      type="button"
                      onClick={() => onSelectRefs(iss.entityRefs)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                        iss.severity === 'critical'
                          ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-100 text-rose-900'
                          : 'bg-amber-50/70 border-amber-200 hover:bg-amber-100 text-amber-900'
                      }`}
                    >
                      <span className="text-[11px] font-semibold">
                        <strong className="uppercase mr-1.5">[{iss.severity}]</strong>
                        {iss.message}
                      </span>
                      <span className="text-[10px] font-bold underline shrink-0">Locate</span>
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-100">
                {validation.disclaimer}
              </p>
            </div>
          )}

          {/* TAB 2: COMPLETE OBJECT LIST */}
          {activeTab === 'objects' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
              {items.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelectRefs([{ kind: 'equipment', id: it.id }])}
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    selectedKeys.has(`equipment:${it.id}`) ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-blue-700 uppercase">Equipment</div>
                  <div className="font-bold text-slate-800 truncate">{it.productName}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {formatLength(it.lengthM, unit)} × {formatLength(it.widthM, unit)} · {it.rotationDeg}°
                  </div>
                </button>
              ))}
              {customShapes.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => onSelectRefs([{ kind: 'customShape', id: sh.id }])}
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    selectedKeys.has(`customShape:${sh.id}`) ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-violet-700 uppercase">Custom Shape</div>
                  <div className="font-bold text-slate-800 truncate">{sh.name}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {formatLength(sh.lengthM, unit)} × {formatLength(sh.widthM, unit)} × H {formatLength(sh.heightM, unit)}
                  </div>
                </button>
              ))}
              {(room.openings || []).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => onSelectRefs([{ kind: 'opening', id: op.id }])}
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    selectedKeys.has(`opening:${op.id}`) ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-emerald-700 uppercase">{op.type}</div>
                  <div className="font-bold text-slate-800 truncate">{op.label || op.type}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {op.wall.toUpperCase()} wall · {formatLength(op.widthM, unit)} W
                  </div>
                </button>
              ))}
              {(room.pillars || []).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectRefs([{ kind: 'pillar', id: p.id }])}
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    selectedKeys.has(`pillar:${p.id}`) ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-slate-600 uppercase">{p.kind || 'pillar'}</div>
                  <div className="font-bold text-slate-800 truncate">{p.label || 'Pillar'}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {formatLength(p.widthM, unit)} × {formatLength(p.depthM, unit)}
                  </div>
                </button>
              ))}
              {(room.customWalls || []).map((cw) => (
                <button
                  key={cw.id}
                  type="button"
                  onClick={() => onSelectRefs([{ kind: 'customWall', id: cw.id }])}
                  className={`p-2 rounded-lg border text-left cursor-pointer ${
                    selectedKeys.has(`customWall:${cw.id}`) ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-slate-700 uppercase">Interior Wall</div>
                  <div className="font-bold text-slate-800 truncate">{cw.label || cw.wallType}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Len {formatLength(Math.hypot(cw.x2M - cw.x1M, cw.z2M - cw.z1M), unit)}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* TAB 3: UTILITY SCHEDULE */}
          {activeTab === 'utilities' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                    <th className="py-1 pr-3">Kind</th>
                    <th className="py-1 pr-3">Name / Label</th>
                    <th className="py-1 pr-3">Spec / Size</th>
                    <th className="py-1 pr-3">Elevation</th>
                    <th className="py-1">Run Length / Position</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {utilityRoutes.map((r) => {
                    const m = computeUtilityRouteMetrics(r.points);
                    return (
                      <tr
                        key={r.id}
                        onClick={() => onSelectRefs([{ kind: 'utilityRoute', id: r.id }])}
                        className="hover:bg-blue-50 cursor-pointer"
                      >
                        <td className="py-1.5 pr-3 font-bold uppercase text-[10px]" style={{ color: r.colorHex }}>
                          {r.routeType.replace(/_/g, ' ')}
                        </td>
                        <td className="py-1.5 pr-3 font-semibold text-slate-800">{r.name}</td>
                        <td className="py-1.5 pr-3 font-mono text-slate-600">
                          {r.routeType === 'exhaust_duct' || r.routeType === 'fresh_air'
                            ? `${r.ductWidthMm || 400}×${r.ductHeightMm || 280} mm`
                            : `Ø${r.diameterMm || 32} mm`}
                        </td>
                        <td className="py-1.5 pr-3 font-mono">{formatLength(r.elevationM, unit)}</td>
                        <td className="py-1.5 font-mono">
                          {formatLength(m.totalLengthM, unit)} ({m.bendCount} bends)
                        </td>
                      </tr>
                    );
                  })}
                  {(room.utilities || []).map((u) => {
                    const meta = getUtilityPointMeta(u.type);
                    return (
                      <tr
                        key={u.id}
                        onClick={() => onSelectRefs([{ kind: 'utilityPoint', id: u.id }])}
                        className="hover:bg-blue-50 cursor-pointer"
                      >
                        <td className="py-1.5 pr-3 font-bold text-[10px]" style={{ color: meta.colorHex }}>
                          POINT · {meta.shortTag}
                        </td>
                        <td className="py-1.5 pr-3 font-semibold text-slate-800">{u.label || meta.label}</td>
                        <td className="py-1.5 pr-3 font-mono text-slate-600">
                          Ø{u.diameterMm || meta.defaultDiameterMm} mm ({meta.mount})
                        </td>
                        <td className="py-1.5 pr-3 font-mono">
                          {formatLength(u.elevationM ?? meta.defaultElevationM, unit)}
                        </td>
                        <td className="py-1.5 font-mono">
                          X:{formatLength(u.xM, unit)}, Z:{formatLength(u.zM, unit)}
                        </td>
                      </tr>
                    );
                  })}
                  {utilityRoutes.length === 0 && (room.utilities?.length || 0) === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No utility points or pipelines added yet. Open the Utilities tab on the left to add points or draw routes.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 4: PROJECT MEASUREMENTS */}
          {activeTab === 'measurements' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Floor Area</div>
                <div className="font-extrabold text-slate-900 text-sm font-mono">
                  {formatArea(spaceStats.roomAreaSqM, unit)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Room Perimeter</div>
                <div className="font-extrabold text-slate-900 text-sm font-mono">
                  {formatLength((room.lengthM + room.widthM) * 2, unit)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Equipment Footprint</div>
                <div className="font-extrabold text-blue-700 text-sm font-mono">
                  {formatArea(spaceStats.equipmentAreaSqM, unit)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Custom Shapes Area</div>
                <div className="font-extrabold text-violet-700 text-sm font-mono">
                  {formatArea(shapesAreaSqM, unit)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Free Working Space</div>
                <div className="font-extrabold text-emerald-700 text-sm font-mono">
                  {spaceStats.openWorkingPercent}%
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Total Pipe / Duct Run</div>
                <div className="font-extrabold text-amber-700 text-sm font-mono">
                  {formatLength(totalRouteLengthM, unit)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
