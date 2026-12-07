import { fitPoints, linePath } from '@/lib/chart';

const BOX = { width: 120, height: 32, pad: 3 };

// Small trend line. Pass values in time order. One value draws a dot; none draws an empty chart.
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const points = fitPoints(
    values.map((y, x) => ({ x, y })),
    BOX,
  );
  return (
    <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} role="img" aria-label={label} className="h-8 w-32 text-accent">
      {points.length > 1 && (
        <path
          d={linePath(points)}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {points.length === 1 && <circle cx={points[0].x} cy={points[0].y} r={2.5} fill="currentColor" />}
    </svg>
  );
}
