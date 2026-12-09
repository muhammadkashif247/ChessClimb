import { AnalysingNote } from '@/components/AnalysingNote';
import { HabitsCard } from '@/components/HabitsCard';
import { RatingChart } from '@/components/RatingChart';
import { WeaknessCard } from '@/components/WeaknessCard';
import { Disclosure, EmptyState, Page, PageHeader, Section } from '@/components/ui';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import { reportFacts } from '@/lib/ai/report';
import type { GoalsResponse, HabitsResponse, InsightsResponse, LadderResponse } from '@/lib/types';
import type { DeepInsights } from '@/lib/types/deep';
import type { Progress } from '@/lib/types/progress';
import { MoreDetail } from './MoreDetail';
import { RungCelebration } from './RungCelebration';
import { TargetLine } from './TargetLine';
import { coachFacts, pickWeakness } from './facts';

export default async function InsightsPage() {
  const [insights, progress, deep, habits, ladder, goals] = await Promise.all([
    loadOrNull(api<InsightsResponse>('/insights')),
    loadOrNull(api<Progress>('/progress')),
    loadOrNull(api<DeepInsights>('/insights/deep')),
    loadOrNull(api<HabitsResponse>('/habits')),
    loadOrNull(api<LadderResponse>('/ladder')),
    loadOrNull(api<GoalsResponse>('/goals')),
  ]);

  if (!insights) {
    return (
      <Page>
        <PageHeader title="Progress" subtitle="Your rating, habits and weak spots." />
        <AnalysingNote />
      </Page>
    );
  }

  const { all_games: all, weakness } = insights;
  const top = weakness?.top ?? [];
  const goalList = goals?.goals ?? [];
  const facts = coachFacts(insights, progress, ladder, goalList);
  const weakest = pickWeakness(top, habits?.items[0]?.tag ?? null);
  const report = progress ? reportFacts({ progress, ladder, weaknesses: top, goals: goalList }) : null;

  return (
    <Page>
      <PageHeader title="Progress" subtitle={`${all.games_total} games across all time controls`} />

      <Section title="Your rating">
        <RatingChart history={all.rating_history} />
        <TargetLine ladder={ladder} />
        <RungCelebration rating={ladder?.rating ?? null} />
      </Section>

      {habits && habits.items.length > 0 && (
        <Section title="Your top habits">
          <HabitsCard items={habits.items} />
        </Section>
      )}

      <Section title="Biggest weakness">
        {!weakness ? (
          <AnalysingNote />
        ) : top.length === 0 ? (
          <EmptyState title="No clear weakness yet" hint="Keep playing." />
        ) : weakest ? (
          <>
            <p className="text-sm text-subtle">
              Based on {weakness.games} analysed games from players rated {weakness.band}.
            </p>
            <WeaknessCard item={weakest} progress={progress} />
          </>
        ) : (
          <p className="text-subtle">Same as your top habit.</p>
        )}
      </Section>

      <Disclosure summary="More detail">
        <MoreDetail
          all={all}
          deep={deep}
          progress={progress}
          ladder={ladder}
          goals={goals}
          coachFacts={facts}
          report={report}
        />
      </Disclosure>
    </Page>
  );
}
