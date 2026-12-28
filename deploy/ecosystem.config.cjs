/**
 * KitchKraft Industries — PM2 production process file
 * ============================================================================
 * Why this file exists
 * --------------------
 * The AI Assistant reads GEMINI_API_KEY and the enquiry notifier reads SMTP_*
 * from the server-side environment. When PM2 was started without loading the
 * application's `.env` file (a very common cause of the "server AI key is not
 * configured" message AND of "SMTP is not configured" on every enquiry),
 * process.env was empty and both Gemini and email delivery failed.
 *
 * Usage on the VPS (from /var/www/kitchkraft):
 *   pm2 start deploy/ecosystem.config.cjs --update-env
 *   pm2 save
 *
 * Notes
 * - `env_file` is supported by PM2 >= 5.6 (or pass `--env-file=.env` on the CLI).
 * - Prefer loading `.env` explicitly below as a fallback for older PM2 versions.
 * - Never commit real secrets to Git — `.env` stays on the server only.
 */
const path = require('path');
const fs = require('fs');

const APP_DIR = process.env.APP_DIR || '/var/www/kitchkraft';

// Minimal .env parser (no dependency) so PM2 always receives the production secrets,
// regardless of PM2 version.
function loadDotEnv(filePath) {
  const out = {};
  try {
    if (!fs.existsSync(filePath)) return out;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim().replace(/^export\s+/, '');
      let value = trimmed.slice(eq + 1).trim();
      value = value.replace(/^["']|["']$/g, '');
      out[key] = value;
    }
  } catch {
    // ignore missing/unreadable .env
  }
  return out;
}

const fileEnv = loadDotEnv(path.join(APP_DIR, '.env'));

module.exports = {
  apps: [
    {
      name: 'kitchkraft',
      cwd: APP_DIR,
      script: 'dist/server.js',
      // The built server is ESM (package.json "type": "module"); Node runs it as-is.
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '700M',
      kill_timeout: 5000,
      listen_timeout: 10000,
      env: {
        NODE_ENV: 'production',
        ...fileEnv,
      },
    },
  ],
};
