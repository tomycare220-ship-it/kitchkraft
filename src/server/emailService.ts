import nodemailer from 'nodemailer';
import {
  EmailConnectionStatus,
  InquiryEmailPayloadSnapshot,
  Order,
  OrderEmailNotification,
  OrderStatus,
  WebsiteSettings,
} from '../types';
import {
  buildInquiryNotificationEmail,
  buildTestInquiryEmail,
  validateRecipientEmail,
} from '../utils/inquiryEmail.ts';

function escapeHtml(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getStatusEmailCopy(
  status: OrderStatus,
  order: Order,
  note?: string
): { subject: string; headline: string; intro: string } {
  const orderRef = order.orderNumber;
  switch (status) {
    case 'Confirmed':
      return {
        subject: `Order Confirmed — ${orderRef} | KitchKraft Industries`,
        headline: 'Your Order Has Been Confirmed',
        intro:
          'Thank you for choosing KitchKraft Industries Pvt. Ltd. Your commercial kitchen equipment order is officially confirmed and scheduled with our factory production desk.',
      };
    case 'Processing':
      return {
        subject: `Order In Fabrication & Assembly — ${orderRef} | KitchKraft Industries`,
        headline: 'Your Order Is In Fabrication & Quality Inspection',
        intro:
          'Our production engineers are actively fabricating, assembling, and quality-testing your equipment at our manufacturing facility.',
      };
    case 'Dispatched':
      return {
        subject: `Order Dispatched — ${orderRef}${order.trackingNumber ? ` (Tracking: ${order.trackingNumber})` : ''} | KitchKraft Industries`,
        headline: 'Your Order Has Been Dispatched',
        intro: `Your commercial equipment shipment has left our factory via ${order.trackingCourier || 'our insured surface logistics partner'}.${
          order.trackingNumber ? ` Use docket/tracking number ${order.trackingNumber} to track your consignment.` : ''
        }`,
      };
    case 'Delivered':
      return {
        subject: `Order Delivered — ${orderRef} | KitchKraft Industries`,
        headline: 'Your Order Has Been Delivered',
        intro:
          'We are pleased to confirm that your order has been delivered. Our commissioning and technical support team is available if you need installation assistance or warranty registration.',
      };
    case 'Cancelled':
      return {
        subject: `Order Cancelled — ${orderRef} | KitchKraft Industries`,
        headline: 'Order Cancellation Notice',
        intro:
          note?.trim() ||
          'Your order has been marked as cancelled by our operations desk. Please contact our sales desk if you have any questions or would like to place a revised order.',
      };
    case 'Refunded':
      return {
        subject: `Refund Processed — ${orderRef} | KitchKraft Industries`,
        headline: 'Order Refund Processed',
        intro:
          note?.trim() ||
          'Your refund for this order has been processed by our accounts department. Please allow standard banking settlement time for the credit to reflect.',
      };
    case 'Payment Approved':
      return {
        subject: `Payment Verified & Approved — ${orderRef} | KitchKraft Industries`,
        headline: 'Payment Received & Verified',
        intro:
          'Your payment proof has been verified against our bank statement and your GST Tax Invoice is now ready in your customer portal.',
      };
    default:
      return {
        subject: `Order Status Update (${status}) — ${orderRef} | KitchKraft Industries`,
        headline: `Order Status Updated: ${status}`,
        intro: `The status of your order ${orderRef} has been updated to "${status}".`,
      };
  }
}

export function buildOrderStatusEmailPayload(params: {
  order: Order;
  status: OrderStatus;
  settings: WebsiteSettings;
  note?: string;
}): { subject: string; bodyText: string; bodyHtml: string } {
  const { order, status, settings, note } = params;
  const copy = getStatusEmailCopy(status, order, note);
  const companyName = settings.companyName || 'KitchKraft Industries Pvt. Ltd.';
  const supportPhone = settings.phone || '+91 94318 89552';
  const supportEmail = settings.email || 'officekitchkraft@gmail.com';
  const customerName = order.customer.fullName || 'Valued Customer';
  const formattedTotal = `₹${Number(order.netPayable || 0).toLocaleString('en-IN')}`;
  const itemLines = order.items.map(
    (item) => `• ${item.name} (${item.sku}) × ${item.quantity} — ₹${Number(item.totalAmount || 0).toLocaleString('en-IN')}`
  );

  const logisticsLines: string[] = [];
  if (order.trackingCourier) logisticsLines.push(`Logistics Partner: ${order.trackingCourier}`);
  if (order.trackingNumber) logisticsLines.push(`Tracking / LR Number: ${order.trackingNumber}`);
  if (order.estimatedDeliveryDate) logisticsLines.push(`Estimated Delivery: ${order.estimatedDeliveryDate}`);

  const bodyText = [
    `Dear ${customerName},`,
    '',
    copy.headline,
    copy.intro,
    '',
    `Order Number: ${order.orderNumber}`,
    `Current Status: ${status}`,
    `Order Total (Incl. GST): ${formattedTotal}`,
    ...(logisticsLines.length > 0 ? ['', ...logisticsLines] : []),
    ...(note?.trim() ? ['', `Operations Note: ${note.trim()}`] : []),
    '',
    'Order Items:',
    ...itemLines,
    '',
    `For assistance, contact ${companyName} at ${supportPhone} or ${supportEmail}.`,
    '',
    `Regards,`,
    `${companyName} — Order Fulfillment Desk`,
  ].join('\n');

  const safeItemsHtml = order.items
    .map(
      (item) =>
        `<tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(item.name)}<br/><span style="font-size:11px;color:#64748b;">SKU: ${escapeHtml(item.sku)}</span></td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font-size:13px;color:#334155;">${escapeHtml(String(item.quantity))}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;font-weight:600;color:#0f172a;">₹${escapeHtml(Number(item.totalAmount || 0).toLocaleString('en-IN'))}</td>
        </tr>`
    )
    .join('');

  const logisticsHtml =
    logisticsLines.length > 0
      ? `<div style="margin:16px 0;padding:12px 14px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:13px;color:#1e3a8a;">
          ${order.trackingCourier ? `<div><strong>Logistics Partner:</strong> ${escapeHtml(order.trackingCourier)}</div>` : ''}
          ${order.trackingNumber ? `<div><strong>Tracking / LR Number:</strong> <span style="font-family:monospace;">${escapeHtml(order.trackingNumber)}</span></div>` : ''}
          ${order.estimatedDeliveryDate ? `<div><strong>Estimated Delivery:</strong> ${escapeHtml(order.estimatedDeliveryDate)}</div>` : ''}
        </div>`
      : '';

  const noteHtml = note?.trim()
    ? `<div style="margin:14px 0;padding:10px 14px;background:#f8fafc;border-left:3px solid #1e3a8a;font-size:13px;color:#334155;"><strong>Operations Note:</strong> ${escapeHtml(note.trim())}</div>`
    : '';

  const bodyHtml = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
      <div style="background:#0f172a;padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#93c5fd;font-weight:700;">${escapeHtml(companyName)}</div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">${escapeHtml(copy.headline)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;color:#334155;">Dear <strong>${escapeHtml(customerName)}</strong>,</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(copy.intro)}</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin:16px 0;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;">
          <div><strong>Order #:</strong> <span style="font-family:monospace;">${escapeHtml(order.orderNumber)}</span></div>
          <div><strong>Status:</strong> <span style="color:#1e3a8a;font-weight:700;">${escapeHtml(status)}</span></div>
          <div><strong>Total Payable:</strong> ${escapeHtml(formattedTotal)}</div>
        </div>
        ${logisticsHtml}
        ${noteHtml}
        <table style="width:100%;border-collapse:collapse;margin-top:16px;">
          <thead>
            <tr style="background:#f8fafc;border-bottom:1px solid #cbd5e1;">
              <th style="padding:8px 10px;text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;">Equipment</th>
              <th style="padding:8px 10px;text-align:center;font-size:11px;text-transform:uppercase;color:#64748b;">Qty</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;text-transform:uppercase;color:#64748b;">Amount</th>
            </tr>
          </thead>
          <tbody>${safeItemsHtml}</tbody>
        </table>
      </div>
      <div style="background:#f8fafc;padding:16px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        Need help? Reach us at <strong>${escapeHtml(supportPhone)}</strong> or <strong>${escapeHtml(supportEmail)}</strong>.
      </div>
    </div>
  </body>
</html>`;

  return { subject: copy.subject, bodyText, bodyHtml };
}

export function isSmtpConfigured(): boolean {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return Boolean(host && user && pass);
}

export async function sendOrderStatusEmail(params: {
  order: Order;
  status: OrderStatus;
  settings: WebsiteSettings;
  triggeredBy: string;
  note?: string;
}): Promise<OrderEmailNotification> {
  const { order, status, settings, triggeredBy, note } = params;
  const recipientEmail = (order.customer?.email || '').trim();
  const recipientName = (order.customer?.fullName || 'Valued Customer').trim();
  const { subject, bodyText, bodyHtml } = buildOrderStatusEmailPayload({
    order,
    status,
    settings,
    note,
  });

  const baseRecord: OrderEmailNotification = {
    id: `eml-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    status,
    recipientEmail: recipientEmail || 'no-email-on-file',
    recipientName,
    subject,
    bodyText,
    sentAt: new Date().toISOString(),
    triggeredBy,
    deliveryStatus: 'Logged (SMTP Not Configured)',
  };

  if (!recipientEmail || !recipientEmail.includes('@')) {
    return {
      ...baseRecord,
      deliveryStatus: 'Failed',
      errorMessage: 'Customer email address is missing or invalid.',
    };
  }

  if (!isSmtpConfigured()) {
    return baseRecord;
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    const fromAddress =
      (process.env.SMTP_FROM || '').trim() ||
      `KitchKraft Industries <${settings.email || process.env.SMTP_USER!.trim()}>`;

    const info = await transporter.sendMail({
      from: fromAddress,
      to: recipientEmail,
      subject,
      text: bodyText,
      html: bodyHtml,
    });

    return {
      ...baseRecord,
      deliveryStatus: 'Sent',
      providerMessageId: info.messageId,
    };
  } catch (err: any) {
    return {
      ...baseRecord,
      deliveryStatus: 'Failed',
      errorMessage: err?.message || 'SMTP delivery failed.',
    };
  }
}

