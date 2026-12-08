import { describe, expect, it, vi } from 'vitest';
import { Engine, scaleNodes, terminalEval, type EngineTransport } from './engine';

const STALEMATE = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
const CHECKMATE = '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1';
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

type Mode = 'ok' | 'silent' | 'fail-load';

// Fake stockfish: answers each command asynchronously, like a worker. `position fen X` then `go` yields
// bestmove `best-X`, so results show which position a search ran on. 'silent' never answers a search;
// 'fail-load' reports a worker error on the first command instead of answering.
class FakeTransport implements EngineTransport {
  sent: string[] = [];
  terminated = false;
  private readonly mode: Mode;
  private handler: ((line: string) => void) | null = null;
  private errorHandler: ((message: string) => void) | null = null;
  private fen = '';
  private multipv = 1;

  constructor(mode: Mode = 'ok') {
    this.mode = mode;
  }

  send(line: string): void {
    this.sent.push(line);
    if (this.terminated) return;
    if (this.mode === 'fail-load') {
      Promise.resolve().then(() => this.errorHandler?.('Script error. (/engine/fake.js)'));
      return;
    }
    const out: string[] = [];
    if (line === 'uci') out.push('uciok');
    if (line === 'isready') out.push('readyok');
    if (line.startsWith('position fen ')) this.fen = line.slice('position fen '.length);
    if (line.startsWith('setoption name MultiPV value ')) this.multipv = Number(line.split(' ').pop());
    if (line.startsWith('go ') && this.mode === 'ok') {
      // `go depth` answers one scored line per MultiPV index, as Stockfish does.
      const infos =
        line.startsWith('go depth ')
          ? Array.from({ length: this.multipv }, (_, i) => `info depth 9 multipv ${i + 1} score cp ${(i + 1) * 10} pv e2e4`)
          : ['info depth 9 score cp 42 pv e2e4'];
      out.push(...infos, `bestmove best-${this.fen}`);
    }
    Promise.resolve().then(() => out.forEach((l) => this.handler?.(l)));
  }

  onLine(handler: (line: string) => void): void {
    this.handler = handler;
  }

  onError(handler: (message: string) => void): void {
    this.errorHandler = handler;
  }

  terminate(): void {
    this.terminated = true;
  }

  // Commands that start a search or set skill, without the init handshake.
  work(): string[] {
    return this.sent.filter((l) => !['uci', 'isready', 'ucinewgame'].includes(l));
  }
}

// A factory that hands out one transport per call, so tests can inspect each worker.
function factory(...modes: Mode[]): { make: () => FakeTransport; made: FakeTransport[] } {
  const made: FakeTransport[] = [];
  return {
    made,
    make: () => {
      const t = new FakeTransport(modes[made.length] ?? 'ok');
      made.push(t);
      return t;
    },
  };
}

describe('scaleNodes', () => {
  it('scales by the configured factor', () => {
    expect(scaleNodes(200_000, '0.05')).toBe(10_000);
    expect(scaleNodes(150_000, '0.05')).toBe(7_500);
  });

  it('defaults to 1 and never goes below 1000 nodes', () => {
    expect(scaleNodes(5_000, undefined)).toBe(5_000);
    expect(scaleNodes(5_000, 'abc')).toBe(5_000);
    expect(scaleNodes(10_000, '0.01')).toBe(1_000);
  });
});

describe('terminalEval', () => {
  it('returns null for a position with moves', () => {
    expect(terminalEval(START)).toBeNull();
  });

  it('scores stalemate as cp 0 and checkmate as mate 0', () => {
    expect(terminalEval(STALEMATE)).toEqual({ best_uci: '', cp: 0, mate: null, pv_uci: [] });
    expect(terminalEval(CHECKMATE)).toEqual({ best_uci: '', cp: null, mate: 0, pv_uci: [] });
  });
});

