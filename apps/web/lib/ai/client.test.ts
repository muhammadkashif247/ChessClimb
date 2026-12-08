import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiError, chat, listModels, testKey } from './client';
import { saveSettings } from './settings';

const KEY = 'gsk_secret_test_key_123';
const GROQ = 'https://api.groq.com/openai/v1';
const OK_CONTENT = '{"summary":"s","what_went_wrong":"w","better_idea":"b","habit_tip":"h"}';

type Call = { url: string; init: RequestInit };

function reply(status: number, text: string) {
  return { status, ok: status >= 200 && status < 300, text: async () => text };
}

function completion(content: string): string {
  return JSON.stringify({ choices: [{ message: { content } }] });
}

function mockFetch(...replies: ReturnType<typeof reply>[]) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return replies.shift() ?? reply(500, 'no more replies');
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

const messages = [{ role: 'user' as const, content: 'Facts: {}' }];
const schema = { name: 'move_explanation', schema: { type: 'object' } };

beforeEach(() => {
  window.localStorage.clear();
  saveSettings({ provider: 'groq', key: KEY, model: 'openai/gpt-oss-20b' });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('chat request shape', () => {
  it('posts to the provider origin with exactly the two headers', async () => {
    const calls = mockFetch(reply(200, completion('hello')));
    await expect(chat({ messages, maxTokens: 100 })).resolves.toBe('hello');
    expect(calls[0].url).toBe(`${GROQ}/chat/completions`);
    expect(new URL(calls[0].url).origin).toBe('https://api.groq.com');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers).toEqual({ Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' });
    expect(calls[0].init.method).toBe('POST');
  });

  it('never puts the key in the URL or the body', async () => {
    const calls = mockFetch(reply(200, completion('ok')));
    await chat({ messages, maxTokens: 100, schema });
    expect(calls[0].url).not.toContain(KEY);
    expect(String(calls[0].init.body)).not.toContain(KEY);
  });

  it('sends a strict json_schema response_format and temperature 0.3 when a schema is given', async () => {
    const calls = mockFetch(reply(200, completion(OK_CONTENT)));
    await chat({ messages, maxTokens: 350, schema });
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.temperature).toBe(0.3);
    expect(body.max_tokens).toBe(350);
    expect(body.model).toBe('openai/gpt-oss-20b');
    expect(body.response_format).toEqual({
      type: 'json_schema',
      json_schema: { name: 'move_explanation', strict: true, schema: schema.schema },
    });
  });

  it('omits response_format for plain text', async () => {
    const calls = mockFetch(reply(200, completion('plain')));
    await chat({ messages, maxTokens: 400 });
    expect(JSON.parse(String(calls[0].init.body)).response_format).toBeUndefined();
  });
});

describe('chat errors', () => {
  it('throws no_key without any request when no key is saved', async () => {
    window.localStorage.clear();
    const calls = mockFetch();
    await expect(chat({ messages, maxTokens: 10 })).rejects.toMatchObject({ code: 'no_key' });
    expect(calls).toHaveLength(0);
  });

  it('keeps the key out of thrown errors', async () => {
    mockFetch(reply(401, `bad key ${KEY}`));
    const err = await chat({ messages, maxTokens: 10 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err).toMatchObject({ code: 'http', status: 401 });
    expect(String((err as Error).message)).not.toContain(KEY);
  });

  it('throws timeout after 30 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      ),
    );
    const pending = chat({ messages, maxTokens: 10 }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(pending).resolves.toMatchObject({ code: 'timeout' });
  });

  it('throws empty when the body has no message content', async () => {
    mockFetch(reply(200, '{"choices":[]}'));
    await expect(chat({ messages, maxTokens: 10 })).rejects.toMatchObject({ code: 'empty' });
  });
});

describe('response_format fallback', () => {
  it('retries once without response_format on a 400 that mentions it, then parses the JSON', async () => {
    const calls = mockFetch(
      reply(400, '{"error":{"message":"response_format is not supported"}}'),
      reply(200, completion(`Sure, here it is:\n\`\`\`json\n${OK_CONTENT}\n\`\`\``)),
    );
    const text = await chat({ messages, maxTokens: 350, schema });
    expect(JSON.parse(text)).toEqual(JSON.parse(OK_CONTENT));
    expect(calls).toHaveLength(2);
    expect(JSON.parse(String(calls[1].init.body)).response_format).toBeUndefined();
  });

  it('does not retry a 400 that does not mention response_format', async () => {
    const calls = mockFetch(reply(400, '{"error":"model not found"}'));
    await expect(chat({ messages, maxTokens: 350, schema })).rejects.toMatchObject({ code: 'http', status: 400 });
    expect(calls).toHaveLength(1);
  });
});

describe('testKey', () => {
  it('calls GET {base}/models with the same two headers and no key in the URL', async () => {
    const calls = mockFetch(reply(200, '{"data":[]}'));
    await testKey();
    expect(calls[0].url).toBe(`${GROQ}/models`);
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].url).not.toContain(KEY);
    expect(calls[0].init.headers).toEqual({ Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' });
  });

  it('throws http with the status when the key is rejected', async () => {
    mockFetch(reply(401, 'nope'));
    await expect(testKey()).rejects.toMatchObject({ code: 'http', status: 401 });
  });
});

describe('fetch privacy options', () => {
  const privacy = { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store' };

  it('chat sends no cookies, no referrer, follows no redirects and skips the HTTP cache', async () => {
    const calls = mockFetch(reply(200, completion('ok')));
    await chat({ messages, maxTokens: 10 });
    expect(calls[0].init).toMatchObject(privacy);
  });

  it('testKey uses the same options', async () => {
    const calls = mockFetch(reply(200, '{"data":[]}'));
    await testKey();
    expect(calls[0].init).toMatchObject(privacy);
  });
});

describe('listModels', () => {
  const OPENROUTER = 'https://openrouter.ai/api/v1';

  it('returns sorted chat model ids and drops speech, guard, embed and TTS models', async () => {
    mockFetch(
      reply(
        200,
        JSON.stringify({
          data: [
            { id: 'llama-3.3-70b' },
            { id: 'whisper-large-v3' },
            { id: 'llama-guard-4' },
            { id: 'text-embedding-3' },
            { id: 'playai-tts' },
            { id: 'canopylabs/orpheus-v1' },
            { id: 'distil-whisper-large-v3-en' },
            { id: 'gpt-oss-20b' },
          ],
        }),
      ),
    );
    await expect(listModels()).resolves.toEqual(['gpt-oss-20b', 'llama-3.3-70b']);
  });

  it('keeps only :free ids for OpenRouter', async () => {
    window.localStorage.clear();
    saveSettings({ provider: 'openrouter', key: KEY, model: '' });
    const calls = mockFetch(
      reply(200, JSON.stringify({ data: [{ id: 'z/paid' }, { id: 'openai/gpt-oss-20b:free' }, { id: 'a/free:free' }] })),
    );
    await expect(listModels()).resolves.toEqual(['a/free:free', 'openai/gpt-oss-20b:free']);
    expect(calls[0].url).toBe(`${OPENROUTER}/models`);
  });

  it('returns an empty list when the body is not the expected shape', async () => {
    mockFetch(reply(200, '{"object":"list"}'));
    await expect(listModels()).resolves.toEqual([]);
  });

  it('sends the key only in the Authorization header, with the privacy options', async () => {
    const calls = mockFetch(reply(200, '{"data":[{"id":"m1"}]}'));
    await listModels();
    expect(calls[0].url).not.toContain(KEY);
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.headers).toEqual({ Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' });
    expect(calls[0].init).toMatchObject({
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
    });
  });

  it('throws no_key without a request when no settings are saved', async () => {
    window.localStorage.clear();
    const calls = mockFetch();
    await expect(listModels()).rejects.toMatchObject({ code: 'no_key' });
    expect(calls).toHaveLength(0);
  });

  it('throws http with the status when the provider answers an error', async () => {
    mockFetch(reply(403, `forbidden ${KEY}`));
    const err = await listModels().catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'http', status: 403 });
    expect(String((err as Error).message)).not.toContain(KEY);
  });
});
