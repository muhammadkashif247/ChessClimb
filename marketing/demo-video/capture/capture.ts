// Captures real ChessClimb app footage for the launch film (see marketing/demo-video/STORYBOARD.md, asset contract).
// Stills: PNG at 1920x1080, DPR 2. Clips: Playwright video at 1920x1080, converted to H.264 mp4.
// Writes remotion/public/capture/manifest.json. Runs against the local test stack (docker compose --profile test).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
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
  facts?: { habit: { key: string; name: string; games: number; of: number } };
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

// The analysis pill shows while the account is still syncing or analysing: stills wait until it is gone.
async function waitNoPill(page: Page) {
  await expect(page.locator('button[aria-haspopup="dialog"]')).toHaveCount(0, { timeout: 120_000 });
}

async function waitAnalysed(page: Page) {
  await expect(page.getByRole('progressbar', { name: 'Game analysis progress' })).toHaveCount(0, { timeout: 180_000 });
}

async function boxOf(loc: Locator, tMs?: number): Promise<Box> {
  await loc.first().waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {});
  const b = await loc.first().boundingBox({ timeout: 10_000 }).catch(() => null);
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

type GlyphSnap = { glyphs: { ply: number; label: string; box: Box }[]; board: (Box & { label: string }) | null };

// Move-list glyphs (inside the scroller, only those on screen) and the board-overlay glyph, read from the DOM.
async function glyphSnapshot(page: Page): Promise<GlyphSnap> {
  return page.evaluate(() => {
    const ol = document.querySelector('ol[aria-label="Moves"]');
    const scroller = ol?.parentElement;
    const vr = scroller?.getBoundingClientRect();
    const buttons = ol ? [...ol.querySelectorAll('button')] : [];
    const labels = new Set<string>();
    const glyphs: { ply: number; label: string; box: Box }[] = [];
    const seenPly = new Set<number>();
    if (ol && vr) {
      for (const g of ol.querySelectorAll('[role="img"][aria-label]')) {
        const btn = g.closest('button');
        if (!btn) continue;
        const ply = buttons.indexOf(btn as HTMLButtonElement) + 1;
        const label = g.getAttribute('aria-label') ?? '';
        labels.add(label);
        const r = g.getBoundingClientRect();
        const onScreen = r.width > 0 && r.top >= Math.max(0, vr.top) && r.bottom <= Math.min(innerHeight, vr.bottom);
        if (!onScreen || seenPly.has(ply)) continue;
        seenPly.add(ply);
        glyphs.push({ ply, label, box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } });
      }
    }
    let board: (Box & { label: string }) | null = null;
    for (const el of document.querySelectorAll('[role="img"][aria-label], [aria-label="Blunder"]')) {
      const label = el.getAttribute('aria-label') ?? '';
      if (ol?.contains(el) || !labels.has(label)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0) continue;
      board = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), label };
      break;
    }
    return { glyphs, board };
  });
}

