import { expect, PLAYER_STATE, resetLlm, seedKey, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

// The weekly report sits behind "More detail" on Progress.
async function openWeek(page: import('@playwright/test').Page) {
  await page.goto('/insights');
  await page.getByText('More detail', { exact: true }).click();
}

const WEEK = 'section:has(h2:text-is("Your week"))';

test('weekly report: without a key Progress shows the template label', async ({ page }) => {
  await openWeek(page);
  const week = page.locator(WEEK);
  await expect(week.getByRole('heading', { name: 'Your week' })).toBeVisible();
  await expect(week.getByText('Built from your stats')).toBeVisible();
  await expect(week.getByText('Written by your AI')).toHaveCount(0);
});

test('weekly report: with a key the provider writes it, and the key never leaks', async ({ page, request }) => {
  await resetLlm(request);
  await seedKey(page);
  const leaks = watchKeyLeaks(page);

  await openWeek(page);
  const week = page.locator(WEEK);
  await expect(week.getByRole('heading', { name: 'Your week' })).toBeVisible();
  await expect(week.getByText('Written by your AI')).toBeVisible({ timeout: 30_000 });
  await expect(week.getByRole('link', { name: 'Fix your mistakes' })).toHaveAttribute('href', '/train/mistakes');
  expect(await leaks()).toEqual([]);
});
