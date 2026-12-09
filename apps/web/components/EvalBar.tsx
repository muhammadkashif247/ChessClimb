import type { CSSProperties } from 'react';

type Props = {
  // White's win chance, 0..100.
  whiteWin: number;
  // White's evaluation as text, such as "+2.4" or "#3".
  label: string;
  // Board shown from Black's side: white's share fills from the top (vertical) or right (strip).
  flipped?: boolean;
};

// Vertical beside the board on lg and up, a thin strip above the board below that. White's share fills from its
// side of the board, and the number sits at the end of the bar where the side ahead is anchored.
export function EvalBar({ whiteWin, label, flipped = false }: Props) {
  const share = Math.min(100, Math.max(0, whiteWin));
  const whiteAhead = share >= 50;
  // The label sits at the white end when white is ahead, at the black end otherwise. The white end is the left
  // (strip) or bottom (vertical) end, unless flipped.
  const labelAtStart = whiteAhead ? !flipped : flipped;
  const whiteFill = [
    'absolute top-0 bottom-0 w-[var(--share)]',
    flipped ? 'right-0' : 'left-0',
    'lg:left-0 lg:right-0 lg:h-[var(--share)] lg:w-auto',
    flipped ? 'lg:top-0 lg:bottom-auto' : 'lg:top-auto lg:bottom-0',
  ].join(' ');
  const labelPlace = [
    'absolute top-1/2 -translate-y-1/2',
    labelAtStart ? 'left-1' : 'right-1',
    'lg:top-auto lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:translate-y-0',
    labelAtStart ? 'lg:bottom-1' : 'lg:top-1 lg:bottom-auto',
  ].join(' ');
  return (
    <div
      role="img"
      aria-label={`Evaluation ${label}, from White's side`}
      style={{ '--share': `${share}%` } as CSSProperties}
      className="relative h-5 w-full shrink-0 rounded-md bg-eval-black lg:h-auto lg:w-6"
    >
      <span aria-hidden="true" className={`${whiteFill} rounded-md bg-eval-white`} />
      <span
        aria-hidden="true"
        className={`${labelPlace} pointer-events-none z-10 whitespace-nowrap rounded bg-surface px-1 text-xs font-semibold tabular-nums text-ink`}
      >
        {label}
      </span>
    </div>
  );
}
