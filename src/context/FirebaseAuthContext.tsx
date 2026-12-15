import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';

export interface StudioNoteItem {
  id: string;
  uid: string;
  title: string;
  category: 'chat' | 'search' | 'maps' | 'transcript' | 'image' | 'video' | 'music';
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

interface FirebaseAuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  studioNotes: StudioNoteItem[];
  sqlBlueprints: SqlBlueprintItem[];
  signInWithGoogle: () => Promise<User | null>;
  signOutGoogle: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  saveStudioNote: (note: {
    title: string;
    category: StudioNoteItem['category'];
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

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

function isTransientOfflineError(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('Could not reach Cloud Firestore backend')
  );
}

function extractCreatedAtMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val && typeof (val as { seconds?: unknown }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return 0;
}

async function ensureUserDocuments(user: User, isBackgroundSync = false): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const userDocRef = doc(firestoreDb, 'users', user.uid);
  let userExists = false;
  try {
    const snap = await getDoc(userDocRef);
    userExists = snap.exists();
  } catch (err) {
    if (isBackgroundSync && isTransientOfflineError(err)) {
      return;
    }
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  if (!userExists) {
    try {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'KitchKraft User').slice(0, 100);
      await setDoc(userDocRef, {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isBackgroundSync && isTransientOfflineError(err)) {
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }
  }

  const privateDocRef = doc(firestoreDb, 'users', user.uid, 'private', 'info');
  let privateExists = false;
  try {
    const privateSnap = await getDoc(privateDocRef);
    privateExists = privateSnap.exists();
  } catch (err) {
    if (isBackgroundSync && isTransientOfflineError(err)) {
      return;
    }
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/info`);
  }

  if (!privateExists) {
    try {
      const email = (user.email || 'user@kitchkraft.in').slice(0, 254);
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email,
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL) {
        payload.photoURL = user.photoURL.slice(0, 1024);
      }
      await setDoc(privateDocRef, payload);
    } catch (err) {
      if (isBackgroundSync && isTransientOfflineError(err)) {
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/private/info`);
    }
  }
}

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [studioNotes, setStudioNotes] = useState<StudioNoteItem[]>([]);
  const [sqlBlueprints, setSqlBlueprints] = useState<SqlBlueprintItem[]>([]);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    const user = firebaseAuth.currentUser;
    if (!user) return null;
    return user.getIdToken();
  }, []);

  const refreshSqlBlueprints = useCallback(async () => {
    const token = await getIdToken();
    if (!token) {
      setSqlBlueprints([]);
      return;
    }
    try {
      const res = await fetch('/api/sql/blueprints', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSqlBlueprints(Array.isArray(data.blueprints) ? data.blueprints : []);
      }
    } catch {
      // Keep UI resilient if SQL service is cold-starting
    }
  }, [getIdToken]);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user) {
        try {
          await ensureUserDocuments(user, true);
        } catch {
          // Handled via structured logger
        }
        try {
          const token = await user.getIdToken();
          await fetch('/api/sql/me', {
            headers: { Authorization: `Bearer ${token}` },
          });
          await refreshSqlBlueprints();
        } catch {
          // Non-fatal during initial sync
        }
      } else {
        setStudioNotes([]);
        setSqlBlueprints([]);
      }
    });
    return () => unsub();
  }, [refreshSqlBlueprints]);

  // Retry background user profile sync automatically if connectivity returns
  useEffect(() => {
    if (!authReady || !firebaseUser || !isBrowserOnline) return;
    ensureUserDocuments(firebaseUser, true).catch(() => {
      // Handled via structured logger
    });
  }, [authReady, firebaseUser, isBrowserOnline]);

  // Real-time Firestore listener for owner-scoped studioNotes (guarded by authReady, uid & online state)
  useEffect(() => {
    if (!authReady || !firebaseUser || !isBrowserOnline) {
      if (!firebaseUser) setStudioNotes([]);
      return;
    }

    const notesPath = `users/${firebaseUser.uid}/studioNotes`;
    const notesQuery = query(
      collection(firestoreDb, 'users', firebaseUser.uid, 'studioNotes'),
      where('uid', '==', firebaseUser.uid),
      limit(50)
    );

    const unsub = onSnapshot(
      notesQuery,
      (snapshot) => {
        const list: StudioNoteItem[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StudioNoteItem, 'id'>),
          }))
          .sort((a, b) => extractCreatedAtMillis(b.createdAt) - extractCreatedAtMillis(a.createdAt));
        setStudioNotes(list);
      },
      (err) => {
        if (isTransientOfflineError(err)) return;
        try {
          handleFirestoreError(err, OperationType.LIST, notesPath);
        } catch {
          // Structured error logged; keep app interactive
        }
      }
    );

    return () => unsub();
  }, [authReady, firebaseUser, isBrowserOnline]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(firebaseAuth, googleAuthProvider);
      return result.user;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
      const msg = code === 'auth/popup-closed-by-user'
        ? 'Google sign-in popup was closed before completing.'
        : err instanceof Error
        ? err.message
        : String(err || 'Google sign-in failed.');
      setAuthError(msg);
      throw err;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    await signOut(firebaseAuth);
    setStudioNotes([]);
    setSqlBlueprints([]);
  }, []);

  const saveStudioNote = useCallback(
    async (note: {
      title: string;
      category: StudioNoteItem['category'];
      prompt: string;
      summary: string;
      model: string;
    }) => {
      if (!firebaseUser) {
        throw new Error('Sign in with Google to save notes to Firestore.');
      }
      await ensureUserDocuments(firebaseUser);
      const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const path = `users/${firebaseUser.uid}/studioNotes/${noteId}`;
      try {
        await setDoc(doc(firestoreDb, 'users', firebaseUser.uid, 'studioNotes', noteId), {
          uid: firebaseUser.uid,
          title: note.title.trim().slice(0, 140) || 'Kitchen Design Note',
          category: note.category,
          prompt: note.prompt.trim().slice(0, 2000) || 'Prompt',
          summary: note.summary.trim().slice(0, 4000),
          model: note.model.trim().slice(0, 64) || 'gemini-4-hydrogen',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [firebaseUser]
  );

  const deleteStudioNote = useCallback(
    async (noteId: string) => {
      if (!firebaseUser) return;
      const path = `users/${firebaseUser.uid}/studioNotes/${noteId}`;
      try {
        await deleteDoc(doc(firestoreDb, 'users', firebaseUser.uid, 'studioNotes', noteId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [firebaseUser]
  );

  const saveSqlBlueprint = useCallback(
    async (payload: {
      title: string;
      machineCategory: string;
      notes: string;
      aiModel: string;
    }): Promise<SqlBlueprintItem> => {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Sign in with Google to save project blueprints.');
      }
      const res = await fetch('/api/sql/blueprints', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save blueprint.');
      }
      await refreshSqlBlueprints();
      return data.blueprint;
    },
    [getIdToken, refreshSqlBlueprints]
  );

  const deleteSqlBlueprint = useCallback(
    async (id: number) => {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch(`/api/sql/blueprints/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSqlBlueprints((prev) => prev.filter((item) => item.id !== id));
      }
    },
    [getIdToken]
  );

  return (
    <FirebaseAuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        isSigningIn,
        authError,
        studioNotes,
        sqlBlueprints,
        signInWithGoogle,
        signOutGoogle,
        getIdToken,
        saveStudioNote,
        deleteStudioNote,
        saveSqlBlueprint,
        deleteSqlBlueprint,
        refreshSqlBlueprints,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  }
  return ctx;
}
