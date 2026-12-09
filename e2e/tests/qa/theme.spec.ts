import { expect, test } from '@playwright/test';
import { PLAYER_STATE, setTheme, THEMES } from './lib';

test.use({ storageState: PLAYER_STATE });

const attr = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.dataset.theme);

test('theme: stored choice applies before first paint and survives reload', async ({ page }) => {
  await setTheme(page, 'dark');
  await page.goto('/today');
  expect(await attr(page)).toBe('dark');
  // The inline script must sit in <head>, before any body content, so the attribute is set before paint.
  const html = await (await page.request.get('/today')).text();
  const at = html.indexOf('cc:theme');
  expect(at, 'inline theme script present').toBeGreaterThan(-1);
  expect(at, 'inline theme script before <body>').toBeLessThan(html.indexOf('<body'));
  await page.reload();
  expect(await attr(page)).toBe('dark');
});

test('theme: Appearance setting persists and System follows prefers-color-scheme live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/me');
  const group = page.getByRole('radiogroup', { name: /Appearance/i }).or(page.getByText('Appearance').locator('..'));
  await expect(group.first(), 'Appearance control exists').toBeVisible();
  await group.first().getByText('Dark', { exact: true }).click();
  expect(await attr(page)).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('cc:theme'))).toBe('dark');
  await page.reload();
  expect(await attr(page)).toBe('dark');

  await group.first().getByText('System', { exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('cc:theme'))).toBe('system');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => attr(page)).toBe('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => attr(page)).toBe('dark');
});

// WCAG contrast from computed styles. Colours may be rgb() or color(srgb ...): normalise via a canvas.
function ratio(page: import('@playwright/test').Page, sel: { text: string; bg: string }) {
  return page.evaluate(({ text, bg }) => {
    const c = document.createElement('canvas').getContext('2d')!;
    const rgba = (css: string): number[] => {
      c.clearRect(0, 0, 1, 1);
      c.fillStyle = '#000';
      c.fillStyle = css;
      c.fillRect(0, 0, 1, 1);
      return Array.from(c.getImageData(0, 0, 1, 1).data);
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const a = lum(rgba(text)), b = lum(rgba(bg));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, sel);
}

for (const theme of THEMES) {
  test(`theme: contrast >= 4.5 in ${theme}`, async ({ page }) => {
    await setTheme(page, theme);
    await page.goto('/today');
    await page.waitForLoadState('networkidle').catch(() => {});
    // Effective background: first non-transparent ancestor.
    const probe = await page.evaluate(() => {
      const bgOf = (e: Element) => {
        for (let n: Element | null = e; n; n = n.parentElement) {
          const b = getComputedStyle(n).backgroundColor;
          if (b && !/rgba\(.*,\s*0\)$/.test(b) && b !== 'transparent') return b;
        }
        return 'rgb(255,255,255)';
      };
      const pick = (e: Element | null, label: string) => (e ? { label, text: getComputedStyle(e).color, bg: bgOf(e) } : null);
      const main = document.querySelector('main') ?? document.body;
      const para = Array.from(main.querySelectorAll('p, li, span')).find((e) => e.textContent?.trim().length! > 20 && getComputedStyle(e).display !== 'none');
      const subtle = Array.from(main.querySelectorAll('p, span, div')).find((e) => /subtle|muted|text-gray|text-slate|text-faint/.test(String(e.className)) && e.textContent?.trim());
      const link = main.querySelector('a:not([class*="bg-"])');
      const primary = Array.from(document.querySelectorAll('a, button')).find((e) => /bg-accent|bg-green|bg-primary/.test(String(e.className)));
      return [pick(para ?? null, 'body text'), pick(subtle ?? null, 'subtle text'), pick(link, 'link'), pick(primary ?? null, 'primary button')].filter(Boolean);
    });
    const failures: string[] = [];
    for (const p of probe as { label: string; text: string; bg: string }[]) {
      const r = await ratio(page, p);
      if (r < 4.5) failures.push(`${p.label}: ${r.toFixed(2)} (${p.text} on ${p.bg})`);
    }
    expect(probe.length, 'found body/link probes').toBeGreaterThanOrEqual(2);
    expect(failures).toEqual([]);
  });
}
