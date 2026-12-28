import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import fs from 'fs';
import path from 'path';

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';
let cachedModel = '';

/**
 * Default Gemini model for the KitchKraft Shopping Assistant.
 * Kept in one place so it can be overridden via `GEMINI_MODEL` (PM2 / .env) without a redeploy.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

/**
 * Models tried (in order) when the primary model is not available for the configured API key.
 * Stored on the server only — never sent to the browser.
 */
export const GEMINI_MODEL_FALLBACKS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];

const REQUEST_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || 45_000) || 45_000;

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
  // Last-resort read of a local .env file when PM2 was started without --env-file.
  const fromFile = readEnvFileValue(path.resolve(process.cwd(), '.env'), 'GEMINI_API_KEY');
  if (fromFile && fromFile !== 'MY_GEMINI_API_KEY') {
    return { key: fromFile, source: 'env' };
  }
  return { key: '', source: 'none' };
}

export function resolveGeminiModel(): string {
  return String(process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;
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
    cachedModel = '';
    cachedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        timeout: REQUEST_TIMEOUT_MS,
        retryOptions: {
          attempts: 3,
          initialDelay: 0.6,
          maxDelay: 4,
          expBase: 2,
          jitter: 1,
          httpStatusCodes: [408, 429, 500, 502, 503, 504],
        },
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

function isModelUnavailableError(err: any): boolean {
  const msg = String(err?.message || '');
  const status = Number(err?.status || err?.statusCode || 0);
  return (
    status === 404 ||
    /NOT_FOUND|not found for API version|is not supported for generateContent|models\/[^\s]+ is not found/i.test(msg)
  );
}

function isQuotaOrRateError(err: any): boolean {
  const msg = String(err?.message || '');
  const status = Number(err?.status || err?.statusCode || 0);
  return status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
}

function isAuthError(err: any): boolean {
  const msg = String(err?.message || '');
  const status = Number(err?.status || err?.statusCode || 0);
  return status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg);
}

function isTimeoutError(err: any): boolean {
  const msg = String(err?.message || '');
  const name = String(err?.name || '');
  return name === 'AbortError' || /timeout|timed out|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT/i.test(msg);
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
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || '').slice(0, 300) || 'Failed to generate AI response.';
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
  /** Forward declaration of the requested user language for the instruction. */
  temperature?: number;
  maxOutputTokens?: number;
}

/**
 * Calls Gemini `generateContent` using the official Google GenAI SDK, with:
 *  - server-side API key only,
 *  - automatic model fallback when the configured model is unavailable for the key,
 *  - a hard per-request timeout,
 *  - structured, secret-free diagnostic logging.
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

  const requestedModel = resolveGeminiModel();
  const modelsToTry = Array.from(new Set([requestedModel, ...GEMINI_MODEL_FALLBACKS]));
  if (cachedModel && modelsToTry.includes(cachedModel)) {
    // Prefer the model that already worked for this key.
    modelsToTry.sort((a, b) => (a === cachedModel ? -1 : b === cachedModel ? 1 : 0));
  }

  const userParts: any[] = [{ text: options.message }];
  if (options.image?.dataBase64) {
    userParts.push({
      inlineData: {
        mimeType: options.image.mimeType,
        data: options.image.dataBase64,
      },
    });
  }

  const contents = [
    ...options.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    { role: 'user', parts: userParts },
  ];

  let lastError: any = null;
  const startedAt = Date.now();

  for (const model of modelsToTry) {
    // Hard per-request timeout: the SDK's own httpOptions.timeout covers the HTTP layer, and
    // Promise.race guarantees a bounded wait even if the SDK retries internally.
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const e: any = new Error(`Gemini request timed out after ${REQUEST_TIMEOUT_MS}ms`);
        e.name = 'TimeoutError';
        reject(e);
      }, REQUEST_TIMEOUT_MS);
    });
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: options.systemInstruction,
            temperature: options.temperature ?? 0.45,
            maxOutputTokens: options.maxOutputTokens ?? 1024,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        timeoutPromise,
      ]);

      const text = (response.text || '').trim();
      if (!text) {
        lastError = new GeminiError('Assistant returned an empty response. Please try asking again.', 502, 'empty_response');
        continue;
      }
      cachedModel = model;
      if (model !== requestedModel) {
        console.warn(`[KitchKraft AI] Primary model "${requestedModel}" unavailable — using fallback "${model}".`);
      }
      console.info(
        `[KitchKraft AI] reply ok model=${model} elapsedMs=${Date.now() - startedAt} chars=${text.length}`
      );
      return text;
    } catch (err: any) {
      lastError = err;
      if (isModelUnavailableError(err)) {
        console.warn(`[KitchKraft AI] Model "${model}" is not available for this key; trying next fallback.`);
        continue;
      }
      // Auth / quota / timeout errors are not fixed by switching models.
      break;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  const normalized = normalizeGeminiError(lastError);
  console.error(
    `[KitchKraft AI] generation failed code=${normalized.code} status=${normalized.statusCode} message=${normalized.message.slice(0, 200)}`
  );
  throw normalized;
}