function allowUnauthenticatedSmtp(): boolean {
  return (process.env.SMTP_ALLOW_NO_AUTH || '').trim().toLowerCase() === 'true';
}

export function isInquiryEmailTransportConfigured(): boolean {
  const host = (process.env.SMTP_HOST || '').trim();
  if (!host) return false;
  if (allowUnauthenticatedSmtp()) return true;
  return isSmtpConfigured();
}

function resolveSmtpFromAddress(settings?: WebsiteSettings): string {
  const envFrom = (process.env.SMTP_FROM || '').trim();
  if (envFrom) return envFrom;
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const companyEmail = (settings?.email || smtpUser || 'officekitchkraft@gmail.com').trim();
  return `KitchKraft Industries <${companyEmail}>`;
}

export function getEmailConnectionStatus(settings?: WebsiteSettings): EmailConnectionStatus {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587) || 587;
  const configured = isInquiryEmailTransportConfigured();
  const fromAddress = resolveSmtpFromAddress(settings);

  if (configured) {
    return {
      configured: true,
      provider: 'SMTP',
      host,
      port,
      fromAddress,
      statusLabel: 'Connected (SMTP Configured)',
      detail: `Server-side SMTP relay ready via ${host}:${port}. Emails are dispatched directly from the backend.`,
    };
  }

  return {
    configured: false,
    provider: 'SMTP (Not Configured)',
    host: host || undefined,
    port,
    fromAddress,
    statusLabel: 'SMTP Credentials Pending',
    detail:
      'Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in server environment variables to enable live email delivery. Inquiries will still be saved to the database and failed email attempts can be retried once SMTP is configured.',
  };
}

