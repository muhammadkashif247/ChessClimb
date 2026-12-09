import type { ReactNode } from 'react';
import { AnalysingNote } from '@/components/AnalysingNote';
import { RatingChart } from '@/components/RatingChart';
import { HabitsCard } from '@/components/HabitsCard';
import { WeaknessCard } from '@/components/WeaknessCard';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { HabitsResponse, InsightsResponse } from '@/lib/types';
import type { DeepInsights } from '@/lib/types/deep';
import type { Progress } from '@/lib/types/progress';
import { ClockHabits } from './ClockHabits';
import { LossMethods } from './LossMethods';
import { OpeningsTable } from './OpeningsTable';
import { PhaseTiles } from './PhaseTiles';
import { ResultsBreakdown } from './ResultsBreakdown';
import { TimeOfDay } from './TimeOfDay';

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card flex flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function InsightsPage() {
  const [insights, progress, deep, habits] = await Promise.all([
    loadOrNull(api<InsightsResponse>('/insights')),
    loadOrNull(api<Progress>('/progress')),
    loadOrNull(api<DeepInsights>('/insights/deep')),
    loadOrNull(api<HabitsResponse>('/habits')),
  ]);

  if (!insights) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">Insights</h1>
        <AnalysingNote />
      </div>
    );
  }

  const { all_games: all, weakness } = insights;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Insights</h1>
        <p className="text-subtle">{all.games_total} games across all time controls</p>
      </div>

      {habits && <HabitsCard items={habits.items} />}

      <Panel id="rating-title" title="Rating history">
        <RatingChart history={all.rating_history} />
      </Panel>
      <Panel id="openings-title" title="Openings">
        <OpeningsTable rows={all.openings} />
      </Panel>
      <Panel id="losses-title" title="How your games end">
        <LossMethods methods={all.loss_methods} />
      </Panel>
      <Panel id="clock-title" title="Clock habits">
        <ClockHabits all={all} />
      </Panel>
      <Panel id="weak-title" title="Weaknesses">
        {!weakness ? (
          <AnalysingNote />
        ) : (
          <>
            <p className="text-sm text-subtle">
              Based on {weakness.games} analysed games in the {weakness.band} band.
            </p>
            {weakness.top.length === 0 ? (
              <p className="text-subtle">No clear weakness yet. Keep playing.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {weakness.top.map((item, index) => (
                  <WeaknessCard
                    key={item.key}
                    item={item}
                    metrics={weakness.metrics}
                    lead={index === 0}
                    progress={progress}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </Panel>
      <Panel id="deep-title" title="Under the hood">
        {!deep ? (
          <p className="text-subtle">Not enough games yet.</p>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">Accuracy by game phase</h3>
              <PhaseTiles phases={deep.phases} />
            </div>
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">Results</h3>
              <ResultsBreakdown byTimeClass={all.by_time_class} byColor={all.by_color} />
            </div>
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">Time of day</h3>
              <TimeOfDay hours={deep.hours} />
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
