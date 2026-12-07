'use client';

import { MOVE_DOT, MOVE_LABELS, type MoveLabel } from '@/lib/labels';
import type { MoveAnalysis } from '@/lib/types';

// Only mistakes get a badge in the list. Best and good moves are explained in the eval panel.
const FLAGGED: MoveLabel[] = ['inaccuracy', 'mistake', 'blunder'];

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

type Props = {
  sans: string[];
  analysis: MoveAnalysis[];
  // Plies played so far. The active move is ply `current`, the move at index current - 1.
  current: number;
  onSelect: (ply: number) => void;
};

export function MoveList({ sans, analysis, current, onSelect }: Props) {
  const byIndex = new Map(analysis.map((a) => [a.ply, a] as const));
  const rowCount = Math.ceil(sans.length / 2);
  return (
    <ol aria-label="Moves" className="flex flex-col gap-1">
      {Array.from({ length: rowCount }, (_, row) => {
        const white = row * 2;
        const black = white + 1;
        return (
          <li key={row} className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1">
            <span className="text-sm text-subtle tabular-nums">{row + 1}.</span>
            <MoveCell
              san={sans[white]}
              index={white}
              scored={byIndex.get(white)}
              active={current === white + 1}
              onSelect={onSelect}
            />
            {black < sans.length && (
              <MoveCell
                san={sans[black]}
                index={black}
                scored={byIndex.get(black)}
                active={current === black + 1}
                onSelect={onSelect}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function MoveCell({
  san,
  index,
  scored,
  active,
  onSelect,
}: {
  san: string;
  index: number;
  scored?: MoveAnalysis;
  active: boolean;
  onSelect: (ply: number) => void;
}) {
  const label = scored && FLAGGED.includes(scored.label) ? scored.label : null;
  return (
    <button
      type="button"
      aria-current={active ? 'step' : undefined}
      onClick={() => onSelect(index + 1)}
      className={`flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg px-2 text-left ${
        active ? 'bg-accent text-accent-ink' : 'hover:bg-line'
      }`}
    >
      <span className="whitespace-nowrap font-semibold">{san}</span>
      {label && <MoveLabelBadge label={label} />}
    </button>
  );
}
