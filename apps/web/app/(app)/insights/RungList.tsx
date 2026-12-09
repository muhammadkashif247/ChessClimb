import { ProgressBar } from '@/components/ProgressBar';
import { Badge, ListRow } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { rungFloorPct } from '@/lib/progress';
import type { LadderResponse } from '@/lib/types';

type Rung = LadderResponse['rungs'][number];

const UPCOMING_SHOWN = 3;

function Current({ ladder, rung }: { ladder: LadderResponse; rung: Rung }) {
  return (
    <li aria-current="step" className="flex flex-col gap-2 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold tabular-nums text-ink">{rung.rating}</span>
        <Badge tone="accent">Current</Badge>
      </div>
      {ladder.rating === null ? (
        <p className="text-sm text-subtle">Rating not available yet</p>
      ) : (
        <>
          <ProgressBar percent={rungFloorPct(ladder.rating, rung.rating)} label={`Progress to ${rung.rating}`} />
          <p className="text-sm text-subtle">
            You are at {ladder.rating}. On this target since {formatDate(ladder.started_at)}.
          </p>
        </>
      )}
    </li>
  );
}

// Passed targets fold into one line, the current one is shown with its bar, and the next few are listed.
export function RungList({ ladder }: { ladder: LadderResponse }) {
  const passed = ladder.rungs.filter((r) => r.state === 'passed');
  const current = ladder.rungs.find((r) => r.state === 'current');
  const upcoming = ladder.rungs.filter((r) => r.state === 'next');
  const shown = upcoming.slice(0, UPCOMING_SHOWN);
  const more = upcoming.length - shown.length;

  return (
    <ul className="flex flex-col divide-y divide-line">
      {passed.length > 0 && (
        <li>
          <ListRow
            title={`${passed.length} ${passed.length === 1 ? 'target' : 'targets'} passed`}
            meta={passed.map((r) => r.rating).join(' · ')}
          />
        </li>
      )}
      {current && <Current ladder={ladder} rung={current} />}
      {shown.map((rung) => (
        <li key={rung.rating}>
          <ListRow title={String(rung.rating)} meta="Next" />
        </li>
      ))}
      {more > 0 && (
        <li className="py-3 text-sm text-subtle">
          +{more} more
        </li>
      )}
    </ul>
  );
}
