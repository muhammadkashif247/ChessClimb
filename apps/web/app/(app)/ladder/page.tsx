import { GoalCard } from '@/components/GoalCard';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { loadOrNull } from '@/lib/load';
import type { GoalsResponse, LadderResponse } from '@/lib/types';
import { RungList } from './RungList';

export default async function LadderPage() {
  const [ladder, goals] = await Promise.all([
    loadOrNull(api<LadderResponse>('/ladder')),
    loadOrNull(api<GoalsResponse>('/goals')),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="ladder-title" className="flex flex-col gap-4">
        <h1 id="ladder-title" className="text-2xl font-bold">
          Ladder
        </h1>
        {ladder ? (
          <RungList ladder={ladder} />
        ) : (
          <p className="text-subtle">Your ladder appears once your games are synced.</p>
        )}
      </section>

      <section aria-labelledby="goals-title" className="flex flex-col gap-4">
        <div>
          <h2 id="goals-title" className="text-xl font-bold">
            This week’s goals
          </h2>
          {goals && <p className="text-sm text-subtle">Week of {formatDate(goals.week_start)}</p>}
        </div>
        {goals && goals.goals.length > 0 ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {goals.goals.map((goal) => (
              <li key={goal.id}>
                <GoalCard goal={goal} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-subtle">No goals yet this week.</p>
        )}
      </section>
    </div>
  );
}
