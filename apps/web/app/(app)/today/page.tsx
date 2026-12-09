import { PlanList } from '@/components/PlanList';
import { habitSummary } from '@/components/HabitsCard';
import { NextStepHero } from '@/components/today/NextStepHero';
import { ProgressStrip } from '@/components/today/ProgressStrip';
import { Button, Page, PageHeader, Section } from '@/components/ui';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import { isItemDone, isWelcomeBack, visiblePlan } from '@/lib/progress';
import type { HabitsResponse, LadderResponse, PlanResponse, Progress } from '@/lib/types';

export default async function TodayPage() {
  // Progress and habits are extras: a failure renders the page without them.
  const [ladder, plan, progress, habits] = await Promise.all([
    loadOrNull(api<LadderResponse>('/ladder')),
    loadOrNull(api<PlanResponse>('/plan/today')),
    api<Progress>('/progress').catch(() => null),
    loadOrNull(api<HabitsResponse>('/habits')),
  ]);
  const items = plan?.items ?? [];
  const welcomeBack = progress ? isWelcomeBack(progress.last_active_at) : false;
  const next = visiblePlan(items, welcomeBack).find((item) => !isItemDone(item)) ?? null;
  const topHabit = habits?.items[0] ?? null;

  return (
    <Page>
      <PageHeader title="Today" subtitle="Your plan for today, and where your rating is heading." />
      {progress && <ProgressStrip progress={progress} />}
      <NextStepHero ladder={ladder} next={next} welcomeBack={welcomeBack} />
      <PlanList items={items} welcomeBack={welcomeBack} />
      <Section title="This week">
        {topHabit ? (
          <p>{habitSummary(topHabit)}</p>
        ) : (
          <p className="text-subtle">Your habits appear once a few games are analysed.</p>
        )}
        <div>
          {/* Ghost padding hangs into the margin so the text lines up with the heading edge. */}
          <Button variant="ghost" className="-ml-4" href="/insights">
            See your progress
          </Button>
        </div>
      </Section>
    </Page>
  );
}
