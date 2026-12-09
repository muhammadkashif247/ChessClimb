import { ProgressBar } from '@/components/ProgressBar';
import { rungFloorPct } from '@/lib/progress';
import type { LadderResponse } from '@/lib/types';

// The next target in plain words: the target rating, how far to go, and a bar.
export function TargetLine({ ladder }: { ladder: LadderResponse | null }) {
  if (!ladder) return <p className="text-subtle">Your target rating appears once your games are synced.</p>;
  if (ladder.rating === null) return <p className="text-subtle">Target rating: {ladder.target}</p>;
  const toGo = Math.max(0, ladder.target - ladder.rating);
  return (
    <div className="flex flex-col gap-2">
      <p>
        <span className="font-semibold text-ink">Target rating {ladder.target}</span>
        <span className="text-subtle"> · {toGo} to go</span>
      </p>
      <ProgressBar percent={rungFloorPct(ladder.rating, ladder.target)} label={`Progress to ${ladder.target}`} />
    </div>
  );
}
