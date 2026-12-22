import React, { useState } from 'react';
import {
  Circle,
  Minus,
  MoveRight,
  Pencil,
  PenLine,
  Play,
  Shapes,
  Spline,
  Square,
  RectangleHorizontal,
  Box,
  ArrowLeftRight,
  Copy,
  Compass,
  DoorOpen,
  Ruler,
  Hash,
  Layers,
  Lock,
  Unlock,
  Trash2,
  CopyPlus,
  RotateCw,
} from 'lucide-react';
import type {
  PlannerDrawing,
  PlannerDrawingStyle,
  PlannerDrawPresetId,
  PlannerDrawToolId,
  PlannerStrokeStyle,
  PlannerUnit,
} from '../../types';
import { DRAWING_PEN_TOOLS, DRAWING_STYLE_PRESETS, type DrawToolMeta } from '../../utils/plannerDrawing';
import { formatLength, metresToUnit, unitToMetres } from '../../utils/plannerMath';

const TOOL_ICONS: Record<PlannerDrawToolId, React.ComponentType<{ className?: string }>> = {
  pen_freehand: Pencil,
  pen_line: Minus,
  pen_polyline: PenLine,
  pen_rectangle: RectangleHorizontal,
  pen_square: Square,
  pen_circle: Circle,
  pen_ellipse: Spline,
  pen_arc: Compass,
  pen_curve: Spline,
  pen_polygon: Shapes,
  pen_wall: Layers,
  pen_partition: Play,
  pen_dimension: Ruler,
  pen_parallel: MoveRight,
  pen_offset: Copy,
  pen_centerline: ArrowLeftRight,
  pen_guideline: Hash,
  pen_doorswing: DoorOpen,
  pen_customshape: Box,
};

const STROKE_STYLES: PlannerStrokeStyle[] = ['solid', 'dashed', 'dotted'];
const LINE_CAPS: Array<'butt' | 'round' | 'square'> = ['butt', 'round', 'square'];

interface PlannerDrawingPenPanelProps {
  activeTool: PlannerDrawToolId | null;
  onSelectTool: (tool: PlannerDrawToolId) => void;
  style: PlannerDrawingStyle;
  onChangeStyle: (patch: Partial<PlannerDrawingStyle>) => void;
  unit: PlannerUnit;
  canEdit: boolean;
  /** Numeric inputs (in planner unit). */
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
  onChangeNumeric: (patch: Partial<PlannerDrawingPenPanelProps['numeric']>) => void;
  onApplyNumeric: () => void;
  selectedDrawing: PlannerDrawing | null;
  onEditSelected: (patch: Partial<PlannerDrawing>) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onToggleLockSelected: () => void;
  onRotateSelected: () => void;
  onToggleExtrudeSelected: () => void;
  drawingCount: number;
}

