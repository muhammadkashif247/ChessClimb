'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ENDGAMES } from '@/lib/endgames';
import { loadDone } from './doneStore';

const GOAL_TEXT = { win: 'Win', draw: 'Hold the draw' } as const;

// Every endgame with its goal. A check mark shows the ones already passed on this device.
export function EndgameList() {
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    setDone(loadDone());
  }, []);

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {ENDGAMES.map((e) => {
        const passed = done.includes(e.id);
        return (
          <li key={e.id}>
            <Link href={`/endgames/${e.id}`} className="card-raised flex min-h-14 items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="font-semibold">{e.title}</span>
                <span className="text-sm text-subtle">{GOAL_TEXT[e.goal]}</span>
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
