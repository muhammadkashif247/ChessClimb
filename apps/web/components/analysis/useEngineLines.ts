'use client';

import { useEffect, useRef, useState } from 'react';
import { getEngine } from '@/lib/engine/engine';
import type { Line } from '@/lib/engine/uci';

// The fen tags the result, so lines for an earlier position are never shown for the current one.
type State = { fen: string | null; lines: Line[] | null; failed: boolean };

// Analyses the position whenever it, the depth or the line count changes. A null fen waits (settings not loaded).
// Only the newest request may set the result, and a queued request that is already superseded never reaches the engine.
export function useEngineLines(fen: string | null, depth: number, multipv: number): { lines: Line[] | null; failed: boolean } {
  const [state, setState] = useState<State>({ fen: null, lines: null, failed: false });
  const request = useRef(0);

  useEffect(() => {
    if (fen === null) return;
    const id = ++request.current;
    const isStale = () => id !== request.current;
    setState({ fen, lines: null, failed: false });
    getEngine()
      .analyse(fen, { depth, multipv, isStale })
      .then(
        (lines) => {
          if (!isStale()) setState({ fen, lines, failed: false });
        },
        () => {
          if (!isStale()) setState({ fen, lines: null, failed: true });
        },
      );
  }, [fen, depth, multipv]);

  const current = state.fen === fen;
  return { lines: current ? state.lines : null, failed: current && state.failed };
}
