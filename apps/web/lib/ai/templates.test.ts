import { describe, expect, it } from 'vitest';
import type { ExplainFacts } from '@/lib/types';
import { evalText } from './format';
import { scenarioDebrief } from './debrief';
import { explainTemplate, debriefTemplate } from './templates';
import { allMovesAllowed } from './validate';

const facts: ExplainFacts = {
  fen: 'x',
  board_ascii: '',
  side: 'white',
  move_number: 8,
  played_san: 'e5',
  best_san: 'Bxf6',
  pv_san: ['Bxf6', 'Qxf6'],
  eval_before: '+0.4',
  eval_after: '-3.1',
  label: 'blunder',
  tags: [],
  player_band: '400-600',
};

describe('evalText', () => {
  it('formats pawns with a sign and mates with #', () => {
    expect(evalText(40, null)).toBe('+0.4');
    expect(evalText(-310, null)).toBe('-3.1');
    expect(evalText(0, null)).toBe('+0.0');
    expect(evalText(null, 3)).toBe('#3');
    expect(evalText(null, -2)).toBe('#-2');
    expect(evalText(null, null)).toBe('unknown');
  });
});

describe('explainTemplate', () => {
  it('names the moves and evals exactly', () => {
    const t = explainTemplate(facts);
    expect(t.summary).toBe('You played e5. For the side that moved, the evaluation went from +0.4 to -3.1.');
    expect(t.what_went_wrong).toBe('The move e5 was a blunder.');
    expect(t.better_idea).toBe('Better was Bxf6 (line: Bxf6 Qxf6).');
    expect(t.habit_tip).toBe("Habit: before moving, ask what your opponent's last move attacks.");
  });

  it('only mentions allowed moves', () => {
    const t = explainTemplate(facts);
    expect(allMovesAllowed(Object.values(t), ['e5', 'Bxf6', 'Qxf6'])).toBe(true);
  });
});

describe('debriefTemplate', () => {
  it('uses the final and start evals', () => {
    const t = debriefTemplate({
      theme: 'fork',
      objective: 'win a piece',
      start_cp: 50,
      final_cp: null,
      final_mate: 2,
      user_moves_san: ['Nf3'],
      engine_moves_san: ['Nc6'],
      result: 'passed',
    });
    expect(t.verdict).toBe('The run ended passed. At the end the evaluation was #2 for you.');
    expect(t.key_moment).toBe('It started at +0.5 and finished at #2.');
    expect(t.tip).toBe('Before each move, check which of your pieces the last move attacks.');
  });
});

describe('scenarioDebrief without a key', () => {
  it('returns the template with source template', async () => {
    const result = await scenarioDebrief(
      { theme: 't', objective: 'o', start_cp: 0, final_cp: 0, final_mate: null, user_moves_san: [], engine_moves_san: [], result: 'failed' },
      '400-600',
    );
    expect(result.source).toBe('template');
    expect(result.debrief.verdict).toBe('The run ended failed. At the end the evaluation was +0.0 for you.');
  });
});
