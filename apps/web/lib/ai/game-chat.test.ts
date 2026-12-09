import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import type { LiveMove } from '@/lib/review/types';
import { analysisWith } from '@/app/(app)/review/[id]/review-fixture';
import { askGame, gameFacts, numberedSans } from './game-chat';
import { saveSettings } from './settings';

const { evaluate } = vi.hoisted(() => ({ evaluate: vi.fn() }));
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => ({ evaluate }) }));

// Start: white is best with Nf3 (+0.3). After e4 black is to move and the engine gives +1.5 for black (Nc6).
function fakeEval(fen: string): Eval {
  if (fen.split(' ')[1] === 'w') return { best_uci: 'g1f3', cp: 30, mate: null, pv_uci: ['g1f3', 'b8c6'] };
  return { best_uci: 'b8c6', cp: 150, mate: null, pv_uci: ['b8c6'] };
}

function completion(content: string) {
  return {
    status: 200,
    ok: true,
    text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
  };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  saveSettings({
    provider: 'groq',
    key: 'gsk_test',
    model: 'openai/gpt-oss-20b',
  });
  evaluate.mockImplementation(async (fen: string) => fakeEval(fen));
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

// A game where the user (white) makes 20 blunders with win drops 1..20, plus one good move per turn.
function manyErrors() {
  const base = analysisWith();
  const moves: LiveMove[] = Array.from({ length: 40 }, (_, i) => {
    const mine = i % 2 === 0;
    const drop = i / 2 + 1;
    return {
      ...base.moves[0],
      ply: i,
      side: mine ? 'white' : 'black',
      played_san: `M${i}`,
      best_san: `B${i}`,
      pv_san: [`P${i}a`, `P${i}b`, `P${i}c`, `P${i}d`, `P${i}e`],
      win_before: 90,
      win_after: 90 - drop,
      label: mine ? 'blunder' : 'good',
    };
  });
  return { ...base, moves, sans: moves.map((m) => m.played_san) };
}

describe('gameFacts', () => {
  it('numbers the whole game as SAN', () => {
    expect(gameFacts(analysisWith()).game_sans).toBe('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6');
    expect(numberedSans(['e4', 'e5', 'Nf3'])).toBe('1. e4 e5 2. Nf3');
  });

  it('lists the 12 worst user errors by win drop, biggest first', () => {
    const { worst_errors } = gameFacts(manyErrors());
    expect(worst_errors).toHaveLength(12);
    expect(worst_errors[0]).toMatchObject({
      move: 20,
      played_san: 'M38',
      best_san: 'B38',
      win_drop: 20,
    });
    expect(worst_errors[11].win_drop).toBe(9);
    expect(worst_errors[0].best_line).toEqual(['P38a', 'P38b', 'P38c', 'P38d']);
  });

  it('gives the user’s label counts, accuracies, key moments and eval text for the errors', () => {
    const facts = gameFacts(analysisWith());
    expect(facts.you).toBe('white');
    expect(facts.your_labels).toMatchObject({
      mistake: 1,
      blunder: 1,
      good: 1,
    });
    expect(facts.accuracy.white).toBe(80);
    expect(facts.key_moments).toHaveLength(3);
    expect(facts.key_moments[0]).toEqual(
      expect.objectContaining({
        move: expect.any(Number),
        san: expect.any(String),
      }),
    );
    expect(facts.worst_errors.map((e) => e.played_san)).toEqual(['Nf3', 'Bc4']);
    expect(facts.worst_errors[1]).toMatchObject({
      best_san: 'd4',
      eval_before: '+0.2',
      eval_after: '-2.0',
    });
  });
});

describe('askGame', () => {
  const current = 0;
  const ask = (question: string) =>
    askGame({
      analysis: analysisWith(),
      current,
      band: '400-600',
      history: [],
      question,
    });

  it('uses a valid AI reply and labels it ai', async () => {
    fetchMock.mockResolvedValue(completion('Your worst move was Bc4 on move 3.'));
    expect(await ask('Where did I go wrong?')).toEqual({
      text: 'Your worst move was Bc4 on move 3.',
      source: 'ai',
      notice: null,
      discarded: false,
    });
  });

  it('sends the game and board facts with the question, and the last 6 history turns', async () => {
    fetchMock.mockResolvedValue(completion('Play Nf3.'));
    const history = Array.from({ length: 8 }, (_, i) => ({
      role: 'user' as const,
      content: `q${i}`,
    }));
    await askGame({
      analysis: analysisWith(),
      current,
      band: '400-600',
      history,
      question: 'What now?',
    });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.messages).toHaveLength(1 + 6 + 1);
    const user = body.messages.at(-1).content as string;
    expect(user).toContain('Game facts: {');
    expect(user).toContain('Board facts: {');
    expect(user).toContain('Question: What now?');
  });

  it('replaces a reply that names a move outside the facts with the engine template', async () => {
    fetchMock.mockResolvedValue(completion('Just play Qh5 and win.'));
    const answer = await ask('What now?');
    expect(answer).toEqual({
      text: "The engine's best move here is Nf3 (+0.3).",
      source: 'engine',
      notice: null,
      discarded: true,
    });
  });

  it('discards an advised move that is in the game but not in the facts, and flags it', async () => {
    // Nf6 is the game's last move: not a cited error, key moment or board move, and the question does not name it.
    fetchMock.mockResolvedValue(completion('You should have played Nf6 instead.'));
    const answer = await ask('Where did I go wrong?');
    expect(answer).toEqual({
      text: "The engine's best move here is Nf3 (+0.3).",
      source: 'engine',
      notice: null,
      discarded: true,
    });
  });

  it('allows a game move the question itself names', async () => {
    fetchMock.mockResolvedValue(completion('Nf6 was a sound developing move.'));
    expect(await ask('Was Nf6 sound?')).toMatchObject({ source: 'ai', discarded: false });
  });

  it('accepts a move from the game’s own SANs', async () => {
    fetchMock.mockResolvedValue(completion('In this game you played Bc4 and it cost you.'));
    expect((await ask('Why was Bc4 bad?')).source).toBe('ai');
  });

  it('gives the engine template with no notice and no fetch when there is no key', async () => {
    window.localStorage.clear();
    const answer = await ask('Where did I go wrong?');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(answer).toEqual({
      text: "The engine's best move here is Nf3 (+0.3).",
      source: 'engine',
      notice: null,
      discarded: false,
    });
  });

  it('gives the template with the provider notice when the provider fails', async () => {
    fetchMock.mockResolvedValue({
      status: 429,
      ok: false,
      text: async () => 'busy',
    });
    const answer = await ask('Where did I go wrong?');
    expect(answer.source).toBe('engine');
    expect(answer.notice).toBe('Your AI provider is busy or out of quota. Try again later.');
    expect(answer.discarded).toBe(false);
  });

  it('sends only to the provider origin', async () => {
    fetchMock.mockResolvedValue(completion('Play Nf3.'));
    await ask('Where did I go wrong?');
    expect(String(fetchMock.mock.calls[0][0]).startsWith('https://api.groq.com/')).toBe(true);
  });
});
