import { Badge, ListRow } from '@/components/ui';
import { clampCount } from '@/lib/progress';
import type { Goal } from '@/lib/types';

const STATUS: Record<Goal['status'], { text: string; tone: 'accent' | 'neutral' }> = {
  active: { text: 'In progress', tone: 'neutral' },
  done: { text: 'Done', tone: 'accent' },
  expired: { text: 'Expired', tone: 'neutral' },
};

// This week's goals as plain rows. Progress never shows above the target.
export function GoalRows({ goals }: { goals: Goal[] }) {
  if (goals.length === 0) return <p className="text-subtle">No goals yet this week.</p>;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {goals.map((goal) => {
        const shown = clampCount(goal.progress, goal.target);
        const status = STATUS[goal.status];
        return (
          <li key={goal.id}>
            <ListRow
              title={goal.title}
              meta={`${shown} of ${goal.target}`}
              trailing={<Badge tone={status.tone}>{status.text}</Badge>}
            />
          </li>
        );
      })}
    </ul>
  );
}
