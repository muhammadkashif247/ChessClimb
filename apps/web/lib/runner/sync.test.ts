import { renderHook, act } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { clientApi } from '@/lib/client-api';
import type { SyncState, SyncStepResponse, User } from '@/lib/types';
import { BUSY_RETRY_MS, runSync, STALE_AFTER_MS, syncIfStale, useSyncProgress } from './sync';

const syncing: SyncState = { status: 'syncing', months_done: 1, months_total: 3, games_total: 10 };
const done: SyncState = { status: 'done', months_done: 3, months_total: 3, games_total: 42 };
const failed: SyncState = { status: 'error', months_done: 1, months_total: 3, games_total: 10 };

// Answers each call in order. An Error entry is thrown instead of returned.
function fakeApi(responses: unknown[]) {
  const calls: { path: string; body?: unknown }[] = [];
  const fn = vi.fn(async (path: string, opts?: { body?: unknown }) => {
    calls.push({ path, body: opts?.body });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  });
  return { fn, calls, api: fn as unknown as typeof clientApi };
}

const step = (sync_state: SyncState, extra: Partial<SyncStepResponse> = {}): SyncStepResponse => ({
  sync_state,
  done: false,
  busy: false,
  ...extra,
});

function RunningProbe() {
  return createElement('span', null, useSyncProgress().running ? 'running' : 'idle');
}

describe('runSync', () => {
  it('server-renders the idle state even while a round is running, so hydration matches', async () => {
    let finish: (value: SyncStepResponse) => void = () => {};
    const api = vi.fn(() => new Promise<SyncStepResponse>((resolve) => (finish = resolve)));
    const round = runSync({ start: true, deps: { api: api as unknown as typeof clientApi } });
    expect(renderToString(createElement(RunningProbe))).toContain('idle');
    finish(step(done, { done: true }));
    await round;
  });

  it('starts with start:true, then posts {} until done', async () => {
    const { fn, calls, api } = fakeApi([step(syncing), step(done, { done: true })]);
    await runSync({ start: true, deps: { api, sleep: vi.fn() } });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(calls.map((c) => c.path)).toEqual(['/sync/step', '/sync/step']);
    expect(calls.map((c) => c.body)).toEqual([{ start: true }, {}]);
  });

  it('waits 2 s on busy and retries with the same body', async () => {
    const sleep = vi.fn(async () => undefined);
    const { calls, api } = fakeApi([step(syncing, { busy: true }), step(done, { done: true })]);
    await runSync({ start: true, deps: { api, sleep } });
    expect(sleep).toHaveBeenCalledWith(BUSY_RETRY_MS);
    expect(calls.map((c) => c.body)).toEqual([{ start: true }, { start: true }]);
  });

  it('stops on the error state and reports it', async () => {
    const { fn, api } = fakeApi([step(failed)]);
    const { result } = renderHook(() => useSyncProgress());
    await act(() => runSync({ deps: { api, sleep: vi.fn() } }));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(result.current.error).toMatch(/hit a problem/);
    expect(result.current.running).toBe(false);
  });

  it('stops and reports a network error', async () => {
    const { api } = fakeApi([new Error('offline')]);
    const { result } = renderHook(() => useSyncProgress());
    await act(() => runSync({ start: true, deps: { api, sleep: vi.fn() } }));
    expect(result.current.error).toBe('offline');
    expect(result.current.running).toBe(false);
  });

  it('joins a round already in flight instead of starting a second one', async () => {
    const { fn, api } = fakeApi([step(syncing), step(done, { done: true })]);
    const deps = { api, sleep: vi.fn() };
    await Promise.all([runSync({ start: true, deps }), runSync({ start: true, deps })]);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('syncIfStale', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const userAt = (last: string | null): User => ({
    id: 'u1',
    username: 'kashif',
    avatar_url: null,
    game_rating: 500,
    primary_time_class: 'rapid',
    puzzle_rating: null,
    last_synced_at: last,
    sync_state: { status: 'done', months_done: 3, months_total: 3, games_total: 42 },
  });

  it('starts a round when the last sync is older than 6 h', async () => {
    const old = new Date(now - STALE_AFTER_MS - 1000).toISOString();
    const { calls, api } = fakeApi([userAt(old), step(done, { done: true })]);
    await syncIfStale({ api, now: () => now, sleep: vi.fn() });
    expect(calls.map((c) => c.path)).toEqual(['/me', '/sync/step']);
    expect(calls[1].body).toEqual({ start: true });
  });

  it('starts a round when the account has never synced', async () => {
    const { calls, api } = fakeApi([userAt(null), step(done, { done: true })]);
    await syncIfStale({ api, now: () => now, sleep: vi.fn() });
    expect(calls.map((c) => c.path)).toEqual(['/me', '/sync/step']);
  });

  it('does nothing when the last sync is recent', async () => {
    const recent = new Date(now - 60 * 60 * 1000).toISOString();
    const { calls, api } = fakeApi([userAt(recent)]);
    await syncIfStale({ api, now: () => now, sleep: vi.fn() });
    expect(calls.map((c) => c.path)).toEqual(['/me']);
  });

  it('does nothing when /me fails', async () => {
    const { calls, api } = fakeApi([new Error('401')]);
    await syncIfStale({ api, now: () => now, sleep: vi.fn() });
    expect(calls.map((c) => c.path)).toEqual(['/me']);
  });
});
