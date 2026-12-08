// The 12 endgames for practice (spec 13 section 2). The user always moves first, from the FEN.
import type { Score } from '@/lib/play/game';

export type Goal = 'win' | 'draw';
export type Endgame = { id: string; title: string; fen: string; goal: Goal; tip: string };

export const ENDGAMES: readonly Endgame[] = [
  {
    id: 'kq-vs-k',
    title: 'Queen and king vs king',
    fen: '8/8/8/3k4/8/2K5/8/Q7 w - - 0 1',
    goal: 'win',
    tip: 'Use the queen to shrink the king’s box, then bring your king up to deliver mate.',
  },
  {
    id: 'kr-vs-k',
    title: 'Rook and king vs king',
    fen: '8/8/8/3k4/8/2K5/8/R7 w - - 0 1',
    goal: 'win',
    tip: 'Cut the king off along a rank with the rook, push it to the edge, then bring your king close.',
  },
  {
    id: 'kbb-vs-k',
    title: 'Two bishops and king vs king',
    fen: '8/8/8/3k4/8/2K5/8/B2B4 w - - 0 1',
    goal: 'win',
    tip: 'Use both bishops to push the king to an edge, then mate it in the corner.',
  },
  {
    id: 'kp-vs-k-front',
    title: 'King and pawn vs king, king in front',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    goal: 'win',
    tip: 'Keep your king in front of the pawn and take the opposition before you push.',
  },
  {
    id: 'lucena',
    title: 'Lucena position',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    goal: 'win',
    tip: 'Build a bridge: when the king is cut off, put the rook in front of it on the fourth rank, then step the king aside and promote.',
  },
  {
    id: 'kq-vs-kr',
    title: 'Queen and king vs rook and king',
    fen: '7r/8/8/3k4/8/2K5/8/4Q3 w - - 0 1',
    goal: 'win',
    tip: 'Win the rook with a fork or a pin, then mate with the queen and your king.',
  },
  {
    id: 'kp-vs-k-defend',
    title: 'King vs king and pawn, defend in front',
    fen: '8/8/8/4k3/4P3/8/8/K7 b - - 0 1',
    goal: 'draw',
    tip: 'Stand directly in front of the pawn. A king on the pawn’s path cannot be pushed off it.',
  },
  {
    id: 'philidor',
    title: 'Philidor position',
    fen: '5k2/8/r7/3KP3/8/8/8/4R3 b - - 0 1',
    goal: 'draw',
    tip: 'Keep your rook on the sixth rank to cut off the king, and your king near the pawn.',
  },
  {
    id: 'rook-pawn-rook',
    title: 'Rook-pawn ending with rooks',
    fen: 'k6r/8/8/P7/8/8/8/K3R3 b - - 0 1',
    goal: 'draw',
    tip: 'Keep your rook active behind or beside the pawn and your king close to the corner.',
  },
  {
    id: 'bishop-covers-queening',
    title: 'Bishop covers the queening square',
    fen: '7k/P7/8/2K5/4b3/8/8/8 b - - 0 1',
    goal: 'draw',
    tip: 'Your bishop covers the queening square a8. Keep it on that diagonal and the pawn cannot promote.',
  },
  {
    id: 'opposition',
    title: 'King and pawn: the opposition',
    fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1',
    goal: 'draw',
    tip: 'Take the opposition: keep your king directly facing the enemy king on the same file.',
  },
  {
    id: 'wrong-bishop',
    title: 'Wrong-colour bishop fortress',
    fen: 'k7/8/8/P7/1K1B4/8/8/8 b - - 0 1',
    goal: 'draw',
    tip: 'Keep your king in the corner; the bishop can never drive it out of a8, so the pawn can’t promote.',
  },
];

export function endgameById(id: string): Endgame | undefined {
  return ENDGAMES.find((e) => e.id === id);
}

// Pass or fail once the game has a result (score from the user's view). Null while the game goes on.
// Win: only a win passes. Draw: a draw passes, and so does a win; only a loss fails.
export function endgameVerdict(goal: Goal, score: Score | null): 'pass' | 'fail' | null {
  if (score === null) return null;
  if (goal === 'win') return score === 'win' ? 'pass' : 'fail';
  return score === 'loss' ? 'fail' : 'pass';
}
