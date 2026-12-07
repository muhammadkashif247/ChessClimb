import { ProgressBar } from '@/components/ProgressBar';
import { clampCount, clampPct } from '@/lib/progress';
import type { Goal } from '@/lib/types';

const STATUS: Record<Goal['status'], { text: string; className: string }> = {
  active: { text: 'In progress', className: 'text-subtle' },
  done: { text: 'Done', className: 'font-semibold text-accent' },
  expired: { text: 'Expired', className: 'text-subtle' },
};

export function GoalCard({ goal }: { goal: Goal }) {
  const status = STATUS[goal.status];
  return (
    <article className="card flex h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{goal.title}</h3>
        <span className={`shrink-0 text-sm ${status.className}`}>{status.text}</span>
      </div>
      <ProgressBar percent={clampPct(goal.progress, goal.target)} label={`${goal.title} progress`} />
      <p className="text-sm text-subtle">
        {clampCount(goal.progress, goal.target)} of {goal.target}
      </p>
    </article>
  );
}
