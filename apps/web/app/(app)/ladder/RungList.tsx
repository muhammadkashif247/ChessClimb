import { ProgressBar } from '@/components/ProgressBar';
import { formatDate } from '@/lib/format';
import { rungPct } from '@/lib/progress';
import type { LadderResponse } from '@/lib/types';

const STATE_TEXT: Record<LadderResponse['rungs'][number]['state'], string> = {
  passed: '✓ Passed',
  current: 'Current',
  next: 'Next',
};

export function RungList({ ladder }: { ladder: LadderResponse }) {
  return (
    <ol aria-label="Rating rungs" className="flex flex-col gap-2">
      {ladder.rungs.map((rung) => {
        const current = rung.state === 'current';
        return (
          <li
            key={rung.rating}
            aria-current={current ? 'step' : undefined}
            className={`card flex flex-col gap-3 ${current ? 'border-accent' : ''} ${
              rung.state === 'passed' ? 'text-subtle' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-lg font-semibold tabular-nums">{rung.rating}</span>
              <span className={`text-sm ${current ? 'font-semibold text-accent' : ''}`}>
                {STATE_TEXT[rung.state]}
              </span>
            </div>
            {current &&
              (ladder.rating === null ? (
                <p className="text-sm text-subtle">Rating not available yet</p>
              ) : (
                <>
                  <ProgressBar
                    percent={rungPct(ladder.rating, ladder.start_rating, rung.rating)}
                    label={`Progress to ${rung.rating}`}
                  />
                  <p className="text-sm text-subtle">
                    {ladder.rating} of {rung.rating}, on this rung since {formatDate(ladder.started_at)}
                  </p>
                </>
              ))}
          </li>
        );
      })}
    </ol>
  );
}
