// Staging E2E for the customer "Delete Order" feature:
//   - customer registers, places two orders (one stays pending, one is delivered by admin)
//   - customer deletes their own pending order -> 200 soft delete, hidden from their list
//   - order record is still visible to admin (soft delete — finance/audit preserved)
//   - deleting an order that is already delivered/shipped -> 409 with a clear message
//   - another customer cannot delete someone else's order -> 403
//   - unauthenticated request -> 401
//   - admin/staff token cannot use the customer delete path -> 400
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');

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

const PORT = Number(process.env.STAGING_PORT || 3993);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-order-del-e2e-'));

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

function startServer() {
  const env = { ...process.env, KITCHKRAFT_DATA_DIR: DATA_DIR, PORT: String(PORT), NODE_ENV: 'development' };
  for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_ALLOW_NO_AUTH']) delete env[k];
  const proc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'src/server/main.ts', '--port', String(PORT), '--host', '127.0.0.1'],
    { cwd: path.resolve(__dirname), env, stdio: ['ignore', 'pipe', 'pipe'], shell: true }
  );
  proc.stdout.on('data', () => { });
  proc.stderr.on('data', () => { });
  return proc;
}

async function registerCustomer(tag) {
  const stamp = Date.now();
  const email = `${tag}.${stamp}@example.com`;
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName: `Test ${tag}`, email, phone: '9' + String(stamp).slice(-9), password: 'TestPass@123' }),
  });
  return { email, token: reg.body?.token, id: reg.body?.user?.id };
}

async function placeOrder(customer, productId) {
  const order = await req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customer: {
        fullName: 'Test Buyer',
        companyName: 'Test Kitchen',
        phone: '9876543210',
        email: customer.email,
        street: '12 Test Street',
        city: 'Patna',
        state: 'Bihar',
        pinCode: '800001',
        gstin: '',
      },
      items: [{ productId, name: 'Test Item', quantity: 1, unitPrice: 1000 }],
    }),
  }, customer.token);
  return order;
}

