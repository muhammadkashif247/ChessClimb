import { expect, PLAYER_STATE, resetLlm, seedKey, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

const STORY_HEADLINE = 'A close game with one big turning point';

test('game story: the AI text replaces the engine template on a reviewed loss, and the key stays off the app', async ({
  page,
  request,
}) => {
  await resetLlm(request);
  await seedKey(page);
  const leaks = watchKeyLeaks(page);

  const list = await (await page.request.get('/api/games?filter=losses&per_page=1')).json();
  const id = list.items[0]?.id;
  if (!id) throw new Error('no loss in the fixture');
  await page.goto(`/review/${id}`);
  await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Game analysis progress' })).toHaveCount(0, { timeout: 120_000 });

  const card = page.getByRole('region', { name: 'Game story' });
  await expect(card).toBeVisible();
  await expect(card.getByText(STORY_HEADLINE)).toBeVisible();
  await expect(card.getByText('Written by your AI', { exact: true })).toBeVisible();

  expect(await leaks(), 'the key must not reach the app origin').toEqual([]);
});
