'use client';

import { useEffect, useState } from 'react';
import type { LiveMove } from '@/lib/review/types';
import { moveSentence } from '@/lib/review/walkthrough';

export const STEP_MS = 2500;

type Props = {
  // The position on the board. The move explained is the one that led here (ply current - 1).
  current: number;
  last: number;
  move?: LiveMove;
  complete: boolean;
  // Must be a stable function: the timer restarts whenever it changes.
  go: (ply: number) => void;
};

// Toggle for the coach walkthrough: one sentence per move under the board, with Play/Pause.
export function Walkthrough({ current, last, move, complete, go }: Props) {
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const running = on && playing && current < last;

  // Reaching the last position stops autoplay, so a later Prev does not restart it.
  useEffect(() => {
    if (current >= last) setPlaying(false);
  }, [current, last]);

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => go(current + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [running, current, go]);

  function toggleOn() {
    setOn((v) => !v);
    setPlaying(false);
  }

  function togglePlay() {
    if (running) {
      setPlaying(false);
      return;
    }
    if (current >= last) go(0);
    setPlaying(true);
  }

  let sentence: string;
  if (current === 0) sentence = 'Press Play or Next to start the walkthrough.';
  else if (move) sentence = moveSentence(move);
  else sentence = complete ? 'No analysis for this move.' : 'Analysing this move…';

  return (
    <div className="flex flex-col gap-3">
      <button type="button" aria-pressed={on} className="btn self-start" onClick={toggleOn}>
        Walk through the game
      </button>
      {on && (
        <div className="card flex flex-col gap-3">
          <p aria-live="polite">{sentence}</p>
          <div>
            <button type="button" className="btn btn-primary" onClick={togglePlay}>
              {running ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
