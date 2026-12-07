import { expect, PLAYER_STATE, test } from './player';

test.use({ storageState: PLAYER_STATE });

test('coach: a message gets a reply and the remaining count goes down', async ({ page }) => {
  await page.goto('/coach');
  const counter = page.getByText(/\d+ messages? left today/);
  await expect(counter).toBeVisible();
  const before = Number(/(\d+)/.exec((await counter.textContent())!)![1]);
  expect(before).toBeGreaterThan(0);

  const question = 'How do I stop hanging pieces in my games?';
  await page.getByLabel('Message', { exact: true }).fill(question);
  await page.getByRole('button', { name: 'Send', exact: true }).click();

  const conversation = page.getByRole('list', { name: 'Conversation' });
  await expect(conversation).toContainText(question);
  await expect(conversation).toContainText(`Coach reply: ${question.slice(0, 40)}`);
  await expect(page.getByText(`${before - 1} message`)).toBeVisible();
});
