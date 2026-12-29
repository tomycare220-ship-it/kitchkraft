import React, {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/* ============================================================================
 * Lazy Firebase Auth wrapper
 * ----------------------------------------------------------------------------
 * The Firebase SDK (auth + firestore + idb ≈ 1 MB raw / ~400 KB gzip) used to be
 * imported statically from main.tsx, so EVERY visitor downloaded it on the
 * homepage before anything could paint. It is only needed when a customer opens
 * the sign-in modal or completes a Google redirect — so the real provider is
 * loaded with `import()` on demand (after first paint / on first auth use).
 *
 * Consumers keep using `useFirebaseAuth()` exactly as before.
 * ========================================================================== */

export interface StudioNoteItem {
  id: string;
  uid: string;
  title: string;
  category:
    | "chat"
    | "search"
    | "maps"
    | "transcript"
    | "image"
    | "video"
    | "music";
  prompt: string;
  summary: string;
  model: string;
  createdAt?: unknown;
}

export interface SqlBlueprintItem {
  id: number;
  title: string;
  machineCategory: string;
  notes: string;
  aiModel: string;
  createdAt: string;
}

export interface FirebaseAuthValue {
  firebaseUser: any | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  studioNotes: StudioNoteItem[];
  sqlBlueprints: SqlBlueprintItem[];
  signInWithGoogle: () => Promise<any | null>;
  signOutGoogle: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  saveStudioNote: (note: {
    title: string;
    category: StudioNoteItem["category"];
    prompt: string;
    summary: string;
    model: string;
  }) => Promise<void>;
  deleteStudioNote: (noteId: string) => Promise<void>;
  saveSqlBlueprint: (payload: {
    title: string;
    machineCategory: string;
    notes: string;
    aiModel: string;
  }) => Promise<SqlBlueprintItem>;
  deleteSqlBlueprint: (id: number) => Promise<void>;
  refreshSqlBlueprints: () => Promise<void>;
}

const noop = async () => null;
const noopVoid = async () => {};

/** Safe no-op value used until the real (lazy) Firebase provider has mounted. */
const fallbackValue: FirebaseAuthValue = {
  firebaseUser: null,
  authReady: false,
  isSigningIn: false,
  authError: null,
  studioNotes: [],
  sqlBlueprints: [],
  signInWithGoogle: noop,
  signOutGoogle: noopVoid,
  getIdToken: noop,
  saveStudioNote: noopVoid,
  deleteStudioNote: noopVoid,
  saveSqlBlueprint: async () => ({
    id: 0,
    title: "",
    machineCategory: "",
    notes: "",
    aiModel: "",
    createdAt: "",
  }),
  deleteSqlBlueprint: noopVoid,
  refreshSqlBlueprints: noopVoid,
};

const AuthValueContext = createContext<FirebaseAuthValue>(fallbackValue);
// The heavy provider (firebase/auth + firebase/firestore) is loaded on demand.
const RealFirebaseAuthProvider = lazy(async () => {
  const mod = await import("./FirebaseAuthContext");
  return {
    default: mod.FirebaseAuthProvider as React.FC<{
      children: React.ReactNode;
    }>,
  };
});

// Reads the live value from the real provider and publishes it to the shared context.
const RealValueBridge = lazy(async () => {
  const mod = await import("./FirebaseAuthContext");
  return {
    default: function RealValueBridgeImpl({
      onValue,
    }: {
      onValue: (v: FirebaseAuthValue) => void;
    }) {
      const value = mod.useFirebaseAuthValueOrNull();
      useEffect(() => {
        if (value) onValue(value as unknown as FirebaseAuthValue);
      }, [value, onValue]);
      return null;
    },
  };
});

/** Tells the lazy provider to load the Firebase SDK immediately. */
export function requestFirebaseLoadNow(): void {
  try {
    window.dispatchEvent(new CustomEvent("kk-firebase-load-now"));
  } catch {
    // ignore
  }
}

export const FirebaseAuthProvider: React.FC<{
  children: React.ReactNode;
  /** Gated loading: when false, Firebase stays unloaded (public pages). */
  loadNow?: boolean;
}> = ({ children, loadNow = false }) => {
  const [value, setValue] = useState<FirebaseAuthValue>(fallbackValue);
  const [shouldLoad, setShouldLoad] = useState<boolean>(loadNow);

  // Decide when to download the Firebase SDK chunk: on auth routes / redirect
  // return immediately, on the sign-in modal open (event), otherwise after first
  // paint when the browser is idle so the chunk is warm before login is needed.
  useEffect(() => {
    if (shouldLoad) return;
    if (typeof window === "undefined") return;

    let needsAuth = false;
    try {
      needsAuth =
        sessionStorage.getItem("kk_google_redirect_pending") === "1" ||
        window.location.pathname.startsWith("/admin") ||
        window.location.pathname === "/staff-portal" ||
        window.location.pathname === "/my-profile";
    } catch {
      // ignore
    }
    if (needsAuth) {
      setShouldLoad(true);
      return;
    }

    const onLoadNow = () => setShouldLoad(true);
    window.addEventListener("kk-firebase-load-now", onLoadNow);

    const idle = (window as any).requestIdleCallback;
    const schedule = () => setShouldLoad(true);
    const idleHandle =
      typeof idle === "function" ? idle(schedule, { timeout: 5000 }) : null;
    const timer = idleHandle === null ? window.setTimeout(schedule, 3000) : 0;

    return () => {
      window.removeEventListener("kk-firebase-load-now", onLoadNow);
      if (idleHandle !== null) {
        try {
          (window as any).cancelIdleCallback?.(idleHandle);
        } catch {
          // ignore
        }
      }
      if (timer) window.clearTimeout(timer);
    };
  }, [shouldLoad]);

  const handleValue = useCallback((v: FirebaseAuthValue) => setValue(v), []);

  const bridgedValue = useMemo<FirebaseAuthValue>(
    () => ({
      ...value,
      // If a sign-in is requested before the SDK chunk finished loading, kick it off.
      signInWithGoogle: async () => {
        setShouldLoad(true);
        return value.signInWithGoogle();
      },
    }),
    [value],
  );

  return (
    <AuthValueContext.Provider value={bridgedValue}>
      {shouldLoad ? (
        <Suspense fallback={null}>
          <RealFirebaseAuthProvider>
            <RealValueBridge onValue={handleValue} />
            <>{children}</>
          </RealFirebaseAuthProvider>
        </Suspense>
      ) : (
        children
      )}
    </AuthValueContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseAuthValue {
  return useContext(AuthValueContext);
}
