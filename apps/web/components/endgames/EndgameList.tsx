'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/format';
import type { Endgame } from '@/lib/types/endgames';
import { loadDone } from './doneStore';
import { GOAL_LABEL } from './labels';

// The user's endgames. A check mark shows the ones already passed on this device.
export function EndgameList({ items }: { items: Endgame[] }) {
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    setDone(loadDone());
  }, []);

  if (items.length === 0) {
    return <p className="card text-subtle">No endgame mistakes in your last 100 games. Nice.</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((e) => {
        const passed = done.includes(e.id);
        return (
          <li key={e.id}>
            <Link href={`/endgames/${e.id}`} className="card-raised flex min-h-14 items-center justify-between gap-3">
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{GOAL_LABEL[e.goal]}</span>
                <span>You played {e.played_san}</span>
                <span className="text-sm text-subtle">
                  vs {e.opp_username} · {formatDate(e.end_time)}
                </span>
              </span>
              {passed && (
                <span className="flex items-center gap-1 font-bold text-accent">
                  <span aria-hidden="true">✓</span>
                  <span className="sr-only">Done</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
