import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import fs from 'fs';
import path from 'path';

/* ============================================================================
 * KitchKraft AI Assistant — Gemini client (server-side only)
 *
 * Timeout / latency design
 * ------------------------
 * - The request is bounded end-to-end by a DEADLINE (default 22 s, override with
 *   GEMINI_TIMEOUT_MS). The deadline applies to the WHOLE generation attempt
 *   (model fallback + backoff + the HTTP call), never per model attempt.
 * - The SDK's own retry layer is DISABLED (attempts: 1). The previous config
 *   retried 429/5xx 3 times × 45 s per model × 4 models — and, because
 *   RESOURCE_EXHAUSTED (429) was in the retry list, a quota-exhausted key
 *   produced a 5 s → 15 s → 45 s wait and surfaced as "took too long".
 * - Retries are now explicit and fast: at most 2 attempts with a short backoff,
 *   only for transient network/5xx errors — never for 429 quota errors (retrying
 *   an exhausted quota only burns more time and never succeeds).
 * - When the primary model is unavailable (404) or the primary is quota-exhausted,
 *   the next model is tried. Different Gemini models have separate quota buckets.
 * ========================================================================== */

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

/** Models tried in order. Override the first one with GEMINI_MODEL (PM2 / .env). */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';

export const GEMINI_MODEL_FALLBACKS = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

/** How long a model that returned 404/429 is deprioritised before being tried first again. */
export const MODEL_COOLDOWN_MS = 10 * 60 * 1000;

/**
 * Per-model health memory (process-local). A model that just answered 429 (quota
 * exhausted) or 404 (not available for this key) is moved to the back of the chain for
 * MODEL_COOLDOWN_MS so subsequent requests don't waste 9s re-discovering the same
 * failure on every single ask.
 */
const modelHealth = new Map<string, { until: number; reason: 'quota' | 'unavailable' }>();

/** Marks a model unhealthy (internal). */
export function markModelUnhealthy(model: string, reason: 'quota' | 'unavailable', cooldownMs = MODEL_COOLDOWN_MS): void {
  modelHealth.set(model, { until: Date.now() + cooldownMs, reason });
}

/** Clears health memory (tests). */
export function resetModelHealth(): void {
  modelHealth.clear();
}

/** Returns the models to try in priority order for the current moment. */
export function getModelAttemptOrder(chain: string[], now = Date.now()): string[] {
  const healthy: string[] = [];
  const cooling: string[] = [];
  for (const model of chain) {
    const h = modelHealth.get(model);
    if (h && h.until > now) cooling.push(model);
    else healthy.push(model);
  }
  // Healthy models first (original order), then cooling models as last-resort fallbacks.
  return [...healthy, ...cooling];
}

/** End-to-end deadline for one assistant reply (ms) — comfortably below the 30 s client cap. */
export const DEFAULT_GEMINI_DEADLINE_MS = 20_000;
/** Max time one model attempt may take before we move to the next model. */
export const PER_MODEL_ATTEMPT_TIMEOUT_MS = 8_000;
/** Max total attempts for transient (non-quota, non-auth) errors. */
export const MAX_TRANSIENT_ATTEMPTS = 2;
/** Backoff before a transient retry (ms). */
export const TRANSIENT_BACKOFF_MS = 700;

const configuredDeadline = Number(process.env.GEMINI_TIMEOUT_MS || 0);
const DEADLINE_MS =
  Number.isFinite(configuredDeadline) && configuredDeadline >= 5000
    ? configuredDeadline
    : DEFAULT_GEMINI_DEADLINE_MS;

export interface GeminiHealthStatus {
  configured: boolean;
  model: string;
  source: 'env' | 'none';
  keyFingerprint: string | null;
  reason?: string;
}

