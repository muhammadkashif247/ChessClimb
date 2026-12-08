// One Stockfish instance behind a serial queue. Commands are sent to the transport one job at a time.
import { Chess } from 'chess.js';
import type { Eval } from '@/lib/types/analysis';
import { createWorkerTransport } from './worker-transport';
import { parseAnalysis, parseBestmove, parseMultiPv, type Line } from './uci';

// Injectable so tests can drive the queue with a fake engine.
export type EngineTransport = {
  send(line: string): void;
  onLine(handler: (line: string) => void): void;
  onError(handler: (message: string) => void): void;
  terminate(): void;
};

const MIN_NODES = 1000;
const MAX_SKILL = 20;
const INIT_TIMEOUT_MS = 10_000;
const SEARCH_TIMEOUT_MS = 120_000;
const MOVE_SLACK_MS = 10_000;

// Scales a node budget by NEXT_PUBLIC_ENGINE_NODE_SCALE (E2E uses 0.05). Never below MIN_NODES.
export function scaleNodes(nodes: number, scale: string | undefined): number {
  const factor = Number(scale ?? 1);
  const usable = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return Math.max(MIN_NODES, Math.round(nodes * usable));
}

// Mate or stalemate: no legal moves, so there is nothing for the engine to search (spec 09).
// An unparseable FEN is left to the engine, which reports it.
export function terminalEval(fen: string): Eval | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (chess.moves().length > 0) return null;
  return chess.isCheckmate()
    ? { best_uci: '', cp: null, mate: 0, pv_uci: [] }
    : { best_uci: '', cp: 0, mate: null, pv_uci: [] };
}

type Waiter = {
  lines: string[];
  stop: (line: string) => boolean;
  resolve: (lines: string[]) => void;
  reject: (err: Error) => void;
};

export class Engine {
  private readonly makeTransport: () => EngineTransport;
  private readonly nodeScale: string | undefined;
  private transport: EngineTransport;
  private tail: Promise<unknown> = Promise.resolve();
  private ready: Promise<void> | null = null;
  private waiter: Waiter | null = null;
  private skillLowered = false;
  private multiPvRaised = false;
  private dead = false;

  constructor(makeTransport: () => EngineTransport, nodeScale?: string) {
    this.makeTransport = makeTransport;
    this.nodeScale = nodeScale;
    this.transport = this.attach();
  }

  // Runs once per worker: `uci` then `isready`, and `ucinewgame` with it. A failed handshake is not cached.
  init(): Promise<void> {
    return this.run(() => this.ensureReady());
  }

  async evaluate(fen: string, opts: { nodes: number }): Promise<Eval> {
    const terminal = terminalEval(fen);
    if (terminal) return terminal;
    const nodes = scaleNodes(opts.nodes, this.nodeScale);
    return this.run(async () => {
      await this.ensureReady();
      const lines = await this.ask([...this.takeResets(), `position fen ${fen}`, `go nodes ${nodes}`], isBestmove, SEARCH_TIMEOUT_MS);
      return parseAnalysis(lines);
    });
  }

  // The top `multipv` lines at a fixed depth. A terminal position, or a job already stale when it starts, has no lines.
  async analyse(fen: string, opts: { depth: number; multipv: number; isStale?: () => boolean }): Promise<Line[]> {
    if (terminalEval(fen)) return [];
    const multipv = Math.max(1, Math.round(opts.multipv));
    const depth = Math.max(1, Math.round(opts.depth));
    return this.run(async () => {
      if (opts.isStale?.()) return [];
      await this.ensureReady();
      const cmds = [...this.takeResets(), `setoption name MultiPV value ${multipv}`, `position fen ${fen}`, `go depth ${depth}`];
      this.multiPvRaised = true;
      const lines = await this.ask(cmds, isBestmove, SEARCH_TIMEOUT_MS);
      return parseMultiPv(lines);
    });
  }

  async play(fen: string, opts: { skill: number; movetime: number }): Promise<{ uci: string }> {
    const skill = Math.min(MAX_SKILL, Math.max(0, Math.round(opts.skill)));
    return this.run(async () => {
      await this.ensureReady();
      const resets = this.takeResets();
      this.skillLowered = true;
      const lines = await this.ask(
        [...resets, `setoption name Skill Level value ${skill}`, `position fen ${fen}`, `go movetime ${opts.movetime}`],
        isBestmove,
        opts.movetime + MOVE_SLACK_MS,
      );
      const uci = parseBestmove(lines);
      if (uci === null) throw new Error('engine gave no move');
      return { uci };
    });
  }

