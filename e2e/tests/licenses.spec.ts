import { expect } from '@playwright/test';
import { test } from './helpers';

test('licenses page is public (no sign-in)', async ({ page }) => {
  await page.goto('/licenses');
  await expect(page).toHaveURL(/\/licenses$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
