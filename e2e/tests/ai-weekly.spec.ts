import { expect, PLAYER_STATE, resetLlm, seedKey, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

const WEEK = 'section[aria-labelledby="week-title"]';

test('weekly report: without a key Today shows the template label', async ({ page }) => {
  await page.goto('/today');
  const week = page.locator(WEEK);
  await expect(week.getByRole('heading', { name: 'Your week' })).toBeVisible();
  await expect(week.getByText('Built from your stats')).toBeVisible();
  await expect(week.getByText('Written by your AI')).toHaveCount(0);
});

test('weekly report: with a key the provider writes it, and the key never leaks', async ({ page, request }) => {
  await resetLlm(request);
  await seedKey(page);
  const leaks = watchKeyLeaks(page);

  await page.goto('/today');
  const week = page.locator(WEEK);
  await expect(week.getByRole('heading', { name: 'Your week' })).toBeVisible();
  await expect(week.getByText('Written by your AI')).toBeVisible({ timeout: 30_000 });
  await expect(week.getByRole('link', { name: 'Fix your mistakes' })).toHaveAttribute('href', '/train/mistakes');
  expect(await leaks()).toEqual([]);
});
