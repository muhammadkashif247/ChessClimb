// Browser analysis runner (spec 09 "Analysis", spec 15 §2). Plans the engines from this device, drains the queue
// in parallel, and feeds the live store. One tab works at a time (navigator.locks 'cc-analysis').
import { useEffect } from 'react';
import { clientApi } from '@/lib/client-api';
import { loadProfile, measureNps, needsMeasure, readDevice, saveProfile, type Device } from '@/lib/engine/device';
import { getLowPower, setLowPower } from '@/lib/engine/low-power';
import { plan, type Plan } from '@/lib/engine/plan';
import { createPool, type EnginePool } from '@/lib/engine/pool';
import { reviewActive } from '@/lib/review/active';
import { adapt, startAdapt, watchLongTasks, type AdaptState } from './adapt';
import { drainAnalysis, type AnalysisDeps } from './drain';
import { createFenCache } from './fen-cache';
import { createGate } from './gate';
import { countPositions, reportProgress, useAnalysisProgress } from './store';

export { BACKOFF_MS, drainAnalysis, positionsOf, type AnalysisApi, type AnalysisDeps } from './drain';
export { useAnalysisProgress, type AnalysisProgress } from './store';

const LOCK_NAME = 'cc-analysis';
// Lock held by another tab: try again later instead of waiting on it.
const LOCK_RETRY_MS = 30_000;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

type Runtime = { device: Device; nps: number | null; pool: EnginePool; plan: Plan; adapt: AdaptState };

let runtime: Runtime | null = null;
let setup: Promise<Runtime> | null = null;
let userPaused = false;
const cache = createFenCache();
const gate = createGate({
  isUserPaused: () => userPaused,
  reviewActive,
  hidden: () => typeof document !== 'undefined' && document.hidden && runtime?.plan.background !== true,
  onReason: (paused) => reportProgress({ paused }),
});

// Measures the speed once per device profile, then plans the engines. Runs once per tab.
async function startup(): Promise<Runtime> {
  const device = await readDevice();
  const profile = loadProfile();
  const ua = navigator.userAgent;
  const pool = createPool(1);
  let nps = profile?.nps ?? null;
  if (needsMeasure(profile, Date.now(), ua)) {
    try {
      const fresh = await measureNps(pool.get(0));
      if (fresh !== null) {
        nps = fresh;
        saveProfile({ nps: fresh, measuredAt: Date.now(), ua });
      }
    } catch {
      // A failed speed test keeps the old figure, or the default search length.
    }
  }
  const p = plan(device, nps, { lowPower: getLowPower() });
  pool.resize(p.maxWorkers);
  const rt: Runtime = { device, nps, pool, plan: p, adapt: startAdapt(p.workers, performance.now()) };
  runtime = rt;
  watchLongTasks(onLongTasks);
  document.addEventListener('visibilitychange', onVisibility);
  publish(rt);
  return rt;
}

// A tab that shows again restarts a drain that yielded to the hidden pause.
function onVisibility(): void {
  gate.wake();
  if (!document.hidden) kickAnalysis();
}

function ensureRuntime(): Promise<Runtime> {
  setup ??= startup().catch((err: unknown) => {
    setup = null;
    throw err;
  });
  return setup;
}

function publish(rt: Runtime): void {
  reportProgress({
    workers: rt.adapt.active,
    maxWorkers: rt.plan.maxWorkers,
    nodes: rt.plan.nodes,
    reasons: rt.plan.reasons,
  });
}

function onLongTasks(times: number[]): void {
  if (!runtime) return;
  runtime.adapt = adapt(runtime.adapt, runtime.plan.maxWorkers, times, performance.now());
  reportProgress({ workers: runtime.adapt.active });
}

function onEvaluated(): void {
  countPositions();
  if (!runtime) return;
  runtime.adapt = adapt(runtime.adapt, runtime.plan.maxWorkers, [], performance.now());
  reportProgress({ workers: runtime.adapt.active });
}

function liveDeps(rt: Runtime): AnalysisDeps {
  return {
    api: {
      get: <T>(path: string) => clientApi<T>(path),
      post: (path, body) => clientApi(path, { method: 'POST', body }),
    },
    engineFor: (slot) => rt.pool.get(slot),
    workers: () => rt.adapt.active,
    maxWorkers: () => rt.plan.maxWorkers,
    nodes: () => rt.plan.nodes,
    cache,
    gate: () => gate.wait(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    report: reportProgress,
    evaluated: onEvaluated,
  };
}

// One retry at a time: a kick while a retry is armed leaves that timer in place.
function retryLock(): void {
  retryTimer = null;
  kickAnalysis();
}

async function runLocked(): Promise<void> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) {
    await drainAnalysis(liveDeps(await ensureRuntime()));
    return;
  }
  await locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
    if (lock) await drainAnalysis(liveDeps(await ensureRuntime()));
    else retryTimer ??= setTimeout(retryLock, LOCK_RETRY_MS);
  });
}

let running = false;
let again = false;

// Starts a drain, or queues one more pass when a drain is already running (e.g. after a sync adds games).
export function kickAnalysis(): void {
  if (running) {
    again = true;
    return;
  }
  running = true;
  reportProgress({ running: true });
  void (async () => {
    do {
      again = false;
      await runLocked().catch(() => undefined);
    } while (again);
    running = false;
    reportProgress({ running: false, paused: gate.reason() });
  })();
}

// The panel's Pause. The runner stops before its next position and keeps its state.
export function pauseAnalysis(): void {
  userPaused = true;
  reportProgress({ paused: gate.reason() });
}

// A drain that yielded to the pause has released the lock, so resuming starts a new one.
export function resumeAnalysis(): void {
  userPaused = false;
  gate.wake();
  kickAnalysis();
  reportProgress({ paused: gate.reason() });
}

// The "Use less power" setting: one engine while on. Re-plans and resizes the pool at once.
export function setLowPowerMode(on: boolean): void {
  setLowPower(on);
  const rt = runtime;
  if (!rt) return; // startup reads the setting
  const nodesBefore = rt.plan.nodes;
  rt.plan = plan(rt.device, rt.nps, { lowPower: on });
  // Cached evals were searched at the old node count, so they no longer match the new plan.
  if (rt.plan.nodes !== nodesBefore) cache.clear();
  rt.pool.resize(rt.plan.maxWorkers);
  rt.adapt = startAdapt(rt.plan.workers, performance.now());
  publish(rt);
}

// Mounted once in the app layout. Starts the runner and reads its progress.
export function useAnalysisRunner() {
  useEffect(() => {
    kickAnalysis();
  }, []);
  return useAnalysisProgress();
}
