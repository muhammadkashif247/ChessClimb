import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateLesson, isBadLessonError, type LessonTopic } from './lesson';
import { saveSettings } from './settings';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const TOPIC: LessonTopic = {
  title: 'Forks',
  band: '400-600',
  theme: 'tactics_vision',
  objectives: ['Spot knight forks'],
};

const good = (fen: string, uci: string) => ({ fen, prompt: 'White to move.', solution_uci: [uci], explanation: 'Because.' });

function draft(quiz: unknown[]) {
  return {
    title: 'Forks',
    summary: 'Short.',
    sections: [
      { heading: 'Idea', body_md: 'Text.', fen: START },
      { heading: 'Bad board', body_md: 'Text.', fen: 'nonsense' },
    ],
    quiz,
  };
}

function reply(content: unknown) {
  const text = JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] });
  return { status: 200, ok: true, text: async () => text };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  saveSettings({ provider: 'openrouter', key: 'sk-or-test', model: 'openai/gpt-oss-20b:free' });
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('generateLesson legality filtering', () => {
  it('drops bad FENs and illegal or unsound quiz items, keeping the good ones', async () => {
    const quiz = [
      good(START, 'e2e4'), // kept
      good(START, 'e2e5'), // illegal first move
      good('not a fen', 'e2e4'), // unparseable FEN
      good(START, 'd2d4'), // legal but the engine check says no
    ];
    fetchMock.mockResolvedValue(reply(draft(quiz)));
    const checkQuiz = vi.fn(async (_fen: string, uci: string) => uci !== 'd2d4');
    // Only one survivor, so one retry happens; the retry returns the same, so quiz ends up empty.
    const result = await generateLesson(TOPIC, checkQuiz);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.content.quiz).toEqual([]);
    expect(result.model).toBe('openai/gpt-oss-20b:free');
    expect(checkQuiz).toHaveBeenCalledWith(START, 'e2e4');
    expect(checkQuiz).not.toHaveBeenCalledWith(START, 'e2e5');
  });

  it('removes an unparseable section FEN but keeps the section text', async () => {
    fetchMock.mockResolvedValue(reply(draft([good(START, 'e2e4'), good(START, 'g1f3')])));
    const result = await generateLesson(TOPIC, async () => true);
    expect(result.content.sections[0].fen).toBe(START);
    expect(result.content.sections[1]).toEqual({ heading: 'Bad board', body_md: 'Text.', fen: undefined });
    expect(result.content.quiz).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once when fewer than two quiz items survive, and keeps the retry result', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(draft([good(START, 'e2e4')])))
      .mockResolvedValueOnce(reply(draft([good(START, 'e2e4'), good(START, 'd2d4')])));
    const result = await generateLesson(TOPIC, async () => true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.content.quiz).toHaveLength(2);
  });

  it('treats a throwing engine check as unsound', async () => {
    fetchMock.mockResolvedValue(reply(draft([good(START, 'e2e4'), good(START, 'd2d4')])));
    const result = await generateLesson(TOPIC, async () => {
      throw new Error('engine busy');
    });
    expect(result.content.quiz).toEqual([]);
  });

  it('throws no_key when no key is saved', async () => {
    window.localStorage.clear();
    await expect(generateLesson(TOPIC, async () => true)).rejects.toMatchObject({ code: 'no_key' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// Black king on e8 is attacked by the rook on e2 while WHITE is to move: the side not to move is in check.
const OPPOSITE_CHECK = '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1';
const SELF_CHECK = '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1';

describe('generateLesson server-side rules', () => {
  it('drops a section FEN whose side not to move is in check, keeping the section text', async () => {
    const d = draft([good(START, 'e2e4'), good(START, 'g1f3')]);
    d.sections[0].fen = OPPOSITE_CHECK;
    fetchMock.mockResolvedValue(reply(d));
    const result = await generateLesson(TOPIC, async () => true);
    expect(result.content.sections[0]).toMatchObject({ heading: 'Idea', body_md: 'Text.' });
    expect(result.content.sections[0].fen).toBeUndefined();
  });

  it('drops a quiz FEN whose side not to move is in check', async () => {
    fetchMock.mockResolvedValue(reply(draft([good(OPPOSITE_CHECK, 'e2e4'), good(START, 'e2e4'), good(START, 'g1f3')])));
    const result = await generateLesson(TOPIC, async () => true);
    expect(result.content.quiz.map((q) => q.fen)).toEqual([START, START]);
  });

  it('caps every string at 2000 characters', async () => {
    const long = 'x'.repeat(2500);
    const d = draft([good(START, 'e2e4'), good(START, 'g1f3')]);
    d.title = long;
    d.sections[0].body_md = long;
    fetchMock.mockResolvedValue(reply({ ...d, quiz: [good(START, 'e2e4'), good(START, 'g1f3')].map((q) => ({ ...q, prompt: long })) }));
    const result = await generateLesson(TOPIC, async () => true);
    expect(result.content.title).toHaveLength(2000);
    expect(result.content.sections[0].body_md).toHaveLength(2000);
    expect(result.content.quiz[0].prompt).toHaveLength(2000);
  });

  it('caps sections and quiz at eight items each', async () => {
    const many = Array.from({ length: 10 }, () => good(START, 'e2e4'));
    const d = { ...draft(many), sections: Array.from({ length: 10 }, () => ({ heading: 'h', body_md: 'b' })) };
    fetchMock.mockResolvedValue(reply(d));
    const result = await generateLesson(TOPIC, async () => true);
    expect(result.content.sections).toHaveLength(8);
    expect(result.content.quiz).toHaveLength(8);
  });

  it('a malformed JSON reply on attempt 1 goes to attempt 2 instead of throwing', async () => {
    const malformed = { status: 200, ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: '{"title": ' } }] }) };
    fetchMock.mockResolvedValueOnce(malformed).mockResolvedValueOnce(reply(draft([good(START, 'e2e4'), good(START, 'g1f3')])));
    const result = await generateLesson(TOPIC, async () => true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.content.quiz).toHaveLength(2);
  });

  it('throws bad_response when both attempts are malformed', async () => {
    const malformed = { status: 200, ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: 'nope' } }] }) };
    fetchMock.mockResolvedValue(malformed);
    await expect(generateLesson(TOPIC, async () => true)).rejects.toMatchObject({ code: 'bad_response' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('isBadLessonError', () => {
  it('is true only for a 400 bad_lesson', () => {
    expect(isBadLessonError({ status: 400, code: 'bad_lesson' })).toBe(true);
    expect(isBadLessonError({ status: 400, code: 'bad_request' })).toBe(false);
    expect(isBadLessonError({ status: 500, code: 'bad_lesson' })).toBe(false);
    expect(isBadLessonError(new Error('x'))).toBe(false);
    expect(isBadLessonError(null)).toBe(false);
  });
});
