'use client';

import { useLayoutEffect, useState } from 'react';

type Props = { to: number; from?: number; ms?: number };

const format = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n));

// Renders the final value on the server and under reduced motion; otherwise counts up with ease-out.
export function CountUp({ to, from = 0, ms = 700 }: Props) {
  const [value, setValue] = useState(to);

  useLayoutEffect(() => {
    const reduced =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setValue(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    setValue(from);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setValue(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, from, ms]);

  return <span>{format(value)}</span>;
}
