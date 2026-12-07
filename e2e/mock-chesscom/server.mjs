// Mock of the chess.com public API for E2E. Zero dependencies (Node 22).
// Serves e2e/fixtures/chesscom/{user}/... with ETag/304 and two test-only control endpoints.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'chesscom');
const USER_RE = /^[a-z0-9_-]+$/i;

export function createMockChessCom() {
  const locations = new Map(); // username -> location override

  function readFixture(relPath) {
    const file = join(FIXTURES, relPath);
    return existsSync(file) ? readFileSync(file, 'utf8') : null;
  }

  function userExists(user) {
    return USER_RE.test(user) && existsSync(join(FIXTURES, user, 'profile.json'));
  }

  // Returns the JSON body for a chess.com path, or null when unknown.
  function bodyFor(pathname) {
    const parts = pathname.split('/').filter(Boolean); // pub, player, {u}, ...
    if (parts[0] !== 'pub' || parts[1] !== 'player' || !parts[2]) return null;
    const user = parts[2].toLowerCase();
    if (!userExists(user)) return null;
    const rest = parts.slice(3);
    if (rest.length === 0) {
      const profile = JSON.parse(readFixture(join(user, 'profile.json')));
      if (locations.has(user)) profile.location = locations.get(user);
      return JSON.stringify(profile);
    }
    if (rest.length === 1 && rest[0] === 'stats') return readFixture(join(user, 'stats.json'));
    if (rest.length === 2 && rest[0] === 'games' && rest[1] === 'archives') {
      return readFixture(join(user, 'archives.json'));
    }
    if (rest.length === 3 && rest[0] === 'games' && /^\d{4}$/.test(rest[1]) && /^\d{2}$/.test(rest[2])) {
      return readFixture(join(user, 'games', rest[1], `${rest[2]}.json`));
    }
    return null;
  }

  function send(res, status, body, extra = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json', ...extra });
    res.end(body);
  }

  async function readJson(req) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    return raw ? JSON.parse(raw) : {};
  }

  async function handleControl(req, res, pathname) {
    if (req.method !== 'POST') return send(res, 405, '{"error":"method not allowed"}');
    if (pathname === '/__control/reset') {
      locations.clear();
      return send(res, 200, '{"ok":true}');
    }
    if (pathname === '/__control/location') {
      const { username, location } = await readJson(req);
      if (!username || typeof location !== 'string') {
        return send(res, 400, '{"error":"username and location required"}');
      }
      locations.set(String(username).toLowerCase(), location);
      return send(res, 200, '{"ok":true}');
    }
    return send(res, 404, '{"error":"unknown control endpoint"}');
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/__control/')) return await handleControl(req, res, url.pathname);
      if (req.method !== 'GET') return send(res, 405, '{"error":"method not allowed"}');
      const body = bodyFor(url.pathname);
      if (body === null) return send(res, 404, '{"code":0,"message":"Not Found"}');
      const etag = `"${createHash('sha1').update(body).digest('hex')}"`;
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag });
        return res.end();
      }
      return send(res, 200, body, { ETag: etag, 'Cache-Control': 'no-cache' });
    } catch (err) {
      return send(res, 500, JSON.stringify({ error: String(err.message) }));
    }
  });
  return server;
}

// Direct start: node e2e/mock-chesscom/server.mjs (PORT defaults to 8090).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8090);
  createMockChessCom().listen(port, '0.0.0.0', () => console.log(`mock-chesscom on :${port}`));
}
