// Captures real ChessClimb app footage for the launch film (see marketing/demo-video/STORYBOARD.md, asset contract).
// Stills: PNG at 1920x1080, DPR 2. Clips: Playwright video at 1920x1080, converted to H.264 mp4.
// Writes remotion/public/capture/manifest.json. Runs against the local test stack (docker compose --profile test).
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Browser, type BrowserContext, type Locator, type Page } from '../../../e2e/node_modules/@playwright/test';

const ROOT = '/Users/kashif/Desktop/chess-learning';
const OUT = join(ROOT, 'marketing/demo-video/remotion/public/capture');
const RAW = '/private/tmp/claude-501/s/408405620194/scratchpad/capture-raw';
const STATE = join(ROOT, 'e2e/.auth/player.json');
const LLM = 'http://localhost:8091';
const TEST_KEY = 'test-key-123'; // fixture key for the mock LLM only (same as e2e/tests/player.ts)
const VIEW = { width: 1920, height: 1080 };

// Hides scrollbars and the app's entrance animation so frames are crisp.
const CSS = `
::-webkit-scrollbar{display:none!important}
html{scrollbar-width:none!important}
.animate-rise{animation:none!important;opacity:1!important;transform:none!important}
`;

type Box = { x: number; y: number; w: number; h: number; tMs?: number };
type Event = { tMs: number; type: 'click' | 'drag' | 'type' | 'appear'; x?: number; y?: number; label: string };
type ClipEntry = { file: string; durationMs: number; startTrimMs: number; events: Event[]; boxes: Record<string, Box> };
const manifest: {
  viewport: { width: number; height: number; scale: number };
  stills: Record<string, { file: string; boxes: Record<string, Box> }>;
  clips: Record<string, ClipEntry>;
} = { viewport: { ...VIEW, scale: 2 }, stills: {}, clips: {} };

class Clock {
  private t0 = Date.now();
  now() {
    return Date.now() - this.t0;
  }
}

async function newContext(browser: Browser, o: { theme: 'light' | 'dark'; dpr: number; videoDir?: string; aiKey?: boolean }) {
  const ctx = await browser.newContext({
    storageState: STATE,
    viewport: VIEW,
    deviceScaleFactor: o.dpr,
    colorScheme: o.theme,
    recordVideo: o.videoDir ? { dir: o.videoDir, size: VIEW } : undefined,
  });
  await ctx.addInitScript(
    ([theme, css]) => {
      localStorage.setItem('cc:theme', theme);
      const add = () => {
        const s = document.createElement('style');
        s.textContent = css;
        (document.head ?? document.documentElement).appendChild(s);
      };
      if (document.head) add();
      else document.addEventListener('DOMContentLoaded', add);
    },
    [o.theme, CSS] as const,
  );
  if (o.aiKey) {
    await ctx.addInitScript(
      (key) => localStorage.setItem('ccai:settings', JSON.stringify({ provider: 'groq', key, model: 'mock-model' })),
      TEST_KEY,
    );
  }
  return ctx;
}

async function settle(page: Page, ms = 500) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function waitAnalysed(page: Page) {
  await expect(page.getByRole('progressbar', { name: 'Game analysis progress' })).toHaveCount(0, { timeout: 180_000 });
}

async function boxOf(loc: Locator, tMs?: number): Promise<Box> {
  const b = await loc.first().boundingBox();
  if (!b) throw new Error(`no box for ${loc}`);
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), ...(tMs === undefined ? {} : { tMs }) };
}

// Union of the rects of every element matching a CSS selector (used for the board: union of its squares).
async function unionBox(page: Page, selector: string, tMs?: number): Promise<Box> {
  const r = await page.evaluate((sel) => {
    const rs = [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
    const x0 = Math.min(...rs.map((b) => b.left));
    const y0 = Math.min(...rs.map((b) => b.top));
    const x1 = Math.max(...rs.map((b) => b.right));
    const y1 = Math.max(...rs.map((b) => b.bottom));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }, selector);
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h), ...(tMs === undefined ? {} : { tMs }) };
}

// The board-side move glyph (not the one in the move list).
async function boardGlyphBox(page: Page, tMs?: number): Promise<Box | null> {
  const r = await page.evaluate(() => {
    const el = [...document.querySelectorAll('[aria-label="Blunder"]')].find((e) => !e.closest('[aria-label="Moves"]'));
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height };
  });
  if (!r) return null;
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h), ...(tMs === undefined ? {} : { tMs }) };
}

