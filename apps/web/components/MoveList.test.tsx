import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LiveMove } from '@/lib/review/types';
import { MoveList } from './MoveList';

function analysis(ply: number, label: LiveMove['label'], played: string): LiveMove {
  return {
    ply,
    side: ply % 2 === 0 ? 'white' : 'black',
    played_san: played,
    best_san: 'd4',
    pv_san: ['d4'],
    cp_before: 20,
    mate_before: null,
    cp_after: -250,
    mate_after: null,
    win_before: 52,
    win_after: 30,
    label,
    accuracy: 60,
  };
}

const SANS = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'];

describe('MoveList', () => {
  it('shows a dot with the label as its name for flagged moves, not only a colour', () => {
    render(
      <MoveList
        sans={SANS}
        analysis={[analysis(2, 'blunder', 'Nf3'), analysis(4, 'mistake', 'Bc4'), analysis(1, 'inaccuracy', 'e5')]}
        current={0}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /Nf3.*Blunder/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bc4.*Mistake/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /e5.*Inaccuracy/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Blunder' })).toBeInTheDocument();
  });

  it('shows the best glyph for a best move and no glyph for a good move', () => {
    render(
      <MoveList
        sans={SANS}
        analysis={[analysis(0, 'best', 'e4'), analysis(1, 'good', 'e5')]}
        current={0}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /e4.*Best/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e5' })).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('shows the brilliant glyph for a brilliant move', () => {
    render(
      <MoveList
        sans={SANS}
        analysis={[{ ...analysis(0, 'best', 'e4'), brilliant: true }]}
        current={0}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole('img', { name: 'Brilliant' })).toHaveTextContent('!!');
  });

  it('shows no badge for a move that is not analysed yet', () => {
    render(<MoveList sans={SANS} analysis={[]} current={0} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'e4' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('calls onSelect with the ply (index + 1) of the clicked move', () => {
    const onSelect = vi.fn();
    render(<MoveList sans={SANS} analysis={[]} current={0} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nf3' }));
    expect(onSelect).toHaveBeenCalledWith(3);
  });

  it('marks the last played move (ply = current) with aria-current', () => {
    // Four plies played: the last one is Nc6, the fourth move.
    render(<MoveList sans={SANS} analysis={[]} current={4} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'Nc6' })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: 'Bc4' })).not.toHaveAttribute('aria-current');
  });
});

describe('MoveList time flags', () => {
  it('shows "played in N s" on a flagged move', () => {
    render(
      <MoveList
        sans={SANS}
        analysis={[analysis(2, 'blunder', 'Bc4')]}
        current={0}
        onSelect={() => undefined}
        times={new Map([[2, 3]])}
      />,
    );
    expect(screen.getByText('played in 3 s')).toBeInTheDocument();
  });
});
