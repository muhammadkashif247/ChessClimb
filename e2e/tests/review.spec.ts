import type { Page } from '@playwright/test';
import { expect, lastAuth, MOCK_LLM, PLAYER_STATE, resetLlm, seedKey, TEST_KEY, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

type Flagged = { gameId: string; ply: number };

// Blundered/mistaken moves (the ones with an Explain button) from analysed losses, newest first.
async function firstFlagged(page: Page): Promise<Flagged> {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=20')).json();
  for (const g of list.items) {
    if (g.analysis_status !== 'done') continue;
    const detail = await (await page.request.get(`/api/games/${g.id}`)).json();
    const a = detail.analysis.find((x: { label: string }) => x.label === 'blunder' || x.label === 'mistake');
    if (a) return { gameId: g.id, ply: a.ply };
  }
  throw new Error('no blunder in the fixture');
}

async function openMove(page: Page, m: Flagged) {
  await page.goto(`/review/${m.gameId}`);
  await expect(page.getByRole('heading', { name: /^Game vs / })).toBeVisible();
  const list = page.getByRole('list', { name: 'Moves' });
  await expect(list.getByText(/^(Blunder|Mistake)$/).first()).toBeVisible();
  await list.getByRole('button').nth(m.ply).click();
  await expect(page.getByRole('heading', { name: /^Your move:/ })).toBeVisible();
  await page.getByRole('button', { name: 'Explain this move' }).click();
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Explanation' }) });
  await expect(card).toBeVisible();
  return card;
}

test('review: without a key, Explain shows the Template explanation and an add-key link', async ({ page }) => {
  const card = await openMove(page, await firstFlagged(page));
  await expect(card.getByText('Template', { exact: true })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Add your AI key' })).toBeVisible();
  await expect(card.getByText('Habit tip')).toBeVisible();
});

test('byok: key set in /settings/ai is used straight from the browser, never sent to the app', async ({ page, request }) => {
  await resetLlm(request);
  const leaks = watchKeyLeaks(page);

  await page.goto('/settings/ai');
  await expect(page.getByRole('heading', { name: 'AI coach key' })).toBeVisible();
  await page.getByLabel('Provider').selectOption('groq');
  await page.getByLabel('API key').fill(TEST_KEY);
  await page.getByRole('button', { name: 'Test key' }).click();
  await expect(page.getByText('Key works.')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved on this device.')).toBeVisible();

  const card = await openMove(page, await firstFlagged(page));
  await expect(card.getByText('AI', { exact: true })).toBeVisible();
  await expect(card.getByText('What went wrong')).toBeVisible();
  await expect(card.getByText('A better idea')).toBeVisible();

  expect(await lastAuth(request)).toBe(`Bearer ${TEST_KEY}`);
  expect(await leaks(), 'the key must not reach the app origin').toEqual([]);
});

test('review: with the provider failing, Explain falls back to the Template', async ({ page, request }) => {
  await seedKey(page);
  expect((await request.post(`${MOCK_LLM}/__control/fail`, { data: { count: 5 } })).ok()).toBeTruthy();
  try {
    const card = await openMove(page, await firstFlagged(page));
    await expect(card.getByText('Template', { exact: true })).toBeVisible();
    await expect(card.getByText('Habit tip')).toBeVisible();
  } finally {
    await request.post(`${MOCK_LLM}/__control/fail`, { data: { count: 0 } });
  }
});
