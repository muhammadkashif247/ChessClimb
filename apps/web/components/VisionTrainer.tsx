'use client';

import { useEffect, useState } from 'react';
import { Board } from './Board';
import {
  EMPTY_FEN,
  ROUND_SECONDS,
  pickSquare,
  resolveSide,
  saveBest,
  type Side,
  type SideChoice,
} from '@/lib/vision';

type Phase = 'ready' | 'playing' | 'done';

const CHOICES: { value: SideChoice; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'random', label: 'Random' },
];

// Empty board, one square named at a time. Right clicks score; wrong clicks show a red message.
export function VisionTrainer() {
  const [choice, setChoice] = useState<SideChoice>('white');
  const [hideCoords, setHideCoords] = useState(false);
  const [phase, setPhase] = useState<Phase>('ready');
  const [side, setSide] = useState<Side>('white');
  const [target, setTarget] = useState('e4');
  const [score, setScore] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [miss, setMiss] = useState<{ id: number } | null>(null);
  const [best, setBest] = useState(0);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => setSecondsLeft((n) => n - 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === 'playing' && secondsLeft <= 0) setPhase('done');
  }, [phase, secondsLeft]);

  // Only the finished round is saved, once per end.
  useEffect(() => {
    if (phase === 'done') setBest(saveBest(localStorage, side, score));
  }, [phase, side, score]);

  useEffect(() => {
    if (!miss) return;
    const id = setTimeout(() => setMiss(null), 500);
    return () => clearTimeout(id);
  }, [miss]);

  function start() {
    setSide(resolveSide(choice));
    setScore(0);
    setSecondsLeft(ROUND_SECONDS);
    setTarget(pickSquare(null));
    setMiss(null);
    setPhase('playing');
  }

  function onSquare(square: string) {
    if (phase !== 'playing') return;
    if (square === target) {
      setScore((n) => n + 1);
      setTarget((t) => pickSquare(t));
    } else {
      setMiss((m) => ({ id: (m?.id ?? 0) + 1 }));
    }
  }

  const orientation = phase === 'ready' ? (choice === 'black' ? 'black' : 'white') : side;

  if (phase === 'done') {
    return (
      <section aria-labelledby="vision-end" className="card-hero flex flex-col items-center gap-4 text-center">
        <h2 id="vision-end" className="text-h1 font-black">
          Round over
        </h2>
        <p className="text-xl">
          Score <span className="font-black tabular-nums">{score}</span> as {side === 'white' ? 'White' : 'Black'}
        </p>
        <p className="text-subtle">
          Best as {side === 'white' ? 'White' : 'Black'}: <span className="font-bold tabular-nums">{best}</span>
        </p>
        <button type="button" className="btn btn-primary" onClick={start}>
          Play again
        </button>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {phase === 'ready' ? (
        <section aria-labelledby="vision-setup" className="card flex flex-col gap-4">
          <h2 id="vision-setup" className="sr-only">
            Set up the round
          </h2>
          <div role="group" aria-label="Play as" className="flex flex-wrap gap-2">
            {CHOICES.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={choice === c.value}
                onClick={() => setChoice(c.value)}
                className={`btn ${choice === c.value ? 'border-accent bg-accent-soft text-accent' : ''}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={hideCoords} onChange={(e) => setHideCoords(e.target.checked)} />
            Hide coordinates
          </label>
          <button type="button" className="btn btn-primary w-fit" onClick={start}>
            Start ({ROUND_SECONDS} seconds)
          </button>
        </section>
      ) : (
        <div className="flex items-center justify-between font-bold tabular-nums">
          <span>Time {secondsLeft}s</span>
          <span>Score {score}</span>
        </div>
      )}

      <div className="flex min-h-[4.5rem] flex-col items-center justify-center text-center">
        {phase === 'playing' && (
          <p aria-live="polite" className="text-display font-black">
            {target}
          </p>
        )}
        {phase === 'playing' && miss && (
          <p key={miss.id} role="status" className="animate-shake font-bold text-danger">
            Not that square
          </p>
        )}
      </div>

      <Board
        fen={EMPTY_FEN}
        orientation={orientation}
        onMove={() => false}
        onSquareClick={onSquare}
        showCoordinates={!hideCoords}
      />
    </div>
  );
}
