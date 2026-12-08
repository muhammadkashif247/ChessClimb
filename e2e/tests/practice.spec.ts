import { clickSquare, expect, PLAYER_STATE, playUci, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('play: move, computer replies, resign shows Review this game', async ({ page }) => {
  await page.goto('/play');
  await expect(page.getByRole('heading', { name: 'Play the computer' })).toBeVisible();
  await page.getByRole('button', { name: 'About 400' }).click();
  await page.getByRole('button', { name: 'White', exact: true }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  const status = page.getByRole('region', { name: 'Game' }).getByText(/^(Your move\.|Computer is thinking…)$/);
  await expect(status).toHaveText('Your move.');
  await playUci(page, 'e2e4');
  const row = page.getByRole('list', { name: 'Moves' }).locator('li').first();
  await expect(row.locator('span').nth(1)).toHaveText('e4');
  await expect(row.locator('span').nth(2)).not.toHaveText('', { timeout: 60_000 });
  await expect(status).toHaveText('Your move.');
  await page.getByRole('button', { name: 'Resign' }).click();
  await expect(page.getByRole('button', { name: 'Review this game' })).toBeVisible();
});

test('analysis: engine lines appear and a bad FEN is rejected', async ({ page }) => {
  await page.goto('/analysis');
  await expect(page.getByRole('heading', { name: 'Analysis board' })).toBeVisible();
  const engine = page.getByRole('region', { name: 'Engine' });
  await expect(engine.getByText(/^[+-]\d+\.\d/).first()).toBeVisible({ timeout: 60_000 });
  await page.getByLabel('Load a FEN or PGN').fill('not a fen');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.getByText('That is not a valid FEN or PGN')).toBeVisible();
});

test('vision: clicking the target square scores a point', async ({ page }) => {
  await page.goto('/vision');
  await page.getByRole('button', { name: /^Start \(/ }).click();
  const target = (await page.locator('p[aria-live="polite"]').first().textContent())!.trim();
  await clickSquare(page, target);
  await expect(page.getByText(/^Score 1$/)).toBeVisible();
});

test('vision name mode: the highlighted square is typed, right scores, wrong is rejected', async ({ page }) => {
  await page.goto('/vision');
  await page.getByRole('button', { name: 'Name the square' }).click();
  await page.getByRole('button', { name: /^Start \(/ }).click();
  const box = page.getByLabel('Square name');
  await expect(box).toBeFocused();
  // The target is the one square carrying the highlight (Board lastMove) style.
  const highlighted = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-square]')]
        .filter((el) =>
          [el, ...el.querySelectorAll<HTMLElement>('*')].some((n) => /255, 194, 51/.test(getComputedStyle(n).backgroundColor)),
        )
        .map((el) => el.dataset.square),
    );
  await expect.poll(async () => (await highlighted()).length).toBe(1);
  const target = (await highlighted())[0]!;
  await box.fill(target === 'a1' ? 'h8' : 'a1');
  await box.press('Enter');
  await expect(page.getByText('Not that square')).toBeVisible();
  await box.fill(` ${target.toUpperCase()} `);
  await box.press('Enter');
  await expect(box).toHaveValue('');
  await expect(page.getByText(/^Score 1$/)).toBeVisible();
});

test('rush: picking 3 minutes shows the clock and a board', async ({ page }) => {
  await page.goto('/puzzles/rush');
  await page.getByRole('button', { name: /^3 minutes/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.locator('[data-square="e4"]').first()).toBeVisible();
});

test('endgames: 12 in the list, opening one shows a board and its goal', async ({ page }) => {
  await page.goto('/endgames');
  const items = page.locator('main ul > li').filter({ has: page.locator('a[href^="/endgames/"]') });
  await expect(items).toHaveCount(12);
  await items.first().getByRole('link').click();
  await expect(page).toHaveURL(/\/endgames\/.+/);
  await expect(page.locator('[data-square="e4"]').first()).toBeVisible();
  await expect(page.getByText(/^Goal: /)).toBeVisible();
});

test('insights: Under the hood phase tiles render', async ({ page }) => {
  await page.goto('/insights');
  await expect(page.getByRole('heading', { name: 'Under the hood' })).toBeVisible();
  for (const name of ['Opening', 'Middlegame', 'Endgame']) {
    await expect(page.getByRole('heading', { name, exact: true, level: 3 })).toBeVisible();
  }
});

test('train shows the 4 new cards and learn shows Analysis board', async ({ page }) => {
  await page.goto('/train');
  for (const name of ['Play the computer', 'Endgame practice', 'Puzzle rush', 'Board vision']) {
    await expect(page.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveCount(1);
  }
  await page.goto('/learn');
  await expect(page.getByRole('link', { name: /^Analysis board/ })).toHaveCount(1);
});

test('review: walkthrough, analysis link and retry controls', async ({ page }) => {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=5')).json();
  const id = list.items[0].id as string;
  await page.goto(`/review/${id}`);
  await expect(page.getByRole('progressbar', { name: 'Game analysis progress' })).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByRole('button', { name: 'Walk through the game' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open in analysis board' })).toBeVisible();
  const flagged = page.getByRole('list', { name: 'Moves' }).getByRole('button').filter({ hasText: /Mistake|Blunder/ });
  if ((await flagged.count()) > 0) await expect(page.getByRole('button', { name: 'Retry your mistakes' })).toBeVisible();
});
