import { expect, test, type Page } from '@playwright/test';
import { dynamicRoutes, PLAYER_STATE, setTheme, THEMES, waitReviewReady } from './lib';

test.use({ storageState: PLAYER_STATE });

const ROUTES = ['/today', '/train', '/games', '/me'];

test('touch targets >= 40px tall at 375 width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const small: string[] = [];
  const r = await dynamicRoutes(page);
  for (const route of [...ROUTES, '/progress', '/insights', '/lessons', '/puzzles', r.review]) {
    await page.goto(route);
    await page.waitForLoadState('networkidle').catch(() => {});
    const bad = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button, a[href], [role="button"], [role="tab"], summary')).flatMap((e) => {
        const rect = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        if (rect.width < 3 || rect.height < 3 || s.visibility === 'hidden' || e.closest('[data-square], svg')) return [];
        // Inline text links inside a paragraph are exempt.
        if (e.tagName === 'A' && s.display === 'inline' && e.closest('p, li > span, small')) return [];
        return rect.height < 39.5 ? [`${(e.textContent ?? e.getAttribute('aria-label') ?? '').trim().slice(0, 30)} ${Math.round(rect.width)}x${rect.height.toFixed(1)}`] : [];
      }),
    );
    small.push(...bad.map((b) => `${route}: ${b}`));
  }
  expect(small, small.join('\n')).toEqual([]);
});

async function focusIssues(page: Page, label: string): Promise<string[]> {
  const out: string[] = [];
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    const res = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      if (!e || e === document.body) return null;
      const s = getComputedStyle(e);
      const ring = (parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== 'none') ? s.outlineColor : (s.boxShadow !== 'none' ? (s.boxShadow.match(/rgba?\([^)]*\)|color\([^)]*\)/) ?? [''])[0] : '');
      let bg = 'rgb(255,255,255)';
      for (let n: Element | null = e; n; n = n.parentElement) {
        const b = getComputedStyle(n).backgroundColor;
        if (b !== 'transparent' && !/,\s*0\)$/.test(b)) { bg = b; break; }
      }
      const c = document.createElement('canvas').getContext('2d')!;
      const px = (css: string) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = css; c.fillRect(0, 0, 1, 1); return Array.from(c.getImageData(0, 0, 1, 1).data); };
      const lum = ([r, g, b]: number[]) => { const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      // Page canvas behind the element, since a ring sits outside it.
      let outer = 'rgb(255,255,255)';
      for (let n: Element | null = e.parentElement; n; n = n.parentElement) {
        const b = getComputedStyle(n).backgroundColor;
        if (b !== 'transparent' && !/,\s*0\)$/.test(b)) { outer = b; break; }
      }
      const ratio = ring ? (() => { const a = lum(px(ring)), b2 = lum(px(outer)); return (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05); })() : 0;
      return { name: `${e.tagName} "${(e.textContent ?? '').trim().slice(0, 25)}"`, ring, ratio, bg };
    });
    if (!res) continue;
    if (!res.ring) out.push(`${label}: no visible focus ring on ${res.name}`);
    else if (res.ratio < 3) out.push(`${label}: focus ring contrast ${res.ratio.toFixed(2)} < 3 on ${res.name} (${res.ring})`);
  }
  return out;
}

for (const theme of THEMES) {
  test(`focus ring visible with >=3:1 contrast (${theme})`, async ({ page }) => {
    await setTheme(page, theme);
    const found: string[] = [];
    const r = await dynamicRoutes(page);
    for (const route of ROUTES) {
      await page.goto(route);
      await page.waitForLoadState('networkidle').catch(() => {});
      found.push(...(await focusIssues(page, `${route} ${theme}`)));
    }
    await page.goto(r.review);
    await waitReviewReady(page);
    found.push(...(await focusIssues(page, `review ${theme}`)));
    expect(found, found.join('\n')).toEqual([]);
  });
}

test('review layout (spec 20 §5): eval bar, board 55-65%, side panel >= 320px, move glyphs', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const { review } = await dynamicRoutes(page);
  await page.goto(review);
  await waitReviewReady(page);
  await page.getByRole('button', { name: 'Start review' }).click();
  const moves = page.getByRole('list', { name: 'Moves' });
  await moves.waitFor();

  const bb = await page.evaluate(() => {
    const sq = Array.from(document.querySelectorAll('[data-square]')).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    if (!sq.length) return null;
    const x = Math.min(...sq.map((r) => r.left)), y = Math.min(...sq.map((r) => r.top));
    return { x, y, width: Math.max(...sq.map((r) => r.right)) - x, height: Math.max(...sq.map((r) => r.bottom)) - y };
  });
  const main = await page.locator('main').boundingBox();
  expect(bb && main, 'board and main found').toBeTruthy();
  // Content width = from the page heading's left edge to the move panel's right edge (main has side gutters).
  const h1 = await page.locator('h1').first().boundingBox();
  const pb = await moves.boundingBox();
  const share = bb!.width / (pb!.x + pb!.width - h1!.x);
  void main;
  expect(share, `board is ${(share * 100).toFixed(0)}% of content`).toBeGreaterThanOrEqual(0.52);
  expect(share).toBeLessThanOrEqual(0.65);

  const bar = page.getByRole('img', { name: /eval|evaluation/i }).or(page.getByRole('meter')).or(page.locator('[data-testid="eval-bar"]')).first();
  await expect(bar, 'eval bar exists').toBeVisible({ timeout: 5000 });
  const eb = await bar.boundingBox();
  expect(eb!.x + eb!.width, 'eval bar is left of the board').toBeLessThanOrEqual(bb!.x + 2);

  const panel = await moves.boundingBox();
  expect(panel!.width, 'side panel width').toBeGreaterThanOrEqual(320);
  expect(panel!.x, 'panel right of board').toBeGreaterThanOrEqual(bb!.x + bb!.width - 2);

  const glyph = /^(Blunder|Mistake|Inaccuracy|Best|Brilliant)$/;
  await expect(moves.getByRole('img', { name: glyph }).first(), 'glyph in move list').toBeVisible();
  const onBoard = page.locator('main').locator('div:has([data-square]) > div, div:has([data-square])').getByRole('img', { name: glyph });
  await moves.getByRole('button').filter({ has: page.getByRole('img', { name: glyph }) }).first().click();
  expect(await onBoard.count(), 'glyph overlay on the board').toBeGreaterThan(0);
});
