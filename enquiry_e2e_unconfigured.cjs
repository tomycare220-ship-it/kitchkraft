// Staging E2E for the Send Enquiry FAILURE path (SMTP not configured):
//   - enquiry still saved to DB
//   - API reports emailNotification.status='failed' with errorCode='smtp_not_configured'
//   - customer message clearly separates DB save vs email delivery
//   - log row is created with status 'failed' and is retryable from admin panel
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');

const PORT = Number(process.env.STAGING_PORT || 3987);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-enq-nosmtp-'));

// Windows: `spawn(..., { shell: true })` returns the cmd.exe wrapper pid — killing only that
// pid leaves the real `tsx -> node` server listening on the port, so the NEXT E2E run talks to
// a doomed old server and dies with "fetch failed". Kill the whole process tree instead.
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

function assertPortIsFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', (err) => resolve({ free: false, code: err.code }));
    probe.once('listening', () => probe.close(() => resolve({ free: true })));
    probe.listen(port, '127.0.0.1');
  });
}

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

async function waitForHealth() {
  for (let i = 0; i < 120; i++) {
    try { if ((await req('/api/health')).status === 200) return true; } catch { }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  const projectRoot = path.resolve(__dirname);
  const env = { ...process.env, KITCHKRAFT_DATA_DIR: DATA_DIR, PORT: String(PORT), NODE_ENV: 'development' };
  // Explicitly strip all SMTP vars so this test runs the "not configured" path.
  for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_ALLOW_NO_AUTH']) delete env[k];

  // Fail fast with an actionable message if a stale server is still holding the port —
  // otherwise the run silently talks to a doomed old server and dies with "fetch failed".
  const portCheck = await assertPortIsFree(PORT);
  if (!portCheck.free) {
    log(`Test port ${PORT} is free (no stale server listening)`, false, `code=${portCheck.code} — stop the process using the port or set STAGING_PORT`);
    return;
  }
  log(`Test port ${PORT} is free`, true);

  const serverProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'src/server/main.ts', '--port', String(PORT), '--host', '127.0.0.1'],
    { cwd: projectRoot, env, stdio: ['ignore', 'pipe', 'pipe'], shell: true }
  );
  serverProc.stdout.on('data', () => { });
  serverProc.stderr.on('data', () => { });

  try {
    log('Staging server health check', await waitForHealth());

    const status = await req('/api/inquiries/email-status');
    log('Email transport reports NOT configured', status.body?.configured === false, `missing=${JSON.stringify(status.body?.missingEnv)}`);
    log('Missing env names reported without values', Array.isArray(status.body?.missingEnv) && status.body.missingEnv.includes('SMTP_HOST'));

    const stamp = Date.now();
    const payload = {
      name: 'NoSMTP Buyer', companyName: 'NoSMTP Co', email: `nosmtp.${stamp}@example.com`, phone: '9' + String(stamp).slice(-9),
      equipmentInterest: 'Commercial Kitchen Equipment', source: 'Website Inquiry',
      requirements: `Testing not-configured mail path ${stamp}.`,
    };
    const submit = await req('/api/inquiries', { method: 'POST', body: JSON.stringify(payload) });
    log('Enquiry still saved when SMTP is not configured', submit.status === 200 && submit.body?.dbSave?.status === 'saved' && Boolean(submit.body?.leadId), `leadId=${submit.body?.leadId}`);
    log('Email status = failed with errorCode smtp_not_configured', submit.body?.emailNotification?.status === 'failed' && submit.body?.emailNotification?.errorCode === 'smtp_not_configured', `code=${submit.body?.emailNotification?.errorCode}`);
    log('Email error is non-retryable (no pointless auto-retries)', submit.body?.emailNotification?.retryable === false);
    log('Customer message separates save vs email failure', /saved successfully/i.test(submit.body?.message || '') && /could not be delivered/i.test(submit.body?.message || ''));

    // Admin login → see failed log → retry (still fails, stays failed) but API is clear
    const adminLogin = await req('/api/auth/admin-login', { method: 'POST', body: JSON.stringify({ identifier: 'superadmin', password: 'Kki@12345678900', selectedRole: 'super_admin' }) });
    const adminToken = adminLogin.body?.token;
    const settings = await req('/api/admin/contact-inquiry-email/settings', {}, adminToken);
    const failedLog = (settings.body?.logs || []).find((l) => l.inquiryId === submit.body?.leadId);
    log('Failed delivery logged for admin visibility', Boolean(failedLog && failedLog.status === 'failed'));
    log('Admin email settings connectionStatus = not configured', settings.body?.connectionStatus?.configured === false);

    const test = await req('/api/admin/contact-inquiry-email/test', { method: 'POST', body: JSON.stringify({}) }, adminToken);
    log('Test email fails with 502 + errorCode + retryable flag', test.status === 502 && test.body?.errorCode === 'smtp_not_configured' && test.body?.retryable === false, `status=${test.status}`);

    // Enquiry still visible to sales team
    const leads = await req('/api/crm/leads', {}, adminToken);
    log('Saved enquiry visible in CRM leads despite email failure', Array.isArray(leads.body) && leads.body.some((l) => l.id === submit.body?.leadId));
  } catch (err) {
    console.error('E2E crashed:', err);
    log('E2E completed without crash', false, String(err));
  } finally {
    killProcessTree(serverProc);
  }
}

main().then(() => {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n==== SEND ENQUIRY FAILURE-PATH E2E SUMMARY: ${results.length - failed.length}/${results.length} passed ====`);
  if (failed.length) { console.log('FAILED:', failed.map((f) => f.name).join(' | ')); process.exitCode = 1; }
  setTimeout(() => { try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { } process.exit(process.exitCode || 0); }, 800);
});