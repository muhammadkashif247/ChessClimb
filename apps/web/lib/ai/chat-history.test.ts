import { beforeEach, describe, expect, it } from 'vitest';
import { appendChat, CHAT_KEY, CHAT_STORED, loadChat, type ChatTurn } from './chat-history';

beforeEach(() => window.localStorage.clear());

describe('chat history', () => {
  it('keeps the last 50 turns and drops the oldest', () => {
    const turns: ChatTurn[] = Array.from({ length: 60 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `turn ${i}`,
    }));
    appendChat(turns);
    const kept = loadChat();
    expect(CHAT_STORED).toBe(50);
    expect(kept).toHaveLength(50);
    expect(kept[0].content).toBe('turn 10');
    expect(kept[49].content).toBe('turn 59');
  });

  it('caps across several appends, not only one', () => {
    for (let i = 0; i < 30; i++) appendChat([{ role: 'user', content: `q${i}` }, { role: 'assistant', content: `a${i}` }]);
    const kept = loadChat();
    expect(kept).toHaveLength(50);
    expect(kept[49].content).toBe('a29');
  });

  it('ignores stored entries that are not turns', () => {
    window.localStorage.setItem(CHAT_KEY, JSON.stringify([{ role: 'system', content: 'x' }, { role: 'user', content: 'ok' }, 3]));
    expect(loadChat()).toEqual([{ role: 'user', content: 'ok' }]);
  });
});
