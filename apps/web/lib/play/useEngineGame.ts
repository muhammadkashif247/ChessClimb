'use client';

import { useEffect, useState } from 'react';
import { applyUci, sideToMove } from '@/lib/chess';
import { getEngine } from '@/lib/engine/engine';
import { outcomeOf, replay, takebackMoves, type Color, type MoveLimit, type Outcome } from './game';

export type Status = 'you' | 'engine' | 'over';
export type GameState = { fen: string; moves_uci: string[]; status: Status; outcome: Outcome | null };

export type EngineGameOptions = {
  startFen: string;
  userColor: Color;
  skill: number;
  movetime: number;
  // Ends the game as a draw once the user has made this many moves (endgame practice).
  moveLimit?: number;
  // Resumes a saved game from its moves.
  initialMoves?: string[];
  // A saved game the user resigned: it stays over, so the engine never moves in it.
  resigned?: boolean;
};

// The state for a move list. Whose turn it is comes from the position, so a reload resumes correctly.
function stateFor(startFen: string, moves: string[], userColor: Color, limit?: MoveLimit): GameState {
  const fen = replay(startFen, moves)?.fen() ?? startFen;
  const outcome = outcomeOf(startFen, moves, limit);
  const status: Status = outcome ? 'over' : sideToMove(fen) === userColor ? 'you' : 'engine';
  return { fen, moves_uci: moves, status, outcome };
}

// The user resigned: the computer wins. The game is over.
export function resignOutcome(userColor: Color): Outcome {
  return { result: userColor === 'white' ? '0-1' : '1-0', reason: 'resign' };
}

// One game against the engine from a start FEN. The engine replies whenever it is its turn.
// A reply that arrives after a takeback, resign, restart or unmount is dropped by the effect cleanup.
export function useEngineGame(opts: EngineGameOptions) {
  const { startFen, userColor, skill, movetime, moveLimit, initialMoves, resigned } = opts;
  const limit = moveLimit === undefined ? undefined : { userColor, max: moveLimit };
  const [game, setGame] = useState<GameState>(() => {
    const state = stateFor(startFen, initialMoves ?? [], userColor, limit);
    return resigned && state.status !== 'over' ? { ...state, status: 'over', outcome: resignOutcome(userColor) } : state;
  });
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (game.status !== 'engine') return;
    let live = true;
    const { fen, moves_uci: moves } = game;
    getEngine()
      .play(fen, { skill, movetime })
      .then(({ uci }) => {
        if (!live) return;
        if (applyUci(fen, uci) === null) throw new Error('illegal engine move');
        setGame(stateFor(startFen, [...moves, uci], userColor, limit));
      })
      .catch(() => {
        if (live) setError('The engine could not reply.');
      });
    return () => {
      live = false;
    };
    // limit is rebuilt each render, so the scalar moveLimit stands in for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, attempt, startFen, userColor, skill, movetime, moveLimit]);

  // Returns false for an illegal move or when it is not the user's turn.
  function makeMove(uci: string): boolean {
    if (game.status !== 'you' || applyUci(game.fen, uci) === null) return false;
    setError(null);
    setGame(stateFor(startFen, [...game.moves_uci, uci], userColor, limit));
    return true;
  }

  // Undoes the user's last move and the reply, also while the engine is still thinking (its reply is then dropped).
  // Nothing happens when the user has not moved yet.
  function takeback(): void {
    const kept = takebackMoves(startFen, game.moves_uci, userColor);
    if (kept.length === game.moves_uci.length) return;
    setError(null);
    setGame(stateFor(startFen, kept, userColor, limit));
  }

  function resign(): void {
    if (game.status === 'over') return;
    setGame({ ...game, status: 'over', outcome: resignOutcome(userColor) });
  }

  // Asks the engine again after it failed to reply.
  function retry(): void {
    setError(null);
    setAttempt((n) => n + 1);
  }

  const canTakeback = takebackMoves(startFen, game.moves_uci, userColor).length < game.moves_uci.length;

  return { game, error, canTakeback, makeMove, takeback, resign, retry };
}
