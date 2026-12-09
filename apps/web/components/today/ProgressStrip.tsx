import { Badge } from '@/components/ui';
import type { Progress } from '@/lib/types/progress';

// Quiet status chips on Today: streak days this week and level with XP.
export function ProgressStrip({ progress }: { progress: Progress }) {
  const { streak, xp } = progress;
  return (
    <div className="flex flex-wrap gap-2">
      <Badge tone="warn">
        {streak.days_this_week} of {streak.target_days} days this week
      </Badge>
      <Badge>
        Level {xp.level} · {xp.level_xp} of {xp.next_level_xp} XP
      </Badge>
    </div>
  );
}
