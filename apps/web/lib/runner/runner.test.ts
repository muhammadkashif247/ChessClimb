import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drainAnalysis } from './drain';
import { kickAnalysis, pauseAnalysis, resumeAnalysis, useAnalysisProgress } from './analysis';

vi.mock('@/lib/engine/device', () => ({
  readDevice: async () => ({ cores: 2, memoryGb: null, phone: false, battery: null, saveData: false }),
  loadProfile: () => ({ nps: 200_000, measuredAt: Date.now(), ua: '' }),
  needsMeasure: () => false,
  saveProfile: () => undefined,
  measureNps: async () => null,
}));

vi.mock('./drain', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./drain')>()),
  drainAnalysis: vi.fn(),
}));

const drain = vi.mocked(drainAnalysis);

beforeEach(() => {
  drain.mockReset();
});

describe('runner pauses', () => {
  it('a user pause returns the drain and leaves paused set; resume runs a new drain and clears paused', async () => {
    const gates: string[] = [];
    drain.mockImplementation(async (deps) => {
      gates.push(await deps.gate());
    });
    const { result } = renderHook(() => useAnalysisProgress());

    pauseAnalysis();
    kickAnalysis();
    // The store throttles its emits, so wait for the final state rather than the first one.
    await waitFor(() => {
      expect(drain).toHaveBeenCalledTimes(1);
      expect(result.current).toMatchObject({ running: false, paused: 'user' });
    });
    expect(gates).toEqual(['yield']);

    act(() => resumeAnalysis());
    await waitFor(() => {
      expect(drain).toHaveBeenCalledTimes(2);
      expect(result.current).toMatchObject({ running: false, paused: null });
    });
    expect(gates).toEqual(['yield', 'go']);
  });

  it('a drain that finds nothing it can process ends idle: running false, paused null', async () => {
    drain.mockImplementation(async (deps) => {
      deps.report({ deepRemaining: 5 });
    });
    const { result } = renderHook(() => useAnalysisProgress());

    kickAnalysis();
    await waitFor(() => expect(result.current).toMatchObject({ deepRemaining: 5, running: false, paused: null }));
  });
});

describe('lock retry', () => {
  it('arms one retry timer however many kicks land while the lock is held elsewhere', async () => {
    const setSpy = vi.spyOn(globalThis, 'setTimeout');
    const request = vi.fn((_name: string, _opts: unknown, cb: (lock: null) => Promise<void>) => cb(null));
    Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true });

    kickAnalysis();
    kickAnalysis();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    kickAnalysis();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(3));

    const retries = setSpy.mock.calls.filter(([, ms]) => ms === 30_000);
    expect(retries).toHaveLength(1);

    setSpy.mockRestore();
    Reflect.deleteProperty(navigator, 'locks');
  });
});
