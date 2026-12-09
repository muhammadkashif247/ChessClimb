// Shapes for the live review. LiveGame is the response of GET /games/{id}/moves (api-contract.md).
import type { Eval } from '@/lib/types/analysis';
import type { Label, Side } from './score';

export type LiveGame = {
  id: string;
  url: string;
  color: Side;
  result: string;
  end_time: string;
  white: { username: string; rating: number | null };
  black: { username: string; rating: number | null };
  moves_uci: string[];
  clocks: number[];
};

// One row per move, for both sides. Scores are from the mover's view (apps/api/src/analysis/moves.rs).
export type LiveMove = {
  // Index of the move in moves_uci. The position after it is ply + 1.
  ply: number;
  side: Side;
  played_san: string;
  best_san: string;
  pv_san: string[];
  cp_before: number | null;
  mate_before: number | null;
  cp_after: number | null;
  mate_after: number | null;
  win_before: number;
  win_after: number;
  label: Label;
  // Brilliant (spec 20 §5): shown as !! instead of the label's glyph. Optional so older cached rows still type-check.
  brilliant?: boolean;
  accuracy: number;
};

export type Analysis = {
  game: LiveGame;
  // Standard start position, then the position after each move: moves_uci.length + 1 entries.
  fens: string[];
  sans: string[];
  // Engine evals for the positions analysed so far, in order from the start.
  evals: Eval[];
  moves: LiveMove[];
  // White's win chance after each analysed position.
  series: number[];
  complete: boolean;
};

export type ReviewState =
  | { status: 'loading' }
  | {
      status: 'error';
      reason: 'not_found' | 'unavailable' | 'engine' | 'other';
      url?: string;
    }
  | { status: 'review'; analysis: Analysis };
