import { ProgressBar } from '@/components/ProgressBar';

// Shown until every position is analysed, so a review never shows zero accuracy or counts (spec 16 §1.6).
export function AnalysingSkeleton({ done, total }: { done: number; total: number }) {
  const percent = total === 0 ? 0 : (done / total) * 100;
  return (
    <section aria-busy="true" aria-labelledby="analysing-title" className="card flex flex-col gap-4">
      <h2 id="analysing-title" className="text-lg font-semibold">
        Analysing this game on your device…
      </h2>
      <ProgressBar percent={percent} label="Game analysis progress" />
      <p className="text-sm text-subtle tabular-nums">
        {done} of {total} positions
      </p>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-24 animate-pulse rounded-lg bg-surface-3" />
        <div className="h-10 animate-pulse rounded-lg bg-surface-3" />
      </div>
    </section>
  );
}
