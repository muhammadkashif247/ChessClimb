import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coachNote, weekStart, type NoteFacts } from './note';
import { saveSettings, getSettings } from './settings';

const KEY = 'gsk_secret_note_key_456';
const GROQ = 'https://api.groq.com/openai/v1';

const FACTS: NoteFacts = {
  weakness: { key: 'piece_safety', evidence: 'g1' },
  trends: [{ key: 'hung_pieces_per_game', recent: 2, previous: 3 }],
  rating: 512,
  target: 600,
  goals: [{ title: 'Solve 10 puzzles', progress: 4, target: 10 }],
};

const GOOD = { title: 'Check undefended pieces', body: 'Hung pieces fell from 3 to 2 per game.', action_id: 'mistakes' };

function reply(status: number, text: string) {
  return { status, ok: status >= 200 && status < 300, text: async () => text };
}

function completion(content: unknown): ReturnType<typeof reply> {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return reply(200, JSON.stringify({ choices: [{ message: { content: text } }] }));
}

let fetchMock: ReturnType<typeof vi.fn>;

function sentBody(call = 0): { messages: { role: string; content: string }[] } {
  return JSON.parse(String(fetchMock.mock.calls[call][1].body));
}

function noteKeys(): string[] {
  return Object.keys(window.localStorage).filter((k) => k.startsWith('ccai:note:'));
}

beforeEach(() => {
  window.localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  saveSettings({ provider: 'groq', key: KEY, model: 'openai/gpt-oss-20b' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('weekStart', () => {
  it('is the Monday on or before the date, in UTC', () => {
    expect(weekStart(new Date('2026-12-07T00:00:00Z'))).toBe('2026-12-07'); // Monday maps to itself
    expect(weekStart(new Date('2026-12-08T10:00:00Z'))).toBe('2026-12-07');
    expect(weekStart(new Date('2026-12-13T23:59:00Z'))).toBe('2026-12-07'); // Sunday
    expect(weekStart(new Date('2026-12-14T00:00:00Z'))).toBe('2026-12-14');
  });
});

describe('coachNote without a key', () => {
  it('returns the template and makes no request', async () => {
    const note = await coachNote(FACTS, null);
    expect(note.source).toBe('template');
    expect(note.title).toBe('Your biggest leak: Piece safety');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(noteKeys()).toEqual([]);
  });
});

describe('coachNote with a key', () => {
  it('returns the AI card, with the action label from the fixed map, and caches it for the week', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    const note = await coachNote(FACTS, getSettings());
    expect(note).toEqual({
      title: 'Check undefended pieces',
      body: 'Hung pieces fell from 3 to 2 per game.',
      action: { id: 'mistakes', label: 'Fix your mistakes' },
      source: 'ai',
    });
    expect(noteKeys()).toEqual([`ccai:note:${weekStart()}:512:600:piece_safety`]);
  });

  it('uses the weekly cache on the next call without a request', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    await coachNote(FACTS, getSettings());
    const again = await coachNote(FACTS, getSettings());
    expect(again.source).toBe('ai');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the facts as a user message with a system prompt, to the provider only', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    await coachNote(FACTS, getSettings());
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${GROQ}/chat/completions`);
    const { messages } = sentBody();
    expect(messages[0].role).toBe('system');
    expect(messages[1]).toEqual({ role: 'user', content: `Facts: ${JSON.stringify(FACTS)}` });
    expect((init as RequestInit).method).toBe('POST');
  });

  it('never sends the key except in the Authorization header, and never stores it', async () => {
    fetchMock.mockResolvedValue(completion(GOOD));
    const note = await coachNote(FACTS, getSettings());
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain(KEY);
    expect(String((init as RequestInit).body)).not.toContain(KEY);
    expect(JSON.stringify(note)).not.toContain(KEY);
    // ccai:settings holds the key by design (the user's browser); the note cache must not.
    for (const k of [...noteKeys(), 'ccai:cache-index']) {
      expect(window.localStorage.getItem(k) ?? '').not.toContain(KEY);
    }
  });

  it.each([
    ['a SAN move in the body', { ...GOOD, body: 'Play Nf3 to stop it.' }],
    ['a number not in the facts', { ...GOOD, body: 'Your rating will reach 1200 soon.' }],
    ['an unknown action id', { ...GOOD, action_id: 'admin' }],
    ['an empty title', { ...GOOD, title: '   ' }],
    ['a missing field', { title: 'Only a title', action_id: 'drill' }],
    ['text that is not JSON', 'Sorry, I cannot help with that.'],
  ])('falls back to the template for %s', async (_, content) => {
    fetchMock.mockResolvedValue(completion(content));
    const note = await coachNote(FACTS, getSettings());
    expect(note.source).toBe('template');
    expect(noteKeys()).toEqual([]);
  });

  it('falls back to the template on a provider error and stores nothing', async () => {
    fetchMock.mockResolvedValue(reply(500, 'boom'));
    const note = await coachNote(FACTS, getSettings());
    expect(note.source).toBe('template');
    expect(noteKeys()).toEqual([]);
  });

  it('falls back to the template on a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect((await coachNote(FACTS, getSettings())).source).toBe('template');
  });

  it('keeps the trimmed text from the AI reply', async () => {
    fetchMock.mockResolvedValue(completion({ ...GOOD, title: '  Check pieces  ' }));
    expect((await coachNote(FACTS, getSettings())).title).toBe('Check pieces');
  });
});
