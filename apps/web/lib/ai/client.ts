// Browser-only provider call (spec 09 BYOK). Plain fetch straight to the provider: the key goes only in
// the Authorization header, never in the URL, a log or any ChessClimb request.
import { firstJsonObject } from './json';
import { baseUrlFor, getSettings, type AiSettings, type Provider } from './settings';

export type AiErrorCode = 'no_key' | 'timeout' | 'http' | 'network' | 'empty' | 'bad_response';

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    readonly status?: number,
  ) {
    super(status ? `${code} ${status}` : code);
    this.name = 'AiError';
  }
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type ChatOptions = {
  messages: ChatMessage[];
  maxTokens: number;
  schema?: { name: string; schema: unknown };
};

const TIMEOUT_MS = 30_000;

// Cross-realm safe: a DOMException from fetch is not always instanceof Error.
function isAbort(err: unknown): boolean {
  return (err as { name?: unknown } | null)?.name === 'AbortError';
}

type Reply = { status: number; text: string };

function headers(key: string): Record<string, string> {
  return { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
}

async function post(url: string, key: string, body: unknown, signal: AbortSignal): Promise<Reply> {
  const res = await fetch(url, {
    method: 'POST',
    headers: headers(key),
    body: JSON.stringify(body),
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
  });
  return { status: res.status, text: await res.text() };
}

function contentOf(text: string): string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AiError('empty');
  }
  const content = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new AiError('empty');
  return content;
}

/**
 * One chat completion. Returns the message text. With `schema`, returns the first JSON object in it.
 * Throws AiError. The timeout covers the whole call, including the one retry.
 */
export async function chat({ messages, maxTokens, schema }: ChatOptions): Promise<string> {
  const settings = getSettings();
  if (!settings) throw new AiError('no_key');
  const url = `${baseUrlFor(settings.provider)}/chat/completions`;
  const base = { model: settings.model, messages, max_tokens: maxTokens, temperature: 0.3 };
  const withFormat = schema
    ? { ...base, response_format: { type: 'json_schema', json_schema: { name: schema.name, strict: true, schema: schema.schema } } }
    : base;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res = await post(url, settings.key, withFormat, controller.signal);
    // Some models reject response_format: retry once without it, the JSON is then parsed from the text.
    if (schema && res.status === 400 && res.text.includes('response_format')) {
      res = await post(url, settings.key, base, controller.signal);
    }
    if (res.status < 200 || res.status >= 300) throw new AiError('http', res.status);
    const content = contentOf(res.text);
    return schema ? (firstJsonObject(content) ?? content) : content;
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (isAbort(err)) throw new AiError('timeout');
    throw new AiError('network');
  } finally {
    clearTimeout(timer);
  }
}

// Non-chat models (speech, moderation, embeddings, TTS) are not offered as the coach's model.
const NON_CHAT = /whisper|tts|guard|embed|playai|orpheus/i;

function modelIds(text: string, provider: Provider): string[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const list = (data as { data?: unknown } | null)?.data;
  if (!Array.isArray(list)) return [];
  return list
    .map((m) => (m as { id?: unknown } | null)?.id)
    .filter((id): id is string => typeof id === 'string')
    .filter((id) => !NON_CHAT.test(id))
    .filter((id) => provider !== 'openrouter' || id.endsWith(':free'))
    .sort();
}

/** Lists the chat model ids for this key via GET {base}/models, sorted. Throws AiError otherwise. */
export async function listModels(settings: AiSettings | null = getSettings()): Promise<string[]> {
  if (!settings) throw new AiError('no_key');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${baseUrlFor(settings.provider)}/models`, {
      method: 'GET',
      headers: headers(settings.key),
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
    });
    if (!res.ok) throw new AiError('http', res.status);
    return modelIds(await res.text(), settings.provider);
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (isAbort(err)) throw new AiError('timeout');
    throw new AiError('network');
  } finally {
    clearTimeout(timer);
  }
}

/** Checks the key. Resolves on success, throws AiError otherwise. */
export async function testKey(settings: AiSettings | null = getSettings()): Promise<void> {
  await listModels(settings);
}
