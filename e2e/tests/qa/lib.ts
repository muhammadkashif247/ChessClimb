import { mkdirSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { PLAYER_STATE } from '../player';

export { PLAYER_STATE };
export const WIDTHS = [320, 375, 768, 1024, 1280, 1440];
export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
export const SHOTS = 'test-results/qa-shots';
export const TEXTS = 'test-results/qa-text';
mkdirSync(SHOTS, { recursive: true });
mkdirSync(TEXTS, { recursive: true });

export const slug = (route: string) => (route === '/' ? 'home' : route.replace(/^\//, '').replace(/[/?=&]+/g, '_'));
export const saveText = (route: string, text: string) => writeFileSync(`${TEXTS}/${slug(route)}.txt`, text);

// Theme is set before any page script runs, and the emulated scheme matches (spec 20 §1).
export async function setTheme(page: Page, theme: Theme): Promise<void> {
  await page.addInitScript((t) => localStorage.setItem('cc:theme', t), theme);
  await page.emulateMedia({ colorScheme: theme });
}

// Ids for dynamic routes, read from the list pages so they are always real.
export async function dynamicRoutes(page: Page): Promise<{ review: string; lesson: string; endgame: string; scenario: string }> {
  const first = async (list: string, prefix: string) => {
    await page.goto(list);
    const href = await page.locator(`a[href^="${prefix}"]`).first().getAttribute('href', { timeout: 20_000 });
    if (!href) throw new Error(`no link ${prefix} on ${list}`);
    return href;
  };
  const games = await (await page.request.get('/api/games?filter=losses&per_page=1')).json();
  return {
    review: `/review/${games.items[0].id}`,
    lesson: await first('/lessons', '/lessons/'),
    endgame: await first('/endgames', '/endgames/'),
    scenario: await first('/scenarios', '/scenarios/run/'),
  };
}

export async function waitReviewReady(page: Page): Promise<void> {
  await page.getByRole('progressbar', { name: 'Game analysis progress' }).waitFor({ state: 'detached', timeout: 120_000 });
  await page.getByRole('button', { name: 'Start review' }).waitFor({ timeout: 120_000 });
}

export type Issue = { check: string; detail: string };

// Runs in the page. Returns layout problems for the current viewport.
export function layoutIssues(): Issue[] {
  const out: Issue[] = [];
  const desc = (e: Element) => {
    const t = (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `<${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.split(/\s+/).slice(0, 3).join('.') : ''}> "${t}"`;
  };
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) out.push({ check: 'h-overflow', detail: `scrollWidth ${doc.scrollWidth} > ${doc.clientWidth}` });

  const visible = (e: Element) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const skip = (e: Element) => !!e.closest('svg, [data-square], canvas, [aria-hidden="true"], .sr-only, script, style, noscript');
  const floating = (e: Element) => {
    for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === 'absolute' || p === 'fixed') return true;
    }
    return false;
  };
  const clipped = (from: Element | null) => {
    for (let n = from; n && n !== doc; n = n.parentElement) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'hidden' || o === 'auto' || o === 'scroll' || o === 'clip') return true;
    }
    return false;
  };
  const ownText = (e: Element) => Array.from(e.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim());
  const hasTextChild = (e: Element) => Array.from(e.children).some((c) => (c.textContent ?? '').trim());

  const texts = Array.from(document.body.querySelectorAll('*')).filter(
    (e) => ownText(e) && !skip(e) && visible(e),
  );
  for (const e of texts) {
    if (floating(e) || getComputedStyle(e).textOverflow === 'ellipsis') continue;
    if (e.classList.contains('btn-ghost')) continue; // ghost buttons are outdented on purpose (-ml-4)
    const r = e.getBoundingClientRect();
    const p = e.parentElement!;
    const pr = p.getBoundingClientRect();
    if ((r.right > pr.right + 1 || r.left < pr.left - 1) && !clipped(p)) {
      out.push({ check: 'text-overflow', detail: `${desc(e)} [${Math.round(r.left)}..${Math.round(r.right)}] outside parent [${Math.round(pr.left)}..${Math.round(pr.right)}]` });
    }
  }

  // Overlap between leaf text boxes that share a parent.
  const leaves = texts.filter((e) => !hasTextChild(e) && getComputedStyle(e).display !== 'inline' && !floating(e));
  const byParent = new Map<Element, Element[]>();
  for (const e of leaves) byParent.set(e.parentElement!, [...(byParent.get(e.parentElement!) ?? []), e]);
  for (const kids of byParent.values()) {
    for (let i = 0; i < kids.length; i++) {
      for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].getBoundingClientRect();
        const b = kids[j].getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) {
          out.push({ check: 'overlap', detail: `${desc(kids[i])} overlaps ${desc(kids[j])}` });
        }
      }
    }
  }

  // Dots and icons that were squashed.
  for (const e of Array.from(document.body.querySelectorAll('*'))) {
    if (skip(e) || e.tagName === 'svg') {
      if (e.tagName !== 'svg' || e.closest('[data-square], canvas')) continue;
    }
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    if (s.display === 'none' || s.visibility === 'hidden' || r.height === 0 && r.width === 0) continue;
    const round = parseFloat(s.borderTopLeftRadius) >= 999 || s.borderTopLeftRadius.includes('%') || (typeof e.className === 'string' && e.className.includes('rounded-full'));
    const isIcon = e.tagName === 'svg' || e.tagName === 'IMG';
    if ((round && r.height > 0 && (r.width < 0.6 * r.height || r.width < 4) && !e.textContent?.trim()) || (isIcon && r.height > 0 && r.width < 1)) {
      out.push({ check: 'squashed', detail: `${desc(e)} ${r.width.toFixed(1)}x${r.height.toFixed(1)}` });
    }
  }
  return out;
}

// A fake BYOK key so the Assistant opens its chat (the mock LLM answers it).
export async function seedKeyLocal(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('ccai:settings', JSON.stringify({ provider: 'groq', key: 'test-key-123', model: 'mock-model' }));
  });
}
