import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, CheckCircle2, AlertCircle, Film, Image as ImageIcon } from 'lucide-react';
import { MediaSizeGuideItem } from '../../../types';
import { computeAspectRatioLabel, formatRecommendedFileSize } from '../../../utils/mediaLibrary';

interface MediaSizeGuidePanelProps {
  guide: MediaSizeGuideItem[];
  canManage: boolean;
  onSave: (items: MediaSizeGuideItem[]) => Promise<void>;
  onReset: () => Promise<void>;
}

export const MediaSizeGuidePanel: React.FC<MediaSizeGuidePanelProps> = ({
  guide,
  canManage,
  onSave,
  onReset,
}) => {
  const [rows, setRows] = useState<MediaSizeGuideItem[]>(guide);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setRows(guide);
  }, [guide]);

  const isDirty = JSON.stringify(rows) !== JSON.stringify(guide);

  const updateRow = (index: number, patch: Partial<MediaSizeGuideItem>) => {
    setRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.recommendedWidth !== undefined || patch.recommendedHeight !== undefined) {
          next.aspectRatio = computeAspectRatioLabel(next.recommendedWidth, next.recommendedHeight);
        }
        return next;
      })
    );
  };

  const handleSave = async () => {
    setFeedback(null);
    setSaving(true);
    try {
      await onSave(rows);
      setFeedback({
        type: 'success',
        text: 'Recommended Image & Video Size Guide saved to database.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save size guide.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setFeedback(null);
    setResetting(true);
    try {
      await onReset();
      setConfirmReset(false);
      setFeedback({
        type: 'success',
        text: 'Media Size Guide restored to official KitchKraft defaults.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to reset size guide.' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[#0B2D5C]">
            Recommended Image &amp; Video Size Guide
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Automatic validation compares uploaded media against these exact pixel dimensions, aspect ratios, and file size targets.
          </p>
        </div>
        {canManage && (
          <div className="flex items-center gap-2 shrink-0">
            {isDirty && (
              <button
                type="button"
                onClick={() => setRows(guide)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            )}
            {confirmReset ? (
              <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 text-xs">
                <span className="font-semibold text-amber-900">Reset all 18 rows?</span>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleReset}
                  className="px-2 py-0.5 rounded bg-amber-700 text-white font-bold cursor-pointer"
                >
                  {resetting ? 'Resetting...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-0.5 rounded border border-amber-300 text-amber-900 cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
            )}
            <button
              type="button"
              data-testid="save-size-guide-btn"
              disabled={!isDirty || saving}
              onClick={handleSave}
              className="px-3.5 py-1.5 rounded-lg bg-[#07834B] hover:bg-[#066d3e] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Size Guide'}
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`px-5 py-2.5 border-b text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#07834B] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4">Media Type</th>
              <th className="py-2.5 px-3">Format</th>
              <th className="py-2.5 px-3 text-right">Width (px)</th>
              <th className="py-2.5 px-3 text-right">Height (px)</th>
              <th className="py-2.5 px-3">Aspect Ratio</th>
              <th className="py-2.5 px-3 text-right">Max Size (KB)</th>
              <th className="py-2.5 px-4">Guidance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <tr key={row.key} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-4">
                  <div className="flex items-center gap-2">
                    {row.assetType === 'video' ? (
                      <Film className="w-3.5 h-3.5 text-[#0B2D5C] shrink-0" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#07834B] shrink-0" />
                    )}
                    <div>
                      <div className="font-bold text-slate-900">{row.label}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{row.key}</div>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                  {row.allowedFormats.join(' · ')}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {canManage ? (
                    <input
                      type="number"
                      min={16}
                      max={7680}
                      aria-label={`${row.label} width`}
                      data-testid={`guide-width-${row.key}`}
                      value={row.recommendedWidth}
                      onChange={(e) =>
                        updateRow(idx, { recommendedWidth: Math.max(16, Number(e.target.value) || 16) })
                      }
                      className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-300 rounded focus:outline-none focus:border-[#0B2D5C]"
                    />
                  ) : (
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {row.recommendedWidth}
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {canManage ? (
                    <input
                      type="number"
                      min={16}
                      max={7680}
                      aria-label={`${row.label} height`}
                      data-testid={`guide-height-${row.key}`}
                      value={row.recommendedHeight}
                      onChange={(e) =>
                        updateRow(idx, { recommendedHeight: Math.max(16, Number(e.target.value) || 16) })
                      }
                      className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-300 rounded focus:outline-none focus:border-[#0B2D5C]"
                    />
                  ) : (
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {row.recommendedHeight}
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3">
                  {canManage ? (
                    <input
                      type="text"
                      value={row.aspectRatio}
                      onChange={(e) => updateRow(idx, { aspectRatio: e.target.value })}
                      className="w-20 px-2 py-1 font-mono tabular-nums border border-slate-300 rounded focus:outline-none focus:border-[#0B2D5C]"
                    />
                  ) : (
                    <span className="font-mono tabular-nums text-slate-700">{row.aspectRatio}</span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {canManage ? (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={10}
                        max={102400}
                        value={row.maxFileSizeKB}
                        onChange={(e) =>
                          updateRow(idx, { maxFileSizeKB: Math.max(10, Number(e.target.value) || 10) })
                        }
                        className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-300 rounded focus:outline-none focus:border-[#0B2D5C]"
                      />
                      <span className="text-[10px] text-slate-500 font-mono w-14 text-left">
                        {formatRecommendedFileSize(row.maxFileSizeKB)}
                      </span>
                    </div>
                  ) : (
                    <span className="font-mono tabular-nums text-slate-700">
                      {formatRecommendedFileSize(row.maxFileSizeKB)}
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-4 text-slate-600 max-w-xs">
                  {row.notes || 'Standard KitchKraft web asset guideline.'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
