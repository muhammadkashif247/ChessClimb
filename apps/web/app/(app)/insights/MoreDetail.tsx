import { CoachNoteCard } from '@/components/today/CoachNoteCard';
import { TrendTiles } from '@/components/today/TrendTiles';
import { WeeklyReportCard } from '@/components/today/WeeklyReportCard';
import { OpeningsTable } from '@/components/openings/OpeningsTable';
import { Section } from '@/components/ui';
import { formatDate } from '@/lib/format';
import type { AllGames, GoalsResponse, LadderResponse } from '@/lib/types';
import type { DeepInsights } from '@/lib/types/deep';
import type { Progress } from '@/lib/types/progress';
import type { NoteFacts } from '@/lib/ai/note';
import type { ReportFacts } from '@/lib/ai/report';
import { ClockHabits } from './ClockHabits';
import { GoalRows } from './GoalRows';
import { LossMethods } from './LossMethods';
import { PhaseTiles } from './PhaseTiles';
import { ResultsBreakdown } from './ResultsBreakdown';
import { RungList } from './RungList';
import { TimeOfDay } from './TimeOfDay';

type Props = {
  all: AllGames;
  deep: DeepInsights | null;
  progress: Progress | null;
  ladder: LadderResponse | null;
  goals: GoalsResponse | null;
  coachFacts: NoteFacts;
  report: ReportFacts | null;
};

// Everything that sits behind "More detail" on Progress. Each part is a plain section.
export function MoreDetail({ all, deep, progress, ladder, goals, coachFacts, report }: Props) {
  return (
    <>
      {progress && <TrendTiles trends={progress.trends} analysed={progress.analysed_games} />}
      {ladder && (
        <Section title="All targets">
          <RungList ladder={ladder} />
        </Section>
      )}
      <Section title="Openings">
        <div className="overflow-x-auto">
          <OpeningsTable rows={all.openings} />
        </div>
      </Section>
      <Section title="How your games end">
        <LossMethods methods={all.loss_methods} />
      </Section>
      <Section title="Clock habits">
        <ClockHabits all={all} />
      </Section>
      {deep ? (
        <>
          <Section title="How you play at each stage">
            <PhaseTiles phases={deep.phases} />
          </Section>
          <Section title="Results">
            <ResultsBreakdown byTimeClass={all.by_time_class} byColor={all.by_color} />
          </Section>
          <Section title="Time of day">
            <TimeOfDay hours={deep.hours} />
          </Section>
        </>
      ) : (
        <Section title="Stages, results and time of day">
          <p className="text-subtle">Not enough games yet.</p>
        </Section>
      )}
      {goals && (
        <Section title="Weekly goals">
          <p className="text-sm text-subtle">Week of {formatDate(goals.week_start)}</p>
          <GoalRows goals={goals.goals} />
        </Section>
      )}
      <CoachNoteCard facts={coachFacts} />
      {report && <WeeklyReportCard facts={report} />}
    </>
  );
}
