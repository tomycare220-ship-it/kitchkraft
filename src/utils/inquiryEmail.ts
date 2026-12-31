import { InquiryEmailPayloadSnapshot, InquiryEmailSettings } from '../types';

export const DEFAULT_INQUIRY_RECIPIENT_EMAIL = 'kitchkraftindustries@gmail.com';

export const DEFAULT_INQUIRY_EMAIL_SETTINGS: InquiryEmailSettings = {
  enabled: true,
  recipientEmail: DEFAULT_INQUIRY_RECIPIENT_EMAIL,
};

const EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function sanitizeEmailHeaderValue(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeEmailHtml(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateRecipientEmail(email: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof email !== 'string') {
    return { valid: false, normalized: '', error: 'Notification email address is required.' };
  }
  if (/[\r\n]/.test(email)) {
    return {
      valid: false,
      normalized: '',
      error: 'Email address contains invalid newline characters.',
    };
  }
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Notification email address is required.' };
  }
  if (normalized.length > 254) {
    return { valid: false, normalized: '', error: 'Email address exceeds maximum length.' };
  }
  if (!EMAIL_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a valid email address (for example, kitchkraftindustries@gmail.com).',
    };
  }
  return { valid: true, normalized };
}

export function normalizeInquiryEmailSettings(
  input?: Partial<InquiryEmailSettings> | null,
  fallback: InquiryEmailSettings = DEFAULT_INQUIRY_EMAIL_SETTINGS
): InquiryEmailSettings {
  const safeFallbackEmail = validateRecipientEmail(fallback?.recipientEmail).valid
    ? fallback.recipientEmail.trim().toLowerCase()
    : DEFAULT_INQUIRY_RECIPIENT_EMAIL;

  const candidateEmail =
    typeof input?.recipientEmail === 'string'
      ? validateRecipientEmail(input.recipientEmail)
      : null;

  return {
    enabled: typeof input?.enabled === 'boolean' ? input.enabled : Boolean(fallback.enabled),
    recipientEmail: candidateEmail?.valid ? candidateEmail.normalized : safeFallbackEmail,
    updatedAt: typeof input?.updatedAt === 'string' ? input.updatedAt : fallback.updatedAt,
    updatedBy: typeof input?.updatedBy === 'string' ? input.updatedBy : fallback.updatedBy,
  };
}

export function validateAndUpdateInquiryEmailSettings(
  updates: Partial<InquiryEmailSettings>,
  current: InquiryEmailSettings = DEFAULT_INQUIRY_EMAIL_SETTINGS
): { valid: boolean; errors: string[]; sanitized: InquiryEmailSettings } {
  const errors: string[] = [];
  let recipientEmail = current.recipientEmail || DEFAULT_INQUIRY_RECIPIENT_EMAIL;

  if (updates.recipientEmail !== undefined) {
    const emailCheck = validateRecipientEmail(updates.recipientEmail);
    if (!emailCheck.valid) {
      errors.push(emailCheck.error || 'Invalid notification email address.');
    } else {
      recipientEmail = emailCheck.normalized;
    }
  } else {
    const currentCheck = validateRecipientEmail(recipientEmail);
    if (!currentCheck.valid) {
      recipientEmail = DEFAULT_INQUIRY_RECIPIENT_EMAIL;
    } else {
      recipientEmail = currentCheck.normalized;
    }
  }

  const enabled =
    typeof updates.enabled === 'boolean' ? updates.enabled : Boolean(current.enabled);

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      enabled,
      recipientEmail,
      updatedAt: current.updatedAt,
      updatedBy: current.updatedBy,
    },
  };
}

export function formatSubmissionDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  try {
    return `${parsed.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })} IST`;
  } catch {
    return parsed.toISOString();
  }
}

