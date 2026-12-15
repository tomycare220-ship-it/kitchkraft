import React from 'react';
import { AlertTriangle, Loader2, Save } from 'lucide-react';

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  saving?: boolean;
  onSaveAndLeave?: () => void;
  onDiscard: () => void;
  onContinueEditing: () => void;
}

export const UnsavedChangesDialog: React.FC<UnsavedChangesDialogProps> = ({
  isOpen,
  saving = false,
  onSaveAndLeave,
  onDiscard,
  onContinueEditing,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-changes-title"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 id="unsaved-changes-title" className="text-base font-bold text-slate-950">
              Unsaved Changes
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              You have unsaved changes. Do you want to save before leaving?
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={saving}
            onClick={onContinueEditing}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            Continue Editing
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            Discard Changes
          </button>
          {onSaveAndLeave && (
            <button
              type="button"
              disabled={saving}
              onClick={onSaveAndLeave}
              className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : 'Save and Leave'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
