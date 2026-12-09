import { Chess } from '../../apps/web/node_modules/chess.js/dist/esm/chess.js';
import { expect, pickMove, playUci, PLAYER_STATE, resetLlm, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('scenarios: play legal moves against the browser engine to the end, see result and debrief', async ({ page, request }) => {
  await resetLlm(request); // no key in this journey: the debrief is the template
  await page.goto('/scenarios');
  await expect(page.getByRole('heading', { name: 'Game scenarios' })).toBeVisible();
  await page.locator('main ul a[href^="/scenarios/run/"]').first().click();

  const started = page.waitForResponse((r) => /\/api\/scenarios\/[\w-]+\/runs$/.test(r.url()) && r.ok());
  await page.getByRole('button', { name: 'Start scenario' }).click();
  const run = (await (await started).json()) as { fen: string };
  await expect(page.getByText(/^Objective:/)).toBeVisible();

  const result = page.getByText(/^(Passed|Not passed)$/);
  // The position is tracked with chess.js: our move, then the engine's SAN read from the move list.
  const game = new Chess(run.fen);
  // At most 12 user moves; the run also ends early on mate or stalemate.
  for (let i = 0; i < 12; i++) {
    await expect(page.getByText(/Your move\./)).toBeVisible();
    const uci = pickMove(game.fen());
    await playUci(page, uci);
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (game.isGameOver()) break;
    const row = page.locator('ol li').nth(i);
    await expect(result.or(row.filter({ hasText: 'computer' }))).toBeVisible({ timeout: 60_000 });
    if (await result.isVisible()) break;
    game.move(/computer plays (\S+)/.exec((await row.textContent())!)![1]);
    if (game.isGameOver()) break;
  }

  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/At the end the evaluation was/).first()).toBeVisible();
  await expect(page.getByText('Verdict:')).toBeVisible();
  await expect(page.getByText('Key moment:')).toBeVisible();
  await expect(page.getByText('Tip:')).toBeVisible();
});
