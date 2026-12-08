import Link from 'next/link';

// End screen for the "Fix your mistakes" session. XP: 10 per solve, 3 per miss (spec 11).
export function SessionEnd({ solved, total }: { solved: number; total: number }) {
  const xp = solved * 10 + (total - solved) * 3;
  return (
    <section aria-labelledby="session-end-title" className="card-hero flex flex-col gap-4 animate-rise">
      <h2 id="session-end-title" className="text-2xl font-bold">
        Session complete
      </h2>
      <p className="text-lg">
        You solved {solved} of {total}.
      </p>
      <p className="text-xl font-bold text-accent tabular-nums">+{xp} XP earned</p>
      <Link href="/today" className="btn btn-primary w-full sm:w-fit">
        Back to Today
      </Link>
    </section>
  );
}
