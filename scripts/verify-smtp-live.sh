#!/usr/bin/env bash
# ============================================================================
# KitchKraft — LIVE SMTP diagnosis + verification (run on the VPS as root)
# ----------------------------------------------------------------------------
# Never prints SMTP_PASS. Tells you exactly why enquiry email delivery fails.
#
#   sudo bash scripts/verify-smtp-live.sh
# ============================================================================
set -u
APP_DIR="${APP_DIR:-/var/www/kitchkraft}"
ENV_FILE="$APP_DIR/.env"
cd "$APP_DIR" || { echo "FATAL: cannot cd $APP_DIR"; exit 1; }
[ -f "$ENV_FILE" ] || { echo "FATAL: $ENV_FILE missing"; exit 1; }

echo "===== 1. .env SMTP configuration (values masked) ====="
node - <<'NODE'
const fs = require('fs'), dotenv = require('dotenv');
const p = dotenv.parse(fs.readFileSync('/var/www/kitchkraft/.env', 'utf8'));
const pass = p.SMTP_PASS || '';
const fromAddr = ((p.SMTP_FROM || '').match(/<([^>\s]+@[^>\s]+)>/) || [])[1] || (p.SMTP_FROM || '');
console.log('SMTP_HOST  :', p.SMTP_HOST || '(missing)');
console.log('SMTP_PORT  :', p.SMTP_PORT || '(missing)', '| SMTP_SECURE:', p.SMTP_SECURE || '(unset)');
console.log('SMTP_USER  :', p.SMTP_USER || '(missing)');
console.log('SMTP_PASS  :', pass ? `set (length ${pass.length})` : '(missing)');
console.log('SMTP_FROM  :', p.SMTP_FROM || '(missing)');
if (pass && pass.length < 8) console.log('  ⚠️  password length is only ' + pass.length + ' — looks like a placeholder/truncated value');
if (/^(ABcd@#12|changeme|password)$/i.test(pass)) console.log('  ❌  password equals the sample from .env.example — NOT a real mailbox password');
if (p.SMTP_USER && fromAddr && fromAddr.toLowerCase() !== p.SMTP_USER.toLowerCase()) {
  console.log('  ⚠️  SMTP_FROM (' + fromAddr + ') != SMTP_USER (' + p.SMTP_USER + ') — most relays reject a sender that is not the logged-in mailbox');
}
NODE

echo
echo "===== 2. Live SMTP login test (587 STARTTLS and 465 TLS) ====="
node - <<'NODE'
const nodemailer = require('nodemailer'), dotenv = require('dotenv'), fs = require('fs');
const p = dotenv.parse(fs.readFileSync('/var/www/kitchkraft/.env', 'utf8'));
(async () => {
  for (const [port, secure] of [[587, false], [465, true]]) {
    const t = nodemailer.createTransport({
      host: p.SMTP_HOST, port, secure,
      auth: p.SMTP_USER && p.SMTP_PASS ? { user: p.SMTP_USER, pass: p.SMTP_PASS } : undefined,
      connectionTimeout: 9000, greetingTimeout: 9000, socketTimeout: 12000,
    });
    try {
      await t.verify();
      console.log(`  ✅ ${p.SMTP_HOST}:${port} — AUTH OK`);
    } catch (e) {
      const msg = String(e.response || e.message || e).split(p.SMTP_PASS || '###').join('[redacted]');
      console.log(`  ❌ ${p.SMTP_HOST}:${port} — ${msg.slice(0, 180)}`);
    }
  }
})();
NODE

echo
echo "===== 3. Running server: /api/inquiries/email-status ====="
curl -s --max-time 10 http://127.0.0.1:3000/api/inquiries/email-status | head -c 900; echo

echo
echo "===== 4. Last 5 enquiry email delivery log entries ====="
node - <<'NODE'
try {
  const db = JSON.parse(require('fs').readFileSync('/var/www/kitchkraft/data/kitchkraft_db.json', 'utf8'));
  const logs = (db.inquiryEmailLogs || []).slice(-5).map((l) => ({
    empty: undefined, id: l.id, status: l.status, to: l.recipientEmail,
    at: l.lastAttemptAt, error: (l.error || '').slice(0, 140),
  }));
  console.log(JSON.stringify(logs, null, 1));
} catch (e) { console.log('(could not read db log)', e.message); }
NODE

echo
echo "===== 5. Recent InquiryEmail lines in the PM2 error log ====="
tail -200 /root/.pm2/logs/kitchkraft-error.log 2>/dev/null | grep -iE 'InquiryEmail' | tail -8 || echo "(none)"
echo
echo "===== DONE ====="
