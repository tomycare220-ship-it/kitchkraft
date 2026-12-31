// Staging E2E for the Send Enquiry workflow (isolated data dir + local SMTP capture).
// Starts a tiny local SMTP server, boots the app against a temp DATA_DIR, then checks:
//  1) enquiry is saved to the database (CRM lead)
//  2) notification email is actually delivered through SMTP (captured)
//  3) duplicate submissions are prevented
//  4) admin/CRM dashboard can see the enquiry
//  5) the email delivery log records "sent"
// Usage: node enquiry_e2e_staging.cjs
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.STAGING_PORT || 3988);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-enq-staging-'));

const results = [];
function log(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ' | ' + detail : ''}`);
}
async function req(p, opts = {}, token) {
  const headers = { ...(opts.headers || {}) };
  if (!headers['Content-Type'] && opts.body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + p, { ...opts, headers });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 300) }; }
  return { status: res.status, body };
}

// ---- Minimal local SMTP capture server ----
function startSmtpCapture() {
  return new Promise((resolve) => {
    const received = [];
    const server = net.createServer((socket) => {
      let inData = false;
      let rcpt = [];
      let data = '';
      let lineBuf = '';
      socket.write('220 local-e2e-smtp ESMTP\r\n');
      socket.on('data', (chunk) => {
        lineBuf += chunk.toString('utf8');
        while (lineBuf.includes('\r\n')) {
          const idx = lineBuf.indexOf('\r\n');
          const line = lineBuf.slice(0, idx);
          lineBuf = lineBuf.slice(idx + 2);
          if (inData) {
            if (line === '.') {
              inData = false;
              received.push({ rcptTo: [...rcpt], data });
              rcpt = [];
              data = '';
              socket.write('250 2.0.0 OK queued as e2e-msg\r\n');
            } else data += line + '\r\n';
            continue;
          }
          const upper = line.toUpperCase();
          if (upper.startsWith('EHLO') || upper.startsWith('HELO')) socket.write('250-local-e2e-smtp\r\n250 OK\r\n');
          else if (upper.startsWith('MAIL FROM:')) socket.write('250 2.1.0 Sender OK\r\n');
          else if (upper.startsWith('RCPT TO:')) { rcpt.push(line.slice(8).trim()); socket.write('250 2.1.5 Recipient OK\r\n'); }
          else if (upper === 'DATA') { inData = true; socket.write('354 End data with <CR><LF>.<CR><LF>\r\n'); }
          else if (upper === 'QUIT') { socket.write('221 Bye\r\n'); socket.end(); }
          else socket.write('250 OK\r\n');
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ port: server.address().port, received, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

async function waitForHealth() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await req('/api/health');
      if (r.status === 200) return true;
    } catch { }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  const smtp = await startSmtpCapture();
  const projectRoot = path.resolve(__dirname);
  const serverProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'src/server/main.ts', '--port', String(PORT), '--host', '127.0.0.1'],
    {
      cwd: projectRoot,
      env: {
        ...process.env,
        KITCHKRAFT_DATA_DIR: DATA_DIR,
        PORT: String(PORT),
        NODE_ENV: 'development',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtp.port),
        SMTP_SECURE: 'false',
        SMTP_ALLOW_NO_AUTH: 'true',
        SMTP_FROM: 'KitchKraft Desk <kitchkraftindustries@gmail.com>',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: true,
    }
  );
  serverProc.stdout.on('data', () => { });
  serverProc.stderr.on('data', (d) => { const s = String(d); if (/\[InquiryEmail\]|Error:/.test(s)) console.error('[server]', s.slice(0, 200)); });

  try {
    const healthy = await waitForHealth();
    log('Staging server health check', healthy, `http://127.0.0.1:${PORT}/api/health`);
    if (!healthy) return;

    // 1) Email transport status shows SMTP configured
    const status = await req('/api/inquiries/email-status');
    log('Email transport reports SMTP configured', status.status === 200 && status.body?.configured === true, `host=${status.body?.host} port=${status.body?.port}`);
    log('Email status exposes zero missing env vars', Array.isArray(status.body?.missingEnv) && status.body.missingEnv.length === 0);

    // 2) Submit an enquiry (Contact Us style)
    const stamp = Date.now();
    const enquiryPayload = {
      name: 'E2E Enquiry Buyer',
      companyName: 'E2E Hotel Group',
      email: `e2e.enq.${stamp}@example.com`,
      phone: '9' + String(stamp).slice(-9),
      city: 'Patna',
      equipmentInterest: 'Commercial Kitchen Ranges & Refrigeration',
      source: 'Website Inquiry',
      requirements: `Need a 4-burner range and walk-in chiller. E2E ref ${stamp}.`,
    };
    const submit = await req('/api/inquiries', { method: 'POST', body: JSON.stringify(enquiryPayload) });
    log('Enquiry submission succeeds', submit.status === 200 && submit.body?.success === true, `status=${submit.status}`);
    const leadId = submit.body?.leadId;
    log('Enquiry saved to database (leadId)', Boolean(leadId && submit.body?.dbSave?.status === 'saved'), `leadId=${leadId}`);
    log('Email notification status = sent', submit.body?.emailNotification?.status === 'sent', `status=${submit.body?.emailNotification?.status}`);
    log('Customer message states both save + email outcome', /saved successfully/i.test(submit.body?.message || '') && /email notification has been sent/i.test(submit.body?.message || ''));

    // 3) SMTP actually received the email addressed to the sales team
    await new Promise((r) => setTimeout(r, 300));
    const mail = smtp.received.find((m) => m.data.includes(enquiryPayload.email));
    log('SMTP captured the enquiry email with customer details', Boolean(mail));
    log('Email addressed to kitchkraftindustries@gmail.com', Boolean(mail && mail.rcptTo.some((r) => r.includes('kitchkraftindustries@gmail.com'))), mail ? mail.rcptTo.join(',') : '');
    log('Email subject line identifies a new enquiry', Boolean(mail && /New Product Enquiry/i.test(mail.data)), mail ? (mail.data.match(/^Subject:.*$/im) || [''])[0] : '');

    // 4) Duplicate submission blocked
    const dup = await req('/api/inquiries', { method: 'POST', body: JSON.stringify(enquiryPayload) });
    log('Duplicate enquiry blocked (409)', dup.status === 409 && dup.body?.duplicate === true, `status=${dup.status}`);

    // 5) Sales/Admin can see the enquiry in CRM leads
    const adminLogin = await req('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'superadmin', password: 'Kki@12345678900', selectedRole: 'super_admin' }),
    });
    const adminToken = adminLogin.body?.token;
    log('Super Admin login works', Boolean(adminToken), `status=${adminLogin.status}`);
    const leads = await req('/api/crm/leads', {}, adminToken);
    const foundLead = (leads.body?.leads || leads.body || []).find((l) => l.id === leadId || l.email === enquiryPayload.email);
    log('Enquiry visible in sales/admin CRM leads', Boolean(foundLead), `leads=${(leads.body?.leads || leads.body || []).length}`);
    log('Lead carries enquiry details (contact, product, requirements)', Boolean(foundLead && foundLead.email === enquiryPayload.email && String(foundLead.requirements || '').includes(enquiryPayload.requirements)));

    // Sales manager sees it too
    const salesLogin = await req('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'salesmanager', password: 'sales@2026', selectedRole: 'sales_manager' }),
    });
    const salesToken = salesLogin.body?.token;
    log('Sales Manager login works', Boolean(salesToken), `status=${salesLogin.status}`);
    const salesLeads = await req('/api/crm/leads', {}, salesToken);
    const salesFound = (salesLeads.body?.leads || salesLeads.body || []).some((l) => l.id === leadId);
    log('Sales Manager sees the enquiry in CRM leads', salesFound, `leads=${(salesLeads.body?.leads || salesLeads.body || []).length}`);

    // 6) Admin inquiry email settings show the delivery log as "sent"
    const settings = await req('/api/admin/contact-inquiry-email/settings', {}, adminToken);
    const logs = settings.body?.logs || [];
    const deliveredLog = logs.find((l) => l.inquiryId === leadId);
    log('Admin Inquiry Email Settings log shows delivery sent', Boolean(deliveredLog && deliveredLog.status === 'sent'), deliveredLog ? `attempts=${deliveredLog.attempts}` : 'no log');
    log('Admin connection status reports configured', settings.body?.connectionStatus?.configured === true);

    // 7) Admin "Send Test Email" works over the capture SMTP
    const test = await req('/api/admin/contact-inquiry-email/test', { method: 'POST', body: JSON.stringify({ recipientEmail: 'kitchkraftindustries@gmail.com' }) }, adminToken);
    log('Admin Send Test Email succeeds (200)', test.status === 200 && test.body?.success === true, `status=${test.status}`);
    log('Test email was received by SMTP', Boolean(smtp.received.some((m) => /TEST EMAIL/i.test(m.data))));

    // 8) Invalid enquiry rejected cleanly (no DB write, 400 with clear message)
    const bad = await req('/api/inquiries', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'bad-email', phone: 'abc', requirements: '' }) });
    log('Invalid enquiry rejected with 400 and field errors', bad.status === 400 && Array.isArray(bad.body?.errors) && bad.body.errors.length > 0, `status=${bad.status}`);
  } catch (err) {
    console.error('E2E crashed:', err);
    log('E2E completed without crash', false, String(err));
  } finally {
    try { await smtp.close(); } catch { }
    try { serverProc.kill('SIGTERM'); } catch { }
  }
}

main().then(() => {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n==== SEND ENQUIRY E2E SUMMARY: ${results.length - failed.length}/${results.length} passed ====`);
  if (failed.length) {
    console.log('FAILED:', failed.map((f) => f.name).join(' | '));
    process.exitCode = 1;
  }
  setTimeout(() => {
    try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { }
    process.exit(process.exitCode || 0);
  }, 800);
});