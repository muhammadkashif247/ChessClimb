import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HintSteps } from '@/lib/puzzle-hints';
import { HINT_MAX, hintSentence, passesHintChecks } from './hint';
import { saveSettings } from './settings';

const steps: HintSteps = {
  idea: 'Idea: back-rank mate.',
  where: 'Move your rook on a1.',
  san: 'Ra8#',
  piece: 'rook',
  square: 'a1',
  themes: ['backRankMate'],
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

describe('passesHintChecks', () => {
  it('allows the piece square but no destination move', () => {
    expect(passesHintChecks('Look at the back rank with your rook on a1.', 'a1')).toBe(true);
    expect(passesHintChecks('Play Ra8 to mate.', 'a1')).toBe(false);
    expect(passesHintChecks('Move the rook to a8.', 'a1')).toBe(false);
  });

  it('caps the length', () => {
    expect(passesHintChecks('x'.repeat(HINT_MAX + 1), 'a1')).toBe(false);
  });

  it('rejects an empty or blank hint', () => {
    expect(passesHintChecks('', 'a1')).toBe(false);
    expect(passesHintChecks('   ', 'a1')).toBe(false);
  });
});

describe('hintSentence (grounded kind)', () => {
  it('uses the engine-free template with no key and makes no request', async () => {
    const result = await hintSentence(steps, '400-600');
    expect(result).toEqual({ text: 'Idea: back-rank mate. Move your rook on a1.', source: 'template' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the AI sentence when it is valid, and caches it', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue(aiReply({ hint: 'Their king is boxed in; your rook on a1 can reach the back rank.' }));
    const first = await hintSentence(steps, '400-600');
    expect(first.source).toBe('ai');
    const second = await hintSentence(steps, '400-600');
    expect(second.source).toBe('ai');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the template when the AI names a destination move', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue(aiReply({ hint: 'Play Ra8 for mate.' }));
    expect((await hintSentence(steps, '400-600')).source).toBe('template');
  });

  it('falls back to the template when the provider fails', async () => {
    saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
    fetchMock.mockResolvedValue({ status: 503, ok: false, text: async () => 'down' });
    expect((await hintSentence(steps, '400-600')).source).toBe('template');
  });
});
