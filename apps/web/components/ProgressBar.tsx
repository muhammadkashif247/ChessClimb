type Props = { percent: number; label: string };

// Bar for a 0-100 value. Callers compute the percent with lib/progress; it is clamped again here.
export function ProgressBar({ percent, label }: Props) {
  const value = Math.round(Math.min(100, Math.max(0, percent)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-2.5 w-full rounded-full bg-line-strong"
    >
      {/* Outer div sets the width; the inner div animates scaleX so the keyframe does not override the inline scale. */}
      <div className="h-full" style={{ width: `${value}%` }}>
        <div className="h-full w-full origin-left animate-fill rounded-full bg-accent shadow-[0_0_12px_-2px_color-mix(in_srgb,var(--color-accent)_45%,transparent)] motion-reduce:animate-none" />
      </div>
    </div>
  );
}
