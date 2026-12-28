import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_FALLBACKS,
  fingerprintSecret,
  getGeminiHealthStatus,
  normalizeGeminiError,
  resolveGeminiApiKey,
} from './geminiClient.ts';

test('resolveGeminiApiKey returns the env key when set and ignores placeholders', () => {
  const prev = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'AIzaTestKey1234567890';
    assert.equal(resolveGeminiApiKey().key, 'AIzaTestKey1234567890');
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
    // Placeholder is rejected; the local .env fallback only kicks in if it contains a real key.
    const fallback = resolveGeminiApiKey();
    assert.ok(fallback.key !== 'MY_GEMINI_API_KEY', 'placeholder must never be used as a key');
  } finally {
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }
});

test('getGeminiHealthStatus never leaks the raw API key', () => {
  const prev = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'AIzaSuperSecretKey987654321';
    const health = getGeminiHealthStatus();
    assert.equal(health.configured, true);
    assert.equal(health.source, 'env');
    assert.equal(health.model, DEFAULT_GEMINI_MODEL);
    assert.ok(health.keyFingerprint);
    assert.ok(!health.keyFingerprint!.includes('SuperSecretKey'), 'fingerprint must be masked');
    assert.ok(health.keyFingerprint!.startsWith('AIza'));
  } finally {
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }
});

test('getGeminiHealthStatus reports a helpful reason when the key is missing', () => {
  const prev = process.env.GEMINI_API_KEY;
  const cwd = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-gemini-'));
  try {
    delete process.env.GEMINI_API_KEY;
    process.chdir(tmp); // no .env fallback available here
    const health = getGeminiHealthStatus();
    assert.equal(health.configured, false);
    assert.match(String(health.reason), /GEMINI_API_KEY/i);
  } finally {
    process.chdir(cwd);
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('normalizeGeminiError maps quota / auth / timeout errors to safe messages', () => {
  const quota = normalizeGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED: Quota exceeded' });
  assert.equal(quota.statusCode, 429);
  assert.equal(quota.code, 'quota_exhausted');

  const auth = normalizeGeminiError({ status: 403, message: 'API_KEY_INVALID: The API key is invalid' });
  assert.equal(auth.statusCode, 503);
  assert.equal(auth.code, 'auth_failed');

  const timeout = normalizeGeminiError({ name: 'AbortError', message: 'The operation was aborted' });
  assert.equal(timeout.statusCode, 504);
  assert.equal(timeout.code, 'timeout');

  const unknown = normalizeGeminiError(new Error('Something upstream broke'));
  assert.equal(unknown.statusCode, 500);
  assert.equal(unknown.code, 'upstream_error');
});

test('fallback model list always includes the default model and is de-duplicated', () => {
  assert.ok(GEMINI_MODEL_FALLBACKS.includes(DEFAULT_GEMINI_MODEL));
  assert.equal(new Set(GEMINI_MODEL_FALLBACKS).size, GEMINI_MODEL_FALLBACKS.length);
});

test('fingerprintSecret masks short and long secrets', () => {
  assert.equal(fingerprintSecret(''), null);
  assert.equal(fingerprintSecret('abcd1234'), 'len=8');
  const fp = fingerprintSecret('AIza1234567890abcdef');
  assert.equal(fp, 'AIza…cdef (len=20)');
});