// Adds glyph:<ply> boxes (first time each is on screen) and the board glyph (latest seen).
async function collectGlyphs(page: Page, tMs: number | undefined, boxes: Record<string, Box>, events?: Event[]) {
  const snap = await glyphSnapshot(page);
  for (const g of snap.glyphs) {
    const key = `glyph:${g.ply}`;
    if (boxes[key]) continue;
    boxes[key] = { ...g.box, ...(tMs === undefined ? {} : { tMs }) };
    if (tMs !== undefined) events?.push({ tMs, type: 'appear', label: `${key} ${g.label}` });
  }
  if (snap.board) {
    const { label, ...b } = snap.board;
    const t = tMs === undefined ? {} : { tMs };
    boxes.boardGlyph = { ...b, ...t };
    if (label === 'Blunder') boxes.glyphBlunder = { ...b, ...t };
  }
  return snap;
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
  await collectGlyphs(page, tMs ?? 0, boxes);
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
    await waitNoPill(page);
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
  console.log(`still ${name}-${theme}: start`);
  const ctx = await newContext(browser, { theme, dpr: 2 });
  const page = await ctx.newPage();
  await page.goto(url);
  await ready(page);
  console.log(`still ${name}-${theme}: ready`);
  await waitNoPill(page);
  console.log(`still ${name}-${theme}: no pill`);
  await settle(page, 800);
  const b = await boxes(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(200);
  console.log(`still ${name}-${theme}: theme=${await page.evaluate(() => document.documentElement.dataset.theme)} url=${new URL(page.url()).pathname}`);
  await page.screenshot({ path: join(OUT, 'stills', `${name}-${theme}.png`) });
  console.log(`still ${name}-${theme}: shot`);
  manifest.stills[`${name}-${theme}`] = { file: `stills/${name}-${theme}.png`, boxes: b };
  await ctx.close();
}

async function reviewClip(browser: Browser, gameId: string, ply: number) {
  const clock = new Clock();
  const dir = join(RAW, 'review');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  const events: Event[] = [];
  const seen: Record<string, Box> = {};
  const start = Math.max(0, ply - 6);
  await page.goto(`/review/${gameId}?ply=${start}`);
  await waitAnalysed(page);
  await expect(page.getByRole('img', { name: /^Win chance graph/ })).toBeVisible({ timeout: 180_000 });
  const readyMs = clock.now();
  await settle(page, 400);
  await page.waitForTimeout(900);
  await collectGlyphs(page, clock.now(), seen, events);
  const next = page.getByRole('button', { name: 'Next', exact: true });
  for (let i = start; i < ply; i++) {
    await hoverClick(page, next, 'Next', clock, events);
    await page.waitForTimeout(700);
    await collectGlyphs(page, clock.now(), seen, events);
  }
  await page.waitForTimeout(900);
  await hoverClick(page, page.getByRole('button', { name: 'Best', exact: true }), 'Best', clock, events);
  await page.waitForTimeout(600);
  const boxes = await reviewBoxes(page, clock.now());
  for (const [k, v] of Object.entries(seen)) boxes[k] = v; // glyphs keep the time they first appeared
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

// ---- Fresh account for the analysis clip: a copy of the e2e_player fixture under a new username. ----
const FRESH = 'capture_fresh';
const MOCK_CC = 'http://localhost:8090';
const BASE = 'http://localhost:3000';

// The habit to name in the copy: "Hanging piece" when it is among the top three rows, else the first row.
// Row text is "<name>\n<games> of your last <of> games\n<trend>" as HabitsCard renders it.
function habitFact(rows: string[]): { key: string; name: string; games: number; of: number } {
  const parsed = rows.map((text, i) => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const m = /(\d+) of your last (\d+) games/.exec(text);
    return { key: `habitRow${i}`, name: lines[0] ?? '', games: Number(m?.[1] ?? 0), of: Number(m?.[2] ?? 0) };
  });
  const pick = parsed.find((h) => /hanging piece/i.test(h.name)) ?? parsed[0];
  if (!pick) throw new Error('no habit rows on the progress page');
  return { key: pick.key, name: pick.name, games: pick.games, of: pick.of };
}

function ensureFreshFixture() {
  const fixtures = join(ROOT, 'e2e/fixtures/chesscom');
  const src = join(fixtures, 'e2e_player');
  const dst = join(fixtures, FRESH);
  if (existsSync(dst)) return;
  cpSync(src, dst, { recursive: true });
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.json')) writeFileSync(path, readFileSync(path, 'utf8').replaceAll('e2e_player', FRESH));
    }
  };
  walk(dst);
}

async function freshSignIn(ip: string): Promise<string> {
  const headers = { 'content-type': 'application/json', 'x-forwarded-for': ip };
  const start = await fetch(`${BASE}/api/auth/start`, { method: 'POST', headers, body: JSON.stringify({ username: FRESH }) });
  const { verification_id, code } = (await start.json()) as { verification_id: string; code: string };
  await fetch(`${MOCK_CC}/__control/location`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: FRESH, location: code }),
  });
  const verify = await fetch(`${BASE}/api/auth/verify`, { method: 'POST', headers, body: JSON.stringify({ verification_id }) });
  if (!verify.ok) throw new Error(`fresh sign-in failed: ${verify.status}`);
  const token = /cc_session=([^;]+)/.exec(verify.headers.get('set-cookie') ?? '')?.[1];
  if (!token) throw new Error('no session cookie');
  return token;
}

