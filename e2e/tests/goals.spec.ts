import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('ladder shows rungs from 500 to 2000 and this week\'s 4-5 goals with progress', async ({ page }) => {
  await page.goto('/ladder');
  const rungs = page.getByRole('list', { name: 'Rating rungs' }).getByRole('listitem');
  // passed + current + the next 15 rungs: the ladder runs through 2000 and beyond.
  await expect(rungs.filter({ hasText: /^2000/ })).toHaveCount(1);
  await expect(rungs.first()).toContainText('500');
  expect(await rungs.count()).toBeGreaterThanOrEqual(16);
  await expect(page.locator('[aria-current="step"]')).toContainText('Current');

  const goals = page.locator('section[aria-labelledby="goals-title"] ul > li');
  const count = await goals.count();
  expect(count).toBeGreaterThanOrEqual(4);
  expect(count).toBeLessThanOrEqual(5);
  for (let i = 0; i < count; i++) {
    await expect(goals.nth(i)).toContainText(/\d+ of \d+/);
    await expect(goals.nth(i).getByRole('progressbar')).toBeVisible();
  }
});
