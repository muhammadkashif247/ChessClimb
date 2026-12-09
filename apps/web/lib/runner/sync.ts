// Browser-driven sync (spec 09 "Sync"): POST /sync/step until done, one chess.com month per call.
import { useSyncExternalStore } from 'react';
import { clientApi } from '@/lib/client-api';
import type { SyncState, SyncStepResponse, User } from '@/lib/types';

export type SyncDeps = {
  api: typeof clientApi;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
};

export type SyncProgress = { running: boolean; state: SyncState | null; error: string | null };

export const BUSY_RETRY_MS = 2000;
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

const defaults: SyncDeps = {
  api: clientApi,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

const IDLE: SyncProgress = { running: false, state: null, error: null };
let progress: SyncProgress = IDLE;
const listeners = new Set<() => void>();

function update(patch: Partial<SyncProgress>): void {
  progress = { ...progress, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getProgress = () => progress;
// Hydration must match the server: a boundary can hydrate after this store has already changed (e.g. a sync
// started on mount), so the server snapshot is always the idle value. React re-renders with the live value after.
const getServerProgress = () => IDLE;

export function useSyncProgress(): SyncProgress {
  return useSyncExternalStore(subscribe, getProgress, getServerProgress);
}

// Shows the state read from /me before any round runs. Ignored while a round is in progress.
export function primeSync(state: SyncState): void {
  if (!progress.running) update({ state });
}

// Only one round runs per tab: a second call joins the round in flight.
let current: Promise<void> | null = null;

// `start: true` begins a round (server-side it is a no-op when one is already running).
export function runSync(opts: { start?: boolean; deps?: Partial<SyncDeps> } = {}): Promise<void> {
  current ??= drive(Boolean(opts.start), { ...defaults, ...opts.deps }).finally(() => {
    current = null;
  });
  return current;
}

async function drive(start: boolean, deps: SyncDeps): Promise<void> {
  update({ running: true, error: null });
  // The first call carries `start` until one call gets through, so a busy retry still starts the round.
  let body: { start?: boolean } = start ? { start: true } : {};
  try {
    for (;;) {
      const res = await deps.api<SyncStepResponse>('/sync/step', { method: 'POST', body });
      update({ state: res.sync_state });
      if (res.busy) {
        await deps.sleep(BUSY_RETRY_MS);
        continue;
      }
      body = {};
      if (res.sync_state.status === 'error') {
        update({ error: 'The download hit a problem. Try Sync now again later.' });
        return;
      }
      if (res.done) return;
    }
  } catch (err) {
    update({ error: err instanceof Error ? err.message : 'Sync failed. Try again.' });
  } finally {
    update({ running: false });
  }
}

// Starts a round when the account has never synced or its last sync is older than 6 h (spec 09).
export async function syncIfStale(deps: Partial<SyncDeps> = {}): Promise<void> {
  const d = { ...defaults, ...deps };
  let user: User;
  try {
    user = await d.api<User>('/me');
  } catch {
    return; // signed out or offline: nothing to sync from here
  }
  primeSync(user.sync_state);
  const last = user.last_synced_at === null ? null : Date.parse(user.last_synced_at);
  if (last === null || d.now() - last > STALE_AFTER_MS) await runSync({ start: true, deps });
}
