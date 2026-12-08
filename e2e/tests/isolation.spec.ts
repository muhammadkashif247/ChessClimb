import { readFileSync } from 'node:fs';
import { expect, PLAYER_STATE, test } from './player';
import { signInViaApi } from './helpers';

test('isolation: e2e_other cannot open e2e_player\'s game (404)', async ({ page, baseURL }) => {
  // e2e_player's game id, read with the player's session from the shared storage state.
  const token = JSON.parse(readFileSync(PLAYER_STATE, 'utf8')).cookies[0].value as string;
  const games = await (await fetch(`${baseURL}/api/games?per_page=1`, { headers: { cookie: `cc_session=${token}` } })).json();
  const gameId: string = games.items[0].id;

  await signInViaApi(page, 'e2e_other');
  const me = await (await page.request.get('/api/me')).json();
  expect(me.username).toBe('e2e_other');

  expect((await page.request.get(`/api/games/${gameId}/moves`)).status()).toBe(404);
  // The review loads its moves in the browser, so the page renders first and then shows the not-found state.
  await page.goto(`/review/${gameId}`);
  await expect(page.getByRole('heading', { name: 'Game not found' })).toBeVisible();
  await expect(page.getByText(/Game vs/)).toHaveCount(0);
});
