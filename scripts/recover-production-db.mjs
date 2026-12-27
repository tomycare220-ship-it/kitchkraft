#!/usr/bin/env node
/**
 * Recover the last known production database snapshot from Git history into a file
 * that can be uploaded to the production host's persistent data directory.
 *
 * Usage:
 *   node scripts/recover-production-db.mjs [<commit>] [--out <path>]
 *
 * Defaults to commit 39ebdc0 (the last commit that contained data/kitchkraft_db.json
 * before the file was untracked for security) and writes to
 * backups/kitchkraft_db.recovered-<timestamp>.json
 *
 * This script NEVER writes to data/kitchkraft_db.json and NEVER touches a live DB.
 * It only extracts a historical snapshot into the ignored backups/ folder.
 */


import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DEFAULT_COMMIT = '39ebdc0';
const DB_PATH = 'data/kitchkraft_db.json';

const args = process.argv.slice(2);
let commit = DEFAULT_COMMIT;
let outPath = '';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--out') {
    outPath = args[i + 1] || '';
    i += 1;
  } else if (!args[i].startsWith('--')) {
    commit = args[i];
  }
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = outPath || path.join('backups', `kitchkraft_db.recovered-${stamp}.json`);

let raw;
try {
  raw = execFileSync('git', ['show', `${commit}:${DB_PATH}`], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
} catch (err) {
  console.error(`Failed to read ${DB_PATH} from commit ${commit}:`, err.message);
  process.exit(1);
}

// Validate it is a real KitchKraft DB snapshot before writing.
let parsed;
try {
  parsed = JSON.parse(raw);
} catch {
  console.error(`Commit ${commit} does not contain valid JSON for ${DB_PATH}.`);
  process.exit(1);
}
const counts = {
  orders: Array.isArray(parsed.orders) ? parsed.orders.length : 0,
  customers: Array.isArray(parsed.customers) ? parsed.customers.length : 0,
  products: Array.isArray(parsed.products) ? parsed.products.length : 0,
  employees: Array.isArray(parsed.employees) ? parsed.employees.length : 0,
};

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, raw, 'utf8');
const hash = crypto.createHash('sha256').update(raw).digest('hex');

console.log(`Recovered DB snapshot from commit ${commit}`);
console.log(`Counts: ${JSON.stringify(counts)}`);
console.log(`Written: ${target}`);
console.log(`SHA256:  ${hash}`);
console.log('');
console.log('Next (manual, on the production host):');
console.log('  1. Ensure a persistent disk is mounted and KITCHKRAFT_DATA_DIR points to it (e.g. /var/data).');
console.log('  2. Back up the current data/kitchkraft_db.json first.');
console.log('  3. Copy this recovered file over <KITCHKRAFT_DATA_DIR>/kitchkraft_db.json');
console.log('  4. Restart the service and verify /api/health + admin login.');
