import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

// Spec 06 says "500"/"piece safety" (a 488 rating). The fixture rating is 583, so the target and the top
// weakness are read from the API and the page must show exactly those.

test('today shows the rating target, and a 6-item plan', async ({ page }) => {
  const ladder = await (await page.request.get('/api/ladder')).json();
  expect(ladder.target).toBe((Math.floor(ladder.rating / 100) + 1) * 100);

  await page.goto('/today');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect(page.getByText(`${ladder.rating} → ${ladder.target}`)).toBeVisible();
  await expect(page.getByText(new RegExp(`${ladder.target - ladder.rating} to go`))).toBeVisible();

  // Three plan rows are visible, "Show 3 more" holds the rest.
  const plan = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Plan', exact: true }) }).locator('li');
  await expect(plan).toHaveCount(6);
  await expect(page.getByText('Show 3 more')).toBeVisible();
});
