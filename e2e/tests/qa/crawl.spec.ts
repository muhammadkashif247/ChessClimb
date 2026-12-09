import { expect, test, type Page } from '@playwright/test';
import { dynamicRoutes, PLAYER_STATE, setTheme } from './lib';

test.use({ storageState: PLAYER_STATE });

const ROUTES = ['/today', '/train', '/games', '/me', '/learn', '/lessons', '/endgames', '/openings', '/insights', '/ladder', '/coach', '/practice', '/puzzles', '/scenarios', '/settings/ai', '/analysis', '/drill', '/vision', '/train/mistakes'];
const DESTRUCTIVE = /delete|sign out|log out|remove all|reset|clear/i;

let last = '';
function watch(page: Page) {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message} | url ${page.url()} | after click: ${last}`));
  page.on('console', (m) => {
    // Failed-resource noise from deliberate probes is reported by the response watcher instead.
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`console.error: ${m.text().slice(0, 200)}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 500) errs.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  return errs;
}

async function crawl(page: Page, route: string, errs: string[]) {
  await page.goto(route);
  await page.waitForLoadState('networkidle').catch(() => {});
  const targets = page.locator('main a[href], main button, nav a[href]');
  const n = Math.min(await targets.count(), 40);
  const labels: string[] = [];
  for (let i = 0; i < n; i++) labels.push(await targets.nth(i).evaluate((e, k) => `${k}|${e.tagName}|${(e.textContent ?? e.getAttribute('aria-label') ?? '').trim().slice(0, 40)}|${e.getAttribute('href') ?? ''}`, i));
  for (const l of labels) {
    const [idx, , text, href] = l.split('|');
    if (DESTRUCTIVE.test(text) || /^https?:|^mailto:|chess\.com/.test(href)) continue;
    if (!page.url().includes(route)) await page.goto(route);
    const el = page.locator('main a[href], main button, nav a[href]').nth(Number(idx));
    if (!(await el.isVisible()) || !(await el.isEnabled())) continue;
    last = `${route} -> "${text}" ${href}`;
    await el.click({ timeout: 3000, noWaitAfter: true }).catch(() => {});
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await expect(page.locator('h1').first(), `h1 after clicking "${text}" on ${route}`).toBeVisible({ timeout: 10_000 });
    await page.goto(route);
  }
  expect(errs, errs.join('\n')).toEqual([]);
}

for (const route of ROUTES) {
  test(`crawl ${route}`, async ({ page }) => {
    await setTheme(page, 'light');
    await crawl(page, route, watch(page));
  });
}

test('crawl dynamic routes', async ({ page }) => {
  const errs = watch(page);
  const r = await dynamicRoutes(page);
  for (const route of [r.lesson, r.endgame, r.scenario]) await crawl(page, route, errs);
});

test('keyboard: Tab reaches a primary action; Esc closes the Assistant', async ({ page }) => {
  await page.goto('/today');
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.locator('main a, main button').first()).toBeVisible();
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => !!document.activeElement?.closest('main') && ['A', 'BUTTON'].includes(document.activeElement!.tagName));
  }
  expect(reached, 'Tab reaches a control inside main').toBe(true);

  const { review } = await dynamicRoutes(page);
  await page.goto(review);
  const assistant = page.getByRole('button', { name: /Assistant/i }).first();
  await expect(assistant).toBeVisible({ timeout: 120_000 });
  await assistant.click();
  const dialog = page.getByRole('dialog').first();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
