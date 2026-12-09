import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('progress shows targets from 500 to 2000 and this week\'s 4-5 goals with progress', async ({ page }) => {
  await page.goto('/insights');
  await page.getByText('More detail', { exact: true }).click();
  const targets = page.locator('section').filter({ has: page.getByRole('heading', { name: 'All targets', exact: true }) });
  const rungs = targets.locator('li');
  // folded passed targets, the current target, up to 3 next targets and a "+N more" item.
  await expect(rungs.filter({ hasText: /targets? passed/ })).toHaveCount(1);
  await expect(rungs.filter({ hasText: /^\+\d+ more/ })).toHaveCount(1);
  await expect(rungs.filter({ hasText: 'Next' })).toHaveCount(3);
  await expect(page.locator('[aria-current="step"]')).toContainText('Current');

  const goals = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Weekly goals', exact: true }) }).locator('ul > li');
  const count = await goals.count();
  expect(count).toBeGreaterThanOrEqual(4);
  expect(count).toBeLessThanOrEqual(5);
  for (let i = 0; i < count; i++) {
    await expect(goals.nth(i)).toContainText(/\d+ of \d+/);
  }
});
