import { expect, PLAYER_STATE, pickMove, playUci, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Move = { fen: string; status: 'active' | 'passed' | 'failed' };

test('scenarios: play legal moves to the end, see the result and debrief', async ({ page }) => {
  await page.goto('/scenarios');
  await expect(page.getByRole('heading', { name: 'Game scenarios' })).toBeVisible();
  await page.locator('main ul a[href^="/scenarios/run/"]').first().click();

  const started = page.waitForResponse((r) => /\/api\/scenarios\/[\w-]+\/runs$/.test(r.url()) && r.ok());
  await page.getByRole('button', { name: 'Start scenario' }).click();
  let fen = ((await (await started).json()) as { fen: string }).fen;
  await expect(page.getByText(/^Objective:/)).toBeVisible();

  // At most 12 user moves; the run also ends early on mate or stalemate.
  for (let i = 0; i < 12; i++) {
    await expect(page.getByText(/Your move\./)).toBeVisible();
    const moved = page.waitForResponse((r) => /\/api\/scenario-runs\/[\w-]+\/move$/.test(r.url()));
    await playUci(page, pickMove(fen));
    const res = await moved;
    expect(res.ok(), 'legal move accepted').toBeTruthy();
    const body = (await res.json()) as Move;
    fen = body.fen;
    if (body.status !== 'active') break;
  }

  await expect(page.getByText(/^(Passed|Not passed)$/)).toBeVisible();
  await expect(page.getByText(/Final evaluation \(you\)/)).toBeVisible();
  await expect(page.getByText('Verdict:')).toBeVisible();
  await expect(page.getByText('Key moment:')).toBeVisible();
  await expect(page.getByText('Tip:')).toBeVisible();
});
