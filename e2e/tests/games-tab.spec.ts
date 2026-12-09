import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('Games tab opens /games and rows show Accuracy or Review', async ({ page }) => {
  await page.goto('/today');
  await page.getByRole('link', { name: 'Games', exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible();
  const row = page.locator('ul > li').filter({ has: page.locator('a[href^="/review/"]') }).first();
  await expect(row.getByText(/Accuracy|Review/).first()).toBeVisible();
});
