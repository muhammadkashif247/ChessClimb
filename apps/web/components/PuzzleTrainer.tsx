'use client';

import { useState } from 'react';
import { Board } from './Board';
import { PositionChat } from './PositionChat';
import { PuzzleHint } from './PuzzleHint';
import { PuzzleOrigin } from './PuzzleOrigin';
import { PuzzleStatus } from './PuzzleStatus';
import { PuzzleWhy } from './PuzzleWhy';
import { ThemePicker } from './ThemePicker';
import { Button, Notice } from '@/components/ui';
import { ratingBand } from '@/lib/review/facts';
import { applyUci } from '@/lib/chess';
import { userColor } from '@/lib/puzzle-solve';
import type { PuzzleSource } from '@/lib/offline';
import { useTrainer, type TrainerSession } from './useTrainer';

export type { TrainerSession };

// source: 'own' (your games) or 'library' (other players' games, extra practice).
// Left column: the board, then the hint and the status with Next under it. Right column: theme and explanations.
export function PuzzleTrainer({ source, session }: { source: PuzzleSource; session?: TrainerSession }) {
  const t = useTrainer(source, session);
  const { puzzle, solve } = t;
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const lastMove = puzzle && solve.next > 0 ? puzzle.moves[solve.next - 1] : null;
  const fen = solve.fen || puzzle?.fen || '';
  // The AI band comes from the user's game rating, not the puzzle's (spec 16 §1.4).
  const band = ratingBand(t.gameRating);
  const finished = solve.status !== 'playing';

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-4">
        {t.loading && (
          <p role="status" className="text-subtle">
            Loading puzzles…
          </p>
        )}
        {t.error && !t.loading && (
          <Notice tone="error" action={<Button onClick={t.retry}>Try again</Button>}>
            {t.error}
          </Notice>
        )}
        {puzzle?.origin && <PuzzleOrigin origin={puzzle.origin} finished={finished} />}
        {puzzle && (
          // The class is added once per miss, so the shake plays once.
          <div className={solve.status === 'failed' ? 'animate-shake' : undefined}>
            <Board
              fen={fen}
              orientation={userColor(puzzle)}
              onMove={t.onUserMove}
              lastMove={lastMove}
              highlight={hintSquare}
            />
          </div>
        )}
        {puzzle && (
          <PuzzleHint
            key={`${puzzle.id}:${solve.next}`}
            puzzle={puzzle}
            solve={solve}
            onHinted={t.onHinted}
            onSquare={setHintSquare}
            disabled={t.checking}
          />
        )}
        {puzzle && (
          <PuzzleStatus
            puzzle={puzzle}
            solve={solve}
            result={t.result}
            streak={t.streak}
            solution={t.solution}
            offline={t.offline}
            loading={t.loading}
            nextLabel={t.nextLabel}
            hinted={t.hinted}
            checking={t.checking}
            alsoGood={t.alsoGood}
            onNext={t.onNext}
            afterWrongFen={t.wrongUci ? applyUci(solve.fen, t.wrongUci) : null}
          />
        )}
      </div>

      <div className="flex flex-col gap-4">
        {!session && <ThemePicker source={source} value={t.theme} disabled={t.loading} onChange={t.onTheme} />}
        {puzzle && solve.status === 'failed' && t.wrongUci && (
          <PuzzleWhy key={t.wrongUci} puzzle={puzzle} fen={solve.fen} uci={t.wrongUci} solve={solve} band={band} />
        )}
        {puzzle && session && solve.status !== 'playing' && session.renderAfter(puzzle, solve.status === 'solved')}
        {puzzle && solve.status !== 'playing' && (
          <PositionChat fen={solve.fen} band={band} context={`Puzzle (themes: ${puzzle.themes.join(', ') || 'none'})`} />
        )}
      </div>
    </div>
  );
}
