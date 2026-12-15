import { useCallback, useEffect, useState } from 'react';

export interface UnsavedChangesGuard {
  /** Whether the confirmation modal should be rendered */
  promptOpen: boolean;
  /** Whether Save and Leave is currently executing */
  savingBeforeLeave: boolean;
  /** Gate any close/navigation action behind the unsaved-changes check */
  requestLeave: (action: () => void) => void;
  /** User chose "Continue Editing" */
  cancelLeave: () => void;
  /** User chose "Discard Changes" */
  confirmDiscard: () => void;
  /** User chose "Save and Leave" */
  confirmSaveAndLeave: () => Promise<void>;
}

/**
 * Reusable unsaved-changes guard hook:
 * - Registers a browser `beforeunload` prompt whenever `isDirty` is true.
 * - Intercepts modal close / tab switch / module navigation via `requestLeave(cb)`.
 */
export function useUnsavedChanges(
  isDirty: boolean,
  onSaveBeforeLeave?: () => Promise<boolean> | boolean
): UnsavedChangesGuard {
  const [promptOpen, setPromptOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [savingBeforeLeave, setSavingBeforeLeave] = useState(false);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'You have unsaved changes. Do you want to save before leaving?';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const requestLeave = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action();
        return;
      }
      setPendingAction(() => action);
      setPromptOpen(true);
    },
    [isDirty]
  );

  const cancelLeave = useCallback(() => {
    setPromptOpen(false);
    setPendingAction(null);
  }, []);

  const confirmDiscard = useCallback(() => {
    const action = pendingAction;
    setPromptOpen(false);
    setPendingAction(null);
    action?.();
  }, [pendingAction]);

  const confirmSaveAndLeave = useCallback(async () => {
    if (!onSaveBeforeLeave) {
      confirmDiscard();
      return;
    }
    setSavingBeforeLeave(true);
    try {
      const ok = await onSaveBeforeLeave();
      if (ok) {
        const action = pendingAction;
        setPromptOpen(false);
        setPendingAction(null);
        action?.();
      } else {
        // Keep form open so user can see and fix validation/API error without losing edits
        setPromptOpen(false);
        setPendingAction(null);
      }
    } finally {
      setSavingBeforeLeave(false);
    }
  }, [onSaveBeforeLeave, pendingAction, confirmDiscard]);

  return {
    promptOpen,
    savingBeforeLeave,
    requestLeave,
    cancelLeave,
    confirmDiscard,
    confirmSaveAndLeave,
  };
}