describe('Engine', () => {
  it('analyse returns each MultiPV line from the search', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    const lines = await engine.analyse('fen-m', { depth: 12, multipv: 2 });
    expect(lines).toEqual([
      { multipv: 1, cp: 10, mate: null, pv_uci: ['e2e4'] },
      { multipv: 2, cp: 20, mate: null, pv_uci: ['e2e4'] },
    ]);
    expect(fake.work()).toEqual(['setoption name MultiPV value 2', 'position fen fen-m', 'go depth 12']);
  });

  it('the next evaluate sets MultiPV back to 1 first, and play does too', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    await engine.analyse('fen-m', { depth: 12, multipv: 3 });
    await engine.evaluate('fen-e', { nodes: 2000 });
    await engine.analyse('fen-n', { depth: 8, multipv: 1 });
    await engine.play('fen-p', { skill: 4, movetime: 100 });
    expect(fake.work()).toEqual([
      'setoption name MultiPV value 3',
      'position fen fen-m',
      'go depth 12',
      'setoption name MultiPV value 1',
      'position fen fen-e',
      'go nodes 2000',
      'setoption name MultiPV value 1',
      'position fen fen-n',
      'go depth 8',
      'setoption name MultiPV value 1',
      'setoption name Skill Level value 4',
      'position fen fen-p',
      'go movetime 100',
    ]);
  });

  it('analyse restores full skill after play', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    await engine.play('fen-p', { skill: 4, movetime: 100 });
    await engine.analyse('fen-a', { depth: 10, multipv: 1 });
    expect(fake.work().slice(3, 5)).toEqual(['setoption name Skill Level value 20', 'setoption name MultiPV value 1']);
  });

  it('analyse on a terminal position returns no lines and sends nothing', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    await expect(engine.analyse(CHECKMATE, { depth: 10, multipv: 2 })).resolves.toEqual([]);
    expect(fake.sent).toEqual([]);
  });

  it('a queued analyse that went stale before it starts sends no go command', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    let stale = false;
    const first = engine.evaluate('fen-a', { nodes: 2000 });
    const second = engine.analyse('fen-b', { depth: 10, multipv: 1, isStale: () => stale });
    stale = true;
    await first;
    await expect(second).resolves.toEqual([]);
    expect(fake.work()).toEqual(['position fen fen-a', 'go nodes 2000']);
  });

  it('runs jobs one at a time, in call order', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    const [a, b] = await Promise.all([
      engine.evaluate('fen-a', { nodes: 2000 }),
      engine.evaluate('fen-b', { nodes: 2000 }),
    ]);
    expect(a.best_uci).toBe('best-fen-a');
    expect(b.best_uci).toBe('best-fen-b');
    expect(fake.work()).toEqual(['position fen fen-a', 'go nodes 2000', 'position fen fen-b', 'go nodes 2000']);
  });

  it('sends ucinewgame once, on init', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    await engine.evaluate('fen-a', { nodes: 2000 });
    await engine.evaluate('fen-b', { nodes: 2000 });
    expect(fake.sent.filter((l) => l === 'ucinewgame')).toHaveLength(1);
    expect(fake.sent.slice(0, 3)).toEqual(['uci', 'ucinewgame', 'isready']);
  });

  it('play lowers Skill Level and the next evaluate restores 20 first', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    const move = await engine.play('fen-p', { skill: 5, movetime: 300 });
    expect(move).toEqual({ uci: 'best-fen-p' });
    await engine.evaluate('fen-e', { nodes: 200_000 });
    await engine.evaluate('fen-f', { nodes: 200_000 });
    expect(fake.work()).toEqual([
      'setoption name Skill Level value 5',
      'position fen fen-p',
      'go movetime 300',
      'setoption name Skill Level value 20',
      'position fen fen-e',
      'go nodes 200000',
      'position fen fen-f',
      'go nodes 200000',
    ]);
  });

  it('applies the node scale to evaluate', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '0.05');
    await engine.evaluate('fen-s', { nodes: 150_000 });
    expect(fake.work()).toEqual(['position fen fen-s', 'go nodes 7500']);
  });

  it('after a timeout, terminates the worker, rejects only that job and recovers on a fresh worker', async () => {
    vi.useFakeTimers();
    try {
      const f = factory('silent');
      const engine = new Engine(f.make, '1');
      const stuck = engine.evaluate('fen-a', { nodes: 2000 });
      const failed = expect(stuck).rejects.toThrow('engine timed out');
      await vi.advanceTimersByTimeAsync(120_000);
      await failed;

      expect(f.made[0].terminated).toBe(true);
      const ok = await engine.evaluate('fen-b', { nodes: 2000 });
      expect(ok.best_uci).toBe('best-fen-b');
      expect(f.made).toHaveLength(2);
      expect(f.made[1].sent.slice(0, 3)).toEqual(['uci', 'ucinewgame', 'isready']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a worker that fails to load rejects init with a clear message, then a fresh worker recovers', async () => {
    const f = factory('fail-load', 'ok');
    const engine = new Engine(f.make, '1');
    await expect(engine.evaluate('fen-a', { nodes: 2000 })).rejects.toThrow(
      'engine failed to load: Script error. (/engine/fake.js)',
    );
    expect(f.made[0].terminated).toBe(true);
    const ok = await engine.evaluate('fen-b', { nodes: 2000 });
    expect(ok.best_uci).toBe('best-fen-b');
  });

  it('answers terminal positions without any engine work', async () => {
    const fake = new FakeTransport();
    const engine = new Engine(() => fake, '1');
    await expect(engine.evaluate(STALEMATE, { nodes: 2000 })).resolves.toEqual({
      best_uci: '',
      cp: 0,
      mate: null,
      pv_uci: [],
    });
    await expect(engine.evaluate(CHECKMATE, { nodes: 2000 })).resolves.toEqual({
      best_uci: '',
      cp: null,
      mate: 0,
      pv_uci: [],
    });
    expect(fake.sent).toEqual([]);
  });
});

