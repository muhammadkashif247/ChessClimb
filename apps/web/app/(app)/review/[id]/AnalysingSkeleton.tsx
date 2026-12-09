import { ProgressBar } from '@/components/ProgressBar';
import { Section } from '@/components/ui';

// Shown until every position is analysed, so a review never shows zero accuracy or counts (spec 16 §1.6).
export function AnalysingSkeleton({ done, total }: { done: number; total: number }) {
  const percent = total === 0 ? 0 : (done / total) * 100;
  return (
    <div aria-busy="true">
      <Section title={`Analysing your game… ${Math.round(percent)}%`}>
        <ProgressBar percent={percent} label="Game analysis progress" />
        <p className="text-sm text-subtle tabular-nums">
          {done} of {total} positions
        </p>
        <div aria-hidden="true" className="flex flex-col gap-3">
          <div className="h-24 animate-pulse rounded-lg bg-surface-3" />
          <div className="h-10 animate-pulse rounded-lg bg-surface-3" />
        </div>
      </Section>
    </div>
  );
}
