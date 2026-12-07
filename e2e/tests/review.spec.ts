import { expect, MOCK_LLM, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Flagged = { gameId: string; ply: number };

// Blundered/mistaken moves (the ones with an Explain button) from analysed losses, newest first.
async function flaggedMoves(page: import('@playwright/test').Page): Promise<Flagged[]> {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=20')).json();
  const out: Flagged[] = [];
  for (const g of list.items) {
    if (g.analysis_status !== 'done') continue;
    const detail = await (await page.request.get(`/api/games/${g.id}`)).json();
    for (const a of detail.analysis) {
      if (a.label === 'blunder' || a.label === 'mistake') out.push({ gameId: g.id, ply: a.ply });
    }
    if (out.length >= 6) break;
  }
  return out;
}

async function openMove(page: import('@playwright/test').Page, m: Flagged) {
  await page.goto(`/review/${m.gameId}`);
  await page.getByRole('list', { name: 'Moves' }).getByRole('button').nth(m.ply).click();
}

// Each (project, test) pair uses its own move: explanations are cached per game and ply.
function pick(moves: Flagged[], testInfo: { project: { name: string } }, slot: number): Flagged {
  const i = (testInfo.project.name === 'mobile' ? 0 : 2) + slot;
  expect(moves.length, 'enough blunders in the fixture').toBeGreaterThan(i);
  return moves[i];
}

test('review: a loss has labelled moves; Explain shows an AI explanation card', async ({ page }, testInfo) => {
  const moves = await flaggedMoves(page);
  const m = pick(moves, testInfo, 0);

  await page.goto(`/review/${m.gameId}`);
  await expect(page.getByRole('heading', { name: /^Game vs / })).toBeVisible();
  const list = page.getByRole('list', { name: 'Moves' });
  await expect(list.getByText(/^(Blunder|Mistake)$/).first()).toBeVisible();

  await list.getByRole('button').nth(m.ply).click();
  await expect(page.getByRole('heading', { name: /^Your move:/ })).toBeVisible();
  await page.getByRole('button', { name: 'Explain this move' }).click();

  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Explanation' }) });
  await expect(card).toBeVisible();
  await expect(card.getByText('AI', { exact: true })).toBeVisible();
  await expect(card.getByText('What went wrong')).toBeVisible();
  await expect(card.getByText('A better idea')).toBeVisible();
});

test('review: with the LLM failing, Explain falls back to the basic template', async ({ page, request }, testInfo) => {
  const moves = await flaggedMoves(page);
  const m = pick(moves, testInfo, 1);
  expect((await request.post(`${MOCK_LLM}/__control/fail`, { data: { count: 5 } })).ok()).toBeTruthy();
  try {
    await openMove(page, m);
    await page.getByRole('button', { name: 'Explain this move' }).click();
    const card = page.locator('section', { has: page.getByRole('heading', { name: 'Explanation' }) });
    await expect(card).toBeVisible();
    await expect(card.getByText('Basic', { exact: true })).toBeVisible();
    await expect(card.getByText('Habit tip')).toBeVisible();
  } finally {
    await request.post(`${MOCK_LLM}/__control/fail`, { data: { count: 0 } });
    // The API marks a model that answered 429 as down for 60 s (spec 03). Wait that out so later LLM
    // journeys (AI explanation, coach, lessons) are not affected by this one.
    await new Promise((resolve) => setTimeout(resolve, 61_000));
  }
});
