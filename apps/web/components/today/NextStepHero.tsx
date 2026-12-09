import { ProgressBar } from '@/components/ProgressBar';
import { SyncNowButton } from '@/app/(app)/today/SyncNowButton';
import { Button, Section } from '@/components/ui';
import { itemHref, rungFloorPct } from '@/lib/progress';
import type { LadderResponse, PlanItem } from '@/lib/types';

const EXTERNAL = /^https?:\/\//;

type Props = {
  ladder: LadderResponse | null;
  next: PlanItem | null;
  welcomeBack: boolean;
};

// A short verb phrase for the button. The plan row already names the item, so the label must not repeat it.
function startLabel(item: PlanItem): string {
  if (item.kind === 'puzzles') return 'Start: Fix your mistakes';
  if (item.kind === 'review') return 'Start: Review your last game';
  return 'Start your next step';
}

// The one thing to watch today: rating now, the next target, and the single primary Start button.
export function NextStepHero({ ladder, next, welcomeBack }: Props) {
  const rating = ladder?.rating ?? null;
  const href = next ? itemHref(next) : undefined;
  const external = href !== undefined && EXTERNAL.test(href);

  return (
    <Section title="Next target">
      {welcomeBack && <p className="font-semibold text-ink">Welcome back! Here&apos;s a 5-minute restart.</p>}

      {ladder && rating !== null ? (
        <>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-display tabular-nums text-ink">
              {rating} → {ladder.target}
            </span>
            <span className="text-subtle">· {Math.max(0, ladder.target - rating)} to go</span>
          </p>
          <ProgressBar percent={rungFloorPct(rating, ladder.target)} label={`Progress to ${ladder.target}`} />
          {next && href && (
            <Button variant="primary" block href={href} external={external}>
              {startLabel(next)}
            </Button>
          )}
          <div>
            <SyncNowButton variant="ghost" />
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold text-ink">Sync your games to see your target</p>
          <p className="text-subtle">Your rating appears once your games are synced.</p>
          <SyncNowButton />
        </>
      )}
    </Section>
  );
}
