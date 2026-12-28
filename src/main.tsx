import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { FirebaseAuthProvider } from './context/FirebaseAuthContext';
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

// Render the application shell immediately. FirebaseAuthProvider initialises auth
// asynchronously and NEVER gates first paint — previously public pages waited on the
// auth listener + Firestore round-trips before anything became visible.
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

