import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Analysis, LiveMove } from '@/lib/review/types';
import { gameStory, passesStoryChecks, storyFacts, storyTemplate, type GameStory } from './story';
import { saveSettings } from './settings';

// White (you, alice) plays e4, then blunders with Qh5 on move 2 (Nf3 was best). Black plays e5 and Nc6.
function move(
  ply: number,
  side: 'white' | 'black',
  played: string,
  best: string,
  label: LiveMove['label'],
  cpBefore: number,
  cpAfter: number,
  accuracy: number,
): LiveMove {
  return {
    ply,
    side,
    played_san: played,
    best_san: best,
    pv_san: [best],
    cp_before: cpBefore,
    mate_before: null,
    cp_after: cpAfter,
    mate_after: null,
    win_before: 50,
    win_after: 50,
    label,
    accuracy,
  };
}

const analysis: Pick<Analysis, 'game' | 'moves' | 'series' | 'sans'> = {
  game: {
    id: 'g1',
    url: 'https://example.com/g1',
    color: 'white',
    result: 'loss',
    end_time: '2026-12-01T10:00:00Z',
    white: { username: 'alice', rating: 1200 },
    black: { username: 'bob', rating: 1300 },
    moves_uci: ['e2e4', 'e7e5', 'd1h5', 'b8c6'],
    clocks: [],
  },
  moves: [
    move(0, 'white', 'e4', 'e4', 'best', 20, 30, 100),
    move(1, 'black', 'e5', 'e5', 'best', 30, 20, 100),
    move(2, 'white', 'Qh5', 'Nf3', 'blunder', 50, -200, 40),
    move(3, 'black', 'Nc6', 'Nc6', 'best', -200, -200, 100),
  ],
  series: [50, 52, 50, 20, 22],
  sans: ['e4', 'e5', 'Qh5', 'Nc6'],
};

const facts = storyFacts(analysis);

const valid: GameStory = {
  headline: 'A tough loss to learn from',
  story: 'The turning point came on move 2, when Qh5 gave up ground. Nf3 was stronger.',
  lesson: 'Slow down before each move.',
};

function aiReply(content: unknown) {
  const text = JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] });
  return { status: 200, ok: true, text: async () => text };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('storyFacts', () => {
  it('names the players, your colour, accuracy and the biggest swing as a key moment', () => {
    expect(facts.you).toBe('white');
    expect(facts.players.white).toEqual({
      name: 'alice',
      rating: 1200,
      accuracy: 70,
      counts: { best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 },
    });
    expect(facts.key_moments[0]).toEqual({
      move_number: 2,
      side: 'white',
      played_san: 'Qh5',
      best_san: 'Nf3',
      label: 'blunder',
      before: 'about equal',
      after: 'worse',
    });
    expect(facts.key_moments).toHaveLength(3);
    expect(facts.player_band).toBe('1200-1400');
  });
});

describe('storyTemplate', () => {
  it('builds the headline, the swing and the lesson from the facts, and passes its own checks', () => {
    const t = storyTemplate(facts);
    expect(t.headline).toBe('You lost with 70% accuracy');
    expect(t.story).toBe(
      'Move 2: you played Qh5; Nf3 was stronger. For you, the position went from about equal to worse.',
    );
    expect(t.lesson).toBe('Your most common kind of mistake was a big mistake. Pause before each move.');
    expect(passesStoryChecks(t, facts)).toBe(true);
  });

  it('rejects a blank field and a number that is not in the facts', () => {
    const t = storyTemplate(facts);
    expect(passesStoryChecks({ ...t, lesson: '   ' }, facts)).toBe(false);
    expect(passesStoryChecks({ ...t, story: `${t.story} Solve 99 more.` }, facts)).toBe(false);
  });
});

describe('gameStory (grounded kind)', () => {
  it('uses the template and makes no request without a key', async () => {
    const result = await gameStory(analysis);
    expect(result.source).toBe('template');
    expect(result.story).toEqual(storyTemplate(facts));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('with a key', () => {
    beforeEach(() => {
      saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    });

    it('returns the AI text when every SAN and number is in the facts, and caches it', async () => {
      fetchMock.mockResolvedValue(aiReply(valid));
      const first = await gameStory(analysis);
      expect(first).toEqual({ story: valid, source: 'ai' });
      const second = await gameStory(analysis);
      expect(second).toEqual({ story: valid, source: 'ai' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('falls back to the template when the AI invents a move', async () => {
      fetchMock.mockResolvedValue(aiReply({ ...valid, story: 'Rxh7 was the real turning point.' }));
      const result = await gameStory(analysis);
      expect(result.source).toBe('template');
    });

    it('falls back to the template when the AI invents a number', async () => {
      fetchMock.mockResolvedValue(aiReply({ ...valid, story: 'The turning point came on move 15.' }));
      const result = await gameStory(analysis);
      expect(result.source).toBe('template');
    });

    it('falls back to the template when a field is over its length cap', async () => {
      fetchMock.mockResolvedValue(aiReply({ ...valid, story: 'x'.repeat(401) }));
      const result = await gameStory(analysis);
      expect(result.source).toBe('template');
    });

    it('sends the request only to the provider origin', async () => {
      fetchMock.mockResolvedValue(aiReply(valid));
      await gameStory(analysis);
      expect(new URL(String(fetchMock.mock.calls[0][0])).origin).toBe('https://api.groq.com');
    });
  });
});
