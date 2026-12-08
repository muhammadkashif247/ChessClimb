import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { outcomeOf } from '@/lib/play/game';
import { endgameById, endgameVerdict, ENDGAMES } from './endgames';

// Material per side, as letters: "KQ" means a king and a queen. Expected per id, from the spec's list.
const MATERIAL: Record<string, string> = {
  'kq-vs-k': 'KQvK',
  'kr-vs-k': 'KRvK',
  'kbb-vs-k': 'KBBvK',
  'kp-vs-k-front': 'KPvK',
  lucena: 'KRPvKR',
  'kq-vs-kr': 'KQvKR',
  'kp-vs-k-defend': 'KPvK',
  philidor: 'KRPvKR',
  'rook-pawn-rook': 'KRPvKR',
  'bishop-covers-queening': 'KPvKB',
  opposition: 'KPvK',
  'wrong-bishop': 'KBPvK',
};

function material(fen: string): string {
  const board = fen.split(' ')[0];
  const sides = { white: '', black: '' };
  for (const ch of board) {
    if (/[a-zA-Z]/.test(ch) && ch.toLowerCase() !== ch) sides.white += ch;
    if (/[a-zA-Z]/.test(ch) && ch.toLowerCase() === ch) sides.black += ch.toUpperCase();
  }
  const order = (s: string) => ['K', 'Q', 'R', 'B', 'N', 'P'].filter((p) => s.includes(p)).map((p) => p.repeat(s.split(p).length - 1)).join('');
  return `${order(sides.white)}v${order(sides.black)}`;
}

describe('endgames', () => {
  it('lists 12 positions, six win and six draw, with unique ids', () => {
    expect(ENDGAMES).toHaveLength(12);
    expect(ENDGAMES.filter((e) => e.goal === 'win')).toHaveLength(6);
    expect(ENDGAMES.filter((e) => e.goal === 'draw')).toHaveLength(6);
    expect(new Set(ENDGAMES.map((e) => e.id)).size).toBe(12);
  });

  it.each(ENDGAMES.map((e) => [e.id, e] as const))('%s is legal, not over, and the user is to move', (_id, e) => {
    const chess = new Chess(e.fen);
    expect(chess.isGameOver()).toBe(false);
    expect(outcomeOf(e.fen, [])).toBeNull();
    expect(chess.moves().length).toBeGreaterThan(0);
    expect(e.title).not.toBe('');
    expect(e.tip).not.toBe('');
  });

  it.each(Object.entries(MATERIAL))('%s has the expected material', (id, expected) => {
    const e = endgameById(id);
    expect(e).toBeDefined();
    expect(material(e!.fen)).toBe(expected);
  });

  it('the wrong-colour bishop entry is the user’s lone king against K+B+P, Black to move', () => {
    const [board, turn] = endgameById('wrong-bishop')!.fen.split(' ');
    const white = board.replace(/[^A-Z]/g, '').split('').sort().join('');
    const black = board.replace(/[^a-z]/g, '');
    expect(white).toBe('BKP');
    expect(black).toBe('k');
    expect(turn).toBe('b');
  });
});

describe('endgameVerdict', () => {
  it('passes a win only on a win', () => {
    expect(endgameVerdict('win', 'win')).toBe('pass');
    expect(endgameVerdict('win', 'draw')).toBe('fail');
    expect(endgameVerdict('win', 'loss')).toBe('fail');
    expect(endgameVerdict('win', null)).toBeNull();
  });

  it('passes a draw on a draw or a win, and fails only a loss', () => {
    expect(endgameVerdict('draw', 'draw')).toBe('pass');
    expect(endgameVerdict('draw', 'win')).toBe('pass');
    expect(endgameVerdict('draw', 'loss')).toBe('fail');
    expect(endgameVerdict('draw', null)).toBeNull();
  });
});
