'use client';

type Props = {
  current: number;
  last: number;
  // The position after the next mistake or blunder ahead, or null when there are none.
  nextMistake: number | null;
  go: (ply: number) => void;
};

// Step controls. "Next" is the one primary action; "Next mistake" appears only while the user has mistakes ahead.
export function ReviewNav({ current, last, nextMistake, go }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <nav aria-label="Move navigation" className="grid grid-cols-4 gap-2">
        <button type="button" className="btn" onClick={() => go(0)} disabled={current === 0}>
          First
        </button>
        <button type="button" className="btn" aria-label="Previous move" onClick={() => go(current - 1)} disabled={current === 0}>
          Prev
        </button>
        <button type="button" className="btn btn-primary" onClick={() => go(current + 1)} disabled={current === last}>
          Next
        </button>
        <button type="button" className="btn" onClick={() => go(last)} disabled={current === last}>
          Last
        </button>
      </nav>
      {nextMistake !== null && (
        <button type="button" className="btn w-fit" onClick={() => go(nextMistake)}>
          Next mistake
        </button>
      )}
    </div>
  );
}
