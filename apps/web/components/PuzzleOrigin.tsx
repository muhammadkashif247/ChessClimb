'use client';

import Link from 'next/link';
import type { PuzzleOrigin as Origin } from '@/lib/types';
import { originHeader, originPrompt, originReveal, reviewHref } from '@/lib/puzzle-origin';

type Props = {
  origin: Origin;
  // True once the puzzle is solved or failed: the reveal replaces the prompt.
  finished: boolean;
};

// Library puzzles have no origin, so the trainer does not render this for them.
export function PuzzleOrigin({ origin, finished }: Props) {
  if (!finished) {
    return (
      <section aria-label="Puzzle origin" className="card flex flex-col gap-1">
        <p className="text-sm font-semibold text-subtle">{originHeader(origin)}</p>
        <p className="text-lg font-semibold">{originPrompt(origin)}</p>
      </section>
    );
  }
  return (
    <section aria-label="Puzzle origin" className="card flex flex-col gap-2">
      <p className="text-sm font-semibold text-subtle">{originHeader(origin)}</p>
      <p className="text-lg font-semibold">{originReveal(origin)}</p>
      <Link href={reviewHref(origin)} className="inline-flex min-h-11 w-fit items-center font-semibold text-accent underline underline-offset-4">
        See it in your game
      </Link>
    </section>
  );
}
