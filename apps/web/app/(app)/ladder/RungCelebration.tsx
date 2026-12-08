'use client';

import { useEffect, useState } from 'react';
import { Confetti } from '@/components/Confetti';

export const RUNG_KEY = 'cc:rung';

// Celebrates a new rung once: the first visit only stores the floor, later rises show confetti and store it.
export function RungCelebration({ rating }: { rating: number | null }) {
  const [reached, setReached] = useState<number | null>(null);

  useEffect(() => {
    if (rating === null) return;
    const floor = Math.floor(rating / 100) * 100;
    const stored = window.localStorage.getItem(RUNG_KEY);
    if (stored === null) {
      window.localStorage.setItem(RUNG_KEY, String(floor));
    } else if (floor > Number(stored)) {
      window.localStorage.setItem(RUNG_KEY, String(floor));
      setReached(floor);
    }
  }, [rating]);

  if (reached === null) return null;
  return (
    <div role="status" className="card-hero flex flex-col items-center gap-2 text-center">
      <Confetti />
      <p className="text-lg font-semibold">New rung reached: {reached}!</p>
    </div>
  );
}
