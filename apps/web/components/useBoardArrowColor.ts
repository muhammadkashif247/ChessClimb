'use client';

import { useEffect, useState } from 'react';

// Used before the theme token is read (server render, or no token in the page).
export const ARROW_FALLBACK = '#14532d';

function readArrowColor(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--color-board-arrow').trim();
  return value || ARROW_FALLBACK;
}

// The arrow colour from the --color-board-arrow token, re-read when the theme changes on <html>.
export function useBoardArrowColor(): string {
  const [color, setColor] = useState(ARROW_FALLBACK);
  useEffect(() => {
    const update = () => setColor(readArrowColor());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    });
    return () => observer.disconnect();
  }, []);
  return color;
}
