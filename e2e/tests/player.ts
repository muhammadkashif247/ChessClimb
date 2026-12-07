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