async function centre(page: Page, square: string) {
  const b = await page.locator(`[data-square="${square}"]`).first().boundingBox();
  if (!b) throw new Error(`square ${square} not found`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

// Drags a piece from one square to another with real mouse events. Promotions pick queen.
async function dragUci(page: Page, uci: string, clock: Clock, events: Event[]) {
  const from = await centre(page, uci.slice(0, 2));
  const to = await centre(page, uci.slice(2, 4));
  await page.mouse.move(from.x, from.y, { steps: 12 });
  await page.waitForTimeout(250);
  events.push({ tMs: clock.now(), type: 'drag', x: Math.round(from.x), y: Math.round(from.y), label: `${uci.slice(0, 2)}-${uci.slice(2, 4)}` });
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 36 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  if (uci.length === 5) await page.getByRole('button', { name: /queen/i }).click();
}

async function hoverClick(page: Page, loc: Locator, label: string, clock: Clock, events: Event[]) {
  await loc.hover();
  await page.waitForTimeout(250);
  const b = await loc.boundingBox();
  events.push({ tMs: clock.now(), type: 'click', x: Math.round((b?.x ?? 0) + (b?.width ?? 0) / 2), y: Math.round((b?.y ?? 0) + (b?.height ?? 0) / 2), label });
  await loc.click();
}

async function findBlunder(page: Page): Promise<{ gameId: string; ply: number }> {
  const list = await (await page.request.get('/api/games?filter=losses&per_page=5')).json();
  for (const g of list.items as { id: string }[]) {
    await page.goto(`/review/${g.id}`);
    await expect(page.getByRole('heading', { name: /^Game vs / })).toBeVisible();
    await waitAnalysed(page);
    await page.getByRole('button', { name: 'Start review' }).click();
    await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible();
    const moves = page.getByRole('list', { name: 'Moves' }).first().getByRole('button');
    const n = await moves.count();
    for (let i = 0; i < n; i++) {
      if ((await moves.nth(i).getByRole('img', { name: 'Blunder', exact: true }).count()) > 0) return { gameId: g.id, ply: i + 1 };
    }
  }
  throw new Error('no blunder in the first losses');
}

async function reviewBoxes(page: Page, tMs?: number): Promise<Record<string, Box>> {
  const boxes: Record<string, Box> = {
    board: await unionBox(page, '[data-square]', tMs),
    evalBar: await boxOf(page.locator('[aria-label^="Evaluation "]'), tMs),
    moveList: await boxOf(page.getByRole('list', { name: 'Moves' }).first(), tMs),
    coachLine: await boxOf(page.locator('p.text-base').first(), tMs),
    nextButton: await boxOf(page.getByRole('button', { name: 'Next', exact: true }), tMs),
    bestButton: await boxOf(page.getByRole('button', { name: 'Best', exact: true }), tMs),
  };
  const glyph = await boardGlyphBox(page, tMs);
  if (glyph) boxes.glyphBlunder = glyph;
  return boxes;
}

function toMp4(src: string, dst: string): number {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', '30', dst]);
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst]).toString();
  return Math.round(parseFloat(out) * 1000);
}

async function finishClip(name: string, page: Page, ctx: BrowserContext, dir: string) {
  const video = page.video();
  await ctx.close();
  const raw = join(RAW, `${name}.webm`);
  renameSync(await video!.path(), raw);
  return toMp4(raw, join(OUT, 'clips', `${name}.mp4`));
}

async function still(browser: Browser, gameId: string, ply: number) {
  for (const theme of ['light', 'dark'] as const) {
    const ctx = await newContext(browser, { theme, dpr: 2 });
    const page = await ctx.newPage();
    await page.goto(`/review/${gameId}?ply=${ply}`);
    await waitAnalysed(page);
    await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible({ timeout: 180_000 });
    await page.getByRole('button', { name: 'Best', exact: true }).click();
    await settle(page, 800);
    const boxes = await reviewBoxes(page);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(OUT, 'stills', `review-step-${theme}.png`) });
    manifest.stills[`review-step-${theme}`] = { file: `stills/review-step-${theme}.png`, boxes };
    await ctx.close();
  }
}