// Answers a search with an info line that reports nps, as Stockfish does.
function npsTransport(nps: number): EngineTransport {
  let handler: ((line: string) => void) | null = null;
  return {
    send(line) {
      const out =
        line === 'uci' ? ['uciok'] : line === 'isready' ? ['readyok'] : line.startsWith('go ') ? [`info depth 12 nodes 300000 nps ${nps} time 5`, 'bestmove e2e4'] : [];
      Promise.resolve().then(() => out.forEach((l) => handler?.(l)));
    },
    onLine(h) {
      handler = h;
    },
    onError() {},
    terminate() {},
  };
}

describe('Engine.bench', () => {
  it('searches the start position with the scaled node budget', async () => {
    const fake = new FakeTransport();
    const result = await new Engine(() => fake, '0.05').bench(300_000);
    expect(fake.work()).toEqual([`position fen ${START}`, 'go nodes 15000']);
    expect(result.nodes).toBe(15_000);
    expect(result.ms).toBeGreaterThanOrEqual(0);
    expect(result.nps).toBeNull();
  });

  it('reads nps from the engine when it reports one', async () => {
    const result = await new Engine(() => npsTransport(2_500_000), '1').bench(300_000);
    expect(result).toEqual({ nodes: 300_000, ms: expect.any(Number), nps: 2_500_000 });
  });
});

describe('Engine.terminate', () => {
  it('rejects the job in flight and every job after it, without starting a worker', async () => {
    const fake = new FakeTransport('silent');
    const make = vi.fn(() => fake);
    const engine = new Engine(make, '1');
    const pending = engine.evaluate('fen-x', { nodes: 2000 });
    engine.terminate();
    await expect(pending).rejects.toThrow('engine terminated');
    await expect(engine.evaluate('fen-y', { nodes: 2000 })).rejects.toThrow('engine terminated');
    expect(fake.terminated).toBe(true);
    expect(make).toHaveBeenCalledTimes(1);
    expect(fake.work()).not.toContain('position fen fen-y');
  });
});
