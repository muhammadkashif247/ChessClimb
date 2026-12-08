'use client';

import { Board } from './Board';
import { PuzzleStatus } from './PuzzleStatus';
import { ThemePicker } from './ThemePicker';
import { userColor } from '@/lib/puzzle-solve';
import { useTrainer, type TrainerSession } from './useTrainer';

export type { TrainerSession };

export function PuzzleTrainer({ session }: { session?: TrainerSession }) {
  const t = useTrainer(session);
  const { puzzle, solve } = t;
  const lastMove = puzzle && solve.next > 0 ? puzzle.moves[solve.next - 1] : null;
  const fen = solve.fen || puzzle?.fen || '';

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-4">
        {!session && <ThemePicker value={t.theme} disabled={t.loading} onChange={t.onTheme} />}
        {t.loading && (
          <p role="status" className="text-subtle">
            Loading puzzles…
          </p>
        )}
        {t.error && !t.loading && (
          <div role="alert" className="card flex flex-col gap-3">
            <p>{t.error}</p>
            <button type="button" className="btn w-fit" onClick={t.retry}>
              Try again
            </button>
          </div>
        )}
        {puzzle && (
          // The class is added once per miss, so the shake plays once.
          <div className={solve.status === 'failed' ? 'animate-shake' : undefined}>
            <Board fen={fen} orientation={userColor(puzzle)} onMove={t.onUserMove} lastMove={lastMove} />
          </div>
        )}
      </div>

      {puzzle && (
        <div className="flex flex-col gap-4">
          <PuzzleStatus
            puzzle={puzzle}
            solve={solve}
            result={t.result}
            rating={t.rating}
            streak={t.streak}
            solution={t.solution}
            offline={t.offline}
            loading={t.loading}
            nextLabel={t.nextLabel}
            onNext={t.onNext}
          />
          {session && solve.status !== 'playing' && session.renderAfter(puzzle, solve.status === 'solved')}
        </div>
      )}
    </div>
  );
}
