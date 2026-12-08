import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Mine = { openings: unknown[]; mistakes: { opening: string; played_san: string; count: number }[] };

test('openings: "What you play" shows; mistakes and the drill show only when there are early mistakes', async ({ page }) => {
  // The page loads on the server, so read the same data through the BFF.
  const mine = (await (await page.request.get('/api/openings/mine')).json()) as Mine;
  await page.goto('/openings');
  await expect(page.getByRole('heading', { name: 'Your openings', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What you play' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Where you go wrong' })).toBeVisible();

  if (mine.openings.length === 0) await expect(page.getByText('Sync games to see your openings.').first()).toBeVisible();
  else await expect(page.getByRole('region', { name: 'What you play' }).getByRole('row').nth(1)).toBeVisible();

  if (mine.mistakes.length === 0) {
    await expect(page.getByText('No opening mistakes found in your last 100 games.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Drill these positions' })).toHaveCount(0);
  } else {
    const m = mine.mistakes[0]!;
    await expect(page.getByText(`${m.opening}: you played ${m.played_san} (${m.count}× in your games)`)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Drill these positions' })).toBeVisible();
    await expect(page.getByText(`Find a better move than ${m.played_san}`)).toBeVisible();
  }
});
