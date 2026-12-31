/**
 * KitchKraft — sync Razorpay credentials from the encrypted DB into the server `.env`
 * and enable LIVE mode. SAFE: never prints any secret value.
 *
 * Run ON THE VPS (from /var/www/kitchkraft) as root:
 *   node deploy/sync-razorpay-env-from-db.js
 *
 * What it does (non-destructive):
 *   1. Backs up .env  (chmod 600 kept)
 *   2. Reads the Super-Admin stored (encrypted) Razorpay key id / key secret / webhook
 *      secret from data/kitchkraft_db.json, decrypting with PAYMENT_SECRET_ENCRYPTION_KEY
 *      from the same .env (the same key the app uses).
 *   3. Writes ONLY: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET,
 *      PAYMENT_LIVE_MODE_ENABLED="true"  — every other .env key is untouched.
 *   4. Prints only non-secret diagnostics (key prefix, lengths, mode).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const APP_DIR = process.env.APP_DIR || '/var/www/kitchkraft';
const ENV_FILE = path.join(APP_DIR, '.env');
const DB_FILE = path.join(APP_DIR, 'data', 'kitchkraft_db.json');

function parseEnv(text) {
  const map = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    map[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return map;
}

function decryptSecret(cipherText, encKeyRaw) {
  const cleaned = String(cipherText || '').trim();
  if (!cleaned) return '';
  if (!cleaned.startsWith('enc:v1:')) return cleaned;
  try {
    const parts = cleaned.slice(7).split(':');
    if (parts.length !== 3) return '';
    const key = crypto.createHash('sha256').update(encKeyRaw, 'utf8').digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[0], 'hex'));
    decipher.setAuthTag(Buffer.from(parts[1], 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(parts[2], 'hex')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

function main() {
  if (!fs.existsSync(ENV_FILE)) { console.error('FATAL: .env not found at', ENV_FILE); process.exit(1); }
  if (!fs.existsSync(DB_FILE)) { console.error('FATAL: DB not found at', DB_FILE); process.exit(1); }

  const envText = fs.readFileSync(ENV_FILE, 'utf8');
  const env = parseEnv(envText);
  const encKey = env.PAYMENT_SECRET_ENCRYPTION_KEY || env.JWT_SECRET || '';
  if (!encKey) { console.error('FATAL: PAYMENT_SECRET_ENCRYPTION_KEY missing in .env'); process.exit(1); }

  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  const r = (db.centralPaymentSettings && db.centralPaymentSettings.razorpay) || {};
  const keyId = decryptSecret(r.keyIdEncrypted, encKey);
  const keySecret = decryptSecret(r.keySecretEncrypted, encKey);
  const webhookSecret = decryptSecret(r.webhookSecretEncrypted, encKey);

  if (!keyId || !keySecret) {
    console.error('ABORT: could not read Razorpay key pair from the DB (decryption failed or not configured). .env NOT modified.');
    process.exit(1);
  }
  if (!keyId.startsWith('rzp_live_')) {
    console.error('ABORT: the DB Razorpay key is not a LIVE key (must start with rzp_live_). .env NOT modified.');
    process.exit(1);
  }

  const updates = {
    RAZORPAY_KEY_ID: keyId,
    RAZORPAY_KEY_SECRET: keySecret,
    RAZORPAY_WEBHOOK_SECRET: webhookSecret,
    PAYMENT_LIVE_MODE_ENABLED: 'true',
  };

  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const backup = `${ENV_FILE}.bak-razorpay-${stamp}`;
  fs.copyFileSync(ENV_FILE, backup);
  try { fs.chmodSync(backup, 0o600); } catch { }

  const out = [];
  const seen = new Set();
  for (const line of envText.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    const k = m ? m[1] : null;
    if (k && Object.prototype.hasOwnProperty.call(updates, k)) {
      out.push(`${k}="${updates[k].replace(/"/g, '\\"')}"`);
      seen.add(k);
    } else {
      out.push(line);
    }
  }
  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) out.push(`${k}="${v}"`);
  }
  fs.writeFileSync(ENV_FILE, out.join('\n').replace(/\n?$/, '\n'), 'utf8');
  try { fs.chmodSync(ENV_FILE, 0o600); } catch { }

  console.log('Backup :', backup);
  console.log('Updated: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, PAYMENT_LIVE_MODE_ENABLED');
  console.log('Diagnostics (no secrets):');
  console.log('  RAZORPAY_KEY_ID       prefix=' + keyId.slice(0, 9) + '… len=' + keyId.length);
  console.log('  RAZORPAY_KEY_SECRET   set (len=' + keySecret.length + ')');
  console.log('  RAZORPAY_WEBHOOK_SECRET ' + (webhookSecret ? 'set (len=' + webhookSecret.length + ')' : 'EMPTY (webhook verification will fail!)'));
  console.log('  PAYMENT_LIVE_MODE_ENABLED=true');
}

main();