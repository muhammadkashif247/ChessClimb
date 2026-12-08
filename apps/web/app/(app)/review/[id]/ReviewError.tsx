import Link from 'next/link';

type Props = {
  reason: 'not_found' | 'unavailable' | 'engine' | 'other';
  url?: string;
  onRetry: () => void;
};

const MESSAGES: Record<Exclude<Props['reason'], 'not_found'>, string> = {
  unavailable: 'chess.com did not answer, so this game cannot load right now. Try again in a moment.',
  engine: 'This device could not start the analysis engine. Try again.',
  other: 'Something went wrong loading this game. Try again.',
};

// Friendly states for a review that cannot load. A game that is not in the account gets no retry.
export function ReviewError({ reason, url, onRetry }: Props) {
  if (reason === 'not_found') {
    return (
      <section className="card flex flex-col gap-3">
        <h1 className="text-2xl font-bold">Game not found</h1>
        <p className="text-subtle">This game is not in your account.</p>
        <Link href="/games" className="btn w-fit">
          Back to your games
        </Link>
      </section>
    );
  }
  return (
    <section className="card flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Game review unavailable</h1>
      <p role="alert" className="text-subtle">
        {MESSAGES[reason]}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={onRetry}>
          Try again
        </button>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn">
            Open on chess.com<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
    </section>
  );
}
