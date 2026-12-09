'use client';

import { useEffect, useRef } from 'react';
import { MOVE_DOT, MOVE_LABELS, type MoveLabel } from '@/lib/labels';
import type { LiveMove } from '@/lib/review/types';

// Coloured dot plus visible text, so the label never relies on colour alone.
export function MoveLabelBadge({ label }: { label: MoveLabel }) {
  return (
    // The full text stays in the DOM for screen readers; truncate only trims it visually.
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold">
      <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${MOVE_DOT[label]}`} />
      <span className="truncate">{MOVE_LABELS[label]}</span>
    </span>
  );
}

// Only these get a dot in the list. Best and good moves stay plain.
const FLAGGED: MoveLabel[] = ['inaccuracy', 'mistake', 'blunder'];

function LabelDot({ label }: { label: MoveLabel }) {
  return (
    <span
      role="img"
      aria-label={MOVE_LABELS[label]}
      title={MOVE_LABELS[label]}
      className={`size-2 shrink-0 rounded-full ${MOVE_DOT[label]}`}
    />
  );
}

export function MoveLegend() {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-subtle">
      {FLAGGED.map((label) => (
        <span key={label} className="inline-flex items-center gap-1 whitespace-nowrap">
          <span aria-hidden="true" className={`size-2 rounded-full ${MOVE_DOT[label]}`} />
          {MOVE_LABELS[label]}
        </span>
      ))}
    </p>
  );
}

type Props = {
  sans: string[];
  // Analysed moves for both sides. A move without a row yet shows no label.
  analysis: LiveMove[];
  // Plies played so far. The active move is ply `current`, the move at index current - 1.
  current: number;
  onSelect: (ply: number) => void;
  // Move index -> seconds the move took, for the user's fast mistakes (spec 16 §3.3).
  times?: Map<number, number>;
};

// Two columns (white, black). Scrolls inside its own box, so the page does not move as the current move changes.
export function MoveList({ sans, analysis, current, onSelect, times }: Props) {
  const byIndex = new Map(analysis.map((a) => [a.ply, a] as const));
  const rowCount = Math.ceil(sans.length / 2);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = box.current;
    const active = scroller?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!scroller || !active) return;
    scroller.scrollTop = Math.max(0, active.offsetTop - scroller.clientHeight / 2 + active.offsetHeight / 2);
  }, [current]);

  return (
    <div className="flex flex-col gap-2">
      <MoveLegend />
      <div ref={box} className="relative max-h-64 overflow-y-auto lg:h-[35rem] lg:max-h-none">
        <ol aria-label="Moves" className="flex flex-col gap-1">
          {Array.from({ length: rowCount }, (_, row) => {
            const white = row * 2;
            const black = white + 1;
            return (
              <li key={row} className="grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1">
                <span className="text-sm text-subtle tabular-nums">{row + 1}.</span>
                <MoveCell
                  san={sans[white]}
                  index={white}
                  scored={byIndex.get(white)}
                  active={current === white + 1}
                  onSelect={onSelect}
                  spent={times?.get(white)}
                />
                {black < sans.length && (
                  <MoveCell
                    san={sans[black]}
                    index={black}
                    scored={byIndex.get(black)}
                    active={current === black + 1}
                    onSelect={onSelect}
                    spent={times?.get(black)}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function MoveCell({
  san,
  index,
  scored,
  active,
  onSelect,
  spent,
}: {
  san: string;
  index: number;
  scored?: LiveMove;
  active: boolean;
  onSelect: (ply: number) => void;
  spent?: number;
}) {
  const flagged = scored !== undefined && FLAGGED.includes(scored.label);
  return (
    <button
      type="button"
      aria-current={active ? 'step' : undefined}
      onClick={() => onSelect(index + 1)}
      className={`flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg px-2 text-left ${
        active ? 'bg-accent text-accent-ink' : 'hover:bg-line'
      }`}
    >
      <span className="flex min-w-0 flex-col items-start">
        <span className="whitespace-nowrap font-semibold">{san}</span>
        {spent !== undefined && <span className="whitespace-nowrap text-xs text-warn">played in {spent} s</span>}
      </span>
      {flagged && scored && <LabelDot label={scored.label} />}
    </button>
  );
}
