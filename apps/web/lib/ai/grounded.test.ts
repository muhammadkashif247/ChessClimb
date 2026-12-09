import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExplainFacts } from '@/lib/types';
import { explainMove } from './explain';
import { grounded, type GroundedSpec } from './grounded';
import { saveSettings } from './settings';

const facts: ExplainFacts = {
  fen: 'fen',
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

function aiReply(content: unknown) {
  const text = JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] });
  return { status: 200, ok: true, text: async () => text };
}

const valid = {
  summary: 'You played e5 and lost ground.',
  what_went_wrong: 'e5 gave up the bishop pair.',
  better_idea: 'Bxf6 was stronger, then Qxf6.',
  habit_tip: 'Check what the last move attacks.',
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('explainMove (grounded kind)', () => {
  it('uses templates and makes no request without a key', async () => {
    const result = await explainMove(facts);
    expect(result.source).toBe('template');
    expect(result.explanation.summary).toBe('You played e5. For the side that moved, the position went from about equal to clearly worse.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the AI text when every move is one the engine supplied, and caches it', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue(aiReply(valid));
    const first = await explainMove(facts);
    expect(first).toEqual({ explanation: valid, source: 'ai' });
    const second = await explainMove(facts);
    expect(second).toEqual({ explanation: valid, source: 'ai' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the template when the AI invents a move', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue(aiReply({ ...valid, better_idea: 'Try Rxh7 instead.' }));
    const result = await explainMove(facts);
    expect(result.source).toBe('template');
  });

  it('falls back to the template when the provider fails', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue({ status: 503, ok: false, text: async () => 'down' });
    const result = await explainMove(facts);
    expect(result.source).toBe('template');
  });
});

describe('grounded cacheFacts and validCached', () => {
  const spec = (over: Partial<GroundedSpec<{ word: string }>>): GroundedSpec<{ word: string }> => ({
    kind: 'opt_test',
    facts: { n: 1 },
    system: 'sys',
    schemaName: 'opt_test',
    schema: {},
    maxTokens: 10,
    fields: ['word'],
    valid: () => true,
    template: () => ({ word: 'template' }),
    ...over,
  });

  beforeEach(() => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
  });

  it('keys the cache on cacheFacts, so changed facts with the same cacheFacts make no request', async () => {
    fetchMock.mockResolvedValue(aiReply({ word: 'first' }));
    await grounded(spec({ facts: { n: 1 }, cacheFacts: { week: 'a' } }));
    const again = await grounded(spec({ facts: { n: 2 }, cacheFacts: { week: 'a' } }));
    expect(again).toEqual({ value: { word: 'first' }, source: 'ai' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await grounded(spec({ facts: { n: 2 }, cacheFacts: { week: 'b' } }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('checks a cached value with validCached instead of valid', async () => {
    fetchMock.mockResolvedValue(aiReply({ word: 'stored' }));
    await grounded(spec({ valid: () => true }));
    const onlyCached = await grounded(spec({ valid: () => false, validCached: () => true }));
    expect(onlyCached).toEqual({ value: { word: 'stored' }, source: 'ai' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValue(aiReply({ word: 'fresh' }));
    const rejected = await grounded(spec({ valid: () => true, validCached: () => false }));
    expect(rejected).toEqual({ value: { word: 'fresh' }, source: 'ai' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