  // One search of the start position with a node budget (scaled like evaluate), for the speed test (spec 15 §2).
  // nps is the engine's own figure when its last info line reports one, else null.
  bench(nodes: number): Promise<{ nodes: number; ms: number; nps: number | null }> {
    const target = scaleNodes(nodes, this.nodeScale);
    return this.run(async () => {
      await this.ensureReady();
      const start = performance.now();
      const lines = await this.ask([...this.takeResets(), `position fen ${START_FEN}`, `go nodes ${target}`], isBestmove, SEARCH_TIMEOUT_MS);
      return { nodes: target, ms: performance.now() - start, nps: lastNps(lines) };
    });
  }

  // Stops this engine's worker and rejects the job in flight. Later jobs reject too, so nothing starts a new worker.
  terminate(): void {
    this.dead = true;
    this.transport.terminate();
    const w = this.waiter;
    this.waiter = null;
    w?.reject(new Error('engine terminated'));
  }

  // Undoes what an earlier play() or analyse() changed, so the next search runs at full strength. Only inside a job.
  private takeResets(): string[] {
    const cmds: string[] = [];
    if (this.skillLowered) cmds.push(`setoption name Skill Level value ${MAX_SKILL}`);
    if (this.multiPvRaised) cmds.push('setoption name MultiPV value 1');
    this.skillLowered = false;
    this.multiPvRaised = false;
    return cmds;
  }

  // Each job waits for the previous one, so commands never interleave.
  private run<T>(job: () => Promise<T>): Promise<T> {
    const result = this.tail.then(() => {
      if (this.dead) throw new Error('engine terminated');
      return job();
    });
    this.tail = result.catch(() => undefined);
    return result;
  }

  // Only called from inside a job, so ready is always reset before the next job asks again.
  private ensureReady(): Promise<void> {
    this.ready ??= this.handshake().catch((e: Error) => {
      throw new Error(`engine failed to load: ${e.message}`);
    });
    return this.ready;
  }

  private async handshake(): Promise<void> {
    await this.ask(['uci'], (l) => l === 'uciok', INIT_TIMEOUT_MS);
    await this.ask(['ucinewgame', 'isready'], (l) => l === 'readyok', INIT_TIMEOUT_MS);
  }

  // Wires a fresh transport. Lines and errors from a worker we already dropped are ignored.
  private attach(): EngineTransport {
    const t = this.makeTransport();
    t.onLine((line) => {
      if (t !== this.transport) return;
      const w = this.waiter;
      if (!w) return;
      w.lines.push(line);
      if (w.stop(line)) {
        this.waiter = null;
        w.resolve(w.lines);
      }
    });
    t.onError((message) => {
      if (t === this.transport) this.restart(new Error(message));
    });
    return t;
  }

  // After a timeout or a worker error the engine may still be busy, so drop it: terminate the worker,
  // start a fresh one, reset the handshake and skill state, and reject only the job in flight.
  private restart(err: Error): void {
    this.transport.terminate();
    this.transport = this.attach();
    this.ready = null;
    this.skillLowered = false;
    this.multiPvRaised = false;
    const w = this.waiter;
    this.waiter = null;
    w?.reject(err);
  }

  // Sends the commands, then resolves with every line up to the first one `stop` accepts.
  private ask(commands: string[], stop: (line: string) => boolean, timeoutMs: number): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.restart(new Error('engine timed out')), timeoutMs);
      this.waiter = {
        lines: [],
        stop,
        resolve: (lines) => {
          clearTimeout(timer);
          resolve(lines);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      };
      for (const c of commands) this.transport.send(c);
    });
  }
}

const isBestmove = (line: string): boolean => line.startsWith('bestmove');

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// nps from the last info line that reports one, or null.
function lastNps(lines: string[]): number | null {
  const info = [...lines].reverse().find((l) => l.startsWith('info ') && l.includes(' nps '));
  if (!info) return null;
  const tokens = info.trim().split(/\s+/);
  const nps = Number(tokens[tokens.indexOf('nps') + 1]);
  return Number.isFinite(nps) && nps > 0 ? nps : null;
}

let instance: Engine | null = null;

// The shared engine for this tab. Only call it in the browser.
export function getEngine(): Engine {
  instance ??= new Engine(() => createWorkerTransport(), process.env.NEXT_PUBLIC_ENGINE_NODE_SCALE);
  return instance;
}
