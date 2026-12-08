'use client';

import { useEffect, useRef, useState } from 'react';

// Returns `value`, but changes at most once per `ms`. The latest value always wins.
export function useThrottled<T>(value: T, ms: number): T {
  const [shown, setShown] = useState(value);
  const lastShownAt = useRef(0);

  useEffect(() => {
    const wait = Math.max(0, lastShownAt.current + ms - Date.now());
    const id = setTimeout(() => {
      lastShownAt.current = Date.now();
      setShown(value);
    }, wait);
    return () => clearTimeout(id);
  }, [value, ms]);

  return shown;
}
