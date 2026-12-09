import type { Page } from '@playwright/test';
import { expect, resetLlm, PLAYER_STATE, seedKey, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

async function firstLossId(page: Page): Promise<string> {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=1')).json();
  const id = list.items[0]?.id;
  if (!id) throw new Error('no loss in the fixture');
  return id;
}

async function openReview(page: Page, gameId: string) {
  await page.goto(`/review/${gameId}`);
  await expect(page.getByRole('heading', { name: /^Game vs / })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Game analysis progress' })).toHaveCount(0, { timeout: 120_000 });
  await page.getByRole('button', { name: 'Start review' }).click();
}

test('review: position chat answers in the AI voice, and the key never reaches the app', async ({ page, request }) => {
  await seedKey(page);
  await resetLlm(request);
  const leaks = watchKeyLeaks(page);

  await openReview(page, await firstLossId(page));
  const panel = page.locator('details').filter({ hasText: 'Ask about this position' });
  await panel.locator('summary').click();
  await panel.getByLabel('Your question').fill('What is the plan here?');
  await panel.getByRole('button', { name: 'Send' }).click();

  await expect(panel.getByText('Written by your AI')).toBeVisible({ timeout: 30_000 });
  expect(await leaks(), 'the key must not reach the app origin').toEqual([]);
});
