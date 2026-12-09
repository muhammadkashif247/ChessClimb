import type { Page } from '@playwright/test';
import { expect, lastAuth, MOCK_LLM, PLAYER_STATE, resetLlm, seedKey, TEST_KEY, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

// The review is live: the moves come from the server at view time and the engine runs in the browser,
// so the page has no stored analysis to read a ply from.
const FLAGGED = /Inaccuracy|Mistake|Blunder/;

async function firstLossId(page: Page): Promise<string> {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=1')).json();
  const id = list.items[0]?.id;
  if (!id) throw new Error('no loss in the fixture');
  return id;
}

// Opens a review and waits for the browser analysis to finish (the progress bar goes away).
// The review opens on the summary; `start` clicks "Start review" to reach the board and step panel.
async function openReview(page: Page, gameId: string, start = true) {
  await page.goto(`/review/${gameId}`);
  await expect(page.getByRole('heading', { name: /^Game vs / })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Game analysis progress' })).toHaveCount(0, { timeout: 120_000 });
  const begin = page.getByRole('button', { name: 'Start review' });
  await expect(begin).toBeVisible({ timeout: 120_000 });
  if (start) {
    await begin.click();
    await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible();
  }
}

// Opens losses in turn until one has a flagged move (inaccuracy, mistake or blunder). Not every loss has one.
async function openLossWithFlag(page: Page) {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=5')).json();
  for (const game of list.items as { id: string }[]) {
    await openReview(page, game.id);
    const flagged = page.getByRole('list', { name: 'Moves' }).getByRole('button').filter({ has: page.getByRole('img', { name: FLAGGED }) });
    if ((await flagged.count()) > 0) return;
  }
  throw new Error('no loss in the fixture has a flagged move');
}

// Opens a loss, picks its first flagged move and asks for the explanation.
async function openMove(page: Page) {
  await openLossWithFlag(page);
  const list = page.getByRole('list', { name: 'Moves' });
  await list.getByRole('button').filter({ has: page.getByRole('img', { name: FLAGGED }) }).first().click();
  await expect(page.getByRole('heading', { name: /^(Your|Opponent’s) move:/ })).toBeVisible();
  await page.getByRole('button', { name: 'Explain this move' }).click();
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Explanation' }) });
  await expect(card).toBeVisible();
  return card;
}

test('review: opens on the summary, and Start review shows the board', async ({ page }) => {
  await openReview(page, await firstLossId(page), false);
  await expect(page.getByRole('heading', { name: 'Summary' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start review' })).toBeVisible();
  await page.getByRole('button', { name: 'Start review' }).click();
  await expect(page.getByRole('list', { name: 'Moves' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible();
});

test('review: graph, accuracy and labels for both players appear with nothing stored', async ({ page }) => {
  await openReview(page, await firstLossId(page), false);
  const summary = page.locator('section', { has: page.getByRole('heading', { name: 'Summary' }) });
  await expect(summary.getByText(/^Accuracy/)).toHaveCount(2);
  await page.getByRole('button', { name: 'Start review' }).click();
  await expect(page.getByRole('list', { name: 'Moves' }).getByRole('img', { name: /^(Inaccuracy|Mistake|Blunder)$/ }).first()).toBeVisible();
});

test('review: a game that is not in the account shows Game not found', async ({ page }) => {
  await page.goto('/review/00000000-0000-4000-8000-000000000000');
  await expect(page.getByRole('heading', { name: 'Game not found' })).toBeVisible();
});

test('review: without a key, Explain shows the Template explanation and an add-key link', async ({ page }) => {
  const card = await openMove(page);
  await expect(card.getByText('Template', { exact: true })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Add your AI key' })).toBeVisible();
  await expect(card.getByText('Habit tip')).toBeVisible();
});

test('byok: key set in /settings/ai is used straight from the browser, never sent to the app', async ({ page, request }) => {
  await resetLlm(request);
  const leaks = watchKeyLeaks(page);

  await page.goto('/settings/ai');
  await expect(page.getByRole('heading', { name: 'AI coach settings' })).toBeVisible();
  await page.getByLabel('Provider').selectOption('groq');
  await page.getByLabel('API key').fill(TEST_KEY);
  await page.getByRole('button', { name: 'Test key' }).click();
  await expect(page.getByText('Key works.')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved on this device.')).toBeVisible();

  const card = await openMove(page);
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
    const card = await openMove(page);
    await expect(card.getByText('Template', { exact: true })).toBeVisible();
    await expect(card.getByText('Habit tip')).toBeVisible();
  } finally {
    await request.post(`${MOCK_LLM}/__control/fail`, { data: { count: 0 } });
  }
});
