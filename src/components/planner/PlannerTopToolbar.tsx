import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Box,
  ChevronDown,
  Columns,
  Compass,
  DoorOpen,
  Download,
  FolderOpen,
  Grid,
  Hand,
  History,
  Link2,
  Magnet,
  Maximize,
  MousePointer2,
  Move,
  PenTool,
  Printer,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Send,
  Shapes,
  Square,
  Undo2,
  Waypoints,
  Wind,
} from 'lucide-react';
import {
  PlannerCadAdminSettings,
  PlannerSnapSettings,
  PlannerUnit,
} from '../../types';
import {
  AlignmentAction,
  PlannerActiveTool,
} from '../../utils/plannerCad';

interface PlannerTopToolbarProps {
  designName: string;
  onChangeDesignName: (name: string) => void;
  activeTool: PlannerActiveTool;
  onSelectTool: (tool: PlannerActiveTool) => void;
  viewMode: 'split' | '2d' | '3d';
  onChangeViewMode: (mode: 'split' | '2d' | '3d') => void;
  unit: PlannerUnit;
  onChangeUnit: (u: PlannerUnit) => void;
  snapSettings: PlannerSnapSettings;
  onChangeSnapSettings: (patch: Partial<PlannerSnapSettings>) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  selectedCount: number;
  onAlignSelected: (action: AlignmentAction) => void;
  savingDesign: boolean;
  saveStatusText: string;
  onSaveDesign: (asNewVersion?: boolean) => void;
  savedDesignsCount: number;
  onToggleSavedDrawer: () => void;
  onExport2DPng: () => void;
  onExport2DPdf: () => void;
  onExport3DPng: () => void;
  onExportEquipmentCsv: () => void;
  onExportUtilityPdf: () => void;
  onExportFullReportPdf: () => void;
  onPrint: () => void;
  sharingDesign: boolean;
  onShareLink: () => void;
  onRequestQuotation: () => void;
  cadSettings: PlannerCadAdminSettings;
  canEdit?: boolean;
  canSave?: boolean;
}

const SUPPORTED_UNITS: PlannerUnit[] = ['ft', 'in', 'mm', 'cm', 'm'];

