'use client';

import { useEffect, useState } from 'react';
import { Board } from './Board';
import { Button, Section } from '@/components/ui';
import { NameSquareForm } from './vision/NameSquareForm';
import { VisionSetup } from './vision/VisionSetup';
import {
  EMPTY_FEN,
  ROUND_SECONDS,
  isSquareGuess,
  pickSquare,
  resolveSide,
  saveBest,
  type Side,
  type SideChoice,
  type VisionMode,
} from '@/lib/vision';

type Phase = 'ready' | 'playing' | 'done';

// Empty board, one square at a time. Find mode: click the named square. Name mode: type the highlighted one.
export function VisionTrainer() {
  const [mode, setMode] = useState<VisionMode>('find');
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
    if (phase === 'done') setBest(saveBest(localStorage, mode, side, score));
  }, [phase, mode, side, score]);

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

  // Right answers score and move on; wrong ones flash the miss message.
  function answer(right: boolean) {
    if (right) {
      setScore((n) => n + 1);
      setTarget((t) => pickSquare(t));
    } else {
      setMiss((m) => ({ id: (m?.id ?? 0) + 1 }));
    }
  }

  function onSquare(square: string) {
    if (phase === 'playing') answer(square === target);
  }

  function onGuess(input: string) {
    if (phase === 'playing') answer(isSquareGuess(input, target));
  }

  const orientation = phase === 'ready' ? (choice === 'black' ? 'black' : 'white') : side;
  // Name mode highlights the target through lastMove, with from and to on the same square.
  const naming = mode === 'name' && phase === 'playing';

  if (phase === 'done') {
    return (
      <Section title="Round over">
        <p className="text-lg text-ink">
          Score <span className="font-semibold tabular-nums">{score}</span> as {side === 'white' ? 'White' : 'Black'}
        </p>
        <p className="text-subtle">
          Best ({mode === 'find' ? 'Find the square' : 'Name the square'}) as {side === 'white' ? 'White' : 'Black'}:{' '}
          <span className="font-semibold tabular-nums">{best}</span>
        </p>
        <Button variant="primary" className="w-fit" onClick={start}>
          Play again
        </Button>
      </Section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {phase === 'ready' ? (
        <VisionSetup
          mode={mode}
          onMode={setMode}
          choice={choice}
          onChoice={setChoice}
          hideCoords={hideCoords}
          onHideCoords={setHideCoords}
          onStart={start}
        />
      ) : (
        <div className="flex items-center justify-between font-semibold tabular-nums">
          <span>Time {secondsLeft}s</span>
          <span>Score {score}</span>
        </div>
      )}

      <div className="flex min-h-[4.5rem] flex-col items-center justify-center text-center">
        {phase === 'playing' && mode === 'find' && (
          <p aria-live="polite" className="text-display">
            {target}
          </p>
        )}
        {naming && <NameSquareForm onGuess={onGuess} />}
        {phase === 'playing' && miss && (
          <p key={miss.id} role="status" className="animate-shake font-semibold text-danger">
            Not that square
          </p>
        )}
      </div>

      <Board
        fen={EMPTY_FEN}
        orientation={orientation}
        onMove={() => false}
        lastMove={naming ? `${target}${target}` : null}
        onSquareClick={mode === 'find' ? onSquare : undefined}
        showCoordinates={!hideCoords}
      />
    </div>
  );
}
