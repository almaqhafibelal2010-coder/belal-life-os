/**
 * Project Infinity Phase 12 — Vercel serverless OpenAI gateway.
 * Fails closed until origin, Supabase auth, allowlisted user and provider secrets exist.
 * Never logs prompts, context, access tokens or provider responses.
 * Phase 15: accepts only a validated evidence pack and returns only answers
 * that pass the evidence checks in _evidence-guard.js.
 */
import { answerFormat, buildModelInput, formatAnswer, readEvidenceContext, SYSTEM_INSTRUCTIONS, validateAnswer } from './_evidence-guard.js';

const MAX_BODY_BYTES = 24 * 1024;
const MAX_MESSAGE_CHARS = 1200;
const MAX_CONTEXT_CHARS = 16000;
// Reasoning tokens count against this limit, so 900 could end in cut-off answers.
const DEFAULT_OUTPUT_TOKENS = 1800;
// Both limits together stay below maxDuration (30 s) in vercel.json.
const AUTH_TIMEOUT_MS = 5000;
const PROVIDER_TIMEOUT_MS = 23000;
const timeout = ms => AbortSignal.timeout(ms);
const timedOut = error => error?.name === 'TimeoutError' || error?.name === 'AbortError';

function outputTokenLimit(env) {
  const configured = Number(env.OPENAI_MAX_OUTPUT_TOKENS);
  return Number.isInteger(configured) && configured >= 256 && configured <= 4000 ? configured : DEFAULT_OUTPUT_TOKENS;
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  return {};
}

function extractOutputText(payload) {
  if (typeof payload?.output_text === 'string') return payload.output_text.trim();
  const chunks = [];
  for (const item of Array.isArray(payload?.output) ? payload.output : []) {
    if (item?.type !== 'message') continue;
    for (const part of Array.isArray(item.content) ? item.content : []) {
      if (part?.type === 'output_text' && typeof part.text === 'string') chunks.push(part.text);
    }
  }
  return chunks.join('\n').trim();
}

function hasRefusal(payload) {
  return (Array.isArray(payload?.output) ? payload.output : []).some(item => Array.isArray(item?.content) && item.content.some(part => part?.type === 'refusal'));
}

export async function handleAIRequest(req, res, env = process.env, fetcher = globalThis.fetch) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' });
  if (env.LIFEOS_GATEWAY_ENABLED !== 'true') return send(res, 503, { error: 'gateway_disabled' });
  const required = ['OPENAI_API_KEY','OPENAI_MODEL','LIFEOS_ALLOWED_ORIGIN','SUPABASE_URL','SUPABASE_ANON_KEY','LIFEOS_ALLOWED_USER_ID'];
  if (required.some(key => !env[key])) return send(res, 503, { error: 'server_not_configured' });

  const origin = req.headers?.origin;
  if (!origin || origin !== env.LIFEOS_ALLOWED_ORIGIN) return send(res, 403, { error: 'origin_not_allowed' });
  const declaredLength = Number(req.headers?.['content-length'] || 0);
  if (declaredLength > MAX_BODY_BYTES) return send(res, 413, { error: 'request_too_large' });

  const auth = String(req.headers?.authorization || '');
  const match = auth.match(/^Bearer\s+([A-Za-z0-9._~-]{20,8192})$/);
  if (!match) return send(res, 401, { error: 'authentication_required' });

  if (typeof fetcher !== 'function') return send(res, 503, { error: 'network_unavailable' });
  let userResponse;
  try {
    userResponse = await fetcher(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
      method: 'GET', headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${match[1]}` }, signal: timeout(AUTH_TIMEOUT_MS)
    });
  } catch {
    return send(res, 503, { error: 'auth_provider_unavailable' });
  }
  if (!userResponse.ok) return send(res, 401, { error: 'invalid_session' });
  const user = await userResponse.json().catch(() => null);
  if (!user?.id || user.id !== env.LIFEOS_ALLOWED_USER_ID) return send(res, 403, { error: 'user_not_allowed' });

  let body;
  try { body = readBody(req); } catch { return send(res, 400, { error: 'invalid_json' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { error: 'invalid_request' });
  // Content-Length can be missing, so the parsed body is measured as well.
  if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY_BYTES) return send(res, 413, { error: 'request_too_large' });
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > MAX_MESSAGE_CHARS) return send(res, 400, { error: 'invalid_message' });
  const context = body.context ?? {};
  let contextJson;
  try { contextJson = JSON.stringify(context); } catch { return send(res, 400, { error: 'invalid_context' }); }
  if (contextJson.length > MAX_CONTEXT_CHARS) return send(res, 413, { error: 'context_too_large' });

  // Independent check: scope, period and every field are derived again from the
  // question. The scope chosen by the browser is never trusted.
  const { pack, error: evidenceError } = readEvidenceContext(context, message);
  if (evidenceError) return send(res, 422, { error: evidenceError });

  let providerResponse;
  try {
    providerResponse = await fetcher('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        instructions: SYSTEM_INSTRUCTIONS,
        input: buildModelInput(message, pack),
        text: { format: answerFormat(pack) },
        max_output_tokens: outputTokenLimit(env),
        store: false
      }),
      signal: timeout(PROVIDER_TIMEOUT_MS)
    });
  } catch (error) {
    return timedOut(error) ? send(res, 504, { error: 'provider_timeout' }) : send(res, 502, { error: 'openai_unavailable' });
  }
  if (!providerResponse.ok) {
    // Do not forward provider error bodies or secrets to the browser.
    return send(res, providerResponse.status === 429 ? 429 : 502, { error: providerResponse.status === 429 ? 'provider_rate_limited' : 'provider_request_failed' });
  }
  const payload = await providerResponse.json().catch(() => null);
  if (payload?.status && payload.status !== 'completed') return send(res, 502, { error: 'model_response_incomplete' });
  if (hasRefusal(payload)) return send(res, 502, { error: 'model_refused' });
  const raw = extractOutputText(payload);
  if (!raw) return send(res, 502, { error: 'empty_model_response' });
  const { sections, error: answerError } = validateAnswer(raw, pack);
  if (answerError) return send(res, 502, { error: answerError });
  return send(res, 200, { answer: formatAnswer(sections).slice(0, 6000), sections, model: env.OPENAI_MODEL });
}

export default async function handler(req, res) {
  return handleAIRequest(req, res);
}
