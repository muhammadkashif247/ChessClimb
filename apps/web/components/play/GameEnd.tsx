'use client';

type Props = { heading: string; onReview: () => void; onAgain: () => void };

// The end screen: the result in words, then the two next steps.
export function GameEnd({ heading, onReview, onAgain }: Props) {
  return (
    <section className="card flex flex-col gap-4" aria-live="polite">
      <h2 className="text-xl font-bold">{heading}</h2>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={onReview}>
          Review this game
        </button>
        <button type="button" className="btn" onClick={onAgain}>
          Play again
        </button>
      </div>
    </section>
  );
}
