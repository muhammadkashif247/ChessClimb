'use client';

import { useEffect, useReducer, useState } from 'react';
import { clientApi } from '@/lib/client-api';
import { isUserTurn } from '@/lib/puzzle-solve';
import { IDLE_RUSH, browserStore, readBest, rushReducer, saveBest, type RushMode } from '@/lib/rush';
import type { Puzzle } from '@/lib/types';
import { ModePicker } from './ModePicker';
import { RushEnd } from './RushEnd';
import { RushPlay } from './RushPlay';

// Pause before the setup move and the opponent's replies, so the user sees the last move (as in the trainer).
const REPLY_DELAY_MS = 600;
const TICK_MS = 250;

// Owns the run: loads the puzzles, drives the clock and the opponent's replies, and saves the best score.
export function RushClient() {
  const [state, dispatch] = useReducer(rushReducer, IDLE_RUSH);
  const [busy, setBusy] = useState<RushMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = state.queue[0];
  const autoDue = state.phase === 'playing' && !!current && state.solve.status === 'playing' && !isUserTurn(current, state.solve);

  async function start(mode: RushMode) {
    setBusy(mode);
    setError(null);
    try {
      const res = await clientApi<{ items: Puzzle[] }>('/puzzles/rush');
      if (res.items.length === 0) throw new Error('No puzzles yet. Sync and analyse more games.');
      dispatch({ type: 'start', mode, items: res.items, best: readBest(browserStore(), mode), now: Date.now() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Puzzles could not load.');
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    if (state.phase !== 'playing') return;
    const id = window.setInterval(() => dispatch({ type: 'tick', now: Date.now() }), TICK_MS);
    return () => window.clearInterval(id);
  }, [state.phase]);

  useEffect(() => {
    if (!autoDue) return;
    const id = window.setTimeout(() => dispatch({ type: 'auto' }), REPLY_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [autoDue, state.solve]);

  useEffect(() => {
    if (state.phase === 'ended') saveBest(browserStore(), state.mode, state.solved);
  }, [state.phase, state.mode, state.solved]);

  function onMove(uci: string): boolean {
    if (!current || !isUserTurn(current, state.solve)) return false;
    dispatch({ type: 'move', uci });
    return true;
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="card text-danger-edge">
          {error}
        </p>
      )}
      {state.phase === 'idle' && <ModePicker busy={busy} onStart={start} />}
      {state.phase === 'playing' && <RushPlay state={state} onMove={onMove} />}
      {state.phase === 'ended' && <RushEnd state={state} busy={busy !== null} onAgain={() => start(state.mode)} />}
    </div>
  );
}
