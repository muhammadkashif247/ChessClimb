import { describe, expect, it } from 'vitest';
import type { CoachContext } from '@/lib/types';
import { suggestChips, templateAnswer, type ChipId } from './chips';
import { isActionId } from './actions';

const CTX: CoachContext = {
  band: '400-600',
  rating: 512,
  target: 600,
  weakness_top: [{ key: 'piece_safety', score: 3, evidence: 'g1' }],
  goals: [{ title: 'Solve 10 puzzles', progress: 4, target: 10, status: 'active' }],
  recent_games: [
    { result: 'win', opening: 'Italian', tags: [] },
    { result: 'loss', opening: 'Sicilian', tags: ['hung_piece'] },
  ],
  worst_moves: [],
  opening_mistakes: [],
};

const EMPTY: CoachContext = {
  band: '400-600',
  rating: null,
  target: null,
  weakness_top: [],
  goals: [],
  recent_games: [],
  worst_moves: [],
  opening_mistakes: [],
};

const IDS: ChipId[] = ['weakness', 'loss', 'rung', 'goal'];

describe('suggestChips', () => {
  it('returns four chips with ids and questions built from the context', () => {
    const chips = suggestChips(CTX);
    expect(chips.map((c) => c.id)).toEqual(IDS);
    expect(chips[0].question).toBe('How do I get better at piece safety?');
    expect(chips[1].question).toBe('What went wrong in my recent loss (Sicilian)?');
    expect(chips[2].question).toBe('What do I need to reach 600?');
    expect(chips[3].question).toBe('How do I reach my goal "Solve 10 puzzles"?');
  });

  it('still returns four chips with generic questions for an empty context', () => {
    const chips = suggestChips(EMPTY);
    expect(chips).toHaveLength(4);
    expect(chips[0].question).toBe('Where should I focus first?');
    expect(chips[1].question).toBe('What went wrong in my recent losses?');
    expect(chips[2].question).toBe('How do I reach my next target?');
    expect(chips[3].question).toBe('What goal should I set next?');
  });

  it('ignores goals that are not active', () => {
    const ctx = { ...CTX, goals: [{ title: 'Old', progress: 1, target: 2, status: 'done' }] };
    expect(suggestChips(ctx)[3].question).toBe('What goal should I set next?');
  });
});

describe('templateAnswer', () => {
  it.each(IDS)('%s answers with text and only known actions', (id) => {
    for (const ctx of [CTX, EMPTY]) {
      const answer = templateAnswer(id, ctx);
      expect(answer.text.length).toBeGreaterThan(0);
      expect(answer.actions.length).toBeLessThanOrEqual(2);
      for (const a of answer.actions) expect(isActionId(a.id)).toBe(true);
    }
  });

  it('weakness: names the leak and its score from the context', () => {
    const answer = templateAnswer('weakness', CTX);
    expect(answer.text).toContain('Piece safety');
    expect(answer.text).toContain('score 3');
    expect(answer.actions.map((a) => a.id)).toEqual(['mistakes']);
  });

  it('weakness: no weak spot yet gives no actions', () => {
    expect(templateAnswer('weakness', EMPTY)).toEqual({
      text: 'No weak spot is clear yet. Solve a few puzzles and analyse some games.',
      actions: [],
    });
  });

  it('loss: counts losses in the recent games', () => {
    const answer = templateAnswer('loss', CTX);
    expect(answer.text).toContain('1 of your last 2 games were losses');
    expect(answer.actions.map((a) => a.id)).toEqual(['losses']);
  });

  it('loss: no games yet asks to sync', () => {
    expect(templateAnswer('loss', EMPTY).text).toBe('No recent games yet. Sync your games to see them here.');
  });

  it('rung: gives rating and next rung', () => {
    const answer = templateAnswer('rung', CTX);
    expect(answer.text).toBe('Your rating is 512. Your next target is 600, 88 points to go.');
    expect(answer.actions.map((a) => a.id)).toEqual(['puzzles']);
  });

  it('rung: no rating or target yet', () => {
    expect(templateAnswer('rung', EMPTY).text).toBe('Your rating is not known yet. Solve puzzles to climb.');
  });

  it('goal: gives progress of the active goal', () => {
    expect(templateAnswer('goal', CTX).text).toBe('Your goal "Solve 10 puzzles" is at 4 of 10.');
  });

  it('goal: no active goal', () => {
    expect(templateAnswer('goal', EMPTY).text).toBe('You have no active goal yet.');
  });
});
