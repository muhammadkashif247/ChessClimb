import Link from 'next/link';
import { AnalysingNote } from '@/components/AnalysingNote';
import { PlanList } from '@/components/PlanList';
import { ProgressBar } from '@/components/ProgressBar';
import { Sparkline } from '@/components/Sparkline';
import { WeaknessCard } from '@/components/WeaknessCard';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import { rungPct } from '@/lib/progress';
import type { InsightsResponse, LadderResponse, PlanResponse } from '@/lib/types';
import { SyncNowButton } from './SyncNowButton';

export default async function TodayPage() {
  const [ladder, plan, insights] = await Promise.all([
    loadOrNull(api<LadderResponse>('/ladder')),
    loadOrNull(api<PlanResponse>('/plan/today')),
    loadOrNull(api<InsightsResponse>('/insights')),
  ]);
  const history = ladder ? (insights?.all_games.rating_history[ladder.time_class] ?? []) : [];
  const top = insights?.weakness?.top[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Today</h1>

      <section aria-labelledby="rating-title" className="card flex flex-col gap-4">
        <h2 id="rating-title" className="text-lg font-semibold">
          Rating
        </h2>
        {ladder ? (
          <>
            <p className="text-3xl font-bold tabular-nums">{ladder.rating ?? '—'}</p>
            {ladder.rating === null ? (
              <p className="text-subtle">Rating not available yet</p>
            ) : (
              <>
                <p className="text-subtle">
                  {Math.max(0, ladder.target - ladder.rating)} points to {ladder.target} ({ladder.time_class})
                </p>
                <ProgressBar
                  percent={rungPct(ladder.rating, ladder.start_rating, ladder.target)}
                  label={`Progress to ${ladder.target}`}
                />
              </>
            )}
            {history.length > 0 && (
              <Sparkline values={history.slice(-30).map((p) => p.r)} label="Rating over the last 30 days" />
            )}
            <Link href="/ladder" className="w-fit font-semibold text-accent underline underline-offset-4">
              View ladder
            </Link>
          </>
        ) : (
          <p className="text-subtle">Your rating appears once your games are synced.</p>
        )}
        <SyncNowButton />
      </section>

      <section aria-labelledby="plan-title" className="flex flex-col gap-3">
        <h2 id="plan-title" className="text-lg font-semibold">
          Today’s plan
        </h2>
        {plan && plan.items.length > 0 ? (
          <PlanList items={plan.items} />
        ) : (
          <p className="text-subtle">No plan yet. Sync your games to get one.</p>
        )}
      </section>

      <section aria-labelledby="weak-title" className="flex flex-col gap-3">
        <h2 id="weak-title" className="text-lg font-semibold">
          Top weakness
        </h2>
        {!insights || !insights.weakness ? (
          <AnalysingNote />
        ) : top ? (
          <WeaknessCard item={top} metrics={insights.weakness.metrics} lead />
        ) : (
          <p className="text-subtle">No clear weakness yet. Keep playing.</p>
        )}
        <div className="flex flex-wrap gap-4">
          <Link href="/insights" className="w-fit font-semibold text-accent underline underline-offset-4">
            See all insights
          </Link>
          <Link href="/games" className="w-fit font-semibold text-accent underline underline-offset-4">
            All games
          </Link>
        </div>
      </section>
    </div>
  );
}
