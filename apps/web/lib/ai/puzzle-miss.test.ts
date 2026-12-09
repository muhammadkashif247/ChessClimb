import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Puzzle } from '@/lib/types';
import { startSolve } from '@/lib/puzzle-solve';
import { explainMiss, missFacts, missTemplate, passesMissChecks, type MissFacts } from './puzzle-miss';
import { saveSettings } from './settings';

const { evaluate } = vi.hoisted(() => ({ evaluate: vi.fn() }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => ({ evaluate }) }));

// Back-rank mate: Ra8# is the puzzle move. Ree1-e2 is a wrong move; black's only reply is Kf8.
const FEN = '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1';
const puzzle: Puzzle = { id: 'm1', source: 'lichess', fen: FEN, moves: ['a1a8'], has_setup: false, origin: null, rating: 1200, themes: ['backRankMate'] };
const solve = startSolve(puzzle);
const EVAL_BEFORE = { best_uci: 'a1a8', cp: 900, mate: null, pv_uci: ['a1a8'] };
// After the wrong move black is winning (cp is for black to move).
const EVAL_AFTER_LOSING = { best_uci: 'g8f8', cp: 900, mate: null, pv_uci: ['g8f8'] };

const facts: MissFacts = {
  played_san: 'Re2',
  best_san: 'Ra8#',
  pv_san: ['Kf8'],
  win_drop: 93,
  band: '400-600',
  themes: ['backRankMate'],
};

function aiReply(content: unknown) {
  const text = JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] });
  return { status: 200, ok: true, text: async () => text };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  evaluate.mockReset();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('missFacts', () => {
  it('reports the played and puzzle moves, the refutation line and the win drop', async () => {
    evaluate.mockResolvedValueOnce(EVAL_BEFORE).mockResolvedValueOnce(EVAL_AFTER_LOSING);
    const result = await missFacts(FEN, 'e1e2', puzzle, solve, '400-600');
    expect(result).toEqual({
      played_san: 'Re2',
      best_san: 'Ra8#',
      pv_san: ['Kf8'],
      win_drop: 93,
      band: '400-600',
      themes: ['backRankMate'],
    });
  });

  it('returns null for an illegal move and never asks the engine', async () => {
    expect(await missFacts(FEN, 'g1g3', puzzle, solve, '400-600')).toBeNull();
    expect(await missFacts(FEN, 'h1h8', puzzle, solve, '400-600')).toBeNull();
    expect(evaluate).not.toHaveBeenCalled();
  });
});

describe('explainMiss (grounded kind)', () => {
  it('uses the template with no key and makes no request', async () => {
    const result = await explainMiss(facts);
    expect(result.source).toBe('template');
    expect(result.miss).toEqual({
      what_went_wrong: 'Re2 lets the opponent play Kf8.',
      better_idea: 'The puzzle move was Ra8#.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the AI text when it only names supplied moves, and caches it', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    const valid = { what_went_wrong: 'Re2 leaves the back rank open to Kf8.', better_idea: 'Ra8# ends it at once.' };
    fetchMock.mockResolvedValue(aiReply(valid));
    expect(await explainMiss(facts)).toEqual({ miss: valid, source: 'ai' });
    await explainMiss(facts);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the template when the AI names an invented move', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue(aiReply({ what_went_wrong: 'Re2 is bad.', better_idea: 'Rxh7 wins.' }));
    expect((await explainMiss(facts)).source).toBe('template');
  });
});

describe('missTemplate and passesMissChecks', () => {
  it('says the move is not a clear mistake when it keeps the winning chances', () => {
    expect(missTemplate({ ...facts, win_drop: 0 }).what_went_wrong).toBe(
      'Re2 also keeps your chances, so it was not a clear mistake.',
    );
  });

  it('says the move gives up chances when the refutation line is empty', () => {
    expect(missTemplate({ ...facts, pv_san: [] }).what_went_wrong).toBe('Re2 gives up your winning chances.');
  });

  it('rejects text over the length cap', () => {
    expect(passesMissChecks({ what_went_wrong: 'x'.repeat(301), better_idea: 'Ra8#' }, facts)).toBe(false);
  });

  it('rejects a blank field', () => {
    expect(passesMissChecks({ what_went_wrong: '  ', better_idea: 'Ra8#' }, facts)).toBe(false);
    expect(passesMissChecks({ what_went_wrong: 'Re2 gives up the back rank.', better_idea: '' }, facts)).toBe(false);
  });

  it('rejects a number that is not in the facts, and keeps numbers that are', () => {
    expect(passesMissChecks({ what_went_wrong: 'Re2 drops 75% of your chances.', better_idea: 'Ra8#' }, facts)).toBe(false);
    expect(passesMissChecks({ what_went_wrong: 'Re2 drops 93% of your chances.', better_idea: 'Ra8#' }, facts)).toBe(true);
  });
});
