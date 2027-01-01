import React, { useCallback, useEffect, useState } from 'react';
import {
  Mail,
  Send,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Loader2,
  Power,
  RotateCcw,
} from 'lucide-react';
import {
  EmailConnectionStatus,
  InquiryEmailDeliveryLog,
  InquiryEmailSettings,
} from '../../types';
import { api } from '../../utils/api';
import { DEFAULT_INQUIRY_RECIPIENT_EMAIL, validateRecipientEmail } from '../../utils/inquiryEmail';

interface InquiryEmailSettingsPanelProps {
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const InquiryEmailSettingsPanel: React.FC<InquiryEmailSettingsPanelProps> = ({
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);

  const [savedSettings, setSavedSettings] = useState<InquiryEmailSettings>({
    enabled: true,
    recipientEmail: DEFAULT_INQUIRY_RECIPIENT_EMAIL,
  });
  const [recipientInput, setRecipientInput] = useState(DEFAULT_INQUIRY_RECIPIENT_EMAIL);
  const [enabledInput, setEnabledInput] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<EmailConnectionStatus | null>(null);
  const [logs, setLogs] = useState<InquiryEmailDeliveryLog[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getInquiryEmailSettings();
      setSavedSettings(data.settings);
      setRecipientInput(data.settings.recipientEmail || DEFAULT_INQUIRY_RECIPIENT_EMAIL);
      setEnabledInput(Boolean(data.settings.enabled));
      setConnectionStatus(data.connectionStatus);
      setLogs(data.logs || []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to load Inquiry Email Settings.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const isDirty =
    recipientInput.trim().toLowerCase() !== savedSettings.recipientEmail.trim().toLowerCase() ||
    enabledInput !== savedSettings.enabled;

  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const check = validateRecipientEmail(recipientInput);
    if (!check.valid) {
      setFeedback({
        type: 'error',
        text: check.error || 'Please enter a valid notification email address.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateInquiryEmailSettings({
        recipientEmail: check.normalized,
        enabled: enabledInput,
      });
      setSavedSettings(res.settings);
      setRecipientInput(res.settings.recipientEmail);
      setEnabledInput(res.settings.enabled);
      setConnectionStatus(res.connectionStatus);
      const msg = `Inquiry Email Settings saved. Active recipient: ${res.settings.recipientEmail}`;
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Inquiry Email Settings.';
      setFeedback({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setFeedback(null);
    const check = validateRecipientEmail(recipientInput);
    if (!check.valid) {
      setFeedback({
        type: 'error',
        text: check.error || 'Enter a valid email address before sending a test email.',
      });
      return;
    }

    setTesting(true);
    try {
      const res = await api.sendTestInquiryEmail(check.normalized);
      if (res.connectionStatus) setConnectionStatus(res.connectionStatus);
      if (res.log) {
        setLogs((prev) => [res.log!, ...prev.filter((item) => item.id !== res.log!.id)]);
      }
      if (res.success) {
        const msg =
          res.message || `Test email accepted by SMTP provider for ${check.normalized}.`;
        setFeedback({ type: 'success', text: msg });
        onNotify?.(msg, 'success');
      } else {
        const msg =
          res.error || 'Test email was not accepted by the backend email provider.';
        setFeedback({ type: 'error', text: msg });
        onNotify?.(msg, 'error');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to send test email.';
      setFeedback({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleRetryLog = async (log: InquiryEmailDeliveryLog) => {
    setFeedback(null);
    setRetryingLogId(log.id);
    try {
      const res = await api.retryInquiryEmailLog(log.id, savedSettings.recipientEmail);
      if (res.connectionStatus) setConnectionStatus(res.connectionStatus);
      if (res.log) {
        setLogs((prev) => prev.map((item) => (item.id === res.log!.id ? res.log! : item)));
      }
      if (res.success) {
        const msg = res.message || `Inquiry ${log.inquiryId} email delivered on retry.`;
        setFeedback({ type: 'success', text: msg });
        onNotify?.(msg, 'success');
      } else {
        const msg = res.error || 'Retry failed — email provider did not accept the message.';
        setFeedback({ type: 'error', text: msg });
        onNotify?.(msg, 'error');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to retry inquiry notification email.';
      setFeedback({ type: 'error', text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setRetryingLogId(null);
    }
  };

  return (
    <div
      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs"
      data-testid="inquiry-email-settings-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#07834B]" />
            <span>Inquiry Email Settings (Contact Us Automatic Notification)</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Automatically email every submitted Contact Us inquiry to the active recipient below without modifying the public form or database workflow.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSettings}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          data-testid="inquiry-email-refresh-btn"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#07834B]" />
          <span>Loading Inquiry Email Settings...</span>
        </div>
      ) : (
        <>
          {/* Current Active Recipient & Backend Email Connection Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Current Active Recipient
                </span>
                <span
                  data-testid="inquiry-email-active-state"
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    savedSettings.enabled
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {savedSettings.enabled ? 'ENABLED' : 'DISABLED'}
                </span>
              </div>
              <div
                className="font-mono text-sm font-bold text-slate-900 break-all"
                data-testid="inquiry-email-active-recipient"
              >
                {savedSettings.recipientEmail}
              </div>
              {savedSettings.updatedAt && (
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>
                    Last updated {formatDateTime(savedSettings.updatedAt)}
                    {savedSettings.updatedBy ? ` by ${savedSettings.updatedBy}` : ''}
                  </span>
                </div>
              )}
            </div>

            <div
              className={`p-3.5 rounded-xl border space-y-1 ${
                connectionStatus?.configured
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
              data-testid="inquiry-email-connection-status"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  Email Connection Status
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                    connectionStatus?.configured
                      ? 'bg-emerald-700 text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>{connectionStatus?.statusLabel || 'Checking...'}</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                {connectionStatus?.detail ||
                  'Backend SMTP transport status will appear here.'}
              </p>
              {connectionStatus?.configured && connectionStatus.host && (
                <div className="text-[10px] font-mono text-slate-600">
                  Relay: {connectionStatus.host}:{connectionStatus.port} &bull; From:{' '}
                  {connectionStatus.fromAddress}
                </div>
              )}
              {!connectionStatus?.configured && connectionStatus?.missingEnv && connectionStatus.missingEnv.length > 0 && (
                <div className="text-[10px] text-amber-900 bg-amber-100/70 border border-amber-200 rounded-lg p-2 leading-relaxed" data-testid="inquiry-email-missing-env">
                  <strong>Missing server env vars:</strong>{' '}
                  <span className="font-mono">{connectionStatus.missingEnv.join(', ')}</span>. These are read only from the server
                  environment (never from this panel). Add them to <span className="font-mono">.env</span> on the server
                  {' '}(SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM) and reload the process, then click
                  {' '}<strong>Send Test Email</strong> to verify.
                </div>
              )}
            </div>
          </div>

          {/* Feedback Alert */}
          {feedback && (
            <div
              data-testid="inquiry-email-feedback"
              className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <span className="font-medium leading-relaxed">{feedback.text}</span>
            </div>
          )}

          {/* Super Admin Configuration Form */}
          <form onSubmit={handleSaveChanges} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-7">
                <label
                  htmlFor="inquiry-notification-email-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Notification Recipient Email Address
                </label>
                <input
                  id="inquiry-notification-email-input"
                  data-testid="inquiry-email-recipient-input"
                  type="email"
                  required
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  placeholder="kitchkraftindustries@gmail.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-2 focus:ring-[#07834B] focus:border-[#07834B]"
                />
              </div>

              <div className="md:col-span-5">
                <label className="flex items-center justify-between gap-3 px-3.5 py-2 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                  <span className="flex items-center gap-2 font-semibold text-slate-800">
                    <Power
                      className={`w-4 h-4 ${
                        enabledInput ? 'text-[#07834B]' : 'text-slate-400'
                      }`}
                    />
                    <span>Automatic Email Notifications</span>
                  </span>
                  <input
                    type="checkbox"
                    data-testid="inquiry-email-enabled-toggle"
                    checked={enabledInput}
                    onChange={(e) => setEnabledInput(e.target.checked)}
                    className="w-4 h-4 accent-[#07834B] cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={saving || !isDirty}
                data-testid="inquiry-email-save-btn"
                className="px-4 py-2 rounded-xl bg-[#07834B] hover:bg-[#066d3e] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>

              <button
                type="button"
                disabled={testing}
                onClick={handleSendTestEmail}
                data-testid="inquiry-email-test-btn"
                className="px-4 py-2 rounded-xl bg-[#0F294D] hover:opacity-95 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{testing ? 'Sending Test...' : 'Send Test Email'}</span>
              </button>

              {isDirty && (
                <button
                  type="button"
                  onClick={() => {
                    setRecipientInput(savedSettings.recipientEmail);
                    setEnabledInput(savedSettings.enabled);
                    setFeedback(null);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {/* Delivery Logs & Authorized Retry Queue */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800">
                Recent Inquiry Email Delivery Log ({logs.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Failed deliveries never lose customer inquiries and can be retried here.
              </span>
            </div>

            {logs.length === 0 ? (
              <div className="p-4 text-center border border-dashed border-slate-200 rounded-xl text-slate-500 text-[11px]">
                No Contact Us inquiry emails logged yet. Submit a website inquiry or click{' '}
                <strong>Send Test Email</strong> to verify delivery.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
                      <th className="py-2 px-3 font-bold">Inquiry / Time</th>
                      <th className="py-2 px-3 font-bold">Customer</th>
                      <th className="py-2 px-3 font-bold">Recipient</th>
                      <th className="py-2 px-3 font-bold">Status &amp; Details</th>
                      <th className="py-2 px-3 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.slice(0, 12).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 align-top">
                          <div className="font-mono font-bold text-slate-900">
                            {log.inquiryId}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {formatDateTime(log.lastAttemptAt)}
                          </div>
                        </td>
                        <td className="py-2 px-3 align-top">
                          <div className="font-semibold text-slate-800">
                            {log.customerName}
                          </div>
                          <div className="text-[10px] text-slate-500">{log.customerEmail}</div>
                        </td>
                        <td className="py-2 px-3 align-top font-mono text-slate-700">
                          {log.recipientEmail}
                        </td>
                        <td className="py-2 px-3 align-top">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                              log.status === 'sent'
                                ? 'bg-emerald-100 text-emerald-800'
                                : log.status === 'failed'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {log.status} ({log.attempts}x)
                          </span>
                          {log.error && (
                            <div className="text-[10px] text-red-600 mt-1 max-w-xs leading-snug">
                              {log.error}
                            </div>
                          )}
                          {log.messageId && (
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate max-w-[200px]">
                              ID: {log.messageId}
                            </div>
                          )}
                          {!log.isTest && log.status === 'sent' && log.customerConfirmationStatus && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-slate-500">Customer copy:</span>
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  log.customerConfirmationStatus === 'sent'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : log.customerConfirmationStatus === 'failed'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {log.customerConfirmationStatus === 'sent'
                                  ? 'Sent'
                                    : log.customerConfirmationStatus === 'pending'
                                    ? 'Pending delivery'
                                  : log.customerConfirmationStatus === 'failed'
                                  ? `Failed (${log.customerConfirmationErrorCode || 'unknown'})`
                                  : 'Not attempted'}
                              </span>
                            </div>
                          )}
                          {!log.isTest && log.status !== 'sent' && log.customerConfirmationStatus === 'skipped' && (
                            <div className="mt-1 text-[10px] text-slate-500">
                              Customer copy: not sent (sales-desk email not delivered)
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 align-top text-right">
                          {!log.isTest &&
                          log.payloadSnapshot &&
                          (log.status !== 'sent' ||
                            log.customerConfirmationStatus === 'failed' ||
                            log.customerConfirmationStatus === 'pending') ? (
                            <button
                              type="button"
                              disabled={retryingLogId === log.id}
                              onClick={() => handleRetryLog(log)}
                              data-testid={`inquiry-email-retry-${log.id}`}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {retryingLogId === log.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3 h-3" />
                              )}
                              <span>
                                {log.status === 'sent' ? 'Retry customer copy' : 'Retry'}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
