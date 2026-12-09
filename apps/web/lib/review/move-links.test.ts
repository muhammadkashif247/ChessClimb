import { describe, expect, it } from 'vitest';
import { moveParts, plyAfterMove } from './move-links';

describe('moveParts', () => {
  it('splits "move N" references out of plain text, keeping order', () => {
    expect(moveParts('Look at move 3 and Move 12.')).toEqual([
      { text: 'Look at ' },
      { text: 'move 3', move: 3 },
      { text: ' and ' },
      { text: 'Move 12', move: 12 },
      { text: '.' },
    ]);
  });

  it('returns the whole text when there is no reference', () => {
    expect(moveParts('Play Nf3.')).toEqual([{ text: 'Play Nf3.' }]);
  });

  it('does not match a word that only contains "move"', () => {
    expect(moveParts('removes 3')).toEqual([{ text: 'removes 3' }]);
  });
});

describe('plyAfterMove', () => {
  it('maps the user’s move N to the position after it, for each colour', () => {
    expect(plyAfterMove(1, 'white', 10)).toBe(1);
    expect(plyAfterMove(1, 'black', 10)).toBe(2);
    expect(plyAfterMove(5, 'white', 10)).toBe(9);
  });

  it('returns null past the end of the game or for move 0', () => {
    expect(plyAfterMove(6, 'white', 10)).toBeNull();
    expect(plyAfterMove(6, 'black', 10)).toBeNull();
    expect(plyAfterMove(0, 'white', 10)).toBeNull();
  });
});
