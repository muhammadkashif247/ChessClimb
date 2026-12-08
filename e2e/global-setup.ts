// Waits for the web app (through its BFF health route) and resets both mocks before any journey.
const WEB = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const MOCKS = [
  process.env.MOCK_CHESSCOM_URL ?? 'http://localhost:8090',
  process.env.MOCK_LLM_URL ?? 'http://localhost:8091',
];

async function waitFor(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = 'no response yet';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      last = `status ${res.status}`;
    } catch (err) {
      last = String(err);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${url} not ready after ${timeoutMs} ms (${last})`);
}

export default async function globalSetup(): Promise<void> {
  await waitFor(`${WEB}/api/healthz`, 180_000);
  for (const base of MOCKS) {
    const res = await fetch(`${base}/__control/reset`, { method: 'POST' });
    if (!res.ok) throw new Error(`reset ${base} failed: ${res.status}`);
  }
  await preparePlayer();
}

// ---- Shared signed-in, synced and analysed e2e_player (journeys 4-14 reuse this storage state). ----
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLAYER_STATE = fileURLToPath(new URL('./.auth/player.json', import.meta.url));
const MOCK_CHESSCOM = MOCKS[0];

async function bff(path: string, init: RequestInit & { cookie?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '10.250.0.1' };
  if (init.cookie) headers.cookie = init.cookie;
  return fetch(`${WEB}${path}`, { ...init, headers });
}

async function pollJson<T>(cookie: string, path: string, done: (v: T) => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < deadline) {
    const res = await bff(path, { cookie });
    if (res.ok) {
      const body = (await res.json()) as T;
      last = JSON.stringify(body).slice(0, 200);
      if (done(body)) return;
    } else last = `status ${res.status}`;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`${path} not ready after ${timeoutMs} ms (${last})`);
}

export async function preparePlayer(): Promise<void> {
  const start = await bff('/api/auth/start', { method: 'POST', body: JSON.stringify({ username: 'e2e_player' }) });
  const { verification_id, code } = (await start.json()) as { verification_id: string; code: string };
  await fetch(`${MOCK_CHESSCOM}/__control/location`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'e2e_player', location: code }),
  });
  const verify = await bff('/api/auth/verify', { method: 'POST', body: JSON.stringify({ verification_id }) });
  if (!verify.ok) throw new Error(`player sign-in failed: ${verify.status}`);
  const token = /cc_session=([^;]+)/.exec(verify.headers.get('set-cookie') ?? '')?.[1];
  if (!token) throw new Error('no session cookie from verify');
  const cookie = `cc_session=${token}`;

  // Sync and analysis run in the browser (spec 09): keep an app page open until the server shows both done.
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ extraHTTPHeaders: { 'X-Forwarded-For': '10.250.0.2' } });
    await context.addCookies([{ name: 'cc_session', value: token, domain: 'localhost', path: '/' }]);
    const page = await context.newPage();
    await page.goto(`${WEB}/onboarding`);
    await pollJson<{ sync_state: { status: string }; analysis: { done: number; total: number; background_remaining: number } }>(
      cookie, '/api/sync/status',
      (s) => s.sync_state.status === 'done' && s.analysis.total > 0 && s.analysis.done >= s.analysis.total && s.analysis.background_remaining === 0,
      20 * 60_000,
    );
  } finally {
    await browser.close();
  }
  await pollJson<{ goals: unknown[] }>(cookie, '/api/goals', (g) => g.goals.length >= 4, 5 * 60_000);
  await pollJson<{ groups: unknown[] }>(cookie, '/api/scenarios', (s) => s.groups.length > 0, 5 * 60_000);
  await pollJson<{ id: string }>(cookie, '/api/drill/next', (d) => !!d.id, 5 * 60_000);

  mkdirSync(dirname(PLAYER_STATE), { recursive: true });
  writeFileSync(
    PLAYER_STATE,
    JSON.stringify({
      cookies: [{ name: 'cc_session', value: token, domain: 'localhost', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' }],
      origins: [],
    }),
  );
}
