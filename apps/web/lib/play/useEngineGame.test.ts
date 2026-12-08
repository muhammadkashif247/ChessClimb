import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEngineGame } from './useEngineGame';

const play = vi.fn();
vi.mock('@/lib/engine/engine', () => ({ getEngine: () => ({ play: (...args: unknown[]) => play(...args) }) }));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const opts = { startFen: START, userColor: 'white' as const, skill: 3, movetime: 100 };

// A reply the test resolves by hand, so it can land after a takeback or a resign.
function deferredReply() {
  let resolve!: (uci: string) => void;
  play.mockImplementationOnce(() => new Promise((r) => (resolve = (uci) => r({ uci }))));
  return (uci: string) => resolve(uci);
}

beforeEach(() => play.mockReset());

describe('useEngineGame', () => {
  it('plays the engine reply after the user moves', async () => {
    play.mockResolvedValueOnce({ uci: 'e7e5' });
    const { result } = renderHook(() => useEngineGame(opts));

    act(() => {
      expect(result.current.makeMove('e2e4')).toBe(true);
    });
    expect(result.current.game.status).toBe('engine');
    await waitFor(() => expect(result.current.game.moves_uci).toEqual(['e2e4', 'e7e5']));
    expect(result.current.game.status).toBe('you');
    expect(play).toHaveBeenCalledWith(expect.stringContaining(' b KQkq '), { skill: 3, movetime: 100 });
  });

  it('refuses a move when it is not the user turn or the move is illegal', () => {
    const { result } = renderHook(() => useEngineGame(opts));
    act(() => {
      expect(result.current.makeMove('e2e5')).toBe(false);
    });
    expect(result.current.game.moves_uci).toEqual([]);
  });

  it('drops an engine reply that arrives after a takeback', async () => {
    const reply = deferredReply();
    const { result } = renderHook(() => useEngineGame(opts));
    act(() => {
      result.current.makeMove('e2e4');
    });

    act(() => result.current.takeback());
    expect(result.current.game.moves_uci).toEqual([]);
    expect(result.current.game.status).toBe('you');

    await act(async () => reply('e7e5'));
    expect(result.current.game.moves_uci).toEqual([]);
  });

  it('drops an engine reply that arrives after a resign', async () => {
    const reply = deferredReply();
    const { result } = renderHook(() => useEngineGame(opts));
    act(() => {
      result.current.makeMove('e2e4');
    });

    act(() => result.current.resign());
    expect(result.current.game.outcome).toEqual({ result: '0-1', reason: 'resign' });

    await act(async () => reply('e7e5'));
    expect(result.current.game.moves_uci).toEqual(['e2e4']);
    expect(result.current.game.status).toBe('over');
  });

  it('shows an error when the engine fails, and retries on request', async () => {
    play.mockRejectedValueOnce(new Error('engine failed'));
    play.mockResolvedValueOnce({ uci: 'e7e5' });
    const { result } = renderHook(() => useEngineGame(opts));
    act(() => {
      result.current.makeMove('e2e4');
    });
    await waitFor(() => expect(result.current.error).toBe('The engine could not reply.'));

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.game.moves_uci).toEqual(['e2e4', 'e7e5']));
  });

  it('ends a game with a move limit as a draw once the user has made enough moves', async () => {
    play.mockResolvedValue({ uci: 'e7e5' });
    const { result } = renderHook(() => useEngineGame({ ...opts, moveLimit: 1 }));
    act(() => {
      result.current.makeMove('e2e4');
    });
    await waitFor(() => expect(result.current.game.status).toBe('over'));
    expect(result.current.game.outcome).toEqual({ result: '1/2-1/2', reason: 'move-limit' });
  });

  it('restores a resigned game as over, and the engine does not move', () => {
    const { result } = renderHook(() => useEngineGame({ ...opts, initialMoves: ['e2e4'], resigned: true }));
    expect(result.current.game.status).toBe('over');
    expect(result.current.game.outcome).toEqual({ result: '0-1', reason: 'resign' });
    expect(play).not.toHaveBeenCalled();
  });
});
