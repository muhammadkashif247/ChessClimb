import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('ladder shows rungs from 500 to 2000 and this week\'s 4-5 goals with progress', async ({ page }) => {
  await page.goto('/ladder');
  const rungs = page.getByRole('list', { name: 'Rating rungs' }).locator('> li');
  // folded passed rungs, the current rung, up to 3 next rungs and a "+N more" item.
  await expect(rungs.filter({ hasText: /rungs? passed/ })).toHaveCount(1);
  await expect(rungs.filter({ hasText: /^\+\d+ more/ })).toHaveCount(1);
  await expect(rungs.filter({ hasText: 'Next' })).toHaveCount(3);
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