export function buildInquiryNotificationEmail(params: {
  inquiry: InquiryEmailPayloadSnapshot;
  companyName?: string;
  companyPhone?: string;
  companyEmail?: string;
}): { subject: string; replyTo?: string; bodyText: string; bodyHtml: string } {
  const { inquiry } = params;
  const companyName = sanitizeEmailHeaderValue(
    params.companyName || 'KitchKraft Industries Pvt. Ltd.'
  );
  const companyPhone = sanitizeEmailHeaderValue(params.companyPhone || '+91 94318 89552');
  const companyEmail = sanitizeEmailHeaderValue(
    params.companyEmail || DEFAULT_INQUIRY_RECIPIENT_EMAIL
  );

  const safeCustomerName = sanitizeEmailHeaderValue(inquiry.customerName) || 'Website Visitor';
  // Primary subject per KitchKraft brand spec. Product-specific enquiries keep the same
  // prefix and append the product name so the sales desk can triage instantly.
  const safeProductName = sanitizeEmailHeaderValue(inquiry.productOrService || '');
  const subject = `New Product Enquiry – Kitchkraft${safeProductName ? ` – ${safeProductName}` : ''}`;
  const formattedTime = formatSubmissionDateTime(inquiry.submittedAt);
  const customerEmailValidation = validateRecipientEmail(inquiry.email);

  // "Service table" — one structured row per customer/service field the enquiry form
  // captures. Missing optional values are shown as "—" so the sales desk can clearly
  // see what the customer did not fill in.
  const serviceRows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Inquiry ID', value: inquiry.inquiryId, mono: true },
    { label: 'Customer Name', value: inquiry.customerName || '—' },
    { label: 'Company / Business Name', value: inquiry.companyName?.trim() || '—' },
    { label: 'Email Address', value: inquiry.email || '—' },
    { label: 'Mobile Number', value: inquiry.phone || '—', mono: true },
    { label: 'City / Location', value: inquiry.city?.trim() || '—' },
    { label: 'Product / Service Interest', value: inquiry.productOrService?.trim() || '—' },
    { label: 'Quantity', value: inquiry.quantity?.trim() || '—' },
    { label: 'Submission Date & Time', value: formattedTime },
  ];

  const detailRows = serviceRows;
  // Extra rows only if present (kept separate from the primary service table)
  const extraRows: Array<{ label: string; value: string; mono?: boolean }> = [];
  if (inquiry.subject?.trim()) {
    extraRows.push({ label: 'Inquiry Subject', value: inquiry.subject.trim() });
  }
  if (inquiry.source?.trim()) {
    extraRows.push({ label: 'Enquiry Source', value: inquiry.source.trim() });
  }

  const bodyText = [
    `${companyName.toUpperCase()} — NEW PRODUCT ENQUIRY`,
    '====================================================',
    '',
    'SERVICE ENQUIRY TABLE:',
    ...detailRows.map((row) => `${row.label}: ${row.value}`),
    '',
    ...(extraRows.length ? [...extraRows.map((row) => `${row.label}: ${row.value}`), ''] : []),
    '',
    'Complete Message:',
    '----------------------------------------------------',
    inquiry.message || '(No additional message provided)',
    '----------------------------------------------------',
    '',
    `This automated alert was triggered from the official ${companyName} Contact Us Inquiry Form.`,
    `Official Desk: ${companyPhone} | ${companyEmail}`,
  ].join('\n');

  const renderRowsHtml = (rows: Array<{ label: string; value: string; mono?: boolean }>) =>
    rows
    .map(
      (row) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;width:38%;font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.04em;background:#f8fafc;">
            ${escapeEmailHtml(row.label)}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;font-weight:600;${
            row.mono ? "font-family:'JetBrains Mono',ui-monospace,monospace;" : ''
          }">
            ${escapeEmailHtml(row.value)}
          </td>
        </tr>`
    )
    .join('');

  const serviceRowsHtml = renderRowsHtml(detailRows);
  const extraRowsHtml = extraRows.length ? renderRowsHtml(extraRows) : '';

  const safeMessageHtml = escapeEmailHtml(inquiry.message || '(No additional message provided)').replace(
    /\r?\n/g,
    '<br/>'
  );

  const bodyHtml = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:14px;border:1px solid #cbd5e1;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
      <div style="background:linear-gradient(135deg,#0B2D5C 0%,#07834B 100%);padding:22px 26px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#a7f3d0;font-weight:800;">
          ${escapeEmailHtml(companyName)}
        </div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;font-weight:800;">
          New Product Enquiry Received
        </h1>
        <p style="margin:6px 0 0;font-size:12px;color:#e2e8f0;">
          Direct Contact Us Inquiry Alert &bull; Ref: <span style="font-family:monospace;font-weight:700;">${escapeEmailHtml(inquiry.inquiryId)}</span>
        </p>
      </div>

      <div style="padding:24px 26px;">
        <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#334155;">
          A new customer inquiry has been submitted through the official <strong>${escapeEmailHtml(companyName)}</strong> website Contact Us form. All submitted details are listed below:
        </p>

        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#475569;margin:0 0 8px;">Service Enquiry Table</div>
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
          <tbody>
            ${serviceRowsHtml}
          </tbody>
        </table>
        ${extraRowsHtml ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;margin-top:10px;"><tbody>${extraRowsHtml}</tbody></table>` : ''}

        <div style="margin-top:18px;border:1px solid #cbd5e1;border-left:4px solid #07834B;border-radius:10px;background:#f8fafc;padding:14px 16px;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#065f46;margin-bottom:8px;">
            Complete Customer Message
          </div>
          <div style="font-size:13px;line-height:1.65;color:#1e293b;">
            ${safeMessageHtml}
          </div>
        </div>
      </div>

      <div style="background:#f8fafc;padding:14px 26px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <span>Automated Inquiry Notification &bull; ${escapeEmailHtml(companyName)}</span>
        <span>${escapeEmailHtml(companyPhone)} &bull; ${escapeEmailHtml(companyEmail)}</span>
      </div>
    </div>
  </body>
