// Labels and speed/time-left math for the live panel (spec 15 §2). Pure.
export const POSITIONS_PER_GAME = 80;
export const RATE_WINDOW_MS = 30_000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "vs hikaru, 3 Dec": the end time is an ISO 8601 string, shown as its UTC day. A game from an earlier
// year also shows the year: "vs hikaru, 18 Dec 2025".
export function gameLabel(oppUsername: string, endTimeIso: string, now: Date = new Date()): string {
  const d = new Date(endTimeIso);
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  const year = d.getUTCFullYear() === now.getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`;
  return `vs ${oppUsername}, ${day}${year}`;
}

export type Rate = {
  add(at: number, count: number): void;
  perSecond(now: number): number | null;
};

// Positions finished in the last windowMs. Null when there is no sample in the window.
export function createRate(windowMs: number = RATE_WINDOW_MS): Rate {
  const samples: { at: number; count: number }[] = [];
  return {
    add(at, count) {
      samples.push({ at, count });
    },
    perSecond(now) {
      while (samples.length > 0 && samples[0].at < now - windowMs) samples.shift();
      if (samples.length === 0) return null;
      const total = samples.reduce((sum, s) => sum + s.count, 0);
      // Before a full window has passed, divide by the time elapsed (at least one second).
      const spanMs = Math.max(1000, Math.min(windowMs, now - samples[0].at));
      return total / (spanMs / 1000);
    },
  };
}

// Seconds left: about 80 positions per queued game, minus the positions already done on the games in progress.
export function estimateEta(deepRemaining: number, currentDone: number[], perSecond: number | null): number | null {
  if (perSecond === null || perSecond <= 0) return null;
  const done = currentDone.reduce((sum, n) => sum + n, 0);
  const remaining = Math.max(0, deepRemaining * POSITIONS_PER_GAME - done);
  return Math.round(remaining / perSecond);
}
