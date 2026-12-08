import { ProgressBar } from '@/components/ProgressBar';
import { formatDate } from '@/lib/format';
import { rungPct } from '@/lib/progress';
import type { LadderResponse } from '@/lib/types';
import { RungCelebration } from './RungCelebration';

type Rung = LadderResponse['rungs'][number];

const UPCOMING_SHOWN = 3;

function Passed({ rungs }: { rungs: Rung[] }) {
  return (
    <details className="card">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-gold-ink">
        {rungs.length} {rungs.length === 1 ? 'rung' : 'rungs'} passed
      </summary>
      <ul className="mt-3 flex flex-wrap gap-2">
        {rungs.map((rung) => (
          <li key={rung.rating} className="rounded-full bg-surface-2 px-3 py-1 text-sm tabular-nums text-subtle">
            {rung.rating} ✓
          </li>
        ))}
      </ul>
    </details>
  );
}

function Current({ ladder, rung }: { ladder: LadderResponse; rung: Rung }) {
  return (
    <li aria-current="step" className="card-hero flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-display tabular-nums">{rung.rating}</span>
        <span className="text-sm font-semibold text-accent">Current</span>
      </div>
      {ladder.rating === null ? (
        <p className="text-sm text-subtle">Rating not available yet</p>
      ) : (
        <>
          <ProgressBar percent={rungPct(ladder.rating, ladder.start_rating, rung.rating)} label={`Progress to ${rung.rating}`} />
          <p className="text-sm text-subtle">
            {ladder.rating} of {rung.rating}, on this rung since {formatDate(ladder.started_at)}
          </p>
        </>
      )}
    </li>
  );
}

// Passed rungs fold away, the current rung is the hero, the next few are muted and the rest are counted.
export function RungList({ ladder }: { ladder: LadderResponse }) {
  const passed = ladder.rungs.filter((r) => r.state === 'passed');
  const current = ladder.rungs.find((r) => r.state === 'current');
  const upcoming = ladder.rungs.filter((r) => r.state === 'next');
  const shown = upcoming.slice(0, UPCOMING_SHOWN);
  const more = upcoming.length - shown.length;

  return (
    <div className="flex flex-col gap-3">
      <RungCelebration rating={ladder.rating} />
      <ol aria-label="Rating rungs" className="flex flex-col gap-3">
        {passed.length > 0 && (
          <li>
            <Passed rungs={passed} />
          </li>
        )}
        {current && <Current ladder={ladder} rung={current} />}
        {shown.map((rung) => (
          <li key={rung.rating} className="card flex items-center justify-between gap-3 bg-surface-3 text-subtle">
            <span className="text-lg font-semibold tabular-nums">{rung.rating}</span>
            <span className="text-sm">Next</span>
          </li>
        ))}
        {more > 0 && <li className="text-sm text-subtle">+{more} more</li>}
      </ol>
    </div>
  );
}