</html>`;

  return {
    subject,
    replyTo: customerEmailValidation.valid ? customerEmailValidation.normalized : undefined,
    bodyText,
    bodyHtml,
  };
}

export function buildTestInquiryEmail(params: {
  recipientEmail: string;
  triggeredBy: string;
  companyName?: string;
}): { subject: string; bodyText: string; bodyHtml: string } {
  const companyName = sanitizeEmailHeaderValue(
    params.companyName || 'KitchKraft Industries Pvt. Ltd.'
  );
  const nowIso = new Date().toISOString();
  const formattedTime = formatSubmissionDateTime(nowIso);
  const subject = `TEST EMAIL – KITCHKRAFT INQUIRY NOTIFICATIONS`;

  const bodyText = [
    `${companyName.toUpperCase()} — INQUIRY EMAIL NOTIFICATION TEST`,
    '',
    'This is a live test email sent from Super Admin → Website Management → Contact Us Page → Inquiry Email Settings.',
    '',
    `Active Recipient Email: ${params.recipientEmail}`,
    `Triggered By: ${params.triggeredBy}`,
    `Sent At: ${formattedTime}`,
    '',
    'Your website Contact Us inquiry form is connected to this notification recipient.',
  ].join('\n');

  const bodyHtml = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;border:1px solid #cbd5e1;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#0B2D5C 0%,#07834B 100%);padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#a7f3d0;font-weight:800;">
          ${escapeEmailHtml(companyName)}
        </div>
        <h1 style="margin:6px 0 0;font-size:18px;font-weight:800;">
          Inquiry Email Connection Test Successful
        </h1>
      </div>
      <div style="padding:22px 24px;font-size:13px;line-height:1.6;color:#334155;">
        <p style="margin:0 0 12px;">
          This live test message confirms that automatic email notifications for the <strong>Contact Us Inquiry Form</strong> are configured and able to deliver messages to this mailbox.
        </p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:12px;">
          <div><strong>Recipient:</strong> ${escapeEmailHtml(params.recipientEmail)}</div>
          <div><strong>Triggered By:</strong> ${escapeEmailHtml(params.triggeredBy)}</div>
          <div><strong>Timestamp:</strong> ${escapeEmailHtml(formattedTime)}</div>
        </div>
      </div>
    </div>
  </body>
</html>`;

  return { subject, bodyText, bodyHtml };
}
