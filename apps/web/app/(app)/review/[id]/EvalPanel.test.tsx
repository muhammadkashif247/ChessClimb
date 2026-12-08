import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LiveGame, LiveMove } from '@/lib/review/types';
import { EvalPanel } from './EvalPanel';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const game = {
  id: 'g1',
  url: '',
  color: 'white',
  result: 'win',
  end_time: '2026-01-01T00:00:00Z',
  white: { username: 'me', rating: 1100 },
  black: { username: 'them', rating: 1100 },
  moves_uci: ['g1f3'],
  clocks: [],
} as LiveGame;
const fens = [START, 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1'];

function move(label: LiveMove['label'], side: LiveMove['side'] = 'white'): LiveMove {
  return {
    ply: 0,
    side,
    played_san: 'Nf3',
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

describe('EvalPanel', () => {
  it.each(['blunder', 'mistake', 'inaccuracy'] as const)('offers an explanation for a %s', (label) => {
    render(<EvalPanel game={game} fens={fens} san="Nf3" move={move(label)} complete />);
    expect(screen.getByRole('button', { name: 'Explain this move' })).toBeInTheDocument();
  });

  it('does not offer an explanation for a best or good move', () => {
    render(<EvalPanel game={game} fens={fens} san="Nf3" move={move('good')} complete />);
    expect(screen.queryByRole('button', { name: 'Explain this move' })).toBeNull();
  });

  it('offers an explanation for the opponent move too, and says whose move it was', () => {
    render(<EvalPanel game={game} fens={fens} san="Nf3" move={move('blunder', 'black')} complete />);
    expect(screen.getByRole('heading', { name: 'Opponent’s move: Nf3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explain this move' })).toBeInTheDocument();
  });

  it('says the move is being analysed while the engine has not reached it', () => {
    render(<EvalPanel game={game} fens={fens} san="Nf3" complete={false} />);
    expect(screen.getByText('Nf3 was played. Analysing this move…')).toBeInTheDocument();
  });
});
