import { expect, test, type Page } from '@playwright/test';
import { layoutIssues, PLAYER_STATE, seedKeyLocal, setTheme } from './lib';
import { test as base } from '../helpers';

const errors = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', (x) => e.push(x.message));
  page.on('response', (r) => r.status() >= 500 && e.push(`${r.status()} ${r.url()}`));
  return e;
};

test.describe('signed in', () => {
  test.use({ storageState: PLAYER_STATE });

  test('bad review id shows not found, no crash', async ({ page }) => {
    const e = errors(page);
    for (const id of ['not-a-uuid', '00000000-0000-4000-8000-000000000000', '%00', 'x'.repeat(300)]) {
      await page.goto(`/review/${id}`);
      await expect(page.locator('h1').first()).toBeVisible();
    }
    expect(e).toEqual([]);
  });

  test('?ply=9999 and ?ply=-3 do not crash a review', async ({ page }) => {
    const e = errors(page);
    const games = await (await page.request.get('/api/games?per_page=1')).json();
    for (const q of ['ply=9999', 'ply=-3', 'ply=abc']) {
      await page.goto(`/review/${games.items[0].id}?${q}`);
      await expect(page.locator('h1').first()).toBeVisible();
    }
    expect(e).toEqual([]);
  });

  test('double-click Start and rapid Next presses', async ({ page }) => {
    const e = errors(page);
    await page.goto('/today');
    const start = page.getByRole('link', { name: /^Start/ }).or(page.getByRole('button', { name: /^Start/ })).first();
    await expect(start).toBeVisible();
    await start.dblclick({ noWaitAfter: true });
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.locator('h1').first()).toBeVisible();
    const next = page.getByRole('button', { name: /^Next/ }).first();
    if (await next.isVisible().catch(() => false)) {
      for (let i = 0; i < 15; i++) await next.click({ noWaitAfter: true, timeout: 1500 }).catch(() => {});
    }
    await expect(page.locator('h1').first()).toBeVisible();
    expect(e).toEqual([]);
  });

  test('analysis: invalid FEN is handled', async ({ page }) => {
    const e = errors(page);
    await page.goto('/analysis');
    const fen = page.getByLabel(/fen/i).or(page.getByPlaceholder(/fen/i)).first();
    if (await fen.isVisible().catch(() => false)) {
      await fen.fill('this is not a fen');
      await fen.press('Enter');
      await page.getByRole('button', { name: /load|set|apply|go/i }).first().click({ timeout: 1500 }).catch(() => {});
    }
    await page.goto('/analysis?fen=garbage%20%2F%2F');
    await expect(page.locator('h1').first()).toBeVisible();
    expect(e).toEqual([]);
  });

  test('500-char chat input does not break layout', async ({ page }) => {
    const e = errors(page);
    await seedKeyLocal(page);
    const games = await (await page.request.get('/api/games?per_page=1')).json();
    await page.goto(`/review/${games.items[0].id}`);
    const assistant = page.getByRole('button', { name: /Assistant/i }).first();
    await expect(assistant).toBeVisible({ timeout: 120_000 });
    await assistant.click();
    const box = page.getByRole('dialog').getByRole('textbox').first();
    await box.fill('W'.repeat(500));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const bad = (await page.evaluate(layoutIssues)).filter((i) => i.check === 'h-overflow' || i.check === 'text-overflow');
      expect(bad, `w${width}`).toEqual([]);
    }
    expect(e).toEqual([]);
  });

  test('offline page renders', async ({ page }) => {
    await page.goto('/offline');
    await expect(page.locator('h1').first()).toBeVisible();
  });
});

// Fresh account with no games and a 25-char username (no fixtures in the chess.com mock).
const LONG = 'qa_long_username_abcdefgh'; // 25 chars
base('empty account with a long username: pages render without overflow', async ({ page }) => {
  expect(LONG.length).toBe(25);
  const e = errors(page);
  const { signInViaApi } = await import('../helpers');
  await signInViaApi(page, LONG);
  await setTheme(page, 'light');
  const problems: string[] = [];
  for (const route of ['/onboarding', '/today', '/games', '/train', '/me', '/lessons', '/insights']) {
    for (const width of [320, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      await page.waitForTimeout(600);
      await expect(page.locator('h1').first(), `${route} h1`).toBeVisible();
      for (const i of await page.evaluate(layoutIssues)) problems.push(`${route} w${width} [${i.check}] ${i.detail}`);
    }
  }
  expect(problems, problems.join('\n')).toEqual([]);
  expect(e).toEqual([]);
});
