import { fileURLToPath } from 'node:url';
import { Chess } from '../../apps/web/node_modules/chess.js/dist/esm/chess.js';
import { expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { test } from './helpers';

// Storage state written by global-setup: e2e_player signed in, synced, analysed, goals and training built.
export const PLAYER_STATE = fileURLToPath(new URL('../.auth/player.json', import.meta.url));
export { test, expect };

// Direct Rust API, for the test-only routes the BFF does not expose.
export const MOCK_LLM = process.env.MOCK_LLM_URL ?? 'http://localhost:8091';
export const RUST = process.env.RUST_API_URL ?? 'http://localhost:8080';
// The API requires X-Api-Secret when configured; the BFF adds it, direct calls to the Rust API must too.
export const API_SECRET = process.env.API_SHARED_SECRET ?? 'e2e-shared-secret';

export async function sessionToken(context: BrowserContext): Promise<string> {
  const cookie = (await context.cookies()).find((c) => c.name === 'cc_session');
  expect(cookie, 'session cookie present').toBeTruthy();
  return cookie!.value;
}

export async function apiGet<T>(request: APIRequestContext, path: string): Promise<T> {
  const res = await request.get(`/api${path}`);
  expect(res.ok(), `GET ${path}`).toBeTruthy();
  return (await res.json()) as T;
}

// Clicks a board square (click-to-move: source then target), using react-chessboard's data-square attribute.
export async function clickSquare(page: Page, square: string, board = 0): Promise<void> {
  await page.locator(`[data-square="${square}"]`).nth(board).click();
}

export async function playUci(page: Page, uci: string, board = 0): Promise<void> {
  await clickSquare(page, uci.slice(0, 2), board);
  await clickSquare(page, uci.slice(2, 4), board);
  if (uci.length === 5) {
    await page.getByRole('button', { name: new RegExp({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[uci[4]]!, 'i') }).click();
  }
}

// A legal move for the side to move, preferring captures/checks so scenario games make progress.
export function pickMove(fen: string): string {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  const best = moves.find((m) => m.san.includes('#')) ?? moves.find((m) => m.captured) ?? moves[0];
  return best.from + best.to + (best.promotion ?? '');
}

export function legalUci(fen: string): string[] {
  return new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

export function isProject(testInfo: { project: { name: string } }, name: string): boolean {
  return testInfo.project.name === name;
}

// ---- BYOK helpers (spec 09): the key lives in localStorage and may only ever reach the AI provider. ----
export const TEST_KEY = 'test-key-123';
const APP_ORIGIN = 'http://localhost:3000';

// Pre-seeds the key (journeys that are not about the settings page). Call before page.goto.
export async function seedKey(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    localStorage.setItem('ccai:settings', JSON.stringify({ provider: 'groq', key, model: 'mock-model' }));
  }, TEST_KEY);
}

// Records every request to the app origin that carries the key in its URL, headers or body.
export function watchKeyLeaks(page: Page): () => Promise<string[]> {
  const checks: Promise<string | null>[] = [];
  page.on('request', (req) => {
    if (!req.url().startsWith(APP_ORIGIN)) return;
    checks.push(
      req.allHeaders().then((h) =>
        (req.url() + JSON.stringify(h) + (req.postData() ?? '')).includes(TEST_KEY) ? `${req.method()} ${req.url()}` : null,
      ),
    );
  });
  return async () => (await Promise.all(checks)).filter((v): v is string => v !== null);
}

export async function lastAuth(request: APIRequestContext): Promise<string | null> {
  return ((await (await request.get(`${MOCK_LLM}/__control/last-auth`)).json()) as { authorization: string | null }).authorization;
}

export async function resetLlm(request: APIRequestContext): Promise<void> {
  expect((await request.post(`${MOCK_LLM}/__control/reset`)).ok()).toBeTruthy();
}