export const PlannerTopToolbar: React.FC<PlannerTopToolbarProps> = ({
  designName,
  onChangeDesignName,
  activeTool,
  onSelectTool,
  viewMode,
  onChangeViewMode,
  unit,
  onChangeUnit,
  snapSettings,
  onChangeSnapSettings,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  selectedCount,
  onAlignSelected,
  savingDesign,
  saveStatusText,
  onSaveDesign,
  savedDesignsCount,
  onToggleSavedDrawer,
  onExport2DPng,
  onExport2DPdf,
  onExport3DPng,
  onExportEquipmentCsv,
  onExportUtilityPdf,
  onExportFullReportPdf,
  onPrint,
  sharingDesign,
  onShareLink,
  onRequestQuotation,
  cadSettings,
  canEdit = true,
  canSave = true,
}) => {
  const [snapOpen, setSnapOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const snapRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (snapRef.current && !snapRef.current.contains(e.target as Node)) setSnapOpen(false);
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const enabled = cadSettings.enabledToolCategories;

  const toolButtons: Array<{
    id: PlannerActiveTool;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    { id: 'select', label: 'Select', icon: <MousePointer2 className="w-3.5 h-3.5" />, visible: true },
    { id: 'move', label: 'Move', icon: <Move className="w-3.5 h-3.5" />, visible: canEdit },
    { id: 'rotate', label: 'Rotate', icon: <RotateCw className="w-3.5 h-3.5" />, visible: canEdit },
    { id: 'resize', label: 'Resize', icon: <Maximize className="w-3.5 h-3.5" />, visible: canEdit },
    { id: 'pan', label: 'Pan', icon: <Hand className="w-3.5 h-3.5" />, visible: true },
    { id: 'draw_wall', label: 'Wall', icon: <PenTool className="w-3.5 h-3.5" />, visible: canEdit && enabled.architectural },
    { id: 'place_door', label: 'Door', icon: <DoorOpen className="w-3.5 h-3.5" />, visible: canEdit && enabled.architectural },
    { id: 'place_window', label: 'Window', icon: <Wind className="w-3.5 h-3.5" />, visible: canEdit && enabled.architectural },
    { id: 'place_pillar', label: 'Pillar', icon: <Square className="w-3.5 h-3.5" />, visible: canEdit && enabled.architectural },
    { id: 'draw_shape', label: 'Shapes', icon: <Shapes className="w-3.5 h-3.5" />, visible: canEdit && enabled.customShapes },
    { id: 'draw_route', label: 'Utilities', icon: <Waypoints className="w-3.5 h-3.5" />, visible: canEdit && enabled.utilityRouting },
    { id: 'measure', label: 'Measure', icon: <Ruler className="w-3.5 h-3.5" />, visible: enabled.dimensions },
  ];

  return (
    <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2 shadow-xs space-y-2">
      {/* Row 1: Brand Title, Project Name, View Switcher, Units, Save/History/Export/Quote */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight">
                  KITCHKRAFT 3D CAD SETUP PLANNER
                </h2>
                <span className="hidden md:inline text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  2D ↔ 3D Live
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Design Name"
                  data-testid="planner-design-name-input"
                  value={designName}
                  onChange={(e) => onChangeDesignName(e.target.value)}
                  className="text-xs font-semibold text-slate-700 bg-transparent border-b border-dashed border-slate-300 focus:border-blue-600 focus:outline-none w-48 sm:w-56"
                />
                {saveStatusText && (
                  <span data-testid="planner-save-status" className="text-[10px] font-semibold text-slate-500">
                    {saveStatusText}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* View Mode */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
            <button
              type="button"
              data-testid="view-mode-split"
              onClick={() => onChangeViewMode('split')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                viewMode === 'split' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns className="w-3.5 h-3.5" /> Split
            </button>
            <button
              type="button"
              data-testid="view-mode-2d"
              onClick={() => onChangeViewMode('2d')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                viewMode === '2d' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" /> 2D Plan
            </button>
            <button
              type="button"
              data-testid="view-mode-3d"
              onClick={() => onChangeViewMode('3d')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                viewMode === '3d' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Box className="w-3.5 h-3.5" /> 3D View
            </button>
          </div>

          {/* Unit Toggle */}
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 overflow-hidden text-[10px] font-bold">
            {SUPPORTED_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                data-testid={`unit-btn-${u}`}
                onClick={() => onChangeUnit(u)}
                className={`px-2 py-1 cursor-pointer ${
                  unit === u ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        {/* Right Primary Actions */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          {canSave && (
            <button
              type="button"
              data-testid="planner-save-btn"
              onClick={() => onSaveDesign(false)}
              disabled={savingDesign}
              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingDesign ? 'Saving...' : 'Save'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="planner-saved-drawer-btn"
            onClick={onToggleSavedDrawer}
            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-blue-600" />
            <span>Projects / Versions{savedDesignsCount > 0 ? ` (${savedDesignsCount})` : ''}</span>
          </button>

          {/* Export Dropdown */}
          <div ref={exportRef} className="relative">
            <button
              type="button"
              data-testid="planner-export-menu-btn"
              onClick={() => setExportOpen((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-700" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => { setExportOpen(false); onExport2DPdf(); }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Export 2D Floor Plan (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => { setExportOpen(false); onExport2DPng(); }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Export 2D Blueprint (PNG)
                </button>
                <button
                  type="button"
                  onClick={() => { setExportOpen(false); onExport3DPng(); }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Export 3D View (PNG)
                </button>
                <button
                  type="button"
                  onClick={() => { setExportOpen(false); onExportEquipmentCsv(); }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Export Equipment List (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => { setExportOpen(false); onExportUtilityPdf(); }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  Export Utility Layout (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => { setExportOpen(false); onExportFullReportPdf(); }}
                  className="w-full px-3 py-2 text-left hover:bg-emerald-50 font-bold text-emerald-800 border-t border-slate-100 cursor-pointer"
                >
                  Complete Project Report (PDF)
                </button>
                <div className="border-t border-slate-100 mt-1 pt-1 flex items-center justify-between px-2">
                  <button
                    type="button"
                    onClick={() => { setExportOpen(false); onPrint(); }}
                    className="px-2 py-1 rounded hover:bg-slate-100 text-slate-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    disabled={sharingDesign}
                    onClick={() => { setExportOpen(false); onShareLink(); }}
                    className="px-2 py-1 rounded hover:bg-slate-100 text-indigo-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" /> Share Link
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRequestQuotation}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Request Quote</span>
          </button>
        </div>
      </div>

      {/* Row 2: CAD Tools, Undo/Redo, Grid & Snap Popover, Multi-Select Align/Distribute */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-1">
          {toolButtons
            .filter((t) => t.visible)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`cad-tool-${t.id}`}
                onClick={() => onSelectTool(t.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  activeTool === t.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}

          <span className="w-px h-5 bg-slate-200 mx-1" />

          {/* Undo / Redo */}
          <button
            type="button"
            data-testid="cad-undo-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="cad-redo-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          {/* Grid & Snap Controls */}
          <div ref={snapRef} className="relative ml-1">
            <button
              type="button"
              data-testid="cad-snap-menu-btn"
              onClick={() => setSnapOpen((v) => !v)}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                snapSettings.enabled
                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" />
              <span>Snap &amp; Grid ({snapSettings.gridSizeM * 100}cm)</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {snapOpen && (
              <div className="absolute left-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3 z-40 text-xs space-y-2.5">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>Intelligent Snap Engine</span>
                  <input
                    type="checkbox"
                    checked={snapSettings.enabled}
                    onChange={(e) => onChangeSnapSettings({ enabled: e.target.checked })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    { key: 'gridVisible', label: 'Show Grid' },
                    { key: 'snapToGrid', label: 'Snap to Grid' },
                    { key: 'snapToWall', label: 'Snap to Wall' },
                    { key: 'snapToCorner', label: 'Snap to Corner' },
                    { key: 'snapToEdge', label: 'Object Edges' },
                    { key: 'snapToCenter', label: 'Object Center' },
                    { key: 'snapToUtility', label: 'Utility Points' },
                  ].map((opt) => (
                    <label key={opt.key} className="flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(snapSettings[opt.key as keyof PlannerSnapSettings])}
                        onChange={(e) =>
                          onChangeSnapSettings({ [opt.key]: e.target.checked } as Partial<PlannerSnapSettings>)
                        }
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Grid Size</label>
                    <select
                      value={snapSettings.gridSizeM}
                      onChange={(e) => onChangeSnapSettings({ gridSizeM: Number(e.target.value) })}
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold bg-white"
                    >
                      <option value={0.1}>100 mm (10 cm)</option>
                      <option value={0.15}>150 mm (6 in)</option>
                      <option value={0.25}>250 mm (25 cm)</option>
                      <option value={0.3048}>1 ft (305 mm)</option>
                      <option value={0.5}>500 mm (50 cm)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Angle Snap</label>
                    <select
                      value={snapSettings.angleSnapDeg}
                      onChange={(e) =>
                        onChangeSnapSettings({
                          angleSnapDeg: Number(e.target.value) as PlannerSnapSettings['angleSnapDeg'],
                        })
                      }
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold bg-white"
                    >
                      <option value={0}>Free (Off)</option>
                      <option value={15}>15°</option>
                      <option value={30}>30°</option>
                      <option value={45}>45°</option>
                      <option value={90}>90° Ortho</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Multi-Select Align & Distribute Tools */}
        {selectedCount >= 2 && canEdit && (
          <div
            data-testid="cad-align-toolbar"
            className="flex items-center gap-1 bg-blue-50 border border-blue-200 rounded-lg px-2 py-0.5 text-[10px] font-bold text-blue-800"
          >
            <span className="mr-1">{selectedCount} selected:</span>
            <button type="button" title="Align Left" onClick={() => onAlignSelected('left')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignStartVertical className="w-3.5 h-3.5" /></button>
            <button type="button" title="Align Center H" onClick={() => onAlignSelected('center_h')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignCenterVertical className="w-3.5 h-3.5" /></button>
            <button type="button" title="Align Right" onClick={() => onAlignSelected('right')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignEndVertical className="w-3.5 h-3.5" /></button>
            <button type="button" title="Align Top" onClick={() => onAlignSelected('top')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignStartHorizontal className="w-3.5 h-3.5" /></button>
            <button type="button" title="Align Center V" onClick={() => onAlignSelected('center_v')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignCenterHorizontal className="w-3.5 h-3.5" /></button>
            <button type="button" title="Align Bottom" onClick={() => onAlignSelected('bottom')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignEndHorizontal className="w-3.5 h-3.5" /></button>
            {selectedCount >= 3 && (
              <>
                <span className="w-px h-3.5 bg-blue-200 mx-0.5" />
                <button type="button" title="Distribute Horizontally" onClick={() => onAlignSelected('distribute_h')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignHorizontalSpaceAround className="w-3.5 h-3.5" /></button>
                <button type="button" title="Distribute Vertically" onClick={() => onAlignSelected('distribute_v')} className="p-1 hover:bg-blue-100 rounded cursor-pointer"><AlignVerticalSpaceAround className="w-3.5 h-3.5" /></button>
              </>
            )}
          </div>
        )}

        {canSave && (
          <button
            type="button"
            onClick={() => onSaveDesign(true)}
            disabled={savingDesign}
            className="hidden xl:flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-blue-700 cursor-pointer"
            title="Save a new version snapshot"
          >
            <History className="w-3 h-3" /> Save Snapshot
          </button>
        )}
      </div>
    </div>
  );
};
