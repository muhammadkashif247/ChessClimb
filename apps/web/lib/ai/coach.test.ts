import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoachContext } from '@/lib/types';
import { CHAT_KEY, loadChat, type ChatTurn } from './chat-history';
import { contextText, sendCoachMessage } from './coach';
import { saveSettings } from './settings';

const CTX: CoachContext = {
  band: '400-600',
  rating: 500,
  target: null,
  weakness_top: [{ key: 'hanging_pieces', score: 3, evidence: 'g1' }],
  goals: [],
  recent_games: [],
  worst_moves: [],
  opening_mistakes: [],
};

function reply(status: number, text: string) {
  return { status, ok: status >= 200 && status < 300, text: async () => text };
}

function completion(content: string) {
  return reply(200, JSON.stringify({ choices: [{ message: { content } }] }));
}

let fetchMock: ReturnType<typeof vi.fn>;

function sentBody(call = 0): { messages: { role: string; content: string }[] } {
  return JSON.parse(String(fetchMock.mock.calls[call][1].body));
}

beforeEach(() => {
  window.localStorage.clear();
  saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('sendCoachMessage history', () => {
  it('stores the question and the reply only after a successful reply', async () => {
    fetchMock.mockResolvedValue(completion('  Look at your hanging pieces.  '));
    const reply = await sendCoachMessage(CTX, ' Why did I lose? ');
    expect(reply).toBe('Look at your hanging pieces.');
    expect(loadChat()).toEqual([
      { role: 'user', content: 'Why did I lose?' },
      { role: 'assistant', content: 'Look at your hanging pieces.' },
    ]);
  });

  it('stores nothing when the provider fails', async () => {
    fetchMock.mockResolvedValue(reply(500, 'boom'));
    await expect(sendCoachMessage(CTX, 'hello')).rejects.toMatchObject({ code: 'http', status: 500 });
    expect(loadChat()).toEqual([]);
    expect(window.localStorage.getItem(CHAT_KEY)).toBeNull();
  });

  it('sends only the last 6 stored turns, between the system prompt and the new question', async () => {
    const past: ChatTurn[] = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `old ${i}`,
    }));
    window.localStorage.setItem(CHAT_KEY, JSON.stringify(past));
    fetchMock.mockResolvedValue(completion('ok'));
    await sendCoachMessage(CTX, 'new question');
    const { messages } = sentBody();
    expect(messages).toHaveLength(1 + 6 + 1);
    expect(messages[0].role).toBe('system');
    expect(messages.slice(1, 7)).toEqual(past.slice(-6));
    expect(messages[7]).toEqual({ role: 'user', content: 'new question' });
  });

  it('rejects an empty or over-long message without a request', async () => {
    await expect(sendCoachMessage(CTX, '   ')).rejects.toBeInstanceOf(RangeError);
    await expect(sendCoachMessage(CTX, 'x'.repeat(2001))).rejects.toBeInstanceOf(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('contextText', () => {
  const FULL: CoachContext = {
    ...CTX,
    worst_moves: [
      {
        game_id: '123',
        opp_username: 'Denis5440',
        end_time: '2026-12-08T10:00:00Z',
        move_no: 6,
        played_san: 'b5',
        best_san: 'Nf5',
        win_before: 53,
        win_after: 28,
        tags: ['opening_error'],
      },
    ],
    opening_mistakes: [{ opening: 'Ruy Lopez', color: 'white', played_san: 'Bc4', best_san: 'd4', count: 3 }],
  };

  it('includes each weakness evidence string', () => {
    expect(contextText(FULL)).toContain('Evidence for hanging_pieces: g1');
  });

  it('writes each worst move as one compact fact line with the review id', () => {
    expect(contextText(FULL)).toContain(
      'Game vs Denis5440, 8 Dec 2026, move 6: played b5, best Nf5, win chance 53% → 28% (opening_error) [review/123]',
    );
  });

  it('writes each repeated opening mistake as one fact line', () => {
    expect(contextText(FULL)).toContain('- Ruy Lopez (white): played Bc4, best d4, 3 games');
  });

  it('prints an unknown opening as "unknown opening" when the API sends null', () => {
    const text = contextText({
      ...FULL,
      opening_mistakes: [{ opening: null, color: 'black', played_san: 'h6', best_san: 'Nf6', count: 2 }],
    });
    expect(text).toContain('- unknown opening (black): played h6, best Nf6, 2 games');
  });

  it('leaves out the move and opening sections when there are none', () => {
    const text = contextText(CTX);
    expect(text).not.toContain('Worst moves');
    expect(text).not.toContain('Repeated opening mistakes');
  });
});
