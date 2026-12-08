// Adapts how many engines take games while the page is busy (spec 15 §2). The rules are pure;
// the watcher only feeds them the start times of long tasks.
export const LONG_TASK_WINDOW_MS = 10_000;
export const LONG_TASK_LIMIT = 3;
export const QUIET_MS = 60_000;

export type AdaptState = { active: number; quietSince: number; recent: number[] };

export function startAdapt(workers: number, now: number): AdaptState {
  return { active: workers, quietSince: now, recent: [] };
}

// taskTimes: start times of new long tasks, on the performance.now() clock.
// More than LONG_TASK_LIMIT in the window drops one engine (never below 1), and the window is cleared.
// QUIET_MS without a long task adds one back (never above maxWorkers).
export function adapt(state: AdaptState, maxWorkers: number, taskTimes: number[], now: number): AdaptState {
  const recent = [...state.recent, ...taskTimes].filter((t) => t > now - LONG_TASK_WINDOW_MS);
  const quietSince = taskTimes.length > 0 ? Math.max(state.quietSince, ...taskTimes) : state.quietSince;
  const active = Math.min(maxWorkers, Math.max(1, state.active));
  if (recent.length > LONG_TASK_LIMIT && active > 1) {
    return { active: active - 1, quietSince, recent: [] };
  }
  if (now - quietSince >= QUIET_MS && active < maxWorkers) {
    return { active: active + 1, quietSince: now, recent };
  }
  return { active, quietSince, recent };
}

export function longTasksSupported(): boolean {
  return typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask') === true;
}

// Calls onTasks with the start time of each long task. Without support it does nothing and returns a no-op stop.
export function watchLongTasks(onTasks: (startTimes: number[]) => void): () => void {
  if (!longTasksSupported()) return () => undefined;
  const observer = new PerformanceObserver((list) => onTasks(list.getEntries().map((e) => e.startTime)));
  observer.observe({ type: 'longtask', buffered: false });
  return () => observer.disconnect();
}
