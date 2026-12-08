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
  const shown = clampCount(goal.progress, goal.target);
  return (
    <article className="card flex h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{goal.title}</h3>
        <span className={`inline-flex shrink-0 items-center gap-1 text-sm ${status.className}`}>
          {goal.status === 'done' && <span aria-hidden="true">✓</span>}
          <span>{status.text}</span>
        </span>
      </div>
      <ProgressBar percent={clampPct(shown, goal.target)} label={`${goal.title} progress`} />
      <p className="text-sm text-subtle">
        {shown} of {goal.target}
      </p>
    </article>
  );
}
