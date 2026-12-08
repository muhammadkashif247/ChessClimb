import type { Page } from '@playwright/test';
import { Chess } from '../../apps/web/node_modules/chess.js/dist/esm/chess.js';
import { expect, legalUci, PLAYER_STATE, playUci, resetLlm, seedKey, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

type Puzzle = { id: string; fen: string; moves: string[]; has_setup: boolean; themes: string[] };
type Batch = { items: Puzzle[]; puzzle_rating: number };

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

test('puzzles: a hint is written by the AI, a wrong move gets the AI why-card, and the key never leaks', async ({ page, request }) => {
  await seedKey(page);
  await resetLlm(request);
  const leaks = watchKeyLeaks(page);

  // Capture the set so the first puzzle's solution and a wrong move are known.
  let batch: Batch | undefined;
  await page.route('**/api/puzzles/next*', async (route) => {
    const res = await route.fetch();
    batch = (await res.json()) as Batch;
    await route.fulfill({ response: res, json: batch });
  });
  await page.goto('/puzzles');
  await expect(page.getByText('Your move.')).toBeVisible();
  const first = batch!.items[0];

  const hint = page.getByRole('region', { name: 'Hint' });
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await expect(hint.getByText('Look for a back-rank idea')).toBeVisible({ timeout: 30_000 });
  await expect(hint.getByText('Written by your AI')).toBeVisible();

  await playUci(page, wrongMove(first));
  await expect(page.getByText('Not this time. The solution is below.')).toBeVisible();
  await page.getByRole('button', { name: "Why didn't that work?" }).click();
  const why = page.getByRole('region', { name: "Why didn't that work?" });
  await expect(why.getByText('This move leaves the back rank open')).toBeVisible({ timeout: 30_000 });
  await expect(why.getByText('Written by your AI')).toBeVisible();

  expect(await leaks(), 'the key must not reach the app origin').toEqual([]);
});
