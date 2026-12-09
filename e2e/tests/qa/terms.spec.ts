import { expect, test } from '@playwright/test';
import { dynamicRoutes, PLAYER_STATE, waitReviewReady } from './lib';

test.use({ storageState: PLAYER_STATE });

// Spec 20 §4: banned spec-19 inventions and chess.com branded names.
const BANNED = [
  'Big mistake', 'clearly better', 'clearly worse', 'about equal', 'Difficulty', 'Safety drill', 'Left a piece unprotected',
  'Missed a winning move', "Didn't finish a winning game", 'Didn’t finish a winning game', 'Rushed into', 'Using your clock',
  'Spotting tactics', 'Finishing off a win', 'Built from your game', 'Paste a position or game',
  'Game Review', 'Puzzle Rush', 'Game Rating', 'Skill Points',
];
// "Strength" is banned only on /analysis (its engine panel); the Play-the-computer strength legend is fine.
const ANALYSIS_ONLY = ['Strength'];
const BRANDED_CLASS = /\b(Excellent|Great|Miss)\b/; // as move classes; reported for review
const ROUTES = ['/', '/how-it-works', '/licenses', '/today', '/train', '/games', '/me', '/learn', '/lessons', '/endgames', '/openings', '/insights', '/ladder', '/coach', '/practice', '/puzzles', '/puzzles/rush', '/scenarios', '/settings/ai', '/analysis', '/drill', '/play', '/vision', '/train/mistakes'];

async function hits(page: import('@playwright/test').Page, route: string): Promise<string[]> {
  const text = await page.locator('body').innerText();
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('[aria-label],[alt],[title]')).map((e) => e.getAttribute('aria-label') ?? e.getAttribute('alt') ?? e.getAttribute('title')).join('\n'));
  const all = `${text}\n${labels}`;
  const out: string[] = [];
  const words = route.startsWith('/analysis') ? [...BANNED, ...ANALYSIS_ONLY] : BANNED;
  for (const w of words) if (all.toLowerCase().includes(w.toLowerCase())) out.push(`${route}: banned "${w}"`);
  for (const line of all.split('\n')) if (BRANDED_CLASS.test(line) && line.length < 60) out.push(`${route}: branded class? "${line.trim()}"`);
  return out;
}

test('terminology: no banned wording on any route', async ({ page }) => {
  const found: string[] = [];
  for (const route of ROUTES) {
    await page.goto(route);
    await page.waitForLoadState('networkidle').catch(() => {});
    found.push(...(await hits(page, route)));
  }
  const r = await dynamicRoutes(page);
  for (const route of [r.lesson, r.endgame, r.scenario]) {
    await page.goto(route);
    await page.waitForLoadState('networkidle').catch(() => {});
    found.push(...(await hits(page, route)));
  }
  await page.goto(r.review);
  await waitReviewReady(page);
  found.push(...(await hits(page, `${r.review} (summary)`)));
  await page.getByRole('button', { name: 'Start review' }).click();
  await page.getByRole('list', { name: 'Moves' }).waitFor();
  found.push(...(await hits(page, `${r.review} (step)`)));
  expect(found, found.join('\n')).toEqual([]);
});
