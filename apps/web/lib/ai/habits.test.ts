import { describe, expect, it } from 'vitest';
import { habitQuestion } from './habits';

describe('habitQuestion', () => {
  it.each([
    ['hung_piece', 'Before you move: what is undefended after your move?'],
    ['hangingPiece', 'Before you move: what is undefended after your move?'],
    ['fork', 'Which of their pieces can attack two of yours?'],
    ['pin', 'Is any of your pieces pinned to a more valuable piece behind it?'],
    ['skewer', 'Can you attack a valuable piece so it must move and expose the one behind it?'],
    ['backRankMate', 'Is their king stuck on its back rank with no escape square?'],
    ['back rank mate', 'Is their king stuck on its back rank with no escape square?'],
    ['smotheredMate', 'Are their own pieces blocking every square around their king?'],
    ['mateIn2', 'Before you move: does a check leave their king with no safe square?'],
    ['missed_mate', 'Before you move: does a check leave their king with no safe square?'],
    ['opening_error', 'Before you move: what is the main idea of this opening move?'],
    ['missed_tactic', 'Before you move: have you checked every check, capture and threat?'],
    ['time trouble', 'Before a fast move: what is the one threat you must check?'],
    ['fast_blunder', 'Before a fast move: what is the one threat you must check?'],
  ])('%s gives its question', (tag, question) => {
    expect(habitQuestion(tag)).toBe(question);
  });

  it('falls back to a generic question for an unknown tag', () => {
    expect(habitQuestion('something_new')).toBe('Before you move: what does your opponent threaten right now?');
    expect(habitQuestion('')).toBe('Before you move: what does your opponent threaten right now?');
  });

  it('returns one line with no newline', () => {
    expect(habitQuestion('fork')).not.toContain('\n');
  });
});
