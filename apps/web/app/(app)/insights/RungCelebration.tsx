'use client';

import { useEffect, useState } from 'react';
import { Notice } from '@/components/ui';

export const RUNG_KEY = 'cc:rung';

// Notes a new target once: the first visit only stores the floor, later rises show one line and store it.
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
    <Notice tone="success">
      <span className="font-semibold">New target reached: {reached}</span>
    </Notice>
  );
}
