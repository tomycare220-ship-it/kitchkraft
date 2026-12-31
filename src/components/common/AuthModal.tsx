import React, { useState } from 'react';
import { X, ArrowRight, Heart, GitCompare, Lock, ShoppingCart } from 'lucide-react';
import { UserSession } from '../../types';
import { api } from '../../utils/api';
import { getAuthErrorMessage } from '../../utils/authErrors';
import { useFirebaseAuth, requestFirebaseLoadNow } from '../../context/LazyFirebaseAuthProvider';
import { Logo } from '../brand/Logo';

const GoogleGLogo: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserSession) => void;
  contextNotice?: {
    type: 'cart' | 'wishlist' | 'compare' | 'portal' | 'review';
    productName?: string;
    message?: string;
  } | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
  contextNotice,
}) => {
  const [isRegister, setIsRegister] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const { signInWithGoogle, authError } = useFirebaseAuth();
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);

  // Opening the sign-in dialog starts loading the Firebase SDK immediately so the
  // Google button works without waiting for the idle-time load.
  React.useEffect(() => {
    if (isOpen) requestFirebaseLoadNow();
  }, [isOpen]);
  const isBusy = isSubmitting || isGoogleSigningIn;
  // Surface errors from the Firebase redirect fallback (e.g. session exchange failure
  // after returning from Google) inside the modal so the user sees what went wrong.
  const displayedError = errorMsg || authError || '';

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      if (isRegister) {
        const data = await api.register({
          fullName,
          email,
          phone,
          password: password || undefined,
          companyName,
          gstin,
        });
        onAuthenticated(data.user);
        onClose();
      } else {
        const data = await api.login(identifier.trim(), password || undefined);
        onAuthenticated(data.user);
        onClose();
      }
    } catch (err: unknown) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      if (!resetCodeSent) {
        const result = await api.requestCustomerPasswordReset(resetEmail.trim());
        setResetCodeSent(true);
        setSuccessMsg(result.message);
        return;
      }

      const result = await api.completeCustomerPasswordReset({
        email: resetEmail.trim(),
        code: resetCode.trim(),
        newPassword,
      });
      setIsForgotPassword(false);
      setResetCodeSent(false);
      setIdentifier(resetEmail.trim());
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setSuccessMsg(result.message);
    } catch (err: unknown) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = async () => {
    if (!import.meta.env.DEV) return;
    const demoEmail = import.meta.env.VITE_CUSTOMER_DEMO_EMAIL?.trim();
    const demoPassword = import.meta.env.VITE_CUSTOMER_DEMO_PASSWORD;
    if (!demoEmail || !demoPassword) {
      setErrorMsg('Set VITE_CUSTOMER_DEMO_EMAIL and VITE_CUSTOMER_DEMO_PASSWORD in .env.local to use Fill Demo.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);
    try {
      const data = await api.login(demoEmail, demoPassword);
      await onAuthenticated(data.user);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsGoogleSigningIn(true);
    try {
      // Reuse the existing Firebase popup sign-in from FirebaseAuthContext
      const googleUser = await signInWithGoogle();
      if (!googleUser) {
        // A blocked popup falls back to a full-page redirect; the browser is navigating
        // away to Google right now, so do not show a misleading error in that case.
        let redirectPending = false;
        try {
          redirectPending = sessionStorage.getItem('kk_google_redirect_pending') === '1';
        } catch {
          redirectPending = false;
        }
        if (!redirectPending) {
          setErrorMsg('Google sign-in did not return an account. Please try again.');
        }
        return;
      }
      const idToken = await googleUser.getIdToken();
      // Exchange the verified Firebase ID token for the website's own customer session
      const data = await api.loginWithGoogle(idToken);
      await onAuthenticated(data.user);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(getAuthErrorMessage(err));
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const startPasswordReset = () => {
    setResetEmail(identifier.includes('@') ? identifier.trim() : '');
    setResetCode('');
    setNewPassword('');
    setResetCodeSent(false);
    setIsForgotPassword(true);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const returnToSignIn = () => {
    setIsForgotPassword(false);
    setResetCodeSent(false);
    setErrorMsg('');
    setSuccessMsg('');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden relative">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {isForgotPassword
                  ? 'Reset Customer Password'
                  : isRegister
                  ? 'Register Customer Account'
                  : 'Customer Account Sign In'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isForgotPassword
                  ? 'Recover access to your customer account'
                  : isRegister
                  ? 'Create your KitchKraft procurement profile'
                  : 'Sign in with Google, email or mobile number'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {contextNotice && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-2.5">
              {contextNotice.type === 'cart' ? (
                <ShoppingCart className="w-4 h-4 text-[#D7262E] shrink-0 mt-0.5" />
              ) : contextNotice.type === 'wishlist' ? (
                <Heart className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 fill-rose-100" />
              ) : contextNotice.type === 'compare' ? (
                <GitCompare className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              ) : (
                <Lock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold text-slate-900">
                  {contextNotice.type === 'cart'
                    ? 'Sign in to add products to My Cart'
                    : contextNotice.type === 'wishlist'
                    ? 'Sign in to save to your Wishlist'
                    : contextNotice.type === 'compare'
                    ? 'Sign in to compare machinery side-by-side'
                    : contextNotice.type === 'review'
                    ? 'Sign in to write a product review'
                    : 'Customer Login Required'}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {contextNotice.message ||
                    (contextNotice.type === 'cart' && contextNotice.productName
                      ? `After login, "${contextNotice.productName}" will be added to your personal cart automatically and you will be taken straight to My Cart.`
                      : contextNotice.productName
                      ? `After login, "${contextNotice.productName}" will be added automatically and you will stay right on this page.`
                      : 'Access your private Shopping Cart, Wishlist, Compare Products list, Orders, Quotations, and GST Invoices.')}
                </p>
              </div>
            </div>
          )}

          {displayedError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {displayedError}
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {successMsg}
            </div>
          )}

          {!isForgotPassword && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isBusy}
                aria-busy={isGoogleSigningIn}
                className="w-full py-2.5 px-4 bg-white border border-slate-300 text-slate-800 font-bold rounded-xl hover:bg-slate-50 hover:border-slate-400 transition-colors flex items-center justify-center gap-2.5 text-xs shadow-xs disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isGoogleSigningIn ? (
                  <span
                    className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-[#4285F4] animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <GoogleGLogo className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isGoogleSigningIn ? 'Signing in with Google...' : 'Continue with Google'}
                </span>
              </button>
              <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                or continue with email / mobile
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          <form
            onSubmit={isForgotPassword ? handlePasswordResetSubmit : handleSubmit}
            className="space-y-3.5 text-xs"
          >
            {isForgotPassword ? (
              <>
                <div>
                  <label htmlFor="customer-reset-email" className="block font-semibold text-slate-700 mb-1">
                    Registered Email Address *
                  </label>
                  <input
                    id="customer-reset-email"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="name@example.com"
                    disabled={resetCodeSent}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                  />
                </div>
                {resetCodeSent && (
                  <>
                    <div>
                      <label htmlFor="customer-reset-code" className="block font-semibold text-slate-700 mb-1">
                        Six-Digit Reset Code *
                      </label>
                      <input
                        id="customer-reset-code"
                        type="text"
                        required
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        autoComplete="one-time-code"
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="customer-reset-password" className="block font-semibold text-slate-700 mb-1">
                        New Password *
                      </label>
                      <input
                        id="customer-reset-password"
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </>
                )}
              </>
            ) : isRegister ? (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Person Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="procurement@yourcompany.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile / WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98790 54321"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Create Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Company / Hotel Name</label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Company or hotel name"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">GSTIN (Optional)</label>
                    <input
                      type="text"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="24AAACR1234F1Z8"
                      className="w-full px-3 py-2 font-mono uppercase border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Registered Email or Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@example.com or +91 98765 43210"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="font-semibold text-slate-700">Password *</label>
                    <div className="flex items-center gap-3">
                      {import.meta.env.DEV && (
                        <button
                          type="button"
                          onClick={handleFillDemo}
                          disabled={isSubmitting}
                          className="font-semibold text-blue-700 hover:underline disabled:opacity-60"
                        >
                          {isSubmitting ? 'Signing in...' : 'Fill Demo & Sign In'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={startPasswordReset}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter account password"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full py-2.5 bg-[#1e3a8a] text-white font-bold rounded-xl hover:bg-blue-800 transition-colors flex items-center justify-center gap-1.5 text-xs shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>
                {isGoogleSigningIn
                  ? 'Signing in with Google...'
                  : isSubmitting
                  ? isForgotPassword && !resetCodeSent
                    ? 'Sending reset code...'
                    : isForgotPassword
                    ? 'Updating password...'
                    : 'Authenticating...'
                  : isForgotPassword
                  ? resetCodeSent
                    ? 'Reset Password'
                    : 'Send Reset Code'
                  : isRegister
                  ? 'Create Customer Account'
                  : 'Sign In to Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-2 text-center text-xs text-slate-500">
            {isForgotPassword ? (
              <button
                type="button"
                onClick={returnToSignIn}
                className="font-bold text-blue-700 hover:underline"
              >
                Back to sign in
              </button>
            ) : isRegister ? (
              <p>
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister(false);
                    setSuccessMsg('');
                    setErrorMsg('');
                  }}
                  className="font-bold text-blue-700 hover:underline"
                >
                  Sign in here
                </button>
              </p>
            ) : (
              <p>
                New to KitchKraft Industries?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister(true);
                    setSuccessMsg('');
                    setErrorMsg('');
                  }}
                  className="font-bold text-blue-700 hover:underline"
                >
                  Register here
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
