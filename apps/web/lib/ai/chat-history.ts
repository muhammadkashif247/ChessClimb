// Coach chat history in localStorage `ccai:chat`: the last 50 turns are kept, the last 6 are sent.

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export const CHAT_KEY = 'ccai:chat';
export const CHAT_STORED = 50;

export function loadChat(): ChatTurn[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(CHAT_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is ChatTurn =>
        t !== null &&
        typeof t === 'object' &&
        ((t as ChatTurn).role === 'user' || (t as ChatTurn).role === 'assistant') &&
        typeof (t as ChatTurn).content === 'string',
    );
  } catch {
    return [];
  }
}

export function appendChat(turns: ChatTurn[]): void {
  const all = [...loadChat(), ...turns].slice(-CHAT_STORED);
  try {
    window.localStorage.setItem(CHAT_KEY, JSON.stringify(all));
  } catch {
    // Storage full: the chat still works for this session.
  }
}
