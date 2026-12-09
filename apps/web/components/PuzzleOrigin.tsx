'use client';

import type { PuzzleOrigin as Origin } from '@/lib/types';
import { originHeader, originPrompt, originReveal, reviewHref } from '@/lib/puzzle-origin';
import { Button } from '@/components/ui';

type Props = {
  origin: Origin;
  // True once the puzzle is solved or failed: the reveal replaces the prompt.
  finished: boolean;
};

// Library puzzles have no origin, so the trainer does not render this for them.
export function PuzzleOrigin({ origin, finished }: Props) {
  return (
    <section aria-label="Puzzle origin" className="flex flex-col gap-1">
      <p className="text-sm text-subtle">{originHeader(origin)}</p>
      <p className="font-semibold text-ink">{finished ? originReveal(origin) : originPrompt(origin)}</p>
      {finished && (
        <Button variant="ghost" href={reviewHref(origin)} className="w-fit">
          See it in your game
        </Button>
      )}
    </section>
  );
}