async function main() {
  const serverProc = startServer();
  // Fail fast if a stale server still holds the test port.
  const portCheck = await assertPortIsFree(PORT);
  if (!portCheck.free) {
    log(`Test port ${PORT} is free (no stale server listening)`, false, `code=${portCheck.code} — stop the process using the port or set STAGING_PORT`);
    killProcessTree(serverProc);
    return;
  }
  log(`Test port ${PORT} is free`, true);
  try {
    log('Staging server health check', await waitForHealth());

    const products = await req('/api/products');
    const product = (products.body || []).find((p) => !p.isQuotationOnly && Number(p.stockQuantity) > 2) || products.body[0];
    if (!product) throw new Error('No product available for order creation');
    const productId = product.id;

    const alice = await registerCustomer('alice');
    const bob = await registerCustomer('bob');
    log('Test customers registered', Boolean(alice.token && bob.token));

    const pendingOrder = await placeOrder(alice, productId);
    log('Alice places a pending order', pendingOrder.status === 200 && pendingOrder.body?.order?.id, `status=${pendingOrder.status}`);
    const pendingId = pendingOrder.body?.order?.id;

    const deliveredOrder = await placeOrder(alice, productId);
    const deliveredId = deliveredOrder.body?.order?.id;
    log('Alice places a second order', Boolean(deliveredId));

    // Admin marks the second order as Delivered
    const adminLogin = await req('/api/auth/admin-login', { method: 'POST', body: JSON.stringify({ identifier: 'superadmin', password: 'Kki@12345678900', selectedRole: 'super_admin' }) });
    const adminToken = adminLogin.body?.token;
    log('Admin logged in', Boolean(adminToken));
    const deliver = await req(`/api/orders/${deliveredId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'Delivered', sendEmailNotification: false }),
    }, adminToken);
    log('Admin marks order Delivered', deliver.status === 200, `status=${deliver.status}`);

    // 1) Unauthenticated deletion -> 401
    const unauth = await req(`/api/orders/${pendingId}/customer`, { method: 'DELETE' });
    log('Unauthenticated delete is rejected (401)', unauth.status === 401, `status=${unauth.status}`);

    // 2) Bob cannot delete Alice's order -> 403
    const cross = await req(`/api/orders/${pendingId}/customer`, { method: 'DELETE' }, bob.token);
    log('Other customer cannot delete Alice\'s order (403)', cross.status === 403, `status=${cross.status} body=${JSON.stringify(cross.body).slice(0, 120)}`);

    // 3) Admin token cannot use the customer delete path -> 400
    const staff = await req(`/api/orders/${pendingId}/customer`, { method: 'DELETE' }, adminToken);
    log('Staff token is rejected on the customer delete path (400)', staff.status === 400, `status=${staff.status}`);

    // 4) Alice deletes her own pending order -> 200 soft delete
    const del = await req(`/api/orders/${pendingId}/customer`, { method: 'DELETE' }, alice.token);
    log('Customer deletes own pending order (200)', del.status === 200 && del.body?.success === true && del.body?.method === 'soft_delete', `status=${del.status}`);

    // 5) Order is hidden from the customer's own list
    const aliceOrders = await req('/api/orders', {}, alice.token);
    const visibleIds = (aliceOrders.body || []).map((o) => o.id);
    log('Deleted order is hidden from customer order list', !visibleIds.includes(pendingId));
    log('Other order remains in the customer list', visibleIds.includes(deliveredId));

    // 6) The record still exists for admin (soft delete) with the customer-deleted marker
    const adminOrders = await req('/api/orders', {}, adminToken);
    const kept = (adminOrders.body || []).find((o) => o.id === pendingId);
    log('Order record is preserved for admin (soft delete)', Boolean(kept && kept.customerDeletedAt), `customerDeletedAt=${kept?.customerDeletedAt}`);
    log('Deleted order normalises to length', typeof kept?.customerDeletedAt === 'string' && kept.customerDeletedAt.length > 0);

    // 7) Deleting an already delivered order -> 409 with a clear message
    const blocked = await req(`/api/orders/${deliveredId}/customer`, { method: 'DELETE' }, alice.token);
    log('Delivered order deletion is blocked (409)', blocked.status === 409 && blocked.body?.blocked === true, `status=${blocked.status}`);
    log('Blocked message explains shipping/completed policy', /shipped or completed|cannot be deleted/i.test(blocked.body?.error || ''), blocked.body?.error);

    // 8) Admin can still see both orders
    log('Admin still sees both orders', Array.isArray(adminOrders.body) && adminOrders.body.some((o) => o.id === deliveredId));

    // 9) Delete is idempotent-safe: deleting the same order again -> 409 already deleted
    const again = await req(`/api/orders/${pendingId}/customer`, { method: 'DELETE' }, alice.token);
    log('Second delete of the same order is blocked (409)', again.status === 409, `status=${again.status}`);

    // 10) Audit trail contains the deletion entry
    const audit = await req('/api/audit-logs', {}, adminToken);
    const auditLogs = Array.isArray(audit.body) ? audit.body : (audit.body?.logs || []);
    log('Audit log records ORDER_DELETED_BY_CUSTOMER', auditLogs.some((l) => l.action === 'ORDER_DELETED_BY_CUSTOMER' && l.entityId === pendingId), `entries=${auditLogs.length}`);
  } catch (err) {
    console.error('E2E crashed:', err);
    log('E2E completed without crash', false, String(err));
  } finally {
    killProcessTree(serverProc);
  }
}

main().then(() => {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n==== CUSTOMER ORDER DELETION E2E SUMMARY: ${results.length - failed.length}/${results.length} passed ====`);
  if (failed.length) { console.log('FAILED:', failed.map((f) => f.name).join(' | ')); process.exitCode = 1; }
  setTimeout(() => { try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { } process.exit(process.exitCode || 0); }, 800);
});