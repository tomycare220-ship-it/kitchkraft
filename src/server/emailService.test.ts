import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  buildInquiryCustomerConfirmationEmail,
  classifySmtpError,
  extractEmailAddress,
  getEmailConnectionStatus,
  getSmtpDiagnostics,
  resolveSmtpConfig,
  sendCustomerPasswordResetEmail,
  sendInquiryNotificationEmail,
  sendTestInquiryNotificationEmail,
} from './emailService';

function startLocalSmtpCaptureServer(): Promise<{
  port: number;
  received: Array<{ rcptTo: string[]; data: string }>;
  close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    const received: Array<{ rcptTo: string[]; data: string }> = [];
    const server = net.createServer((socket) => {
      let inData = false;
      let currentRcpt: string[] = [];
      let dataBuf = '';
      let lineBuf = '';

      socket.write('220 local-test-smtp ESMTP\r\n');

      socket.on('data', (chunk) => {
        lineBuf += chunk.toString('utf8');
        while (lineBuf.includes('\r\n')) {
          const idx = lineBuf.indexOf('\r\n');
          const line = lineBuf.slice(0, idx);
          lineBuf = lineBuf.slice(idx + 2);

          if (inData) {
            if (line === '.') {
              inData = false;
              received.push({ rcptTo: [...currentRcpt], data: dataBuf });
              currentRcpt = [];
              dataBuf = '';
              socket.write('250 2.0.0 OK queued as local-msg-001\r\n');
            } else {
              dataBuf += line + '\r\n';
            }
            continue;
          }

          const upper = line.toUpperCase();
          if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
            socket.write('250-local-test-smtp\r\n250 OK\r\n');
          } else if (upper.startsWith('MAIL FROM:')) {
            socket.write('250 2.1.0 Sender OK\r\n');
          } else if (upper.startsWith('RCPT TO:')) {
            currentRcpt.push(line.slice(8).trim());
            socket.write('250 2.1.5 Recipient OK\r\n');
          } else if (upper === 'DATA') {
            inData = true;
            socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          } else if (upper === 'QUIT') {
            socket.write('221 Bye\r\n');
            socket.end();
          } else {
            socket.write('250 OK\r\n');
          }
        }
      });
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        port: addr.port,
        received,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

test('emailService never fakes delivery when SMTP credentials are not configured', async () => {
  const prevHost = process.env.SMTP_HOST;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevAllow = process.env.SMTP_ALLOW_NO_AUTH;

  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SMTP_ALLOW_NO_AUTH;

  try {
    const status = getEmailConnectionStatus();
    assert.equal(status.configured, false);

    const res = await sendInquiryNotificationEmail({
      recipientEmail: 'officekitchkraft@gmail.com',
      inquiry: {
        inquiryId: 'lead-unconf-1',
        customerName: 'Test Buyer',
        phone: '9999988888',
        email: 'buyer@example.com',
        message: 'Need 3-burner range',
        submittedAt: new Date().toISOString(),
      },
    });
    assert.equal(res.sent, false);
    assert.ok(res.error && res.error.includes('SMTP'));
    // Actionable classification so the API + UI can state exactly why email did not send
    assert.equal(res.errorCode, 'smtp_not_configured');
    assert.equal(res.retryable, false);

    const reset = await sendCustomerPasswordResetEmail({
      recipientEmail: 'buyer@example.com',
      recipientName: 'Test Buyer',
      code: '123456',
    });
    assert.equal(reset.sent, false);
    assert.ok(reset.error && reset.error.includes('SMTP'));
  } finally {
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost;
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;
    if (prevAllow !== undefined) process.env.SMTP_ALLOW_NO_AUTH = prevAllow;
  }
});

test('resolveSmtpConfig reports exactly which SMTP env vars are missing', () => {
  const prevHost = process.env.SMTP_HOST;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevAllow = process.env.SMTP_ALLOW_NO_AUTH;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SMTP_ALLOW_NO_AUTH;
  try {
    const config = resolveSmtpConfig();
    assert.equal(config.configured, false);
    assert.ok(config.missing.includes('SMTP_HOST'));
    assert.ok(config.missing.includes('SMTP_USER'));
    assert.ok(config.missing.includes('SMTP_PASS'));

    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'kitchkraftindustries@gmail.com';
    process.env.SMTP_PASS = 'app-password';
    const ready = resolveSmtpConfig();
    assert.equal(ready.configured, true);
    assert.deepEqual(ready.missing, []);
    assert.equal(ready.port, 587);
    assert.equal(ready.secure, false);
  } finally {
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost; else delete process.env.SMTP_HOST;
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser; else delete process.env.SMTP_USER;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass; else delete process.env.SMTP_PASS;
    if (prevAllow !== undefined) process.env.SMTP_ALLOW_NO_AUTH = prevAllow; else delete process.env.SMTP_ALLOW_NO_AUTH;
  }
});

test('resolveSmtpConfig uses implicit TLS on port 465 unless SMTP_SECURE overrides it', () => {
  const prevPort = process.env.SMTP_PORT;
  const prevSecure = process.env.SMTP_SECURE;
  const prevHost = process.env.SMTP_HOST;
  try {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_PORT = '465';
    delete process.env.SMTP_SECURE;
    assert.equal(resolveSmtpConfig().secure, true);

    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'true';
    assert.equal(resolveSmtpConfig().secure, true);
  } finally {
    if (prevPort !== undefined) process.env.SMTP_PORT = prevPort; else delete process.env.SMTP_PORT;
    if (prevSecure !== undefined) process.env.SMTP_SECURE = prevSecure; else delete process.env.SMTP_SECURE;
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost; else delete process.env.SMTP_HOST;
  }
});

test('resolveSmtpConfig removes copied spaces from Gmail App Passwords', () => {
  const previous = {
    host: process.env.SMTP_HOST,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  };
  process.env.SMTP_HOST = 'smtp.gmail.com';
  process.env.SMTP_USER = 'kitchkraftindustries@gmail.com';
  process.env.SMTP_PASS = 'abcd efgh ijkl mnop';
  try {
    assert.equal(resolveSmtpConfig().pass, 'abcdefghijklmnop');
  } finally {
    if (previous.host === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = previous.host;
    if (previous.user === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = previous.user;
    if (previous.pass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = previous.pass;
  }
});

test('classifySmtpError maps transport errors to short actionable codes', () => {
  assert.equal(classifySmtpError({ code: 'EAUTH', message: 'Invalid login' }), 'smtp_auth_failed');
  assert.equal(
    classifySmtpError({ message: '535 Username and Password not accepted' }),
    'smtp_auth_failed'
  );
  assert.equal(classifySmtpError({ code: 'ECONNREFUSED' }), 'smtp_connection_refused');
  assert.equal(classifySmtpError({ code: 'ETIMEDOUT' }), 'smtp_timeout');
  assert.equal(classifySmtpError({ code: 'ENOTFOUND' }), 'smtp_host_not_found');
  assert.equal(classifySmtpError({ message: 'self-signed certificate' }), 'smtp_tls_error');
  assert.equal(classifySmtpError({ code: 'EENVELOPE' }), 'smtp_recipient_rejected');
  assert.equal(classifySmtpError({ message: 'mystery' }), 'smtp_send_failed');
  assert.equal(classifySmtpError({ code: 'SMTP (Not Configured)' }), 'smtp_not_configured');
  assert.equal(classifySmtpError({ message: 'Backend SMTP is not configured' }), 'smtp_not_configured');
});

test('sendInquiryNotificationEmail marks invalid recipient as non-retryable with an errorCode', async () => {
  const prevHost = process.env.SMTP_HOST;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevAllow = process.env.SMTP_ALLOW_NO_AUTH;
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_USER = 'user';
  process.env.SMTP_PASS = 'pass';
  delete process.env.SMTP_ALLOW_NO_AUTH;
  try {
    const res = await sendInquiryNotificationEmail({
      recipientEmail: 'not-an-email',
      inquiry: {
        inquiryId: 'lead-bad-rcpt',
        customerName: 'Buyer',
        phone: '9999988888',
        email: 'buyer@example.com',
        message: 'Need a range',
        submittedAt: new Date().toISOString(),
      },
    });
    assert.equal(res.sent, false);
    assert.equal(res.errorCode, 'smtp_invalid_recipient');
    assert.equal(res.retryable, false);
  } finally {
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost; else delete process.env.SMTP_HOST;
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser; else delete process.env.SMTP_USER;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass; else delete process.env.SMTP_PASS;
    if (prevAllow !== undefined) process.env.SMTP_ALLOW_NO_AUTH = prevAllow; else delete process.env.SMTP_ALLOW_NO_AUTH;
  }
});

test('sendInquiryNotificationEmail flags connection failures as retryable', async () => {
  const prevHost = process.env.SMTP_HOST;
  const prevPort = process.env.SMTP_PORT;
  const prevSecure = process.env.SMTP_SECURE;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevAllow = process.env.SMTP_ALLOW_NO_AUTH;
  let connectionAttempts = 0;
  const temporaryFailureServer = net.createServer((socket) => {
    connectionAttempts += 1;
    socket.on('error', () => undefined);
    socket.write('220 local test relay ready\r\n');
    socket.once('data', () => socket.destroy());
  });
  await new Promise<void>((resolve, reject) => {
    temporaryFailureServer.once('error', reject);
    temporaryFailureServer.listen(0, '127.0.0.1', resolve);
  });
  const address = temporaryFailureServer.address() as net.AddressInfo;
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(address.port);
  process.env.SMTP_SECURE = 'false';
  process.env.SMTP_USER = 'user';
  process.env.SMTP_PASS = 'pass';
  delete process.env.SMTP_ALLOW_NO_AUTH;
  try {
    const res = await sendInquiryNotificationEmail({
      recipientEmail: 'kitchkraftindustries@gmail.com',
      inquiry: {
        inquiryId: 'lead-refused',
        customerName: 'Buyer',
        phone: '9999988888',
        email: 'buyer@example.com',
        message: 'Need a range',
        submittedAt: new Date().toISOString(),
      },
    });
    assert.equal(res.sent, false);
    assert.equal(res.retryable, true);
    assert.ok(res.errorCode && res.errorCode !== 'smtp_not_configured');
    assert.equal(connectionAttempts, 3, 'the SMTP sender should retry transient connection resets');
  } finally {
    await new Promise<void>((resolve, reject) => {
      temporaryFailureServer.close((err) => (err ? reject(err) : resolve()));
    });
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost; else delete process.env.SMTP_HOST;
    if (prevPort !== undefined) process.env.SMTP_PORT = prevPort; else delete process.env.SMTP_PORT;
    if (prevSecure !== undefined) process.env.SMTP_SECURE = prevSecure; else delete process.env.SMTP_SECURE;
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser; else delete process.env.SMTP_USER;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass; else delete process.env.SMTP_PASS;
    if (prevAllow !== undefined) process.env.SMTP_ALLOW_NO_AUTH = prevAllow; else delete process.env.SMTP_ALLOW_NO_AUTH;
  }
});

test('buildInquiryCustomerConfirmationEmail contains the required thank-you message and enquiry details', () => {
  const mail = buildInquiryCustomerConfirmationEmail({
    inquiry: {
      inquiryId: 'lead-2026-500',
      customerName: 'Neha Gupta',
      phone: '9876543210',
      email: 'neha@example.com',
      productOrService: 'Four Burner Range',
      quantity: '2 units',
      message: 'Please share price.\nThanks',
      submittedAt: '2026-06-15T10:30:00.000Z',
    },
  });
  assert.ok(mail.subject.startsWith('Thank you for your enquiry'));
  assert.ok(mail.bodyText.includes('Thank you for contacting Kitchkraft. Our team will get back to you shortly.'));
  assert.ok(mail.bodyHtml.includes('Thank you for contacting Kitchkraft. Our team will get back to you shortly.'));
  assert.ok(mail.bodyText.includes('lead-2026-500'));
  assert.ok(mail.bodyText.includes('Quantity: 2 units'));
  assert.ok(mail.bodyHtml.includes('Neha Gupta'));
});

test('extractEmailAddress handles display-name and bare addresses', () => {
  assert.equal(extractEmailAddress('KitchKraft Industries <info@kitchkraft.in>'), 'info@kitchkraft.in');
  assert.equal(extractEmailAddress('INFO@KITCHKRAFT.IN'), 'info@kitchkraft.in');
  assert.equal(extractEmailAddress(''), '');
});

test('getSmtpDiagnostics flags From/User domain mismatch and placeholder-looking passwords', () => {
  const prev = { ...process.env };
  try {
    process.env.SMTP_HOST = 'smtp.titan.email';
    process.env.SMTP_USER = 'info@kitchkraft.in';
    process.env.SMTP_PASS = 'ABcd@#12';
    process.env.SMTP_FROM = 'KitchKraft Industries <kitchkraftindustries@gmail.com>';
    const d = getSmtpDiagnostics();
    assert.equal(d.configured, true);
    assert.equal(d.fromMatchesUser, false);
    assert.equal(d.fromDomainMismatch, true);
    assert.ok(d.warnings.some((w) => /different domain/i.test(w)));
    assert.ok(d.warnings.some((w) => /sample value/i.test(w)));
    assert.ok(!JSON.stringify(d).includes('ABcd@#12'), 'diagnostics must never include the password');
  } finally {
    for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
});

test('emailService delivers real SMTP email over TCP to dynamic recipient and test endpoint', async () => {
  const smtp = await startLocalSmtpCaptureServer();
  const prevHost = process.env.SMTP_HOST;
  const prevPort = process.env.SMTP_PORT;
  const prevSecure = process.env.SMTP_SECURE;
  const prevAllow = process.env.SMTP_ALLOW_NO_AUTH;
  const prevFrom = process.env.SMTP_FROM;

  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_SECURE = 'false';
  process.env.SMTP_ALLOW_NO_AUTH = 'true';
  process.env.SMTP_FROM = 'KitchKraft Desk <noreply@kitchkraft.in>';

  try {
    const status = getEmailConnectionStatus();
    assert.equal(status.configured, true);
    assert.equal(status.host, '127.0.0.1');

    // 1. Send to default recipient officekitchkraft@gmail.com
    const res1 = await sendInquiryNotificationEmail({
      recipientEmail: 'officekitchkraft@gmail.com',
      inquiry: {
        inquiryId: 'lead-smtp-01',
        customerName: 'Aarav Sharma',
        phone: '+91 98765 00001',
        email: 'aarav@hotelroyal.in',
        companyName: 'Hotel Royal Kitchen',
        productOrService: 'Commercial Kitchen Ranges',
        message: 'Need complete kitchen quotation for 80-cover restaurant.',
        submittedAt: '2026-06-15T11:00:00.000Z',
      },
    });
    assert.equal(res1.sent, true);
    assert.ok(res1.messageId);

    // 2. Send to updated recipient email
    const res2 = await sendTestInquiryNotificationEmail({
      recipientEmail: 'updated-desk@kitchkraft.in',
      triggeredBy: 'Super Admin',
    });
    assert.equal(res2.sent, true);
    assert.ok(res2.messageId);

    const reset = await sendCustomerPasswordResetEmail({
      recipientEmail: 'aarav@hotelroyal.in',
      recipientName: 'Aarav Sharma',
      code: '123456',
    });
    assert.equal(reset.sent, true);
    assert.ok(reset.messageId);

    assert.equal(smtp.received.length, 3);
    assert.ok(smtp.received[0].rcptTo.some((r) => r.includes('officekitchkraft@gmail.com')));
    assert.ok(smtp.received[0].data.includes('lead-smtp-01'));
    assert.ok(smtp.received[0].data.includes('Aarav Sharma'));
    assert.ok(smtp.received[1].rcptTo.some((r) => r.includes('updated-desk@kitchkraft.in')));
    assert.ok(smtp.received[2].rcptTo.some((r) => r.includes('aarav@hotelroyal.in')));
    assert.ok(smtp.received[2].data.includes('123456'));
  } finally {
    await smtp.close();
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost;
    else delete process.env.SMTP_HOST;
    if (prevPort !== undefined) process.env.SMTP_PORT = prevPort;
    else delete process.env.SMTP_PORT;
    if (prevSecure !== undefined) process.env.SMTP_SECURE = prevSecure;
    else delete process.env.SMTP_SECURE;
    if (prevAllow !== undefined) process.env.SMTP_ALLOW_NO_AUTH = prevAllow;
    else delete process.env.SMTP_ALLOW_NO_AUTH;
    if (prevFrom !== undefined) process.env.SMTP_FROM = prevFrom;
    else delete process.env.SMTP_FROM;
  }
});
