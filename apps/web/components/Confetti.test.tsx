import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Confetti } from './Confetti';

function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: reduced, addListener() {}, removeListener() {} })),
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Confetti', () => {
  it('draws 16 pieces, then clears after 1.2s', () => {
    stubReducedMotion(false);
    vi.useFakeTimers();
    const { container } = render(<Confetti />);
    expect(container.querySelectorAll('span')).toHaveLength(16);
    act(() => vi.advanceTimersByTime(1200));
    expect(container.querySelectorAll('span')).toHaveLength(0);
  });

  it('renders nothing under reduced motion', () => {
    stubReducedMotion(true);
    const { container } = render(<Confetti />);
    expect(container.firstChild).toBeNull();
  });
});
