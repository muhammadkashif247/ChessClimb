// A small set of Stockfish workers for background analysis (spec 15 §2). Separate from getEngine().
import { Engine } from './engine';
import { createWorkerTransport } from './worker-transport';

export const IDLE_MS = 60_000;

export type EnginePool = {
  readonly size: number;
  get(i: number): Engine;
  resize(n: number): void;
  terminateAll(): void;
};

// Injectable so tests can run the idle timer without waiting.
export type Timers = {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
};

const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const defaultEngine = (): Engine => new Engine(() => createWorkerTransport(), process.env.NEXT_PUBLIC_ENGINE_NODE_SCALE);

// Engines are created on first get(). All workers are terminated after IDLE_MS without a get().
export function createPool(size: number, makeEngine: () => Engine = defaultEngine, timers: Timers = realTimers): EnginePool {
  let count = clampSize(size);
  const engines = new Map<number, Engine>();
  let idle: unknown = null;

  const terminateAll = (): void => {
    if (idle !== null) timers.clear(idle);
    idle = null;
    for (const e of engines.values()) e.terminate();
    engines.clear();
  };

  return {
    get size() {
      return count;
    },
    get(i) {
      if (!Number.isInteger(i) || i < 0 || i >= count) throw new RangeError(`no engine ${i} in a pool of ${count}`);
      if (idle !== null) timers.clear(idle);
      idle = timers.set(terminateAll, IDLE_MS);
      let engine = engines.get(i);
      if (!engine) {
        engine = makeEngine();
        engines.set(i, engine);
      }
      return engine;
    },
    resize(n) {
      count = clampSize(n);
      for (const [i, e] of engines) {
        if (i >= count) {
          e.terminate();
          engines.delete(i);
        }
      }
    },
    terminateAll,
  };
}

function clampSize(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}
