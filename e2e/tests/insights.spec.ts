import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('insights: rating history renders, openings have rows, loss methods sum to the loss count', async ({ page }) => {
  await page.goto('/insights');
  await page.getByText('More detail', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();

  const chart = page.getByRole('img', { name: /rating over time/i });
  await expect(chart).toBeVisible();
  expect(await chart.locator('path').getAttribute('d')).toMatch(/^M/);

  await expect(page.getByRole('table').getByRole('row')).not.toHaveCount(1);

  // The loss bars read "N (P%)": together they must equal the number of losses in the games list.
  const counts = await page
    .locator('section:has(h2:text-is("How your games end")) li span:has-text("%)")')
    .allTextContents();
  expect(counts.length).toBeGreaterThan(0);
  const sum = counts.reduce((acc, text) => acc + Number(/^(\d+)/.exec(text.trim())![1]), 0);
  const insights = await (await page.request.get('/api/insights')).json();
  const expected = Object.values(insights.all_games.loss_methods as Record<string, number>).reduce((a, b) => a + b, 0);
  expect(sum).toBe(expected);
  const losses = await (await page.request.get('/api/games?filter=losses&per_page=1')).json();
  expect(sum).toBe(losses.total);
});
