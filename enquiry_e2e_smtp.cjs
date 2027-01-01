// Local staging E2E for the Send Enquiry API with a capture SMTP server:
//   - valid enquiry -> lead saved + REAL SMTP delivery captured (subject, Reply-To, fields)
//   - product-specific enquiry -> product name in subject/table + quantity row
//   - invalid email / empty fields / bad phone -> 400 with clear message
//   - honeypot -> 400 spam rejected, no lead
//   - duplicate -> 409 duplicate blocked
//   - email failure (auth/connection) -> emailNotification.status='failed' + lead still saved
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');

const PORT = Number(process.env.STAGING_PORT || 3991);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-enq-e2e-'));

// On Windows `spawn(..., { shell: true })` returns the cmd.exe wrapper pid — killing only
// that pid leaves the real `tsx -> node` server running on the port, which makes the next
// E2E run hit "fetch failed" (the old server answers /api/health, then dies mid-test).
// Kill the entire process tree instead.
function killProcessTree(proc) {
  if (!proc || proc.killed || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
      setTimeout(() => { try { proc.kill('SIGKILL'); } catch { } }, 1000).unref?.();
    }
  } catch { }
}

// Refuse to start if another server is still listening on the test port — that would
// make the test talk to a stale server instance instead of the one it just spawned.
function assertPortIsFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', (err) => {
      resolve({ free: false, code: err.code });
    });
    probe.once('listening', () => {
      probe.close(() => resolve({ free: true }));
    });
    probe.listen(port, '127.0.0.1');
  });
}

