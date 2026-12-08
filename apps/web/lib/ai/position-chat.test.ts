import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { askPosition, mentionedMove, templateText, positionFacts, type HistoryTurn } from './position-chat';
import { saveSettings } from './settings';

const { evaluate } = vi.hoisted(() => ({ evaluate: vi.fn() }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => ({ evaluate }) }));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BAND = '400-600';
const CONTEXT = 'Move 0 of your game vs Opp';

// Start: white is best with Nf3 (+0.3). After e4 black is to move and the engine gives +1.5 for black (Nc6).
function fakeEval(fen: string): Eval {
  if (fen.split(' ')[1] === 'w') return { best_uci: 'g1f3', cp: 30, mate: null, pv_uci: ['g1f3', 'b8c6'] };
  return { best_uci: 'b8c6', cp: 150, mate: null, pv_uci: ['b8c6'] };
}

function completion(content: string) {
  return { status: 200, ok: true, text: async () => JSON.stringify({ choices: [{ message: { content } }] }) };
}

const ask = (question: string, fen = START) => askPosition({ fen, band: BAND, context: CONTEXT, history: [], question });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  saveSettings({ provider: 'groq', key: 'gsk_test', model: 'openai/gpt-oss-20b' });
  evaluate.mockImplementation(async (fen: string) => fakeEval(fen));
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('mentionedMove', () => {
  it('returns the first token that is legal in the position, as chess.js spells it', () => {
    expect(mentionedMove(START, 'Is Nf3 better than e4?')).toBe('Nf3');
    expect(mentionedMove(START, 'what about e4')).toBe('e4');
  });

  it('returns null when no token is a legal move', () => {
    expect(mentionedMove(START, 'Qh5 or Ke9?')).toBeNull();
    expect(mentionedMove(START, 'What is the plan here?')).toBeNull();
  });
});

describe('askPosition', () => {
  it('uses a valid AI reply and labels it ai', async () => {
    fetchMock.mockResolvedValue(completion('Develop with Nf3 and keep the centre.'));
    const answer = await ask('What is the plan here?');
    expect(answer).toEqual({ text: 'Develop with Nf3 and keep the centre.', source: 'ai', notice: null });
  });

  it('replaces a reply that names a move the engine did not list with the template', async () => {
    fetchMock.mockResolvedValue(completion('Just play Qh5 and win.'));
    const answer = await ask('What is the plan here?');
    expect(answer.source).toBe('engine');
    expect(answer.text).toBe("The engine's best move here is Nf3 (+0.3).");
  });

  it('gives the engine template with the facts and no fetch when there is no key', async () => {
    window.localStorage.clear();
    const answer = await ask('What is the plan here?');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(answer).toEqual({ text: "The engine's best move here is Nf3 (+0.3).", source: 'engine', notice: null });
  });

  it('gives the template with a notice when the provider fails', async () => {
    fetchMock.mockResolvedValue({ status: 429, ok: false, text: async () => 'busy' });
    const answer = await ask('What is the plan here?');
    expect(answer.source).toBe('engine');
    expect(answer.notice).toBe('Your AI provider is busy or out of quota. Try again later.');
  });

  it('sends only to the provider origin', async () => {
    fetchMock.mockResolvedValue(completion('Play Nf3.'));
    await ask('What is the plan here?');
    expect(String(fetchMock.mock.calls[0][0]).startsWith('https://api.groq.com/')).toBe(true);
  });

  it('accepts a reply that names the asked move and its engine reply line', async () => {
    fetchMock.mockResolvedValue(completion('After e4 the engine answers Nc6.'));
    const answer = await ask('Is e4 fine?');
    expect(answer.source).toBe('ai');
  });
});

describe('positionFacts and templateText', () => {
  it('adds the asked move, its reply line and the win drop when a legal move is asked', async () => {
    const facts = await positionFacts(START, 'e4');
    expect(facts.asked).toMatchObject({ san: 'e4', reply_san: ['Nc6'], eval_after: '+1.5' });
    expect(facts.asked?.win_drop).toBeGreaterThan(0);
    expect(templateText(facts)).toMatch(/^The engine's best move here is Nf3 \(\+0\.3\)\. e4 loses about \d+% winning chances\. The engine answers Nc6\.$/);
  });

  it('gives only the base facts when no move is asked', async () => {
    const facts = await positionFacts(START, null);
    expect(facts).toEqual({ best_san: 'Nf3', eval: '+0.3', pv_san: ['Nf3', 'Nc6'] });
  });

  it('evaluates the position once without an asked move, and twice with one', async () => {
    await positionFacts(START, null);
    expect(evaluate).toHaveBeenCalledTimes(1);
    evaluate.mockClear();
    await positionFacts(START, 'e4');
    expect(evaluate).toHaveBeenCalledTimes(2);
  });

  it('clamps a negative win drop to 0 and says the move keeps your chances', async () => {
    evaluate
      .mockResolvedValueOnce({ best_uci: 'g1f3', cp: 0, mate: null, pv_uci: ['g1f3'] })
      .mockResolvedValueOnce({ best_uci: 'b8c6', cp: -300, mate: null, pv_uci: [] });
    const facts = await positionFacts(START, 'e4');
    expect(facts.asked?.win_drop).toBe(0);
    expect(templateText(facts)).toMatch(/ e4 keeps your chances\.$/);
  });

  it('keeps the template wording for a positive drop', () => {
    const text = templateText({
      best_san: 'Nf3',
      eval: '+0.3',
      pv_san: [],
      asked: { san: 'h4', eval_after: '-1.0', reply_san: [], win_drop: 12 },
    });
    expect(text).toBe("The engine's best move here is Nf3 (+0.3). h4 loses about 12% winning chances.");
  });

  it('sends only the last 4 history messages, each cut to 600 characters', async () => {
    fetchMock.mockResolvedValue(completion('Play Nf3.'));
    const history: HistoryTurn[] = Array.from({ length: 6 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      content: `turn ${i} ${'x'.repeat(700)}`,
    }));
    await askPosition({ fen: START, band: BAND, context: CONTEXT, history, question: 'What is the plan here?' });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    const sent = body.messages.slice(1, -1);
    expect(sent).toHaveLength(4);
    expect(sent.every((m: { content: string }) => m.content.length === 600)).toBe(true);
    expect(sent[0].content.startsWith('turn 2 ')).toBe(true);
  });
});
