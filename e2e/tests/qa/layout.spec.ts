import { expect, test, type Page } from '@playwright/test';
import { dynamicRoutes, layoutIssues, PLAYER_STATE, saveText, setTheme, SHOTS, slug, THEMES, WIDTHS, waitReviewReady } from './lib';

const PUBLIC = ['/', '/login', '/verify?vid=00000000-0000-4000-8000-000000000000', '/how-it-works', '/licenses', '/offline'];
const APP = [
  '/today', '/train', '/games', '/me', '/learn', '/lessons', '/endgames', '/openings', '/insights', '/ladder', '/coach',
  '/practice', '/puzzles', '/puzzles/rush', '/scenarios', '/settings/ai', '/analysis', '/drill', '/play', '/play/review',
  '/vision', '/train/mistakes', '/onboarding',
];

// The dark pass needs the theme to be set before load; each test pins it per theme via init scripts,
// so run themes in separate contexts by re-registering the init script before each goto.
async function withThemes(page: Page, route: string, prepare?: (p: Page) => Promise<void>) {
  const problems: string[] = [];
  let text = '';
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await page.goto(route);
    await page.waitForLoadState('networkidle').catch(() => {});
    if (prepare) await prepare(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      const seen = new Set<string>();
      for (const i of await page.evaluate(layoutIssues)) {
        const key = i.check + i.detail;
        if (seen.has(key)) continue;
        seen.add(key);
        problems.push(`${route} w${width} ${theme} [${i.check}] ${i.detail}`);
      }
      await page.screenshot({ path: `${SHOTS}/${slug(route)}-${width}-${theme}.png`, fullPage: true });
      if (theme === 'light' && width === 1280) text = await page.locator('body').innerText();
    }
  }
  saveText(route, text);
  expect(problems, problems.join('\n')).toEqual([]);
}

test.describe('public', () => {
  for (const route of PUBLIC) test(`layout ${route}`, async ({ page }) => withThemes(page, route));
});

test.describe('app', () => {
  test.use({ storageState: PLAYER_STATE });
  for (const route of APP) test(`layout ${route}`, async ({ page }) => withThemes(page, route));

  test('layout dynamic routes', async ({ page }) => {
    const r = await dynamicRoutes(page);
    for (const route of [r.lesson, r.endgame, r.scenario]) await withThemes(page, route);
  });

  test('layout review summary and step mode', async ({ page }) => {
    const { review } = await dynamicRoutes(page);
    await withThemes(page, review, waitReviewReady);
    await withThemes(page, `${review}?step=1`, async (p) => {
      await waitReviewReady(p);
      await p.getByRole('button', { name: 'Start review' }).click();
      await p.getByRole('list', { name: 'Moves' }).waitFor();
    });
  });
});
