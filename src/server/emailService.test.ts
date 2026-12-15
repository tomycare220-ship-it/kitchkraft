import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  getEmailConnectionStatus,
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
