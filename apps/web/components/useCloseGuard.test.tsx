import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { useSyncProgress } from '@/lib/runner/sync';
import { closeGuardActive, useCloseGuard } from './useCloseGuard';

vi.mock('@/lib/runner/analysis', () => ({ useAnalysisProgress: vi.fn() }));
vi.mock('@/lib/runner/sync', () => ({ useSyncProgress: vi.fn() }));

const analysis = vi.mocked(useAnalysisProgress);
const sync = vi.mocked(useSyncProgress);
const idleSync = { running: false, state: null, error: null };
const idleAnalysis = { running: false, deepRemaining: 0, paused: null };

describe('closeGuardActive', () => {
  it('guards while a download runs', () => {
    expect(closeGuardActive({ running: true }, idleAnalysis)).toBe(true);
  });

  it('guards while the analysis drain runs with games left and is not paused by the user', () => {
    expect(closeGuardActive({ running: false }, { running: true, deepRemaining: 5, paused: null })).toBe(true);
    expect(closeGuardActive({ running: false }, { running: true, deepRemaining: 5, paused: 'review' })).toBe(true);
  });

  it('does not guard when the user paused', () => {
    expect(closeGuardActive({ running: false }, { running: true, deepRemaining: 5, paused: 'user' })).toBe(false);
  });

  it('does not guard when idle, even with games left that cannot be processed', () => {
    expect(closeGuardActive({ running: false }, { running: false, deepRemaining: 5, paused: null })).toBe(false);
    expect(closeGuardActive({ running: false }, idleAnalysis)).toBe(false);
  });

  it('does not guard when the drain has stopped for a hidden tab', () => {
    expect(closeGuardActive({ running: false }, { running: false, deepRemaining: 5, paused: 'hidden' })).toBe(false);
  });
});

describe('useCloseGuard', () => {
  beforeEach(() => {
    sync.mockReturnValue(idleSync);
    analysis.mockReturnValue({ ...idleAnalysis } as ReturnType<typeof useAnalysisProgress>);
  });
  afterEach(() => vi.restoreAllMocks());

  it('adds a beforeunload handler while work runs and removes it when idle', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    sync.mockReturnValue({ ...idleSync, running: true });

    const { rerender, unmount } = renderHook(() => useCloseGuard());
    expect(add).toHaveBeenCalledWith('beforeunload', expect.any(Function));

    sync.mockReturnValue(idleSync);
    rerender();
    expect(remove).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    unmount();
  });

  it('prevents the default and sets returnValue on the event', () => {
    sync.mockReturnValue({ ...idleSync, running: true });
    renderHook(() => useCloseGuard());
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    Object.defineProperty(event, 'returnValue', { value: 'x', writable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(event.returnValue).toBe('');
  });
});
