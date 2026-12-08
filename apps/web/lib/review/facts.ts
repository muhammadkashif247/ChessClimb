// Explain facts built from the live analysis, in the ExplainFacts shape (spec 03). Stockfish supplies every
// number; tags are not produced live, so they are left out.
import { evalText } from '@/lib/ai/format';
import type { ExplainInput } from '@/lib/ai/explain';
import type { LiveGame, LiveMove } from './types';

// The 8 board rows, rank 8 first, `.` for an empty square.
export function boardAscii(fen: string): string {
  return fen
    .split(' ')[0]
    .split('/')
    .map((row) => row.replace(/\d/g, (n) => '.'.repeat(Number(n))))
    .join('\n');
}

// Same bands as lessons/band.rs: 200-point steps from 400, then 2000+.
export function ratingBand(rating: number | null): string {
  const r = rating ?? 400;
  if (r >= 2000) return '2000+';
  const low = Math.floor(Math.max(r, 400) / 200) * 200;
  return `${low}-${low + 200}`;
}

// `fen` is the position before the move. The band is the mover's own rating band.
export function explainFacts(game: LiveGame, move: LiveMove, fen: string): ExplainInput {
  const mover = game[move.side];
  return {
    fen,
    board_ascii: boardAscii(fen),
    side: move.side,
    move_number: Number(fen.split(' ')[5] ?? 1),
    played_san: move.played_san,
    best_san: move.best_san,
    pv_san: move.pv_san,
    eval_before: evalText(move.cp_before, move.mate_before),
    eval_after: evalText(move.cp_after, move.mate_after),
    label: move.label,
    player_band: ratingBand(mover.rating),
  };
}
