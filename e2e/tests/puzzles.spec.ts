import { Chess } from '../../apps/web/node_modules/chess.js/dist/esm/chess.js';
import { API_SECRET, expect, legalUci, PLAYER_STATE, playUci, RUST, sessionToken, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Puzzle = { id: string; source: 'own' | 'lichess'; fen: string; moves: string[]; has_setup: boolean };
type Batch = { items: Puzzle[]; puzzle_rating: number };

// Lichess puzzles: moves[0] is the setup the app plays itself, the user then plays moves[1], moves[3], ...
// Own-blunder puzzles: the user plays moves[0], moves[2], ...
async function solve(page: import('@playwright/test').Page, p: Puzzle) {
  for (let i = p.has_setup ? 1 : 0; i < p.moves.length; i += 2) {
    await expect(page.getByText('Your move.')).toBeVisible();
    await playUci(page, p.moves[i]);
  }
  await expect(page.getByText('Solved!')).toBeVisible();
}

// A legal first user move that is not the solution (and does not mate).
function wrongMove(p: Puzzle): string {
  const chess = new Chess(p.fen);
  const first = p.has_setup ? 1 : 0;
  if (p.has_setup) chess.move({ from: p.moves[0].slice(0, 2), to: p.moves[0].slice(2, 4), promotion: p.moves[0][4] });
  const fen = chess.fen();
  const bad = legalUci(fen).find((m) => m !== p.moves[first] && !new Chess(fen).move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san.includes('#'));
  expect(bad).toBeTruthy();
  return bad!;
}

test('puzzles: /puzzles only ever shows own puzzles or the empty state', async ({ page }) => {
  const res = page.waitForResponse((r) => r.url().includes('/api/puzzles/next') && r.ok());
  await page.goto('/puzzles');
  await expect(page.getByRole('heading', { name: 'Puzzles from your games' })).toBeVisible();
  const batch = (await (await res).json()) as Batch;
  for (const p of batch.items) {
    expect(p.source).toBe('own');
    expect(p.id.startsWith('own-')).toBe(true);
  }
  if (batch.items.length === 0) {
    await expect(page.getByText('No puzzles yet. Sync and let your games be analysed; each mistake becomes a puzzle.')).toBeVisible();
  } else {
    await expect(page.getByText(/^(Your move\.|Opponent is moving)/)).toBeVisible();
  }
});

test('practice: /practice shows a library puzzle, and only lichess puzzles are served', async ({ page }) => {
  const seen: Puzzle[] = [];
  await page.route('**/api/puzzles/next*', async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as Batch;
    seen.push(...body.items);
    await route.fulfill({ response: res, json: body });
  });
  await page.goto('/practice');
  await expect(page.getByRole('heading', { name: 'Puzzle practice' })).toBeVisible();
  await expect(page.getByText(/^(Your move\.|Opponent is moving)/)).toBeVisible();
  expect(seen.length).toBeGreaterThan(0);
  for (const p of seen) expect(p.source).toBe('lichess');
  await expect(page.getByRole('link', { name: /Timed puzzles/ })).toBeVisible();
});

test('puzzles: solve one (rating changes), fail one, and it is due again after time travel', async ({ page }) => {
  // The page loads its own set; capture it so the solutions are known.
  let batch: Batch | undefined;
  await page.route('**/api/puzzles/next*', async (route) => {
    const res = await route.fetch();
    batch = (await res.json()) as Batch;
    await route.fulfill({ response: res, json: batch });
  });
  await page.goto('/puzzles');
  await expect(page.getByText(/^(Your move\.|Opponent is moving)/)).toBeVisible();
  expect(batch && batch.items.length).toBeGreaterThanOrEqual(2);
  const [first, second] = batch!.items;

  await page.getByText('Details', { exact: true }).click();
  await expect(page.getByText(/^Puzzle rating \d+/)).toBeVisible();
  await solve(page, first);
  await expect(page.getByText(/Your puzzle score changed by \+/)).toBeVisible();

  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(page.getByText(/^(Your move\.|Opponent is moving)/)).toBeVisible();
  await expect(page.getByText('Your move.')).toBeVisible();
  await playUci(page, wrongMove(second));
  // A wrong move may first show "Checking your move…" (engine check, up to 8 s).
  await expect(page.getByText('Not this time. The solution is below.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Your puzzle score changed by -/)).toBeVisible();

  // The failed puzzle is an SRS item due in 1 day; move the clock past that through the Rust test route
  // (the BFF allowlist does not expose /__test/*, so call the API with the session token directly).
  const token = await sessionToken(page.context());
  const travel = await page.request.post(`${RUST}/v1/__test/time-travel`, {
    headers: { authorization: `Bearer ${token}`, 'x-api-secret': API_SECRET },
    data: { days: 2 },
  });
  expect(travel.status()).toBe(204);
  const next = await (await page.request.get('/api/puzzles/next?n=10')).json();
  expect(next.items.map((p: Puzzle) => p.id)).toContain(second.id);

  // And it is served in the UI too.
  const again = page.waitForResponse((r) => r.url().includes('/api/puzzles/next') && r.ok());
  await page.reload();
  expect((await (await again).json()).items.map((p: Puzzle) => p.id)).toContain(second.id);
});

test('puzzles: an own puzzle shows where it came from, or the empty state', async ({ page }) => {
  const res = page.waitForResponse((r) => r.url().includes('/api/puzzles/next') && r.ok());
  await page.goto('/puzzles');
  await expect(page.getByRole('heading', { name: 'Puzzles from your games' })).toBeVisible();
  const batch = (await (await res).json()) as Batch;
  if (batch.items.length === 0) await expect(page.getByText(/^No puzzles yet\./)).toBeVisible();
  else await expect(page.getByText(/Your game vs /).first()).toBeVisible();
});