async function simpleStill(browser: Browser, name: string, theme: 'light' | 'dark', url: string, ready: (p: Page) => Promise<void>, boxes: (p: Page) => Promise<Record<string, Box>>) {
  const ctx = await newContext(browser, { theme, dpr: 2 });
  const page = await ctx.newPage();
  await page.goto(url);
  await ready(page);
  await settle(page, 800);
  const b = await boxes(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(OUT, 'stills', `${name}-${theme}.png`) });
  manifest.stills[`${name}-${theme}`] = { file: `stills/${name}-${theme}.png`, boxes: b };
  await ctx.close();
}

async function reviewClip(browser: Browser, gameId: string, ply: number) {
  const clock = new Clock();
  const dir = join(RAW, 'review');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  const events: Event[] = [];
  const start = Math.max(0, ply - 6);
  await page.goto(`/review/${gameId}?ply=${start}`);
  await waitAnalysed(page);
  await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible({ timeout: 180_000 });
  const readyMs = clock.now();
  await settle(page, 400);
  await page.waitForTimeout(900);
  const next = page.getByRole('button', { name: 'Next', exact: true });
  for (let i = start; i < ply; i++) {
    await hoverClick(page, next, 'Next', clock, events);
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(900);
  await hoverClick(page, page.getByRole('button', { name: 'Best', exact: true }), 'Best', clock, events);
  await page.waitForTimeout(600);
  const boxes = await reviewBoxes(page, clock.now());
  await page.mouse.move(0, 0);
  await page.waitForTimeout(2200);
  const durationMs = await finishClip('review-step', page, ctx, dir);
  manifest.clips['review-step'] = { file: 'clips/review-step.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

async function puzzleClip(browser: Browser) {
  const clock = new Clock();
  const dir = join(RAW, 'puzzle');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  type Puzzle = { fen: string; moves: string[]; has_setup: boolean };
  const events: Event[] = [];
  let batch = { items: [] as Puzzle[] };
  const first = page.waitForResponse((r) => r.url().includes('/api/puzzles/next') && r.ok());
  await page.goto('/puzzles');
  batch = await (await first).json();
  if (batch.items.length === 0) {
    const again = page.waitForResponse((r) => r.url().includes('/api/puzzles/next') && r.ok());
    await page.goto('/practice');
    batch = await (await again).json();
  }
  const p = batch.items[0];
  await expect(page.getByText('Your move.').first()).toBeVisible({ timeout: 30_000 });
  const readyMs = clock.now();
  await settle(page, 300);
  await page.waitForTimeout(800);
  const firstUser = p.has_setup ? 1 : 0;
  for (let i = firstUser; i < p.moves.length; i += 2) {
    if (i > firstUser) {
      await expect(page.getByText('Your move.').first()).toBeVisible();
      await page.waitForTimeout(600);
    }
    await dragUci(page, p.moves[i], clock, events);
    await page.waitForTimeout(400);
  }
  await expect(page.getByText('Solved!').first()).toBeVisible({ timeout: 20_000 });
  events.push({ tMs: clock.now(), type: 'appear', label: 'Solved!' });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  const boxes: Record<string, Box> = {
    board: await unionBox(page, '[data-square]', clock.now()),
    status: await boxOf(page.getByText('Solved!').first(), clock.now()),
  };
  await page.waitForTimeout(1500);
  const durationMs = await finishClip('puzzle', page, ctx, dir);
  manifest.clips.puzzle = { file: 'clips/puzzle.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

// Stands in for the provider: replies in plain text, citing the worst error from the facts the app sent.
// Only SANs from those facts appear, so the app's validator accepts it and the reply shows with a move link.
async function groundedReply(route: import('@playwright/test').Route) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'POST,OPTIONS' };
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const body = JSON.parse(req.postData() ?? '{}') as { messages?: { content: string }[] };
  const user = body.messages?.[body.messages.length - 1]?.content ?? '';
  const match = user.match(/Game facts: (.*)\nBoard facts/);
  if (!match) return route.continue();
  const facts = JSON.parse(match[1]) as {
    worst_errors: { move: number; played_san: string; best_san: string; win_drop: number }[];
  };
  const e = facts.worst_errors[0];
  const content = `The turning point was move ${e.move}: ${e.played_san} lost about ${e.win_drop} points of win chance. Best was ${e.best_san}, so check that idea first in similar positions.`;
  return route.fulfill({
    status: 200,
    headers: { ...cors, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'capture', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }),
  });
}

async function assistantClip(browser: Browser, gameId: string) {
  await fetch(`${LLM}/__control/reset`, { method: 'POST' });
  const clock = new Clock();
  const dir = join(RAW, 'assistant');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir, aiKey: true });
  await ctx.route(`${LLM}/**`, groundedReply);
  const page = await ctx.newPage();
  const events: Event[] = [];
  await page.goto(`/review/${gameId}`);
  await waitAnalysed(page);
  await page.getByRole('button', { name: 'Start review' }).click();
  await expect(page.getByRole('list', { name: 'Moves' }).first()).toBeVisible();
  const readyMs = clock.now();
  await settle(page, 400);
  await page.waitForTimeout(700);
  await hoverClick(page, page.getByRole('button', { name: 'Assistant', exact: true }), 'Assistant', clock, events);
  const panel = page.getByRole('dialog', { name: /^Assistant/ });
  await expect(panel).toBeVisible();
  await page.waitForTimeout(600);
  const input = panel.getByPlaceholder('Where did I go wrong?');
  await input.click();
  await page.waitForTimeout(300);
  const question = 'Why was this move a blunder?';
  events.push({ tMs: clock.now(), type: 'type', label: question });
  await page.keyboard.type(question, { delay: 75 });
  await page.waitForTimeout(400);
  await hoverClick(page, panel.getByRole('button', { name: 'Send', exact: true }), 'Send', clock, events);
  await expect(panel.getByText('Written by your AI')).toBeVisible({ timeout: 30_000 });
  events.push({ tMs: clock.now(), type: 'appear', label: 'reply' });
  const messages = panel.locator('ol[aria-label="Assistant messages"]');
  const boxes: Record<string, Box> = {
    panel: await boxOf(panel, clock.now()),
    input: await boxOf(input, clock.now()),
    reply: await boxOf(messages.locator('li').last(), clock.now()),
  };
  const link = messages.locator('button').first();
  if ((await link.count()) > 0) boxes.moveLink = await boxOf(link, clock.now());
  await page.mouse.move(0, 0);
  await page.waitForTimeout(2000);
  await page.waitForTimeout(500);
  const durationMs = await finishClip('assistant', page, ctx, dir);
  manifest.clips.assistant = { file: 'clips/assistant.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

test('capture launch film assets', async ({ browser }) => {
  test.setTimeout(1_800_000);
  for (const dir of ['stills', 'clips']) mkdirSync(join(OUT, dir), { recursive: true });
  mkdirSync(RAW, { recursive: true });

  const probe = await newContext(browser, { theme: 'dark', dpr: 1 });
  const probePage = await probe.newPage();
  const { gameId, ply } = await findBlunder(probePage);
  await probe.close();
  console.log(`blunder: game ${gameId} ply ${ply}`);

  await still(browser, gameId, ply);

  const todayBoxes = (page: Page) =>
    Promise.all([boxOf(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Plan', exact: true }) })), boxOf(page.getByRole('link', { name: /^Start/ }))]).then(
      async ([plan, startButton]) => ({
        heading: await boxOf(page.getByRole('heading', { name: 'Today', exact: true })),
        plan,
        startButton,
      }),
    );
  for (const theme of ['light', 'dark'] as const) {
    await simpleStill(browser, 'today', theme, '/today', (p) => expect(p.getByRole('heading', { name: 'Today', exact: true })).toBeVisible(), todayBoxes);
    await simpleStill(
      browser,
      'progress',
      theme,
      '/insights',
      (p) => expect(p.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible(),
      async (p) => ({
        chart: await boxOf(p.getByRole('heading', { name: 'Your rating' }).locator('xpath=ancestor::section[1]')),
        habits: await boxOf(p.getByRole('heading', { name: 'Your top habits' }).locator('xpath=ancestor::section[1]')),
      }),
    );
  }
  await simpleStill(
    browser,
    'games',
    'dark',
    '/games',
    (p) => expect(p.getByRole('heading', { name: 'Your games' })).toBeVisible(),
    async (p) => ({ list: await boxOf(p.locator('ul').filter({ has: p.locator('a[href^="/review/"]') })) }),
  );

  await reviewClip(browser, gameId, ply);
  await puzzleClip(browser);
  await assistantClip(browser, gameId);

  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('manifest written');
});