// The clip: sign in as a brand-new account (old data wiped), let the real sync and analysis run,
// open the analyser pill and record the counter climbing.
async function analysisClip(browser: Browser) {
  ensureFreshFixture();
  const old = await freshSignIn('10.252.0.1');
  await fetch(`${BASE}/api/me`, { method: 'DELETE', headers: { cookie: `cc_session=${old}`, 'x-forwarded-for': '10.252.0.2' } });
  const token = await freshSignIn('10.252.0.3');

  const clock = new Clock();
  const dir = join(RAW, 'analysis');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  await ctx.addCookies([{ name: 'cc_session', value: token, domain: 'localhost', path: '/' }]);
  const page = await ctx.newPage();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('cc:theme', 'dark');
    } catch {}
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.style.colorScheme = 'dark';
    });
  });
  const events: Event[] = [];
  const boxes: Record<string, Box> = {};
  const pill = page.locator('button[aria-haspopup="dialog"]').first();

  console.log('analysis: opening /onboarding');
  await page.goto('/onboarding');
  await expect(pill).toBeVisible({ timeout: 120_000 });
  console.log('analysis: pill visible', await pill.textContent());
  const readyMs = clock.now();
  await page.waitForTimeout(1200);
  boxes.pill = await boxOf(pill, clock.now());
  await hoverClick(page, pill, 'Analysis pill', clock, events);
  const panel = page.getByRole('dialog').first();
  await expect(panel).toBeVisible({ timeout: 15_000 });
  console.log('analysis: panel open');
  boxes.panel = await boxOf(panel, clock.now());

  let lastLabel = '';
  let doneAtMs: number | undefined;
  const end = Date.now() + 240_000;
  while (Date.now() < end) {
    const label = ((await pill.textContent({ timeout: 1000 }).catch(() => '')) ?? '').trim();
    if (label && label !== lastLabel) {
      lastLabel = label;
      events.push({ tMs: clock.now(), type: 'appear', label });
    }
    const counter = panel.getByText(/games analysed\./).first();
    const counterText = ((await counter.textContent({ timeout: 1000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
    boxes.counter = await boxOf(counter, clock.now()).catch(() => boxOf(pill, clock.now()));
    boxes.pill = await boxOf(pill, clock.now()).catch(() => boxes.pill);
    boxes.panel = await boxOf(panel, clock.now()).catch(() => boxes.panel);
    const finishedText = ((await panel.getByText(/^All \d+ games analysed\.$/).first().textContent({ timeout: 1000 }).catch(() => '')) ?? '').trim();
    if (doneAtMs === undefined && finishedText) {
      doneAtMs = clock.now();
      events.push({ tMs: doneAtMs, type: 'appear', label: finishedText });
      console.log(`analysis: finished at ${doneAtMs} ms: ${finishedText}`);
    }
    if (doneAtMs !== undefined && clock.now() >= doneAtMs + 1500) break;
    await page.waitForTimeout(300);
  }
  if (doneAtMs === undefined) throw new Error('analysis never showed the finished text within 240 s');
  const themeNow = await page.evaluate(() => document.documentElement.dataset.theme);
  console.log(`analysis: theme=${themeNow}`);
  if (themeNow !== 'dark') throw new Error(`analysis page is ${themeNow}, not dark`);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(800);
  const durationMs = await finishClip('analysis', page, ctx, dir);
  manifest.clips.analysis = { file: 'clips/analysis.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

test('capture launch film assets', async ({ browser }) => {
  test.setTimeout(1_800_000);
  for (const dir of ['stills', 'clips']) mkdirSync(join(OUT, dir), { recursive: true });
  mkdirSync(RAW, { recursive: true });

  const probe = await newContext(browser, { theme: 'dark', dpr: 1 });
  const probePage = await probe.newPage();
  const { gameId, ply } = await findBlunder(probePage);
  // Real habit numbers for the copy (signed-in e2e_player).
  const habits = await (await probePage.request.get('/api/habits')).json();
  writeFileSync(join(RAW, 'habits.json'), JSON.stringify(habits, null, 2));
  console.log('habits:', JSON.stringify(habits));
  const lessonHref = await probePage.goto('/lessons').then(async () => probePage.locator('a[href^="/lessons/"]').first().getAttribute('href'));
  await probe.close();
  console.log(`blunder: game ${gameId} ply ${ply}; first lesson ${lessonHref}`);

  await still(browser, gameId, ply);

  const todayBoxes = (page: Page) =>
    Promise.all([boxOf(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Plan', exact: true }) })), boxOf(page.getByRole('link', { name: /^Start/ }))]).then(
      async ([plan, startButton]) => ({
        heading: await boxOf(page.getByRole('heading', { name: 'Today', exact: true })),
        plan,
        startButton,
      }),
    );
  let habitRowTexts: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    await simpleStill(browser, 'today', theme, '/today', (p) => expect(p.getByRole('heading', { name: 'Today', exact: true })).toBeVisible(), todayBoxes);
    await simpleStill(
      browser,
      'progress',
      theme,
      '/insights',
      (p) => expect(p.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible(),
      async (p) => {
        const habitsSection = p.getByRole('heading', { name: 'Your top habits' }).locator('xpath=ancestor::section[1]');
        const rows = habitsSection.locator('li');
        habitRowTexts = await rows.allInnerTexts();
        return {
          chart: await boxOf(p.getByRole('heading', { name: 'Your rating' }).locator('xpath=ancestor::section[1]')),
          habits: await boxOf(habitsSection),
          habitRow0: await boxOf(rows.nth(0)),
          habitRow1: await boxOf(rows.nth(1)),
          habitRow2: await boxOf(rows.nth(2)),
          weakness: await boxOf(p.getByRole('heading', { name: 'Biggest weakness' }).locator('xpath=ancestor::section[1]')),
        };
      },
    );
    await simpleStill(
      browser,
      'lessons',
      theme,
      '/lessons',
      (p) => expect(p.getByRole('heading', { name: 'All lessons' })).toBeVisible(),
      async (p) => ({
        list: await boxOf(p.locator('ul').filter({ has: p.locator('a[href^="/lessons/"]') }).first()),
        firstLesson: await boxOf(p.locator('a[href^="/lessons/"]').first()),
      }),
    );
  }
  await simpleStill(
    browser,
    'lesson',
    'dark',
    lessonHref!,
    (p) => expect(p.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 30_000 }),
    async (p) => ({
      title: await boxOf(p.getByRole('heading', { level: 1 }).first()),
      body: await boxOf(p.getByRole('heading', { name: 'What you will learn' }).locator('xpath=ancestor::section[1]')),
    }),
  );
  await simpleStill(
    browser,
    'games',
    'dark',
    '/games',
    (p) => expect(p.getByRole('heading', { name: 'Your games' })).toBeVisible(),
    async (p) => ({ list: await boxOf(p.locator('ul').filter({ has: p.locator('a[href^="/review/"]') })) }),
  );

  manifest.facts = { habit: habitFact(habitRowTexts) };
  console.log('facts:', JSON.stringify(manifest.facts));

  await reviewClip(browser, gameId, ply);
  await puzzleClip(browser);
  await assistantClip(browser, gameId);
  await analysisClip(browser);

  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('manifest written');
});

// ANALYSIS_ONLY=1 re-records just the analysis clip and patches its entry in the existing manifest.
test('capture analysis clip only', async ({ browser }) => {
  test.skip(process.env.ANALYSIS_ONLY !== '1', 'set ANALYSIS_ONLY=1');
  test.setTimeout(900_000);
  mkdirSync(RAW, { recursive: true });
  const path = join(OUT, 'manifest.json');
  Object.assign(manifest, JSON.parse(readFileSync(path, 'utf8')));
  await analysisClip(browser);
  writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
  console.log('analysis entry patched');
});

// v3 extra clips (dark). Run with EXTRA_ONLY=1: patches only these entries in manifest.json.
// Forces dark before the app loads (emulated scheme, stored preference, and data-theme on DOMContentLoaded).
async function forceDark(page: Page) {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('cc:theme', 'dark');
    } catch {}
    const set = () => {
      const r = document.documentElement;
      if (!r) return;
      r.dataset.theme = 'dark';
      r.style.colorScheme = 'dark';
    };
    set();
    document.addEventListener('DOMContentLoaded', set);
  });
}
async function assertDark(page: Page, name: string) {
  await page.waitForFunction(() => document.documentElement?.dataset.theme !== undefined, undefined, { timeout: 5_000 }).catch(() => {});
  const t = await page.evaluate(() => document.documentElement.dataset.theme);
  console.log(`${name}: theme=${t}`);
  if (t !== 'dark') {
    const dump = await page.evaluate(() => ({ url: location.pathname, ready: document.readyState, html: document.documentElement.outerHTML.slice(0, 160) }));
    throw new Error(`${name} page is ${t}, not dark: ${JSON.stringify(dump)}`);
  }
}

// v3 extra clips (dark). Run with EXTRA_ONLY=1: patches only these entries in manifest.json.
const { Chess } = createRequire(join(ROOT, 'apps/web/package.json'))('chess.js') as {
  Chess: new (fen: string) => { move: (san: string) => { from: string; to: string; promotion?: string } | null };
};
const uciFor = (fen: string, san: string) => {
  const m = new Chess(fen).move(san);
  if (!m) throw new Error(`illegal ${san} in ${fen}`);
  return `${m.from}${m.to}${m.promotion ?? ''}`;
};

 async function gamesClip(browser: Browser) {
  const clock = new Clock();
  const dir = join(RAW, 'games');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  await forceDark(page);
  const events: Event[] = [];
  await page.goto('/games');
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible({ timeout: 30_000 });
  await assertDark(page, 'games');
  const readyMs = clock.now();
  await settle(page, 600);
  const list = page.locator('ul').filter({ has: page.locator('a[href^="/review/"]') }).first();
  const box = { list: await boxOf(list, clock.now()), firstRow: await boxOf(list.locator('li').first(), clock.now()) };
  const newBadge = await boxOf(page.getByText('New', { exact: true }).first(), clock.now()).catch(() => box.firstRow);
  events.push({ tMs: clock.now(), type: 'appear', label: 'Games list' });
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(960, 600);
    await page.mouse.wheel(0, 220);
    await page.waitForTimeout(550);
  }
  const row = list.locator('li').nth(2);
  await row.hover();
  const hb = await row.boundingBox();
  events.push({ tMs: clock.now(), type: 'click', x: Math.round((hb?.x ?? 0) + (hb?.width ?? 0) / 2), y: Math.round((hb?.y ?? 0) + (hb?.height ?? 0) / 2), label: 'Row hover' });
  await page.waitForTimeout(1500);
  await page.mouse.wheel(0, -1000);
  await page.waitForTimeout(700);
  await page.mouse.move(0, 0);
  const durationMs = await finishClip('games', page, ctx, dir);
  manifest.clips.games = {
    file: 'clips/games.mp4',
    durationMs,
    startTrimMs: Math.max(0, readyMs - 300),
    events,
    boxes: { ...box, newBadge: { ...newBadge, tMs: clock.now() } },
  };
}

async function openingsClip(browser: Browser) {
  const clock = new Clock();
  const dir = join(RAW, 'openings');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  await forceDark(page);
  const events: Event[] = [];
  type Mistake = { fen: string; best_uci: string; played_san: string };
  const data = (await (await page.request.get('/api/openings/mine')).json()) as { mistakes: Mistake[] };
  const m = data.mistakes[0]!;
  await page.goto('/openings');
  await expect(page.getByRole('heading', { name: 'Your openings', level: 1 })).toBeVisible({ timeout: 30_000 });
  await assertDark(page, 'openings');
  const readyMs = clock.now();
  await settle(page, 700);
  const boxes: Record<string, Box> = {
    table: await boxOf(page.getByRole('table'), clock.now()),
    line: await boxOf(page.locator('li').filter({ hasText: /you played .* in \d+ games/ }).first(), clock.now()),
  };
  await hoverClick(page, page.locator('a[href="#drill"]').first(), 'Open the drill', clock, events);
  await expect(page.getByText(`Find a better move than ${m.played_san}`).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(900);
  events.push({ tMs: clock.now(), type: 'appear', label: `Find a better move than ${m.played_san}` });
  await dragUci(page, m.best_uci, clock, events);
  await page.waitForTimeout(1500);
  await page.mouse.move(0, 0);
  const durationMs = await finishClip('openings', page, ctx, dir);
  manifest.clips.openings = { file: 'clips/openings.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

async function endgamesClip(browser: Browser) {
  const clock = new Clock();
  const dir = join(RAW, 'endgames');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  await forceDark(page);
  const events: Event[] = [];
  const items = (await (await page.request.get('/api/endgames')).json()) as { items: { fen: string; best_san: string }[] };
  const e = items.items[0]!;
  await page.goto('/endgames');
  await expect(page.getByRole('heading', { name: 'Endgames' })).toBeVisible({ timeout: 30_000 });
  await settle(page, 500);
  await hoverClick(page, page.locator('a[href^="/endgames/"]').first(), 'Open endgame', clock, events);
  await expect(page.locator('[data-square="e4"]').first()).toBeVisible({ timeout: 30_000 });
  await assertDark(page, 'endgames');
  const readyMs = clock.now();
  await settle(page, 900);
  const boxes: Record<string, Box> = { board: await unionBox(page, '[data-square]', clock.now()) };
  await dragUci(page, uciFor(e.fen, e.best_san), clock, events);
  await expect(page.getByText(/Your moves:/).first()).toBeVisible({ timeout: 20_000 });
  events.push({ tMs: clock.now(), type: 'appear', label: 'Your moves:' });
  await page.waitForTimeout(1500);
  await page.mouse.move(0, 0);
  const durationMs = await finishClip('endgames', page, ctx, dir);
  manifest.clips.endgames = { file: 'clips/endgames.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

async function rushClip(browser: Browser) {
  const clock = new Clock();
  const dir = join(RAW, 'rush');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  await forceDark(page);
  const events: Event[] = [];
  type Puzzle = { fen: string; moves: string[]; has_setup: boolean };
  await page.goto('/puzzles/rush');
  await expect(page.getByRole('heading', { name: 'Timed puzzles' })).toBeVisible({ timeout: 30_000 });
  await settle(page, 500);
  const batch = page.waitForResponse((r) => r.url().includes('/api/puzzles/rush') && r.ok());
  await hoverClick(page, page.getByRole('button', { name: /^3 minutes/ }), 'Start 3 minutes', clock, events);
  const p = ((await (await batch).json()) as { items: Puzzle[] }).items[0]!;
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible({ timeout: 30_000 });
  await assertDark(page, 'rush');
  const readyMs = clock.now();
  events.push({ tMs: clock.now(), type: 'appear', label: 'Clock running' });
  await settle(page, 900);
  const boxes: Record<string, Box> = { clock: await boxOf(timer, clock.now()), board: await unionBox(page, '[data-square]', clock.now()) };
  const firstUser = p.has_setup ? 1 : 0;
  for (let i = firstUser; i < p.moves.length && i < firstUser + 2; i += 2) {
    if (i > firstUser) await page.waitForTimeout(900);
    await dragUci(page, p.moves[i]!, clock, events);
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1200);
  boxes.clock = await boxOf(timer, clock.now());
  await page.mouse.move(0, 0);
  const durationMs = await finishClip('rush', page, ctx, dir);
  manifest.clips.rush = { file: 'clips/rush.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

async function playClip(browser: Browser) {
  const clock = new Clock();
  const dir = join(RAW, 'play');
  const ctx = await newContext(browser, { theme: 'dark', dpr: 1, videoDir: dir });
  const page = await ctx.newPage();
  await forceDark(page);
  const events: Event[] = [];
  await page.goto('/play');
  await expect(page.getByRole('heading', { name: 'Play the computer' })).toBeVisible({ timeout: 30_000 });
  await settle(page, 500);
  const setup = await boxOf(page.getByRole('button', { name: 'Start game' }).locator('xpath=ancestor::section[1]'), clock.now()).catch(() =>
    boxOf(page.getByRole('button', { name: 'About 400' }), clock.now()),
  );
  await hoverClick(page, page.getByRole('button', { name: 'About 400' }), 'Choose About 400', clock, events);
  await hoverClick(page, page.getByRole('button', { name: 'White', exact: true }), 'Play as White', clock, events);
  await hoverClick(page, page.getByRole('button', { name: 'Start game' }), 'Start game', clock, events);
  const status = page.getByRole('region', { name: 'Game' }).getByText(/^(Your move\.|Computer is thinking…)$/);
  await expect(status).toHaveText('Your move.', { timeout: 60_000 });
  await assertDark(page, 'play');
  const readyMs = clock.now();
  await settle(page, 700);
  const boxes: Record<string, Box> = { setup, board: await unionBox(page, '[data-square]', clock.now()) };
  await dragUci(page, 'e2e4', clock, events);
  await expect(status).toHaveText('Your move.', { timeout: 90_000 });
  await page.waitForTimeout(600);
  events.push({ tMs: clock.now(), type: 'appear', label: 'Computer replied' });
  await dragUci(page, 'g1f3', clock, events);
  await expect(status).toHaveText('Your move.', { timeout: 90_000 });
  events.push({ tMs: clock.now(), type: 'appear', label: 'Computer replied again' });
  await page.waitForTimeout(1200);
  boxes.board = await unionBox(page, '[data-square]', clock.now());
  await page.mouse.move(0, 0);
  const durationMs = await finishClip('play', page, ctx, dir);
  manifest.clips.play = { file: 'clips/play.mp4', durationMs, startTrimMs: Math.max(0, readyMs - 300), events, boxes };
}

test('capture extra clips only', async ({ browser }) => {
  test.skip(process.env.EXTRA_ONLY !== '1', 'set EXTRA_ONLY=1');
  test.setTimeout(1_200_000);
  mkdirSync(join(OUT, 'clips'), { recursive: true });
  mkdirSync(RAW, { recursive: true });
  Object.assign(manifest, JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8')));
  await gamesClip(browser);
  await openingsClip(browser);
  await endgamesClip(browser);
  await rushClip(browser);
  await playClip(browser);
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('extra clips written');
});