function createRealSmtpTransporter() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587) || 587;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure =
    secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user && pass ? { auth: { user, pass } } : {}),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

export async function sendCustomerPasswordResetEmail(params: {
  recipientEmail: string;
  recipientName: string;
  code: string;
  settings?: WebsiteSettings;
}): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const emailCheck = validateRecipientEmail(params.recipientEmail);
  if (!emailCheck.valid) {
    return { sent: false, error: emailCheck.error || 'Customer email address is invalid.' };
  }
  if (!isInquiryEmailTransportConfigured()) {
    return {
      sent: false,
      error: 'Password reset email is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS on the server.',
    };
  }

  const name = escapeHtml(params.recipientName || 'Customer');
  const code = escapeHtml(params.code);
  const subject = 'Your KitchKraft password reset code';
  const bodyText = [
    `Hello ${params.recipientName || 'Customer'},`,
    '',
    `Your password reset code is ${params.code}.`,
    'This code expires in 15 minutes and can only be used once.',
    'If you did not request this change, you can ignore this email.',
    '',
    'KitchKraft Industries',
  ].join('\n');

  try {
    const info = await createRealSmtpTransporter().sendMail({
      from: resolveSmtpFromAddress(params.settings),
      to: emailCheck.normalized,
      subject,
      text: bodyText,
      html: `<p>Hello ${name},</p><p>Your password reset code is <strong>${code}</strong>.</p><p>This code expires in 15 minutes and can only be used once.</p><p>If you did not request this change, you can ignore this email.</p><p>KitchKraft Industries</p>`,
    });
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    return {
      sent: false,
      error: error instanceof Error ? error.message : 'SMTP delivery failed.',
    };
  }
}

