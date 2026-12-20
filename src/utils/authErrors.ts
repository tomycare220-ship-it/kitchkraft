export function getAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Allow popups and try again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled. Try again when you are ready.';
  }
  if (code === 'auth/unauthorized-domain') {
    const hostname = typeof window === 'undefined' ? 'this domain' : window.location.hostname;
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    return isLocal
      ? `Google sign-in is not enabled for ${hostname} in Firebase. Add "localhost" under Firebase Console → Authentication → Settings → Authorized domains (or test on kitchkraft.in).`
      : `Google sign-in is not enabled for ${hostname}. Add this domain in Firebase Console under Authentication > Settings > Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in method is disabled in Firebase Authentication settings.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Could not reach the authentication service. Check your internet connection and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email. Sign in using its existing method.';
  }
  return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
}
