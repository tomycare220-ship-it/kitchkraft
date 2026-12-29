import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  KeyRound,
  PlugZap,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Save,
  PowerOff,
  Trash2,
  RefreshCw,
  Webhook,
  Lock,
} from 'lucide-react';
import {
  CentralPaymentMode,
  RazorpayGatewayPublicAdminConfig,
  RazorpayWebhookEventLog,
} from '../../../types';
import { api } from '../../../utils/api';

interface RazorpayGatewayPanelProps {
  config: RazorpayGatewayPublicAdminConfig | null;
  onRefresh: () => Promise<void>;
  onBanner: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const SUPPORTED_METHOD_OPTIONS: Array<{
  id: 'upi' | 'card' | 'netbanking' | 'wallet' | 'emi';
  label: string;
}> = [
  { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm, BHIM)' },
  { id: 'card', label: 'Credit & Debit Cards' },
  { id: 'netbanking', label: 'NetBanking' },
  { id: 'wallet', label: 'Wallets' },
  { id: 'emi', label: 'EMI' },
];

export const RazorpayGatewayPanel: React.FC<RazorpayGatewayPanelProps> = ({
  config,
  onRefresh,
  onBanner,
}) => {
  const [mode, setMode] = useState<CentralPaymentMode>(config?.mode || 'test');
  const [enabled, setEnabled] = useState<boolean>(Boolean(config?.enabled));
  // Credential inputs are ALWAYS empty on load — never prefilled or invented
  const [keyIdInput, setKeyIdInput] = useState('');
  const [keySecretInput, setKeySecretInput] = useState('');
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [accountReference, setAccountReference] = useState(config?.accountReference || '');
  const [displayName, setDisplayName] = useState(
    config?.displayName || 'KitchKraft Industries Online Payments'
  );
  const [successUrl, setSuccessUrl] = useState(
    config?.successUrl || '/portal?section=payments&status=success'
  );
  const [failureUrl, setFailureUrl] = useState(
    config?.failureUrl || '/portal?section=payments&status=failed'
  );
  const [supportedMethods, setSupportedMethods] = useState<
    Array<'upi' | 'card' | 'netbanking' | 'wallet' | 'emi'>
  >(config?.supportedMethods || ['upi', 'card', 'netbanking', 'wallet']);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [webhookLogs, setWebhookLogs] = useState<RazorpayWebhookEventLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    if (!config) return;
    setMode(config.mode);
    setEnabled(config.enabled);
    setAccountReference(config.accountReference || '');
    setDisplayName(config.displayName || 'KitchKraft Industries Online Payments');
    setSuccessUrl(config.successUrl || '/portal?section=payments&status=success');
    setFailureUrl(config.failureUrl || '/portal?section=payments&status=failed');
    setSupportedMethods(config.supportedMethods || ['upi', 'card', 'netbanking', 'wallet']);
  }, [config]);

  const loadWebhookLogs = async () => {
    setLoadingLogs(true);
    try {
      const logs = await api.getAdminWebhookLogs();
      setWebhookLogs(logs);
    } catch {
      // ignore if restricted
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    loadWebhookLogs();
  }, []);

  if (!config) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-600 flex items-center gap-2">
        <Lock className="w-4 h-4 text-rose-600" />
        <span>Razorpay Gateway credentials are strictly restricted to Super Admin.</span>
      </div>
    );
  }

  const toggleMethod = (id: 'upi' | 'card' | 'netbanking' | 'wallet' | 'emi') => {
    setSupportedMethods((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleSaveCredentials = async (overrides?: {
    enabled?: boolean;
    mode?: CentralPaymentMode;
    clearSecrets?: boolean;
  }) => {
    setSaving(true);
    try {
      await api.updateRazorpayGatewaySettings({
        mode: overrides?.mode ?? mode,
        enabled: overrides?.enabled ?? enabled,
        keyId: keyIdInput.trim() || undefined,
        keySecret: keySecretInput.trim() || undefined,
        webhookSecret: webhookSecretInput.trim() || undefined,
        clearSecrets: overrides?.clearSecrets,
        accountReference,
        supportedMethods,
        displayName,
        successUrl,
        failureUrl,
      });
      setKeyIdInput('');
      setKeySecretInput('');
      setWebhookSecretInput('');
      setConfirmClearOpen(false);
      await onRefresh();
      onBanner(
        overrides?.clearSecrets
          ? 'Saved Razorpay credentials cleared and gateway disabled.'
          : 'Razorpay gateway settings saved securely with server-side encryption.',
        'success'
      );
    } catch (err: any) {
      onBanner(err.message || 'Failed to update Razorpay settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const res = await api.testRazorpayConnection({
        keyId: keyIdInput.trim() || undefined,
        keySecret: keySecretInput.trim() || undefined,
        mode,
      });
      await onRefresh();
      onBanner(res.message, res.ok ? 'success' : 'error');
    } catch (err: any) {
      onBanner(err.message || 'Razorpay connection test failed.', 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(config.webhookEndpointUrl);
      onBanner('Webhook endpoint URL copied to clipboard.', 'info');
    } catch {
      onBanner('Copy not available in this browser context.', 'info');
    }
  };

  return (
    <div className="space-y-5">
      {/* Integration Status Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0B2D5C] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-sm font-bold text-[#0B2D5C]">
                Razorpay Payment Gateway Integration
              </h3>
              <span
                className={`text-xs font-bold ${
                  config.enabled ? 'text-[#07834B]' : 'text-slate-500'
                }`}
              >
                {config.enabled
                  ? `Active (${config.mode.toUpperCase()} Mode)`
                  : 'Disabled / Standby'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Secrets are encrypted server-side (AES-256-GCM) and never returned to browsers, logs, or customer pages.
            </p>
            <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Connection:{' '}
                <strong
                  className={
                    config.lastConnectionStatus === 'connected'
                      ? 'text-[#07834B]'
                      : config.lastConnectionStatus === 'failed'
                      ? 'text-rose-700'
                      : 'text-slate-700'
                  }
                >
                  {config.lastConnectionStatus.replace('_', ' ').toUpperCase()}
                </strong>
              </span>
              {config.lastConnectionCheckedAt && (
                <span>
                  Last Checked:{' '}
                  <strong>{new Date(config.lastConnectionCheckedAt).toLocaleString('en-IN')}</strong>
                </span>
              )}
              <span>
                Webhook:{' '}
                <strong className="uppercase">{config.webhookEndpointStatus.replace('_', ' ')}</strong>
              </span>
              <span>
                Key Source: <strong className="uppercase">{config.keySource.replace('_', ' ')}</strong>
              </span>
            </div>
            {config.lastConnectionMessage && (
              <p className="text-[11px] text-slate-500 mt-1">{config.lastConnectionMessage}</p>
            )}
          </div>
          {config.webhookSecretLooksLikeUrl && (
            <p
              role="alert"
              className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900"
            >
              Webhook secret looks like a URL (the endpoint address was saved in the secret field). Webhook
              signature verification will fail (HTTP 400). Paste the <strong>Secret</strong> shown in Razorpay
              Dashboard &rarr; Webhooks &rarr; (your webhook) into the Webhook Secret field.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={handleTestConnection}
            className="px-3.5 py-2 bg-[#0B2D5C] hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>{testing ? 'Testing Razorpay API...' : 'Test Connection'}</span>
          </button>
          {config.enabled && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveCredentials({ enabled: false })}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PowerOff className="w-3.5 h-3.5" />
              <span>Disable Gateway</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher & Credentials Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-sm font-bold text-[#0B2D5C] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#C89B3C]" />
              <span>API Credentials &amp; Environment Mode</span>
            </h4>
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setMode('test')}
                className={`px-3 py-1.5 font-semibold cursor-pointer ${
                  mode === 'test' ? 'bg-amber-600 text-white' : 'bg-white text-slate-600'
                }`}
              >
                Test Mode
              </button>
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`px-3 py-1.5 font-semibold cursor-pointer ${
                  mode === 'live' ? 'bg-[#07834B] text-white' : 'bg-white text-slate-600'
                }`}
              >
                Live Mode
              </button>
            </div>
          </div>

          {mode === 'live' && !config.liveVerified && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Live Mode Guard:</strong> Enter live Razorpay credentials (<code>rzp_live_...</code>), save them, and run <strong>Test Connection</strong> successfully before enabling Live Mode.
              </span>
            </div>
          )}

          {/* Masked Stored Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Saved Key ID</div>
              <div className="font-mono font-semibold text-slate-800 mt-0.5">
                {config.hasKeyId ? config.maskedKeyId : 'Not configured'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Saved Key Secret</div>
              <div className="font-mono font-semibold text-slate-800 mt-0.5">
                {config.hasKeySecret ? '•••••••• (Encrypted)' : 'Not configured'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Webhook Secret</div>
              <div className="font-mono font-semibold text-slate-800 mt-0.5">
                {config.hasWebhookSecret ? '•••••••• (Encrypted)' : 'Not configured'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Razorpay Key ID ({mode === 'live' ? 'rzp_live_...' : 'rzp_test_...'})
              </label>
              <input
                type="text"
                autoComplete="off"
                value={keyIdInput}
                onChange={(e) => setKeyIdInput(e.target.value)}
                placeholder={
                  config.hasKeyId
                    ? `Leave blank to keep ${config.maskedKeyId}`
                    : `Enter Razorpay ${mode.toUpperCase()} Key ID`
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Razorpay Key Secret
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={keySecretInput}
                onChange={(e) => setKeySecretInput(e.target.value)}
                placeholder={
                  config.hasKeySecret ? 'Leave blank to keep saved secret' : 'Enter Key Secret'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Razorpay Webhook Secret
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={webhookSecretInput}
                onChange={(e) => setWebhookSecretInput(e.target.value)}
                placeholder={
                  config.hasWebhookSecret
                    ? 'Leave blank to keep saved secret'
                    : 'Enter Webhook Secret'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Account / Merchant Reference
              </label>
              <input
                type="text"
                value={accountReference}
                onChange={(e) => setAccountReference(e.target.value)}
                placeholder="Merchant ID or internal ref"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Gateway Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Success URL</label>
              <input
                type="text"
                value={successUrl}
                onChange={(e) => setSuccessUrl(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Failure URL</label>
              <input
                type="text"
                value={failureUrl}
                onChange={(e) => setFailureUrl(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
            <div className="font-semibold text-slate-700">
              Supported Payment Methods (Default Currency: <strong>INR</strong>)
            </div>
            <div className="flex flex-wrap gap-3">
              {SUPPORTED_METHOD_OPTIONS.map((opt) => (
                <label key={opt.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={supportedMethods.includes(opt.id)}
                    onChange={() => toggleMethod(opt.id)}
                    className="accent-[#07834B]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCredentials()}
                className="px-4 py-2 bg-[#0B2D5C] hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Credentials'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCredentials({ enabled: true, mode })}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{mode === 'live' ? 'Enable Live Mode' : 'Enable Test Mode'}</span>
              </button>
            </div>
            {(config.hasKeyId || config.hasKeySecret) && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Stored Secrets</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Webhook Endpoint & Logs */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-sm font-bold text-[#0B2D5C] flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[#07834B]" />
              <span>Webhook Endpoint &amp; Verification Log</span>
            </h4>
            <button
              type="button"
              onClick={loadWebhookLogs}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              title="Refresh webhook logs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="font-semibold text-slate-700">Razorpay Webhook URL</div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={config.webhookEndpointUrl}
                className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Subscribe to <code>payment.captured</code>, <code>order.paid</code>, and{' '}
              <code>payment.failed</code> in Razorpay Dashboard. Server verifies raw payload HMAC-SHA256 signatures and deduplicates retries automatically.
            </p>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-xs font-bold text-slate-700">Recent Webhook Events</div>
            {webhookLogs.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                No Razorpay webhook deliveries received yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {webhookLogs.slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-lg border border-slate-200 text-[11px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="font-mono text-[#0B2D5C]">{log.eventType}</span>
                      <span
                        className={
                          log.signatureValid
                            ? log.duplicateIgnored
                              ? 'text-slate-500'
                              : 'text-[#07834B]'
                            : 'text-rose-600'
                        }
                      >
                        {!log.signatureValid
                          ? 'Invalid Signature'
                          : log.duplicateIgnored
                          ? 'Duplicate Ignored'
                          : 'Verified'}
                      </span>
                    </div>
                    <div className="text-slate-500 flex justify-between">
                      <span>{log.relatedTransactionId || log.razorpayPaymentId || log.eventId}</span>
                      <span>{new Date(log.receivedAt).toLocaleString('en-IN')}</span>
                    </div>
                    {log.errorMessage && (
                      <div className="text-rose-600">{log.errorMessage}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clear Secrets Confirm Modal */}
      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <h4 className="text-sm font-bold text-slate-900">Clear Stored Razorpay Secrets?</h4>
            <p className="text-xs text-slate-600">
              This removes encrypted Razorpay credentials from the database and disables Razorpay Checkout until new keys are saved.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCredentials({ clearSecrets: true, enabled: false })}
                className="px-3.5 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer"
              >
                Clear Secrets
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
