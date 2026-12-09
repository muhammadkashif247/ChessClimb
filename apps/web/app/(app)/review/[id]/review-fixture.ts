// Test fixture: a six-move game where the user (white) makes a mistake at index 2 and a blunder at index 4.
import { applyUci, uciToSan } from '@/lib/chess';
import type { Eval } from '@/lib/types/analysis';
import type { Label } from '@/lib/engine/win';
import type { Analysis, LiveMove } from '@/lib/review/types';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const UCI = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'];
// Index 2 is the user's (white) mistake, index 4 the user's blunder. Black's moves are good.
const LABELS: Label[] = ['good', 'good', 'mistake', 'good', 'blunder', 'good'];

export function analysisWith(clocks: number[] = []): Analysis {
  const fens = [START];
  for (const uci of UCI) fens.push(applyUci(fens[fens.length - 1], uci)!);
  const sans = UCI.map((uci, i) => uciToSan(fens[i], uci)!);
  // The line for each position is Black's d7d5, which is legal after 1.e4 e5 2.Nf3 (the position Show why starts from).
  const evals: Eval[] = fens.map(() => ({ best_uci: 'd7d5', cp: 20, mate: null, pv_uci: ['d7d5'] }));
  const moves: LiveMove[] = UCI.map((uci, i) => ({
    ply: i,
    side: i % 2 === 0 ? 'white' : 'black',
    played_san: sans[i],
    best_san: 'd4',
    pv_san: [],
    cp_before: 20,
    mate_before: null,
    cp_after: -200,
    mate_after: null,
    win_before: 50,
    win_after: 40,
    label: LABELS[i],
    accuracy: 80,
  }));
  return {
    game: {
      id: 'g1',
      url: '',
      color: 'white',
      result: 'win',
      end_time: '2026-01-01T00:00:00Z',
      white: { username: 'me', rating: 1100 },
      black: { username: 'them', rating: 1200 },
      moves_uci: UCI,
      clocks,
    },
    fens,
    sans,
    evals,
    moves,
    series: fens.map(() => 50),
    complete: true,
  };
}
