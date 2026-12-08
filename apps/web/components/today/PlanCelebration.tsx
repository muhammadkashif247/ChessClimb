'use client';

import { useEffect, useState } from 'react';
import { Confetti } from '@/components/Confetti';

// Local calendar day as YYYY-MM-DD, the key suffix for once-a-day confetti.
function localDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Shown when the plan is complete. Confetti plays once per local day (localStorage cc:confetti:<date>).
export function PlanCelebration() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      const key = `cc:confetti:${localDay()}`;
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, '1');
      setShow(true);
    } catch {
      // Storage blocked: skip the celebration rather than fail the page.
    }
  }, []);

  return show ? <Confetti /> : null;
}
