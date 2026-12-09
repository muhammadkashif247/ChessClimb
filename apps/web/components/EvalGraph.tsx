'use client';

import type { MouseEvent } from 'react';
import type { Label } from '@/lib/engine/win';

const W = 600;
const H = 120;
const PAD = 8;

// The ply under a click, given the click's position across the rendered graph (0 = left edge, 1 = right edge).
export function plyAtRatio(ratio: number, total: number): number {
  if (total <= 1) return 0;
  const viewX = Math.min(1, Math.max(0, ratio)) * W;
  const inner = Math.min(1, Math.max(0, (viewX - PAD) / (W - 2 * PAD)));
  return Math.round(inner * (total - 1));
}

const xOf = (ply: number, total: number) => (total <= 1 ? PAD : PAD + (ply / (total - 1)) * (W - 2 * PAD));
const yOf = (win: number) => H - PAD - (win / 100) * (H - 2 * PAD);

type Props = {
  // White's win chance (0..100) after each analysed position, from the start.
  series: number[];
  // Positions in the whole game, analysed or not, so the axis stays fixed while analysis fills in.
  total: number;
  current: number;
  onSelect: (ply: number) => void;
  // The user's mistakes (amber) and blunders (red), each at the position after the move (spec 16 §2.3).
  marks?: { ply: number; label: Label }[];
};

// Win chance over the game as a plain SVG line. Click to jump to a ply; the arrow keys step through plies.
export function EvalGraph({ series, total, current, onSelect, marks = [] }: Props) {
  const line = series.map((win, ply) => `${xOf(ply, total).toFixed(1)},${yOf(win).toFixed(1)}`).join(' ');
  const last = series.length - 1;
  const area = last >= 0 ? `${xOf(0, total)},${H - PAD} ${line} ${xOf(last, total)},${H - PAD}` : '';
  const at = Math.min(current, last);
  const now = last >= 0 ? Math.round(series[at]) : null;
  const summary =
    now === null
      ? 'Win chance graph. Waiting for the first analysed position.'
      : `Win chance graph: White's chance is ${now} percent at position ${at} of ${total - 1}. ` +
        `${series.length} of ${total} positions analysed. Click to jump to a move.` +
        (marks.length > 0 ? ` ${marks.length} of your mistakes or blunders are marked.` : '');

  function onClick(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    onSelect(plyAtRatio((event.clientX - rect.left) / rect.width, total));
  }

  return (
    <svg
      role="img"
      aria-label={summary}
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full cursor-pointer rounded-lg bg-surface"
      onClick={onClick}
    >
      <line
        x1={PAD}
        x2={W - PAD}
        y1={yOf(50)}
        y2={yOf(50)}
        className="stroke-line-strong"
        strokeWidth={1.5}
        strokeDasharray="4 4"
      />
      {area && <polygon points={area} className="fill-accent-soft" />}
      {last >= 0 && (
        <polyline
          points={line}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-accent"
        />
      )}
      {last >= 0 && (
        <>
          <line
            x1={xOf(at, total)}
            x2={xOf(at, total)}
            y1={PAD}
            y2={H - PAD}
            className="stroke-ink"
            strokeWidth={1.5}
          />
          <circle cx={xOf(at, total)} cy={yOf(series[at])} r={5} strokeWidth={2} className="fill-surface stroke-ink" />
        </>
      )}
      {marks.map((mark) => (
        mark.ply < series.length && (
          <circle
            key={mark.ply}
            cx={xOf(mark.ply, total)}
            cy={yOf(series[mark.ply])}
            r={4}
            strokeWidth={1.5}
            className={`${mark.label === 'blunder' ? 'fill-red-600' : 'fill-amber-500'} stroke-surface`}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(mark.ply);
            }}
          >
            <title>{mark.label === 'blunder' ? 'Big mistake' : 'Mistake'}, jump to this position</title>
          </circle>
        )
      ))}
    </svg>
  );
}
