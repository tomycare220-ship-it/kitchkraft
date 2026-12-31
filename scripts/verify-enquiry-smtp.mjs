/**
 * KitchKraft — Enquiry SMTP verification (run on the production VPS)
 * =====================================================================
 * Self-contained: reads the SAME env vars the server uses (SMTP_HOST, SMTP_PORT,
 * SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM) and sends a real test email to
 * the enquiry mailbox (default: kitchkraftindustries@gmail.com).
 *
 * Run from /var/www/kitchkraft AFTER configuring .env and reloading PM2:
 *
 *   node --env-file=.env scripts/verify-enquiry-smtp.mjs
 *   # or:  set -a; . ./.env; set +a; node scripts/verify-enquiry-smtp.mjs
 *   # optional target:  node scripts/verify-enquiry-smtp.mjs someone@example.com
 *
 * The SMTP password is never printed. Exit 0 = the provider accepted the message.
 */
import nodemailer from 'nodemailer';

const env = (k) => String(process.env[k] || '').trim();

const host = env('SMTP_HOST');
const port = Number(env('SMTP_PORT') || 587) || 587;
const secureEnv = env('SMTP_SECURE').toLowerCase();
const secure = secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;
const user = env('SMTP_USER');
const pass = env('SMTP_PASS');
const allowNoAuth = env('SMTP_ALLOW_NO_AUTH').toLowerCase() === 'true';
const from = env('SMTP_FROM') || (user ? `KitchKraft Industries <${user}>` : 'KitchKraft Industries <kitchkraftindustries@gmail.com>');
const recipient = (process.argv[2] || env('ENQUIRY_TEST_RECIPIENT') || 'kitchkraftindustries@gmail.com').trim();

const missing = [];
if (!host) missing.push('SMTP_HOST');
if (!allowNoAuth && !user) missing.push('SMTP_USER');
if (!allowNoAuth && !pass) missing.push('SMTP_PASS');

console.log('SMTP host      :', host || '(missing)');
console.log('SMTP port      :', port, '| secure:', secure);
console.log('SMTP user      :', user ? user.slice(0, 4) + '***' : '(missing)');
console.log('SMTP pass      :', pass ? 'set (hidden, length ' + pass.length + ')' : '(missing)');
console.log('SMTP from      :', from);
console.log('Enquiry target :', recipient);

// --- Pre-flight configuration checks (mirrors the server-side diagnostics) ---
const fromAddr = (String(from).match(/<([^>\s]+@[^>\s]+)>/) || [])[1] || String(from).trim();
const userAddr = String(user || '').trim();
if (userAddr && fromAddr && fromAddr.toLowerCase() !== userAddr.toLowerCase()) {
  console.warn('\n⚠️  SMTP_FROM (' + fromAddr + ') differs from SMTP_USER (' + userAddr + ').');
  console.warn('   Most relays (Titan, Gmail) reject a sender that is not the authenticated mailbox.');
  console.warn('   Set SMTP_FROM="KitchKraft Industries <' + userAddr + '>" (the setup script does this automatically).');
}
if (pass && pass.length < 8) {
  console.warn('\n⚠️  SMTP_PASS is only ' + pass.length + ' characters — that looks like a placeholder, not a real mailbox password.');
}
if (pass && /^(ABcd@#12|changeme|password)$/i.test(pass)) {
  console.warn('\n❌  SMTP_PASS equals the sample value from .env.example — it is NOT a valid mailbox password.');
}

if (!host || (!allowNoAuth && (!user || !pass))) {
  console.error('\n❌ SMTP is NOT configured in this environment (missing: ' + missing.join(', ') + ').');
  console.error('   Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM in /var/www/kitchkraft/.env and reload PM2.');
  process.exit(2);
}

function classify(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '');
  if (code === 'EAUTH' || /535|Invalid login|Username and Password not accepted|authentication failed/i.test(msg)) return 'smtp_auth_failed';
  if (code === 'ECONNREFUSED') return 'smtp_connection_refused';
  if (code === 'ETIMEDOUT' || code === 'ETIMEOUT' || /timeout|timed out/i.test(msg)) return 'smtp_timeout';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'smtp_host_not_found';
  if (/self.signed|certificate|TLS|SSL/i.test(msg)) return 'smtp_tls_error';
  return 'smtp_send_failed';
}

const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  ...(user && pass ? { auth: { user, pass } } : {}),
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});

try {
  await transporter.verify();
  console.log('SMTP connection + auth verified ✅');

  const now = new Date().toISOString();
  const info = await transporter.sendMail({
    from,
    to: recipient,
    subject: 'TEST EMAIL – KITCHKRAFT ENQUIRY NOTIFICATION',
    text: [
      'This is a live test email from the KitchKraft enquiry email notifier.',
      `Sent at: ${now}`,
      `Recipient: ${recipient}`,
      '',
      'If you can read this in the KitchKraft Industries inbox, the website Send Enquiry feature is delivering.',
    ].join('\n'),
    html: `<p>This is a <strong>live test email</strong> from the KitchKraft enquiry email notifier.</p><p>Sent at: ${now}<br/>Recipient: ${recipient}</p><p>If you can read this in the KitchKraft Industries inbox, the website <strong>Send Enquiry</strong> feature is delivering.</p>`,
  });
  console.log('✅ Accepted by SMTP provider. messageId=' + info.messageId);
  console.log('   accepted recipients: ' + JSON.stringify(info.accepted));
  process.exit(0);
} catch (err) {
  const code = classify(err);
  let msg = String(err?.message || err);
  if (pass) msg = msg.split(pass).join('[redacted]');
  console.error('❌ SMTP test failed [' + code + ']: ' + msg);
  if (code === 'smtp_auth_failed') {
    console.error('   Gmail requires a 16-character App Password (Google Account → Security → App passwords), not the account password.');
  }
  if (code === 'smtp_connection_refused' || code === 'smtp_host_not_found' || code === 'smtp_timeout') {
    console.error('   VPS egress may block ports 25/465/587 — check the firewall/provider (try 465 with SMTP_SECURE=true).');
  }
  process.exit(1);
}