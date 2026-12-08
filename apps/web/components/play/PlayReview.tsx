'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { loadLast, type LastGame } from '@/lib/play/storage';
import { LocalReview } from './LocalReview';

// Reads the finished game after mount. Without one, says so and points back to /play.
export function PlayReview() {
  const [last, setLast] = useState<LastGame | null | undefined>(undefined);

  useEffect(() => {
    setLast(loadLast());
  }, []);

  if (last === undefined) return <PageSkeleton label="Loading game review" heights={[560, 200, 300]} />;
  if (last === null) {
    return (
      <section className="card flex flex-col gap-3">
        <h1 className="text-2xl font-bold">No finished game yet</h1>
        <p className="text-subtle">Finish a game against the computer, then its review appears here.</p>
        <Link href="/play" className="btn btn-primary w-fit">
          Play the computer
        </Link>
      </section>
    );
  }
  return <LocalReview key={last.started_at} game={last} />;
}
