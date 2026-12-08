import { expect, type Page } from '@playwright/test';
import { signInViaApi, test } from './helpers';

// Spec 15: public how-it-works page, honest key/code copy, the live analyser panel and the close warning.

const USER = 'e2e_other'; // 10 fixture games; wiped and re-synced per test so analysis is live.
const PILL = /^(Downloading|Analysing|Paused)\b/;
const ANALYSING = /^Analysing \d+\/[1-9]\d*/; // total known, so games remain

// Fresh e2e_other session with analysis kept busy (each analysis POST is delayed, so it stays "running").
async function startAnalysing(page: Page): Promise<void> {
  await signInViaApi(page, USER);
  expect((await page.request.delete('/api/me')).ok()).toBeTruthy();
  await signInViaApi(page, USER);
  await page.route(/\/api\/analysis\/[0-9a-f-]{36}$/, async (route) => {
    if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 8000));
    await route.continue();
  });
  await page.goto('/onboarding');
}

// True when the page would block closing: dispatches beforeunload in-page and reports whether it was cancelled.
async function closeIsBlocked(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });
}

test('how-it-works is public, has its heading and is linked from the footer', async ({ page }) => {
  const res = await page.goto('/how-it-works');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'How ChessClimb works' })).toBeVisible();
  await page.goto('/login');
  await expect(page.locator('footer').getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '/how-it-works');
});

test('verify page explains the Location code', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel(/chess\.com username/i).fill(USER);
  await page.getByRole('button', { name: /continue|start|next/i }).click();
  await expect(page).toHaveURL(/\/verify\?vid=/);
  const summary = page.getByText('Why a code in your Location?');
  await expect(summary).toBeVisible();
  await summary.click();
  await expect(page.getByText(/The code works for 30 minutes/)).toBeVisible();
});

test('AI settings explains where the key lives, without the old duplicate paragraph', async ({ page }) => {
  await signInViaApi(page, USER);
  await page.goto('/settings/ai');
  await expect(page.getByText('Where your key lives')).toBeVisible();
  await expect(page.getByText('ChessClimb never sees it.')).toHaveCount(0);
});

test('the analysis badge opens the analyser; pause, resume, less power, Esc returns focus', async ({ page }) => {
  await startAnalysing(page);
  const badge = page.getByRole('button', { name: PILL });
  await expect(page.getByRole('button', { name: ANALYSING })).toBeVisible({ timeout: 90_000 });
  await badge.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Engines: \d+ of \d+/)).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByRole('switch', { name: 'Use less power' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(dialog.getByText('You paused the analysis.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(dialog.getByText('You paused the analysis.')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: PILL })).toBeFocused();
});

test('closing the tab warns while analysing, not when paused by the user', async ({ page }) => {
  await startAnalysing(page);
  await expect(page.getByRole('button', { name: ANALYSING })).toBeVisible({ timeout: 90_000 });
  await expect.poll(() => closeIsBlocked(page)).toBe(true);
});

test('no close warning once the user paused', async ({ page }) => {
  await startAnalysing(page);
  await expect(page.getByRole('button', { name: ANALYSING })).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: ANALYSING }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('heading').first().click();
  // Sync may still be downloading; wait until the badge reads Paused and nothing is downloading.
  await expect(page.getByRole('button', { name: /^Paused/ })).toBeVisible({ timeout: 60_000 });
  expect(await closeIsBlocked(page)).toBe(false);
});

test('onboarding offers to open the analyser', async ({ page }) => {
  await startAnalysing(page);
  await page.getByRole('button', { name: 'Open the analyser' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
