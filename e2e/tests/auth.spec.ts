import { expect, type Page } from '@playwright/test';
import { PLAYER, setLocation, test } from './helpers';

// Next's route announcer is also role="alert", so exclude it.
const alertMessage = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

test('an unknown chess.com username shows an error', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel(/chess\.com username/i).fill('no_such_player_xyz_123');
  await page.getByRole('button', { name: /continue|start|next/i }).click();
  await expect(alertMessage(page)).toBeVisible();
});

test('start shows a code, verify fails without it, then succeeds after the location is set', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel(/chess\.com username/i).fill(PLAYER);
  await page.getByRole('button', { name: /continue|start|next/i }).click();
  await expect(page).toHaveURL(/\/verify\?vid=/);

  const codeEl = page.getByText(/climb-[a-z0-9]{6}/);
  await expect(codeEl).toBeVisible();
  const code = (await codeEl.textContent())?.match(/climb-[a-z0-9]{6}/)?.[0];
  expect(code, 'verification code is shown').toBeTruthy();

  await page.getByRole('button', { name: /verify/i }).click();
  await expect(alertMessage(page)).toBeVisible();

  await setLocation(page.request, PLAYER, code!);
  await page.getByRole('button', { name: /verify/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);
});
