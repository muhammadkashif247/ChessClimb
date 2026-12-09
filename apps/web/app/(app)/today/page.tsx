import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { AnalysingNote } from '@/components/AnalysingNote';
import { PlanList } from '@/components/PlanList';
import { HabitsCard, habitSummary } from '@/components/HabitsCard';
import { WeaknessCard } from '@/components/WeaknessCard';
import { AddKeyCard } from '@/components/today/AddKeyCard';
import { CoachNoteCard } from '@/components/today/CoachNoteCard';
import { NextStepHero } from '@/components/today/NextStepHero';
import { ProgressStrip } from '@/components/today/ProgressStrip';
import { TrendTiles } from '@/components/today/TrendTiles';
import { WeeklyReportCard } from '@/components/today/WeeklyReportCard';
import { api } from '@/lib/api';
import type { NoteFacts } from '@/lib/ai/note';
import { reportFacts } from '@/lib/ai/report';
import { loadOrNull } from '@/lib/load';
import { isItemDone, isWelcomeBack, visiblePlan } from '@/lib/progress';
import type { GoalsResponse, HabitsResponse, InsightsResponse, LadderResponse, PlanResponse, Progress } from '@/lib/types';

// Sections rise in one after another, at most six steps.
function Enter({ i, children }: { i: number; children: ReactNode }) {
  const style: CSSProperties = { animationDelay: `${Math.min(i, 5) * 60}ms` };
  return (
    <div className="animate-rise" style={style}>
      {children}
    </div>
  );
}

export default async function TodayPage() {
  // Progress and goals are extras: a failure renders the page without them.
  const [ladder, plan, insights, progress, goals, habits] = await Promise.all([
    loadOrNull(api<LadderResponse>('/ladder')),
    loadOrNull(api<PlanResponse>('/plan/today')),
    loadOrNull(api<InsightsResponse>('/insights')),
    api<Progress>('/progress').catch(() => null),
    api<GoalsResponse>('/goals').catch(() => null),
    loadOrNull(api<HabitsResponse>('/habits')),
  ]);
  const topHabit = habits?.items[0] ?? null;

  const items = plan?.items ?? [];
  const welcomeBack = progress ? isWelcomeBack(progress.last_active_at) : false;
  const next = visiblePlan(items, welcomeBack).find((item) => !isItemDone(item)) ?? null;
  const top = insights?.weakness?.top[0] ?? null;

  const facts: NoteFacts = {
    weakness: top ? { key: top.key, evidence: top.evidence } : null,
    trends: progress?.trends?.metrics.slice(0, 2).map(({ key, recent, previous }) => ({ key, recent, previous })) ?? [],
    rating: ladder?.rating ?? null,
    target: ladder?.target ?? null,
    goals: (goals?.goals ?? []).map((g) => ({
      title: g.title,
      progress: g.progress,
      target: g.target,
    })),
  };

  const report = progress
    ? reportFacts({ progress, ladder, weaknesses: insights?.weakness?.top ?? [], goals: goals?.goals ?? [] })
    : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-extrabold">Today</h1>

      {progress && (
        <Enter i={0}>
          <div className="flex flex-col gap-2">
            <ProgressStrip progress={progress} />
            {topHabit && <p className="text-sm text-subtle">{habitSummary(topHabit)}</p>}
          </div>
        </Enter>
      )}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Enter i={1}>
          <NextStepHero ladder={ladder} next={next} welcomeBack={welcomeBack} />
        </Enter>
        <Enter i={2}>
          <PlanList items={items} welcomeBack={welcomeBack} />
        </Enter>
      </div>

      {progress && (
        <Enter i={3}>
          <TrendTiles trends={progress.trends} analysed={progress.analysed_games} />
        </Enter>
      )}

      <Enter i={4}>
        <CoachNoteCard facts={facts} />
      </Enter>

      <Enter i={4}>
        <Link href="/coach" className="card flex min-h-14 items-center justify-between gap-3 font-semibold text-accent">
          Ask your coach about your games
          <span aria-hidden="true">→</span>
        </Link>
      </Enter>

      {habits && habits.items.length > 0 && (
        <Enter i={4}>
          <HabitsCard items={habits.items} />
        </Enter>
      )}

      {report && (
        <Enter i={5}>
          <WeeklyReportCard facts={report} />
        </Enter>
      )}

      <Enter i={6}>
        <section aria-labelledby="weak-title" className="flex flex-col gap-3">
          <h2 id="weak-title" className="text-h2">
            Top weakness
          </h2>
          {!insights || !insights.weakness ? (
            <AnalysingNote />
          ) : top ? (
            <WeaknessCard item={top} metrics={insights.weakness.metrics} lead progress={progress} />
          ) : (
            <p className="text-subtle">No clear weakness yet. Keep playing.</p>
          )}
          <div className="flex flex-wrap gap-4">
            <Link href="/insights" className="inline-flex min-h-11 w-fit items-center font-semibold text-accent underline underline-offset-4">
              See all insights
            </Link>
            <Link href="/games" className="inline-flex min-h-11 w-fit items-center font-semibold text-accent underline underline-offset-4">
              All games
            </Link>
          </div>
        </section>
      </Enter>

      <Enter i={7}>
        <AddKeyCard />
      </Enter>
    </div>
  );
}
