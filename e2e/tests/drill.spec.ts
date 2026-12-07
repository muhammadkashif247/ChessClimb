import { expect, PLAYER_STATE, pickMove, playUci, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('drill: answer the threat question, play a move, see the result', async ({ page }) => {
  let fen = '';
  await page.route('**/api/drill/next', async (route) => {
    const res = await route.fetch();
    fen = ((await res.json()) as { fen: string }).fen;
    await route.fulfill({ response: res });
  });
  await page.goto('/drill');

  await expect(page.getByText('Step 1 of 2')).toBeVisible();
  await expect(page.getByText(/What does your opponent/i)).toBeVisible();
  const options = page.getByRole('radio');
  expect(await options.count()).toBeGreaterThanOrEqual(2);
  await options.first().check();
  await page.getByRole('button', { name: /Next: play your move/ }).click();

  await expect(page.getByText('Step 2 of 2')).toBeVisible();
  await playUci(page, pickMove(fen));
  await expect(page.getByText(/^(Passed|Not passed this time)$/)).toBeVisible();
  await expect(page.getByText(/Your move was good|A better move was/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
});
