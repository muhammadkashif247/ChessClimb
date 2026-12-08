'use client';

import { useEffect, useState, type CSSProperties } from 'react';

const COLOURS = ['bg-accent-bright', 'bg-gold', 'bg-xp', 'bg-streak', 'bg-info'];
const PIECES = 16;
const LIFETIME_MS = 1200;

type Piece = { className: string; style: CSSProperties };

function makePieces(): Piece[] {
  return Array.from({ length: PIECES }, (_, i) => ({
    className: `${COLOURS[i % COLOURS.length]} animate-confetti`,
    style: {
      left: `${Math.round(Math.random() * 90)}%`,
      '--x': `${Math.round(Math.random() * 240 - 120)}px`,
      '--r': `${Math.round(Math.random() * 720 - 360)}deg`,
      '--d': `${Math.round(Math.random() * 150)}ms`,
    } as CSSProperties,
  }));
}

// Burst of decorative pieces. Mounts client side only and clears after LIFETIME_MS; nothing shows under reduced motion.
export function Confetti() {
  const [pieces, setPieces] = useState<Piece[] | null>(null);

  useEffect(() => {
    const reduced =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    setPieces(makePieces());
    const timer = setTimeout(() => setPieces(null), LIFETIME_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!pieces) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p, i) => (
        <span key={i} className={`absolute top-1/3 h-2.5 w-2 rounded-sm ${p.className}`} style={p.style} />
      ))}
    </div>
  );
}