export interface EmailSendResult {
  sent: boolean;
  provider: string;
  subject: string;
  recipientEmail: string;
  messageId?: string;
  error?: string;
}

export async function sendInquiryNotificationEmail(params: {
  inquiry: InquiryEmailPayloadSnapshot;
  recipientEmail: string;
  settings?: WebsiteSettings;
}): Promise<EmailSendResult> {
  const { inquiry, settings } = params;
  const emailCheck = validateRecipientEmail(params.recipientEmail);
  const payload = buildInquiryNotificationEmail({
    inquiry,
    companyName: settings?.companyName,
    companyPhone: settings?.phone,
    companyEmail: settings?.email,
  });

  if (!emailCheck.valid) {
    return {
      sent: false,
      provider: 'SMTP',
      subject: payload.subject,
      recipientEmail: String(params.recipientEmail || ''),
      error: emailCheck.error || 'Recipient notification email is invalid.',
    };
  }

  if (!isInquiryEmailTransportConfigured()) {
    return {
      sent: false,
      provider: 'SMTP (Not Configured)',
      subject: payload.subject,
      recipientEmail: emailCheck.normalized,
      error:
        'Backend SMTP server credentials are not configured (SMTP_HOST, SMTP_USER, SMTP_PASS). Inquiry was saved safely and can be retried after SMTP setup.',
    };
  }

  try {
    const transporter = createRealSmtpTransporter();
    const info = await transporter.sendMail({
      from: resolveSmtpFromAddress(settings),
      to: emailCheck.normalized,
      replyTo: payload.replyTo,
      subject: payload.subject,
      text: payload.bodyText,
      html: payload.bodyHtml,
    });

    return {
      sent: true,
      provider: 'SMTP',
      subject: payload.subject,
      recipientEmail: emailCheck.normalized,
      messageId: info.messageId,
    };
  } catch (err: any) {
    return {
      sent: false,
      provider: 'SMTP',
      subject: payload.subject,
      recipientEmail: emailCheck.normalized,
      error: err?.message || 'SMTP provider rejected or failed to deliver the inquiry email.',
    };
  }
}

export async function sendTestInquiryNotificationEmail(params: {
  recipientEmail: string;
  triggeredBy: string;
  settings?: WebsiteSettings;
}): Promise<EmailSendResult> {
  const emailCheck = validateRecipientEmail(params.recipientEmail);
  const payload = buildTestInquiryEmail({
    recipientEmail: emailCheck.valid ? emailCheck.normalized : String(params.recipientEmail || ''),
    triggeredBy: params.triggeredBy,
    companyName: params.settings?.companyName,
  });

  if (!emailCheck.valid) {
    return {
      sent: false,
      provider: 'SMTP',
      subject: payload.subject,
      recipientEmail: String(params.recipientEmail || ''),
      error: emailCheck.error || 'Recipient email address is invalid.',
    };
  }

  if (!isInquiryEmailTransportConfigured()) {
    return {
      sent: false,
      provider: 'SMTP (Not Configured)',
      subject: payload.subject,
      recipientEmail: emailCheck.normalized,
      error:
        'Backend SMTP server is not configured. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in server environment variables before sending live emails.',
    };
  }

  try {
    const transporter = createRealSmtpTransporter();
    const info = await transporter.sendMail({
      from: resolveSmtpFromAddress(params.settings),
      to: emailCheck.normalized,
      subject: payload.subject,
      text: payload.bodyText,
      html: payload.bodyHtml,
    });

    return {
      sent: true,
      provider: 'SMTP',
      subject: payload.subject,
      recipientEmail: emailCheck.normalized,
      messageId: info.messageId,
    };
  } catch (err: any) {
    return {
      sent: false,
      provider: 'SMTP',
      subject: payload.subject,
      recipientEmail: emailCheck.normalized,
      error: err?.message || 'SMTP provider failed to deliver the test email.',
    };
  }
}

