// Mock of an OpenAI-compatible chat completions API for E2E. Zero dependencies (Node 22).
// Schema calls (response_format.json_schema.name) return e2e/mock-llm/responses/{name}.json.
// Chat calls (no schema) return "Coach reply: <first 40 chars of the last user message>".
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const RESPONSES = join(dirname(fileURLToPath(import.meta.url)), 'responses');

// Pulls played_san / best_san from the JSON facts in the last user message.
export function factsFrom(messages) {
  const last = [...(messages ?? [])].reverse().find((m) => m.role === 'user');
  const content = last?.content;
  const text = typeof content === 'string'
    ? content
    : (content ?? []).map((p) => p.text ?? '').join('\n');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      // fall through to the regex below
    }
  }
  const pick = (key) => (text.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`)) ?? [])[1] ?? '';
  return { played_san: pick('played_san'), best_san: pick('best_san'), text };
}

const lastUserText = (messages) => {
  const last = [...(messages ?? [])].reverse().find((m) => m.role === 'user');
  return typeof last?.content === 'string' ? last.content : JSON.stringify(last?.content ?? '');
};

// Returns the message content for a schema name, or null when there is no fixture.
export function schemaContent(name, messages) {
  if (!/^[a-z_]+$/.test(name)) return null;
  const file = join(RESPONSES, `${name}.json`);
  if (!existsSync(file)) return null;
  let raw = readFileSync(file, 'utf8');
  if (name === 'move_explanation') {
    const facts = factsFrom(messages);
    raw = raw
      .replaceAll('{{played_san}}', JSON.stringify(facts.played_san ?? '').slice(1, -1))
      .replaceAll('{{best_san}}', JSON.stringify(facts.best_san ?? '').slice(1, -1));
  }
  return raw;
}

export function createMockLlm() {
  let failRemaining = 0;
  let lastAuth = null;

  const send = (res, status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(obj));
  };

  async function readJson(req) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    return raw ? JSON.parse(raw) : {};
  }

  function completion(model, content) {
    return {
      id: 'chatcmpl-mock',
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: model ?? 'mock-model',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
  }

  async function handleChat(req, res) {
    const body = await readJson(req);
    if (failRemaining > 0) {
      failRemaining -= 1;
      return send(res, 429, { error: { message: 'mock rate limit', type: 'rate_limit_exceeded' } });
    }
    const name = body.response_format?.json_schema?.name;
    let content;
    if (name) {
      content = schemaContent(name, body.messages);
      if (content === null) {
        return send(res, 400, { error: { message: `no mock response for schema ${name}` } });
      }
    } else {
      content = `Coach reply: ${lastUserText(body.messages).slice(0, 40)}`;
    }
    return send(res, 200, completion(body.model, content));
  }

  async function handleControl(req, res, pathname) {
    if (pathname === '/__control/last-auth' && req.method === 'GET') return send(res, 200, { authorization: lastAuth });
    if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
    if (pathname === '/__control/reset') {
      failRemaining = 0;
      lastAuth = null;
      return send(res, 200, { ok: true });
    }
    if (pathname === '/__control/fail') {
      const { count } = await readJson(req);
      const n = Number(count);
      if (!Number.isInteger(n) || n < 0) return send(res, 400, { error: 'count must be an integer >= 0' });
      failRemaining = n;
      return send(res, 200, { ok: true, failRemaining });
    }
    return send(res, 404, { error: 'unknown control endpoint' });
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          // Playwright's extraHTTPHeaders (X-Forwarded-For) ride on cross-origin calls too, so echo what is asked.
          'Access-Control-Allow-Headers': ['authorization,content-type', req.headers['access-control-request-headers']].filter(Boolean).join(','),
          'Access-Control-Allow-Methods': 'POST,GET',
        });
        return res.end();
      }
      if (url.pathname.startsWith('/__control/')) return await handleControl(req, res, url.pathname);
      if (!url.pathname.startsWith('/__control/')) lastAuth = req.headers.authorization ?? null;
      if (url.pathname === '/v1/models' && req.method === 'GET') return send(res, 200, { object: 'list', data: [{ id: 'mock-model', object: 'model' }] });
      if (url.pathname === '/v1/chat/completions' && req.method === 'POST') return await handleChat(req, res);
      return send(res, 404, { error: 'not found' });
    } catch (err) {
      return send(res, 500, { error: { message: String(err.message) } });
    }
  });
}

// Direct start: node e2e/mock-llm/server.mjs (PORT defaults to 8091).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8091);
  createMockLlm().listen(port, '0.0.0.0', () => console.log(`mock-llm on :${port}`));
}
