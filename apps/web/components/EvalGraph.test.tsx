import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EvalGraph, plyAtRatio } from './EvalGraph';

describe('plyAtRatio', () => {
  it('maps the left and right edges to the first and last position', () => {
    expect(plyAtRatio(0, 10)).toBe(0);
    expect(plyAtRatio(1, 10)).toBe(9);
  });

  it('maps the middle of the graph to the middle ply and clamps outside clicks', () => {
    expect(plyAtRatio(0.5, 11)).toBe(5);
    expect(plyAtRatio(-1, 10)).toBe(0);
    expect(plyAtRatio(2, 10)).toBe(9);
  });

  it('is zero for a game with one position', () => {
    expect(plyAtRatio(0.7, 1)).toBe(0);
  });
});

describe('EvalGraph marks', () => {
  it('jumps to a marked position when its dot is clicked', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <EvalGraph series={[50, 40, 30, 20]} total={4} current={0} onSelect={onSelect} marks={[{ ply: 2, label: 'blunder' }]} />,
    );
    const dot = container.querySelector('circle.fill-blunder');
    expect(dot).not.toBeNull();
    fireEvent.click(dot!);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it('colours mistakes and blunders with the move-label tokens', () => {
    const { container } = render(
      <EvalGraph
        series={[50, 40, 30]}
        total={3}
        current={0}
        onSelect={() => undefined}
        marks={[{ ply: 1, label: 'mistake' }, { ply: 2, label: 'blunder' }]}
      />,
    );
    expect(container.querySelectorAll('circle.fill-mistake')).toHaveLength(1);
    expect(container.querySelectorAll('circle.fill-blunder')).toHaveLength(1);
  });
});