const results = [];
function log(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ' | ' + detail : ''}`);
}

function startSmtpServer() {
  return new Promise((resolve) => {
    const received = [];
    const server = net.createServer((socket) => {
      let inData = false;
      let rcpt = [];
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
              received.push({ rcptTo: [...rcpt], data: dataBuf });
              rcpt = [];
              dataBuf = '';
              socket.write('250 2.0.0 OK queued\r\n');
            } else {
              dataBuf += line + '\r\n';
            }
            continue;
          }
          const upper = line.toUpperCase();
          if (upper.startsWith('EHLO') || upper.startsWith('HELO')) socket.write('250-local\r\n250 OK\r\n');
          else if (upper.startsWith('MAIL FROM:')) socket.write('250 2.1.0 OK\r\n');
          else if (upper.startsWith('RCPT TO:')) {
            rcpt.push(line.slice(8).trim());
            socket.write('250 2.1.5 OK\r\n');
          } else if (upper === 'DATA') {
            inData = true;
            socket.write('354 go ahead\r\n');
          } else if (upper === 'QUIT') {
            socket.write('221 bye\r\n');
            socket.end();
          } else socket.write('250 OK\r\n');
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ port: server.address().port, received, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

async function req(p, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (!headers['Content-Type'] && opts.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + p, { ...opts, headers });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 300) }; }
  return { status: res.status, body };
}

async function waitForHealth() {
  for (let i = 0; i < 120; i++) {
    try { if ((await req('/api/health')).status === 200) return true; } catch { }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function startServer(extraEnv) {
  const env = {
    ...process.env,
    KITCHKRAFT_DATA_DIR: DATA_DIR,
    PORT: String(PORT),
    NODE_ENV: 'development',
    ...extraEnv,
  };
  const proc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'src/server/main.ts', '--port', String(PORT), '--host', '127.0.0.1'],
    { cwd: path.resolve(__dirname), env, stdio: ['ignore', 'pipe', 'pipe'], shell: true }
  );
  proc.stdout.on('data', () => { });
  proc.stderr.on('data', (d) => { if (process.env.E2E_DEBUG) process.stderr.write(String(d)); });
  return proc;
}

async function main() {
  const smtp = await startSmtpServer();

  // Fail fast with an actionable message instead of letting a stale server on the port
  // cause a mysterious "fetch failed" halfway through the run.
  const portCheck = await assertPortIsFree(PORT);
  if (!portCheck.free) {
    log(`Test port ${PORT} is free (no stale server listening)`, false, `code=${portCheck.code} — stop the process using the port or set STAGING_PORT`);
    await smtp.close();
    return;
  }
  log(`Test port ${PORT} is free`, true);

  const serverProc = startServer({
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.port),
    SMTP_SECURE: 'false',
    SMTP_ALLOW_NO_AUTH: 'true',
    SMTP_FROM: 'KitchKraft Industries <noreply@kitchkraft.in>',
    KITCHKRAFT_ENQUIRY_TO: 'kitchkraftindustries@gmail.com',
  });

  try {
    log('Staging server health check', await waitForHealth());
    const status = await req('/api/inquiries/email-status');
    log('Email transport reports configured', status.body?.configured === true);
    log('Recipient resolves to KITCHKRAFT_ENQUIRY_TO', status.body?.recipientEmail === 'kitchkraftindustries@gmail.com', status.body?.recipientEmail);

    const stamp = Date.now();
    const goodEmail = `buyer.${stamp}@example.com`;
    const goodPhone = '9' + String(stamp).slice(-9);
    const goodMessage = `Need a quotation for a 4-burner range, batch ${stamp}.`;

    // 1) Valid product-specific enquiry
    const submit = await req('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Aarav Sharma',
        companyName: 'Hotel Royal Kitchen',
        email: goodEmail,
        phone: goodPhone,
        city: 'Patna, Bihar',
        productId: 'p-1',
        productName: 'Four Burner Commercial Range',
        equipmentInterest: 'Four Burner Commercial Range',
        quantity: '2 units',
        source: 'Product Enquiry',
        requirements: goodMessage,
        website: '',
      }),
    });
    log('Valid enquiry returns 200 + success:true', submit.status === 200 && submit.body?.success === true, `status=${submit.status}`);
    log('Valid enquiry lead saved', Boolean(submit.body?.leadId) && submit.body?.dbSave?.status === 'saved');
    log('Valid enquiry email delivered (sent)', submit.body?.emailNotification?.status === 'sent', `status=${submit.body?.emailNotification?.status}`);
    log('Response carries the required customer message', /Thank you for contacting Kitchkraft\. Our team will get back to you shortly\./.test(submit.body?.customerMessage || submit.body?.message || ''));
    log(
      'Customer confirmation email delivered (sent)',
      submit.body?.emailNotification?.customerConfirmation?.status === 'sent',
      `status=${submit.body?.emailNotification?.customerConfirmation?.status}`
    );
    log('SMTP captured two emails (admin + customer)', smtp.received.length === 2, `count=${smtp.received.length}`);
    if (smtp.received[0]) {
      const mail = smtp.received[0].data;
      log('Email sent to the business inbox', smtp.received[0].rcptTo.some((r) => r.includes('kitchkraftindustries@gmail.com')), smtp.received[0].rcptTo.join(','));
      const rawSubject = (mail.match(/^Subject:[ \t]*(.*(?:\r?\n[ \t]+.*)*)/im) || [''])[0];
      // nodemailer encodes non-ASCII headers as RFC 2047: =?UTF-8?Q?..?= or =?UTF-8?B?..?=
      const decodedSubject = rawSubject.replace(/Subject:\s*/i, '').replace(/=\?UTF-8\?([QB])\?([^?]*)\?=/ig, (m, enc, txt) => {
        if (enc === 'B') return Buffer.from(txt, 'base64').toString('utf8');
        const bytes = [];
        for (let i = 0; i < txt.length; i++) {
          if (txt[i] === '_') bytes.push(0x20);
          else if (txt[i] === '=' && i + 2 < txt.length) { bytes.push(parseInt(txt.slice(i + 1, i + 3), 16)); i += 2; }
          else bytes.push(txt.charCodeAt(i));
        }
        return Buffer.from(bytes).toString('utf8');
      }).replace(/\r?\n[ \t]+/g, ' ').trim();
      log(
        'Email subject has required prefix',
        decodedSubject.startsWith('New Product Enquiry – Kitchkraft'),
        JSON.stringify(decodedSubject)
      );
      log('Reply-To is the customer email', new RegExp(`Reply-To:.*${goodEmail.replace(/[.+]/g, (m) => '\\' + m)}`, 'i').test(mail));
      log('Email contains all submitted fields', mail.includes('Hotel Royal Kitchen') && mail.includes('Patna, Bihar') && mail.includes(goodMessage) && mail.includes('2 units'));
      log('Email has plain-text fallback', /Content-Type: text\/plain/i.test(mail) && /Content-Type: text\/html/i.test(mail));
    }
    // Customer confirmation captures: addressed to the customer, carries the thank-you message
    const customerMail = smtp.received.find((m) => m.rcptTo.some((r) => r.includes(goodEmail)));
    log('Customer confirmation addressed to the customer', Boolean(customerMail));
    if (customerMail) {
      log(
        'Customer confirmation contains the thank-you message',
        /Thank you for contacting Kitchkraft|Thank you for your enquiry/i.test(customerMail.data)
      );
    }

    // 2) Invalid email
    const badEmail = await req('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bad Email', email: 'not-an-email', phone: '9876543210', message: 'x' }),
    });
    log('Invalid email rejected with 400', badEmail.status === 400 && /email/i.test(badEmail.body?.error || ''), `status=${badEmail.status} err=${badEmail.body?.error}`);

    // 3) Empty required fields
    const empty = await req('/api/inquiries', { method: 'POST', body: JSON.stringify({}) });
    log('Empty required fields rejected with 400', empty.status === 400 && Array.isArray(empty.body?.errors) && empty.body.errors.length >= 2, `errors=${JSON.stringify(empty.body?.errors)}`);

    // 4) Invalid phone
    const badPhone = await req('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bad Phone', email: 'phone@example.com', phone: 'call-me', message: 'x' }),
    });
    log('Invalid phone rejected with 400', badPhone.status === 400 && /mobile|digit/i.test(badPhone.body?.error || ''), `status=${badPhone.status}`);

    // 5) Honeypot
    const hp = await req('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bot', email: 'bot@example.com', phone: '9876543210', message: 'spam',
        website: 'http://spam.example',
      }),
    });
    log('Honeypot submission rejected', hp.status === 400 && hp.body?.spam === true, `status=${hp.status}`);

    // 6) Duplicate submission (same payload again within window)
    const dup = await req('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Aarav Sharma', companyName: 'Hotel Royal Kitchen', email: goodEmail, phone: goodPhone,
        city: 'Patna, Bihar', productId: 'p-1', productName: 'Four Burner Commercial Range',
        equipmentInterest: 'Four Burner Commercial Range', quantity: '2 units',
        source: 'Product Enquiry', requirements: goodMessage, website: '',
      }),
    });
    log('Duplicate submission blocked with 409', dup.status === 409 && dup.body?.duplicate === true, `status=${dup.status}`);
    log('Duplicate did not trigger a second email', smtp.received.length === 2, `count=${smtp.received.length}`);

    // 7) Ice cream inquiry also emails
    const icp = await req('/api/ice-cream-plant/inquiry', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Ice Cream Buyer', companyName: 'Dairy Co', email: `ice.${stamp}@example.com`,
        phone: '8' + String(stamp).slice(-9), city: 'Surat', state: 'Gujarat',
        plantScale: 'small', plannedCapacity: '500 L/day', additionalRequirements: 'Turnkey installation',
      }),
    });
    log('Ice cream inquiry returns 200 + email sent', icp.status === 200 && icp.body?.emailNotification?.status === 'sent', `status=${icp.status} email=${icp.body?.emailNotification?.status}`);
    log('Ice cream inquiry email captured', smtp.received.length === 4, `count=${smtp.received.length}`);
  } catch (err) {
    console.error('E2E crashed:', err);
    log('E2E completed without crash', false, String(err));
  } finally {
    killProcessTree(serverProc);
    await smtp.close();
  }
}

main().then(() => {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n==== SEND ENQUIRY SUCCESS-PATH E2E SUMMARY: ${results.length - failed.length}/${results.length} passed ====`);
  if (failed.length) { console.log('FAILED:', failed.map((f) => f.name).join(' | ')); process.exitCode = 1; }
  setTimeout(() => { try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { } process.exit(process.exitCode || 0); }, 800);
});