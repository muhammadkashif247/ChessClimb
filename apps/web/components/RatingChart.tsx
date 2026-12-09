'use client';

import { useState } from 'react';
import { fitPoints, linePath, type Point } from '@/lib/chart';
import { formatDate } from '@/lib/format';
import { humanize } from '@/lib/labels';
import type { RatingPoint } from '@/lib/types';

const BOX = { width: 640, height: 200, pad: 12 };

// Rating over time for one time class at a time. X is the date, Y the rating.
export function RatingChart({ history }: { history: Record<string, RatingPoint[]> }) {
  // The class with the most points comes first, so it shows by default.
  const classes = Object.keys(history).sort((a, b) => history[b].length - history[a].length);
  const [picked, setPicked] = useState<string | null>(null);
  const active = picked !== null && classes.includes(picked) ? picked : classes[0];
  if (active === undefined) return <p className="text-subtle">No rating history yet.</p>;

  const series = history[active];
  const points: Point[] = fitPoints(
    series.map((p) => ({ x: Date.parse(p.t), y: p.r })),
    BOX,
  );
  const ratings = series.map((p) => p.r);

  return (
    <figure className="flex flex-col gap-3">
      {classes.length > 1 && (
        <div role="group" aria-label="Time class" className="flex flex-wrap gap-2">
          {classes.map((cls) => (
            <button
              key={cls}
              type="button"
              aria-pressed={cls === active}
              onClick={() => setPicked(cls)}
              className={`btn ${cls === active ? 'btn-primary' : ''}`}
            >
              {humanize(cls)}
            </button>
          ))}
        </div>
      )}
      {series.length === 0 ? (
        <p className="text-subtle">No {humanize(active).toLowerCase()} games rated yet.</p>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${BOX.width} ${BOX.height}`}
            role="img"
            aria-label={`${humanize(active)} rating over time`}
            className="h-auto w-full text-accent"
          >
            {points.length > 1 && (
              <path
                d={linePath(points)}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {points.length === 1 && <circle cx={points[0].x} cy={points[0].y} r={4} fill="currentColor" />}
          </svg>
          <figcaption className="flex flex-wrap justify-between gap-2 text-sm text-subtle">
            <span>
              {formatDate(series[0].t)} to {formatDate(series[series.length - 1].t)}
            </span>
            <span>
              Low {Math.min(...ratings)} · High {Math.max(...ratings)}
            </span>
          </figcaption>
        </>
      )}
    </figure>
  );
}