function readEnvFileValue(envFilePath: string, key: string): string {
  try {
    if (!fs.existsSync(envFilePath)) return '';
    const lines = fs.readFileSync(envFilePath, 'utf8').split(/\r?\n/);
    let value = '';
    for (const line of lines) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      if (match[1] !== key) continue;
      value = match[2].trim().replace(/^["']|["']$/g, '');
    }
    return value;
  } catch {
    return '';
  }
}

/**
 * Resolves the server-side Gemini API key. The key must live ONLY in server environment
 * variables (PM2 ecosystem / .env). It is never returned to the browser.
 */
export function resolveGeminiApiKey(): { key: string; source: 'env' | 'none' } {
  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY' && envKey !== 'MY_GEMINI_API_KEY_HERE') {
    return { key: envKey, source: 'env' };
  }
  const fromFile = readEnvFileValue(path.resolve(process.cwd(), '.env'), 'GEMINI_API_KEY');
  if (fromFile && fromFile !== 'MY_GEMINI_API_KEY') {
    return { key: fromFile, source: 'env' };
  }
  return { key: '', source: 'none' };
}

export function resolveGeminiModel(): string {
  return String(process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;
}

/** Ordered, de-duplicated list of models to try for this key. */
export function resolveGeminiModelChain(): string[] {
  return Array.from(new Set([resolveGeminiModel(), ...GEMINI_MODEL_FALLBACKS]));
}

/** Non-sensitive fingerprint for diagnostics (never reveals the key). */
export function fingerprintSecret(secret: string): string | null {
  const trimmed = String(secret || '').trim();
  if (!trimmed) return null;
  if (trimmed.length <= 8) return `len=${trimmed.length}`;
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)} (len=${trimmed.length})`;
}

export function getGeminiHealthStatus(): GeminiHealthStatus {
  const { key, source } = resolveGeminiApiKey();
  if (!key) {
    return {
      configured: false,
      model: resolveGeminiModel(),
      source: 'none',
      keyFingerprint: null,
      reason: 'GEMINI_API_KEY is not set in the server environment.',
    };
  }
  return {
    configured: true,
    model: resolveGeminiModel(),
    source,
    keyFingerprint: fingerprintSecret(key),
  };
}

export function getGeminiClient(): GoogleGenAI | null {
  const { key } = resolveGeminiApiKey();
  if (!key) return null;
  if (!cachedClient || cachedKey !== key) {
    cachedKey = key;
    const baseUrl = String(process.env.GEMINI_BASE_URL || '').trim();
    cachedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        // Per-HTTP-call cap is smaller than the overall deadline so one stalled
        // request cannot eat the whole budget.
        timeout: Math.max(3000, Math.min(DEADLINE_MS, 15_000)),
        // Retries are handled explicitly below (bounded, quota-aware).
        retryOptions: { attempts: 1 },
        // Optional custom endpoint (used only for local/staging verification).
        ...(baseUrl ? { baseUrl } : {}),
      },
    });
  }
  return cachedClient;
}

export interface AssistantChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantImageInput {
  mimeType: string;
  dataBase64: string;
}

export class GeminiError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'GeminiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function errorText(err: any): string {
  const parts = [err?.message, err?.response?.error?.message, typeof err?.response === 'string' ? err?.response : ''];
  try {
    if (err?.error?.message) parts.push(err.error.message);
  } catch {
    // ignore
  }
  return parts.filter(Boolean).join(' | ');
}

function errorStatus(err: any): number {
  return Number(err?.status || err?.statusCode || err?.error?.code || err?.response?.status || 0) || 0;
}

export function isModelUnavailableError(err: any): boolean {
  const msg = errorText(err);
  const status = errorStatus(err);
  return (
    status === 404 ||
    /NOT_FOUND|not found for API version|is not supported for generateContent|models\/[^\s]+ is not found/i.test(msg)
  );
}

export function isQuotaOrRateError(err: any): boolean {
  const msg = errorText(err);
  const status = errorStatus(err);
  return status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
}

function isAuthError(err: any): boolean {
  const msg = errorText(err);
  const status = errorStatus(err);
  return status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg);
}

function isTimeoutError(err: any): boolean {
  const msg = errorText(err);
  const name = String(err?.name || '');
  const code = String(err?.code || '');
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    code === 'ETIMEDOUT' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    /timeout|timed out|deadline/i.test(msg)
  );
}

function isTransientError(err: any): boolean {
  const status = errorStatus(err);
  const msg = errorText(err);
  const code = String(err?.code || '').toUpperCase();
  if (isQuotaOrRateError(err) || isAuthError(err) || isModelUnavailableError(err)) return false;
  if (status === 408 || status >= 500) return true;
  if (code === 'ECONNRESET' || code === 'ECONNREFUSED' || code === 'EAI_AGAIN' || code === 'ENOTFOUND') return true;
  if (/network|socket hang up|ECONNRESET|fetch failed|temporarily unavailable/i.test(msg)) return true;
  return false;
}

/** Converts any SDK / network failure into a safe, user-facing GeminiError. */
export function normalizeGeminiError(err: any): GeminiError {
  if (err instanceof GeminiError) return err;
  if (isQuotaOrRateError(err)) {
    return new GeminiError(
      'AI Assistant reached its current usage quota. Please try again shortly or reach us on WhatsApp at +91 9431892187.',
      429,
      'quota_exhausted'
    );
  }
  if (isAuthError(err)) {
    return new GeminiError(
      'AI Assistant service is temporarily unavailable (authentication failed). Please contact our team directly via WhatsApp or the Contact Us form.',
      503,
      'auth_failed'
    );
  }
  if (isTimeoutError(err)) {
    return new GeminiError(
      'AI Assistant took too long to respond. Please try again — or reach our team on WhatsApp at +91 9431892187.',
      504,
      'timeout'
    );
  }
  const status = errorStatus(err);
  const msg = errorText(err).slice(0, 300) || 'Failed to generate AI response.';
  return new GeminiError(msg, status >= 400 && status < 600 ? status : 500, 'upstream_error');
}

export interface GeminiGenerateOptions {
  /** Primary text prompt for this turn. */
  message: string;
  /** Conversation history (text turns). */
  history: AssistantChatTurn[];
  /** Server-side system instruction (catalog, language, safety rules). */
  systemInstruction: string;
  /** Optional image (base64, no data-URL prefix) for Gemini vision understanding. */
  image?: AssistantImageInput | null;
  temperature?: number;
  maxOutputTokens?: number;
  /** Override the overall deadline (ms) for tests. */
  deadlineMs?: number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Calls Gemini `generateContent` with:
 *  - an end-to-end deadline for the whole reply (model fallback + retry included),
 *  - fast, bounded retries only for transient errors (never for quota/auth),
 *  - model fallback on 404 / quota-exhausted models (separate quota buckets),
 *  - secret-free structured diagnostics.
 */
export async function generateKitchKraftAssistantReply(options: GeminiGenerateOptions): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new GeminiError(
      'KitchKraft AI Assistant is temporarily unavailable because the server AI key is not configured.',
      503,
      'api_key_missing'
    );
  }

  const deadlineMs = Math.max(3000, options.deadlineMs ?? DEADLINE_MS);
  const deadlineAt = Date.now() + deadlineMs;
  // Models that recently failed with quota/404 are tried last so they don't eat the
  // per-model timeout before the working model is reached.
  const modelsToTry = getModelAttemptOrder(resolveGeminiModelChain());

  const userParts: any[] = [{ text: options.message }];
  if (options.image?.dataBase64) {
    userParts.push({
      inlineData: { mimeType: options.image.mimeType, data: options.image.dataBase64 },
    });
  }
  const contents = [
    ...options.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    { role: 'user', parts: userParts },
  ];

  const startedAt = Date.now();
  let lastError: any = null;
  let attemptsUsed = 0;

  outer: for (let m = 0; m < modelsToTry.length; m++) {
    const model = modelsToTry[m];
    let transientAttempts = 0;

    while (true) {
      const remaining = deadlineAt - Date.now();
      if (remaining <= 250) {
        // Out of time before we could even start this attempt.
        if (!lastError) {
          lastError = Object.assign(new Error(`Gemini reply deadline of ${deadlineMs}ms exceeded`), {
            name: 'TimeoutError',
          });
        }
        break outer;
      }

      // A single model attempt is bounded by the smaller of: the remaining overall
      // deadline and the per-model attempt cap — so one slow model cannot consume the
      // whole budget and block the remaining model fallbacks.
      const perAttemptMs = Math.min(remaining, PER_MODEL_ATTEMPT_TIMEOUT_MS);
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          const e: any = new Error(`Gemini model attempt timed out after ${perAttemptMs}ms`);
          e.name = 'TimeoutError';
          reject(e);
        }, perAttemptMs);
      });

      attemptsUsed++;
      try {
        const response = await Promise.race([
          ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: options.systemInstruction,
              temperature: options.temperature ?? 0.4,
              maxOutputTokens: options.maxOutputTokens ?? 900,
              // MINIMAL thinking keeps responses fast for a shopping assistant
              // (no long chain-of-thought before the first token).
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          }),
          timeoutPromise,
        ]);

        const text = (response.text || '').trim();
        if (!text) {
          lastError = new GeminiError('Assistant returned an empty response. Please try asking again.', 502, 'empty_response');
          break; // try next model
        }
        // A successful reply clears any previous cooldown for this model.
        modelHealth.delete(model);
        console.info(
          `[KitchKraft AI] reply ok model=${model} attempt=${attemptsUsed} elapsedMs=${Date.now() - startedAt} chars=${text.length}`
        );
        return text;
      } catch (err: any) {
        lastError = err;

        if (isModelUnavailableError(err)) {
          markModelUnhealthy(model, 'unavailable');
          console.warn(`[KitchKraft AI] model=${model} unavailable (404); trying next model.`);
          break; // next model
        }
        if (isQuotaOrRateError(err)) {
          // Quota is per model — try the next model immediately (separate bucket).
          markModelUnhealthy(model, 'quota');
          console.warn(
            `[KitchKraft AI] model=${model} quota/rate limited (${errorStatus(err)}); trying next model.`
          );
          break; // next model
        }
        if (isAuthError(err)) {
          console.error(`[KitchKraft AI] model=${model} auth failed (${errorStatus(err)}); aborting.`);
          break outer; // auth errors won't be fixed by another model
        }
        if (isTransientError(err) && transientAttempts + 1 < MAX_TRANSIENT_ATTEMPTS) {
          transientAttempts++;
          const backoff = TRANSIENT_BACKOFF_MS;
          if (deadlineAt - Date.now() > backoff + 500) {
            console.warn(
              `[KitchKraft AI] model=${model} transient error (${errorStatus(err)}); retry ${transientAttempts} after ${backoff}ms.`
            );
            await sleep(backoff);
            continue; // retry same model
          }
        }
        if (isTimeoutError(err) && Date.now() < deadlineAt - 500) {
          // A slow model timed out but there is still budget — try the next (faster) model.
          console.warn(`[KitchKraft AI] model=${model} attempt timed out (${Math.round(perAttemptMs)}ms); trying next model.`);
          break; // next model
        }
        console.warn(
          `[KitchKraft AI] model=${model} failed status=${errorStatus(err)} msg=${errorText(err).slice(0, 140)}`
        );
        break; // non-transient or attempts exhausted → next model
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    }
  }

  const normalized = normalizeGeminiError(lastError);
  // If we hit the deadline after models were unavailable/quota-limited, prefer the most
  // actionable cause (quota/auth/model) over the generic timeout when we have it.
  const actionable = lastError && !isTimeoutError(lastError) ? normalizeGeminiError(lastError) : normalized;
  const finalError = isQuotaOrRateError(lastError)
    ? actionable
    : normalized;
  console.error(
    `[KitchKraft AI] generation failed code=${finalError.code} status=${finalError.statusCode} model=${modelsToTry[modelsToTry.length - 1]} attempts=${attemptsUsed} elapsedMs=${Date.now() - startedAt}`
  );
  throw finalError;
}