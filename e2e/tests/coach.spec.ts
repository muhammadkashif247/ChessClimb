import { expect, PLAYER_STATE, resetLlm, seedKey, test, watchKeyLeaks } from './player';

test.use({ storageState: PLAYER_STATE });

test('coach: without a key the page asks for one', async ({ page }) => {
  await page.goto('/coach');
  await expect(page.getByRole('heading', { name: 'Add your own AI key' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'AI settings' })).toBeVisible();
  await expect(page.getByLabel('Message', { exact: true })).toHaveCount(0);
});

test('coach: with a key a message gets the provider reply, and the key stays off the app', async ({ page, request }) => {
  await resetLlm(request);
  await seedKey(page);
  const leaks = watchKeyLeaks(page);
  await page.goto('/coach');

  const question = 'How do I stop hanging pieces in my games?';
  await page.getByLabel('Message', { exact: true }).fill(question);
  await page.getByRole('button', { name: 'Send', exact: true }).click();

  const conversation = page.getByRole('list', { name: 'Conversation' });
  await expect(conversation).toContainText(question);
  await expect(conversation).toContainText(`Coach reply: ${question.slice(0, 40)}`);
  expect(await leaks()).toEqual([]);
});
