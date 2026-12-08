import Link from 'next/link';
import { CountUp } from '@/components/CountUp';
import { ProgressBar } from '@/components/ProgressBar';
import { SyncNowButton } from '@/app/(app)/today/SyncNowButton';
import { itemHref, rungFloorPct } from '@/lib/progress';
import type { LadderResponse, PlanItem } from '@/lib/types';

const EXTERNAL = /^https?:\/\//;

type Props = {
  ladder: LadderResponse | null;
  next: PlanItem | null;
  welcomeBack: boolean;
};

// The one big thing to do today: rating, progress up the rung, and the Start button.
export function NextStepHero({ ladder, next, welcomeBack }: Props) {
  const rating = ladder?.rating ?? null;
  const href = next ? itemHref(next) : undefined;

  return (
    <section aria-label="Next step" className="card-hero flex flex-col gap-4">
      <p className="text-overline uppercase text-faint">{ladder ? ladder.time_class : 'Next step'}</p>
      {welcomeBack && <p className="font-semibold">Welcome back! Here&apos;s a 5-minute restart.</p>}

      {ladder && rating !== null ? (
        <>
          <p className="flex flex-wrap items-baseline gap-3">
            <span className="text-display tabular-nums">
              <CountUp to={rating} />
            </span>
            <span className="text-2xl font-bold text-subtle">→ {ladder.target}</span>
          </p>
          <ProgressBar percent={rungFloorPct(rating, ladder.target)} label={`Progress to ${ladder.target}`} />
          <p className="text-subtle">
            {Math.max(0, ladder.target - rating)} points to {ladder.target}
          </p>
          {next &&
            href &&
            (EXTERNAL.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full">
                Start: {next.title}
              </a>
            ) : (
              <Link href={href} className="btn btn-primary w-full">
                Start: {next.title}
              </Link>
            ))}
          <div className="flex flex-wrap items-center gap-4">
            <SyncNowButton variant="ghost" />
            <Link href="/ladder" className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
              View ladder
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="text-lg font-semibold">Sync your games to see your rung</p>
          <p className="text-subtle">Your rating appears once your games are synced.</p>
          <SyncNowButton />
        </>
      )}
    </section>
  );
}
