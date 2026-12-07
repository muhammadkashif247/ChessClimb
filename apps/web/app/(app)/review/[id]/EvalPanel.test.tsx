import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MoveAnalysis } from '@/lib/types';
import { EvalPanel } from './EvalPanel';

function analysis(label: MoveAnalysis['label']): MoveAnalysis {
  return {
    ply: 4,
    played_san: 'Nf3',
    best_san: 'd4',
    pv_san: ['d4'],
    cp_before: 20,
    mate_before: null,
    cp_after: -250,
    mate_after: null,
    win_before: 0.5,
    win_after: 0.2,
    label,
    time_spent: 3,
  };
}

describe('EvalPanel explain button', () => {
  it.each(['blunder', 'mistake', 'inaccuracy'] as const)('shows "Explain this move" on a %s', (label) => {
    render(<EvalPanel gameId="g1" san="Nf3" analysis={analysis(label)} analysed />);
    expect(screen.getByRole('button', { name: 'Explain this move' })).toBeInTheDocument();
  });

  it('does not offer an explanation for a best or good move', () => {
    render(<EvalPanel gameId="g1" san="Nf3" analysis={analysis('good')} analysed />);
    expect(screen.queryByRole('button', { name: 'Explain this move' })).toBeNull();
  });

  it('does not offer an explanation for the opponent move', () => {
    render(<EvalPanel gameId="g1" san="e5" analysed />);
    expect(screen.queryByRole('button', { name: 'Explain this move' })).toBeNull();
  });
});
