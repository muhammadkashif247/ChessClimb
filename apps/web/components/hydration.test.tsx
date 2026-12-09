// Hydration round trip for the client trees of /openings, /coach, /analysis and /train/mistakes.
// Server markup is rendered with empty storage; the client then hydrates with stored state present.
import { act, type ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatBox } from './ChatBox';
import { AnalysisBoard } from './analysis/AnalysisBoard';
import { MistakesSession } from './mistakes/MistakesSession';
import { MistakeDrill } from './openings/MistakeDrill';
import { MistakeList } from './openings/MistakeList';
import { OpeningsTable } from './openings/OpeningsTable';
import { AnalysisPill } from './AnalysisPill';
import { Board } from './Board';
import { InstallButton } from './InstallButton';
import { NavBar } from './NavBar';
import { ThemeSetting } from './ThemeSetting';
import type { CoachContext } from '@/lib/types';

vi.mock('next/navigation', () => ({ usePathname: () => '/coach' }));
vi.mock('@/lib/client-api', () => ({ clientApi: () => new Promise(() => {}) }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => ({ analyse: () => new Promise(() => {}), evaluate: () => new Promise(() => {}) }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CTX: CoachContext = {
  band: '400-600',
  rating: 488,
  target: 500,
  weakness_top: [],
  goals: [],
  recent_games: [],
  worst_moves: [],
  opening_mistakes: [],
};

async function hydrates(el: ReactElement): Promise<unknown[]> {
  const html = renderToString(el);
  const host = document.createElement('div');
  document.body.appendChild(host);
  host.innerHTML = html;
  const errors: unknown[] = [];
  await act(async () => {
    hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) });
  });
  return errors;
}

const storedState: Record<string, string> = {
  'cc:theme': 'dark',
  'ccai:settings': JSON.stringify({ provider: 'groq', key: 'test-key', model: 'm' }),
  'ccai:chat': JSON.stringify([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }]),
  'cc:analysis:settings': JSON.stringify({ depth: 20, lines: 3 }),
  'cc:install:dismissed': '0',
};

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.dataset.theme = '';
  document.documentElement.style.setProperty('--color-board-arrow', 'rgb(1 2 3)');
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('hydration with stored state', () => {
  it.each([
    ['coach (ChatBox)', () => <ChatBox context={CTX} />],
    ['analysis (AnalysisBoard, start)', () => <AnalysisBoard initialFen={null} />],
    ['analysis (AnalysisBoard, ?fen)', () => <AnalysisBoard initialFen="r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3" />],
    ['train/mistakes (MistakesSession)', () => <MistakesSession />],
    ['openings (MistakeDrill)', () => <MistakeDrill mistakes={[]} />],
    ['openings (OpeningsTable)', () => <OpeningsTable rows={[]} />],
    ['openings (MistakeList)', () => <MistakeList mistakes={[]} />],
    ['layout (NavBar)', () => <NavBar />],
    ['layout (AnalysisPill)', () => <AnalysisPill />],
    ['layout (InstallButton)', () => <InstallButton />],
    ['settings (ThemeSetting)', () => <ThemeSetting />],
    ['all (Board with arrows, dark token)', () => <Board fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" onMove={() => true} arrows={[{ from: 'e2', to: 'e4' }]} />],
  ])('%s hydrates without mismatch', async (_name, make) => {
    // Server: empty storage. Client: stored state present.
    renderToString(make());
    for (const [k, v] of Object.entries(storedState)) window.localStorage.setItem(k, v);
    document.documentElement.dataset.theme = 'dark';
    const errors = await hydrates(make());
    expect(errors).toEqual([]);
  });
});

// Timing: the server markup is made while the stores are idle; the runner then starts before the layout hydrates.
describe('hydration while the runner stores are live', () => {
  it('AnalysisPill and the sync/analysis stores hydrate without mismatch', async () => {
    const { runSync } = await import('@/lib/runner/sync');
    const { reportProgress } = await import('@/lib/runner/store');
    const el = (
      <>
        <NavBar />
        <AnalysisPill />
        <ChatBox context={CTX} />
      </>
    );
    const html = renderToString(el);
    void runSync({ start: true, deps: { api: () => new Promise(() => {}) as never } });
    reportProgress({ running: true, deepTotal: 100, deepDone: 37, deepRemaining: 63 });
    const host = document.createElement('div');
    document.body.appendChild(host);
    host.innerHTML = html;
    const errors: unknown[] = [];
    await act(async () => {
      hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) });
    });
    expect(errors).toEqual([]);
  });
});
