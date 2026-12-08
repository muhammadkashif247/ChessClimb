type Props = { value: number; max: number; size?: number; label: string };

const STROKE = 6;

// Ring for value out of max. The dash offset animates over 700ms when the value changes.
export function ProgressRing({ value, max, size = 64, label }: Props) {
  const r = (size - STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const center = size / 2;
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={center} cy={center} r={r} fill="none" strokeWidth={STROKE} className="stroke-line-strong" />
      <circle
        cx={center}
        cy={center}
        r={r}
        fill="none"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - fraction)}
        className="stroke-accent-bright transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
      />
    </svg>
  );
}