export const PlannerDrawingPenPanel: React.FC<PlannerDrawingPenPanelProps> = ({
  activeTool,
  onSelectTool,
  style,
  onChangeStyle,
  unit,
  canEdit,
  numeric,
  onChangeNumeric,
  onApplyNumeric,
  selectedDrawing,
  onEditSelected,
  onDeleteSelected,
  onDuplicateSelected,
  onToggleLockSelected,
  onRotateSelected,
  onToggleExtrudeSelected,
  drawingCount,
}) => {
  const [showStyle, setShowStyle] = useState(true);
  const [showNumeric, setShowNumeric] = useState(true);
  const [showLegend, setShowLegend] = useState(false);

  const basicTools = DRAWING_PEN_TOOLS.filter((t) => t.group === 'basic');
  const cadTools = DRAWING_PEN_TOOLS.filter((t) => t.group === 'cad');

  const renderToolButton = (tool: DrawToolMeta) => {
    const Icon = TOOL_ICONS[tool.id];
    const isActive = activeTool === tool.id;
    return (
      <button
        key={tool.id}
        type="button"
        data-testid={`draw-tool-${tool.id}`}
        disabled={!canEdit}
        title={`${tool.label} — ${tool.description}`}
        onClick={() => onSelectTool(tool.id)}
        className={`relative w-8 h-8 rounded-md border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          isActive
            ? 'bg-blue-600 border-blue-700 text-white shadow-sm'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-300'
        }`}
      >
        <Icon className="w-4 h-4" />
      </button>
    );
  };

  const thicknessDisplay = metresToUnit((style.strokeWidthMm ?? 1.5) / 1000, unit);
  const heightDisplay = numeric.height;

  return (
    <div className="space-y-3" data-testid="drawing-pen-panel">
      {/* DRAWING PEN header + legend toggle */}
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
          <PenLine className="w-3 h-3 text-blue-600" />
          <span>Drawing Pen</span>
          <span className="text-slate-400 font-mono normal-case">({drawingCount})</span>
        </div>
        <button
          type="button"
          onClick={() => setShowLegend((v) => !v)}
          className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
          title="Show drawing style legend"
        >
          {showLegend ? 'Hide Legend' : 'Legend'}
        </button>
      </div>

      {showLegend && (
        <div className="grid grid-cols-1 gap-1 p-2 rounded-lg bg-slate-50 border border-slate-200" data-testid="drawing-style-legend">
          {DRAWING_STYLE_PRESETS.map((p) => (
            <div key={p.id} className="flex items-center gap-2 text-[10px] text-slate-700">
              <svg width="34" height="8" viewBox="0 0 34 8">
                <line
                  x1="1"
                  y1="4"
                  x2="33"
                  y2="4"
                  stroke={p.style.strokeColor}
                  strokeWidth="2"
                  strokeDasharray={p.style.strokeStyle === 'dashed' ? '5 3' : p.style.strokeStyle === 'dotted' ? '1.5 3' : undefined}
                  strokeLinecap={p.style.lineCap || 'round'}
                />
              </svg>
              <span className="font-semibold">{p.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* A. Basic Drawing Tools */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Basic Drawing Tools</div>
        <div className="grid grid-cols-5 gap-1.5">{basicTools.map(renderToolButton)}</div>
      </div>

      {/* B. Professional CAD Drawing Tools */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">CAD Drawing Tools</div>
        <div className="grid grid-cols-5 gap-1.5">{cadTools.map(renderToolButton)}</div>
      </div>

      {/* Active tool description */}
      {activeTool && (
        <div className="text-[10px] text-slate-600 bg-blue-50 border border-blue-200 rounded-lg px-2 py-1.5">
          <strong className="text-blue-800">{DRAWING_PEN_TOOLS.find((t) => t.id === activeTool)?.label}:</strong>{' '}
          {DRAWING_PEN_TOOLS.find((t) => t.id === activeTool)?.description}
        </div>
      )}

      {/* C. Style settings */}
      <div className="border-t border-slate-200 pt-2.5 space-y-2">
        <button
          type="button"
          onClick={() => setShowStyle((v) => !v)}
          className="w-full flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500 cursor-pointer"
        >
          <span>Pen Settings</span>
          <span className="text-slate-400">{showStyle ? '▾' : '▸'}</span>
        </button>
        {showStyle && (
          <div className="space-y-2">
            {/* Preset dropdown */}
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Style Preset</label>
              <select
                data-testid="draw-style-preset"
                value={style.presetId || 'custom'}
                onChange={(e) => {
                  const preset = DRAWING_STYLE_PRESETS.find((p) => p.id === (e.target.value as PlannerDrawPresetId));
                  if (preset) onChangeStyle({ ...preset.style });
                }}
                className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] bg-white"
              >
                {DRAWING_STYLE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Pen Colour</label>
                <input
                  type="color"
                  data-testid="draw-stroke-color"
                  value={style.strokeColor}
                  onChange={(e) => onChangeStyle({ strokeColor: e.target.value, presetId: 'custom' })}
                  className="w-full h-7 rounded border border-slate-300 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Thickness (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  data-testid="draw-thickness"
                  value={Number.isFinite(style.strokeWidthMm) ? Number(style.strokeWidthMm.toFixed(2)) : 1.5}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) {
                      onChangeStyle({ strokeWidthMm: v, presetId: 'custom' });
                    }
                  }}
                  className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Line Style</label>
                <select
                  data-testid="draw-line-style"
                  value={style.strokeStyle}
                  onChange={(e) => onChangeStyle({ strokeStyle: e.target.value as PlannerStrokeStyle, presetId: 'custom' })}
                  className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] bg-white"
                >
                  {STROKE_STYLES.map((s) => (
                    <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Line End</label>
                <select
                  value={style.lineCap || 'round'}
                  onChange={(e) => onChangeStyle({ lineCap: e.target.value as 'butt' | 'round' | 'square', presetId: 'custom' })}
                  className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] bg-white"
                >
                  {LINE_CAPS.map((c) => (
                    <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                Opacity: {Math.round((style.opacity ?? 1) * 100)}%
              </label>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={style.opacity ?? 1}
                onChange={(e) => onChangeStyle({ opacity: parseFloat(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 items-end">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Fill Colour</label>
                <input
                  type="color"
                  value={style.fillColor || '#93c5fd'}
                  disabled={Boolean(style.fillTransparent)}
                  onChange={(e) => onChangeStyle({ fillColor: e.target.value, presetId: 'custom' })}
                  className="w-full h-7 rounded border border-slate-300 cursor-pointer disabled:opacity-40"
                />
              </div>
              <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600 pb-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(style.fillTransparent)}
                  onChange={(e) => onChangeStyle({ fillTransparent: e.target.checked })}
                />
                <span>Transparent fill</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* D. Numeric measurement input */}
      <div className="border-t border-slate-200 pt-2.5 space-y-2">
        <button
          type="button"
          onClick={() => setShowNumeric((v) => !v)}
          className="w-full flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500 cursor-pointer"
        >
          <span>Exact Dimensions ({unit})</span>
          <span className="text-slate-400">{showNumeric ? '▾' : '▸'}</span>
        </button>
        {showNumeric && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <NumericField label="Length" value={numeric.length} onChange={(v) => onChangeNumeric({ length: v })} />
              <NumericField label="Width" value={numeric.width} onChange={(v) => onChangeNumeric({ width: v })} />
              <NumericField label="Radius" value={numeric.radius} onChange={(v) => onChangeNumeric({ radius: v })} />
              <NumericField label="Diameter" value={numeric.diameter} onChange={(v) => onChangeNumeric({ diameter: v })} />
              <NumericField label="Angle (°)" value={numeric.angle} onChange={(v) => onChangeNumeric({ angle: v })} />
              <NumericField label="Wall mm" value={numeric.wallThicknessMm} onChange={(v) => onChangeNumeric({ wallThicknessMm: v })} />
              <NumericField label="Offset" value={numeric.offsetDistance} onChange={(v) => onChangeNumeric({ offsetDistance: v })} />
              <NumericField label="Sides" value={numeric.sides} onChange={(v) => onChangeNumeric({ sides: v })} />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                Wall 3D Height ({unit}) <span className="text-slate-400 font-normal">= {heightDisplay !== '' && Number.isFinite(Number(heightDisplay)) ? formatLength(unitToMetres(Number(heightDisplay), unit), unit) : '—'}</span>
              </label>
              <input
                type="number"
                step={unit === 'ft' ? 0.1 : 10}
                data-testid="draw-wall-height"
                value={numeric.height}
                onChange={(e) => onChangeNumeric({ height: e.target.value === '' ? '' : parseFloat(e.target.value) })}
                className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>
            <button
              type="button"
              disabled={!canEdit}
              onClick={onApplyNumeric}
              className="w-full px-2 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold rounded-lg cursor-pointer disabled:opacity-40"
            >
              Apply Exact Dimensions to Selected / Next
            </button>
            <p className="text-[9.5px] text-slate-500 leading-snug">
              Shortcuts: <strong>Shift</strong> lock 45°/ortho · <strong>Ctrl</strong> disable snap · <strong>Esc</strong> cancel ·{' '}
              <strong>Enter</strong> finish · <strong>Del</strong> delete · <strong>Ctrl+Z / Ctrl+Y</strong> undo / redo
            </p>
          </div>
        )}
      </div>

      {/* E. Selected drawing operations */}
      {selectedDrawing && (
        <div className="border-t border-slate-200 pt-2.5 space-y-2" data-testid="drawing-selected-ops">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Selected: {selectedDrawing.kind}</div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
            <button type="button" disabled={!canEdit} onClick={onDuplicateSelected} className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40">
              <CopyPlus className="w-3 h-3" /> Duplicate
            </button>
            <button type="button" disabled={!canEdit} onClick={onToggleLockSelected} className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40">
              {selectedDrawing.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              {selectedDrawing.locked ? 'Unlock' : 'Lock'}
            </button>
            <button type="button" disabled={!canEdit} onClick={onRotateSelected} className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40">
              <RotateCw className="w-3 h-3" /> Rotate 15°
            </button>
            <button type="button" disabled={!canEdit} onClick={onDeleteSelected} className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40">
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          </div>
          {(selectedDrawing.kind === 'wall') && (
            <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={Boolean(selectedDrawing.extruded3D)} onChange={onToggleExtrudeSelected} />
              <span>Convert to 3D wall geometry</span>
            </label>
          )}
          {selectedDrawing.kind === 'wall' && (
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">3D Height ({unit})</label>
                <input
                  type="number"
                  step={unit === 'ft' ? 0.1 : 10}
                  value={Number(metresToUnit(selectedDrawing.heightM ?? 3, unit).toFixed(3))}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) onEditSelected({ heightM: unitToMetres(v, unit) });
                  }}
                  className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Thickness mm</label>
                <input
                  type="number"
                  step="1"
                  min="20"
                  value={Math.round((selectedDrawing.thicknessM ?? 0.12) * 1000)}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) onEditSelected({ thicknessM: v / 1000 });
                  }}
                  className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const NumericField: React.FC<{ label: string; value: number | ''; onChange: (v: number | '') => void }> = ({ label, value, onChange }) => (
  <div>
    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">{label}</label>
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(e.target.value === '' ? '' : parseFloat(e.target.value))}
      className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-[11px]"
    />
  </div>
);
