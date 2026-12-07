import { expect, PLAYER_STATE, playUci, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Puzzle = { id: string; moves: string[]; has_setup: boolean };

test('offline: a puzzle solved offline is queued and synced when back online', async ({ page, context }) => {
  let first: Puzzle | undefined;
  await page.route('**/api/puzzles/next*', async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    first ??= body.items[0];
    await route.fulfill({ response: res, json: body });
  });
  const batch = page.waitForResponse((r) => r.url().includes('/api/puzzles/batch') && r.ok());
  await page.goto('/puzzles');
  await batch; // the offline cache is saved once this arrives
  await expect(page.getByText(/^(Your move\.|Opponent is moving)/)).toBeVisible();
  expect(first).toBeTruthy();
  // Wait until the page knows the user (the queue is per user), then compare ratings later.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cc:user:id'))).not.toBeNull();
  const before = (await (await page.request.get('/api/me')).json()).puzzle_rating as number;

  await context.setOffline(true);
  for (let i = first!.has_setup ? 1 : 0; i < first!.moves.length; i += 2) {
    await expect(page.getByText('Your move.')).toBeVisible();
    await playUci(page, first!.moves[i]);
  }
  await expect(page.getByText('Solved!')).toBeVisible();
  await expect(page.getByText(/Saved on this device/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cc:puzzles:queue'))).toContain(first!.id);

  await context.setOffline(false);
  // Synced: the queue is emptied and the server rating moved (a solve is a win, so it goes up).
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('cc:puzzles:queue') ?? '{"items":[]}').items.length)).toBe(0);
  await expect
    .poll(async () => ((await (await page.request.get('/api/me')).json()).puzzle_rating as number))
    .toBeGreaterThan(before);
});
