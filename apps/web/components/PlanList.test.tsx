import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlanList } from './PlanList';

describe('PlanList counts', () => {
  it('never shows more done than the target', () => {
    render(<PlanList items={[{ kind: 'puzzles', title: 'Puzzles', done: 7, target: 5 }]} />);
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.queryByText(/7 of/)).toBeNull();
  });

  it('never shows a negative done count', () => {
    render(<PlanList items={[{ kind: 'puzzles', title: 'Puzzles', done: -2, target: 5 }]} />);
    expect(screen.getByText('0 of 5')).toBeInTheDocument();
  });
});
