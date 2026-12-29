import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './components/common/ErrorBoundary';
// Lazy wrapper: the Firebase SDK (auth + firestore + idb ≈ 1 MB) is loaded AFTER
// first paint / on auth use instead of blocking the homepage bundle.
import { FirebaseAuthProvider } from './context/LazyFirebaseAuthProvider';
import { formatConsoleErrorArgs, isGmpQuotaErrorArgs } from './utils/gmpErrorFilter';

// Google Maps Demo Key Two-Tier Quota Defense (Section 8 Case A)
let gmpQuotaDispatched = false;
const dispatchGmpQuotaExceeded = (message: string) => {
  if (gmpQuotaDispatched) return;
  gmpQuotaDispatched = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { message } }));
};

(window as any).gm_authFailure = () => {
  dispatchGmpQuotaExceeded(
    'Google Maps API key authentication failed or exceeded the free demo quota.'
  );
};

const origConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  origConsoleError(...args);
  try {
    if (isGmpQuotaErrorArgs(args)) {
      dispatchGmpQuotaExceeded(formatConsoleErrorArgs(args).slice(0, 300));
    }
  } catch {
    // ignore formatting errors
  }
};

// Render the application shell immediately. The lazy FirebaseAuthProvider loads the
// Firebase SDK only after the first paint (or immediately on auth routes), so public
// pages like the homepage never download it before they can render.
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <FirebaseAuthProvider>
      <App />
    </FirebaseAuthProvider>
  </ErrorBoundary>
);

// Remove the lightweight static boot splash as soon as React has painted the app.
requestAnimationFrame(() => {
  try {
    document.getElementById('kk-boot-splash')?.remove();
  } catch {
    // ignore
  }
});

