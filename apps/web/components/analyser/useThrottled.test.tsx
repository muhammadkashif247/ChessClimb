import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useThrottled } from './useThrottled';

describe('useThrottled', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows the latest value at most once per window', () => {
    const { result, rerender } = renderHook(({ v }) => useThrottled(v, 5000), { initialProps: { v: 'a' } });
    expect(result.current).toBe('a');

    rerender({ v: 'b' });
    act(() => vi.advanceTimersByTime(0));
    expect(result.current).toBe('b');

    rerender({ v: 'c' });
    rerender({ v: 'd' });
    act(() => vi.advanceTimersByTime(4999));
    expect(result.current).toBe('b');

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('d');
  });
});
