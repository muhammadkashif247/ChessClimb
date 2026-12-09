// Builds one row per move from the moves and the engine's evals (spec 04 live review).
import { Chess } from 'chess.js';
import { parseUci, uciToSan } from '@/lib/chess';
import { winPercent } from '@/lib/engine/win';
import type { Eval } from '@/lib/types/analysis';
import { isBrilliant } from './brilliant';
import { labelMove, moveAccuracy, type Side } from './score';
import type { LiveMove } from './types';

// How many plies of the engine's line are shown for each move (same as PV_PLIES in moves.rs).
export const PV_PLIES = 6;

export function sideOf(fen: string): Side {
  return fen.split(' ')[1] === 'b' ? 'black' : 'white';
}

// SAN for the first plies of a UCI line, stopping at the first move that does not parse or is illegal.
function pvSan(fen: string, pv: string[]): string[] {
  const out: string[] = [];
  const board = new Chess(fen);
  for (const uci of pv.slice(0, PV_PLIES)) {
    const target = parseUci(uci);
    if (!target) break;
    try {
      out.push(board.move(target).san);
    } catch {
      break;
    }
  }
  return out;
}

// Row i needs evals[i] (before the move) and evals[i + 1] (after it), so a partial list gives the moves so far.
export function buildMoves(moves_uci: string[], fens: string[], evals: Eval[]): LiveMove[] {
  const count = Math.min(moves_uci.length, fens.length - 1, evals.length - 1);
  const rows: LiveMove[] = [];
  for (let i = 0; i < count; i++) {
    const before = evals[i];
    const after = evals[i + 1];
    const played = moves_uci[i];
    const winBefore = winPercent(before);
    const winAfter = 100 - winPercent(after);
    rows.push({
      ply: i,
      side: sideOf(fens[i]),
      played_san: uciToSan(fens[i], played) ?? played,
      best_san: uciToSan(fens[i], before.best_uci) ?? '',
      pv_san: pvSan(fens[i], before.pv_uci),
      cp_before: before.cp,
      mate_before: before.mate,
      // The opponent's score is from their view, so flip it to the mover's.
      cp_after: after.cp === null ? null : 0 - after.cp,
      mate_after: after.mate === null ? null : 0 - after.mate,
      win_before: winBefore,
      win_after: winAfter,
      label: labelMove(winBefore, winAfter, played === before.best_uci),
      // Only the engine's top move can be brilliant.
      brilliant:
        played === before.best_uci &&
        isBrilliant({
          fen: fens[i],
          pv: before.pv_uci,
          winBefore,
          drop: winBefore - winAfter,
        }),
      accuracy: moveAccuracy(winBefore, winAfter),
    });
  }
  return rows;
}

// White's win chance after each analysed position. The engine scores the side to move, so flip for black.
export function whiteWinSeries(fens: string[], evals: Eval[]): number[] {
  return evals.map((e, p) => {
    const win = winPercent(e);
    return sideOf(fens[p]) === 'white' ? win : 100 - win;
  });
}
