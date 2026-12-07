import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

// Spec 06 says "500"/"piece safety" (a 488 rating). The fixture rating is 583, so the target and the top
// weakness are read from the API and the page must show exactly those.
const WEAKNESS_TITLES: Record<string, RegExp> = {
  piece_safety: /piece safety/i,
  time_use: /time use/i,
  resigning: /resigning too early/i,
  conversion: /converting winning positions/i,
  opening: /opening play/i,
  tactics_vision: /tactics and vision/i,
  transfer: /puzzle skill in games/i,
};

test('today shows the rating target, a 6-item plan and the top weakness', async ({ page }) => {
  const ladder = await (await page.request.get('/api/ladder')).json();
  expect(ladder.target).toBe((Math.floor(ladder.rating / 100) + 1) * 100);
  const insights = await (await page.request.get('/api/insights')).json();

  await page.goto('/today');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect(page.getByText(String(ladder.rating), { exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp(`points to ${ladder.target}\\b`))).toBeVisible();

  const plan = page.locator('section[aria-labelledby="plan-title"] > ul > li');
  await expect(plan).toHaveCount(6);

  const weakness = page.locator('section[aria-labelledby="weak-title"] article').first();
  await expect(weakness.getByRole('heading')).toHaveText(WEAKNESS_TITLES[insights.weakness.top[0].key]);
});
