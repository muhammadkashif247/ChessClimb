import { clampPct } from '@/lib/progress';
import type { Progress } from '@/lib/types/progress';

const FLAME_PATH = 'M12 2c1 3.5 4.5 5 4.5 10a4.5 4.5 0 0 1-9 0c0-2 1-3.2 2-4.2.2 1.6 1 2.6 2 2.9C11 7.5 11.4 4.8 12 2z';
const STAR_PATH = 'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z';
const CHIP = 'flex items-center gap-3 rounded-sm border-2 border-line bg-surface px-3 py-2 animate-pop';

// Top strip on Today: weekly streak and XP level. Purely presentational.
export function ProgressStrip({ progress }: { progress: Progress }) {
  const { streak, xp } = progress;
  return (
    <div className="flex flex-wrap gap-3">
      <div className={CHIP}>
        <svg
          viewBox="0 0 24 24"
          width="28"
          height="28"
          aria-hidden="true"
          fill="currentColor"
          className={`shrink-0 text-streak ${streak.active_today ? 'animate-flame' : ''}`}
        >
          <path d={FLAME_PATH} />
        </svg>
        <div className="flex flex-col leading-tight">
          <p className="font-extrabold">{streak.weeks > 0 ? `${streak.weeks}-week streak` : 'Start a streak'}</p>
          <p className="text-sm text-faint">
            {streak.days_this_week}/{streak.target_days} days this week
          </p>
        </div>
      </div>

      <div className={CHIP}>
        <svg
          viewBox="0 0 24 24"
          width="28"
          height="28"
          aria-hidden="true"
          fill="currentColor"
          className="shrink-0 text-xp"
        >
          <path d={STAR_PATH} />
        </svg>
        <div className="flex flex-col gap-1 leading-tight">
          <p className="font-extrabold">Level {xp.level}</p>
          <div className="h-2 w-24 rounded-full bg-xp-soft" role="presentation">
            <div
              className="h-full rounded-full bg-xp"
              style={{ width: `${clampPct(xp.level_xp, xp.next_level_xp)}%` }}
            />
          </div>
          <p className="text-sm text-faint tabular-nums">
            {xp.level_xp} / {xp.next_level_xp} XP
          </p>
        </div>
      </div>
    </div>
  );
}
