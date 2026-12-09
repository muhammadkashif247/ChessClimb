'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui';

type Props = {
  current: number;
  last: number;
  // The position after the next mistake or blunder ahead, or null when there are none.
  nextMistake: number | null;
  go: (ply: number) => void;
  // Buttons that sit before Next on the same row (Best, Retry mistakes).
  actions?: ReactNode;
};

// Step controls, in the order players expect: Best, Retry, then the primary Next; Next mistake only while mistakes remain.
export function ReviewNav({ current, last, nextMistake, go, actions }: Props) {
  return (
    <nav aria-label="Move navigation" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        <Button variant="primary" onClick={() => go(current + 1)} disabled={current === last}>
          Next
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button onClick={() => go(0)} disabled={current === 0}>
          First
        </Button>
        <Button aria-label="Previous move" onClick={() => go(current - 1)} disabled={current === 0}>
          Prev
        </Button>
        <Button onClick={() => go(last)} disabled={current === last}>
          Last
        </Button>
      </div>
      {nextMistake !== null && (
        <Button className="self-start" onClick={() => go(nextMistake)}>
          Next mistake
        </Button>
      )}
    </nav>
  );
}
