'use client';

import { useEffect, useMemo, useState } from 'react';
import { Board } from '@/components/Board';
import { MoveList } from '@/components/MoveList';
import { applyUci } from '@/lib/chess';
import type { GameDetail } from '@/lib/types';
import { EvalPanel } from './EvalPanel';

// FEN after each ply: index 0 is the start, index n is the position after the last move.
function buildFens(start: string, uci: string[]): string[] {
  const fens = [start];
  for (const move of uci) {
    const next = applyUci(fens[fens.length - 1], move);
    if (next === null) break;
    fens.push(next);
  }
  return fens;
}

// Arrow keys must keep working in the page, but typing into a field must not move the board.
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

function keyTarget(key: string, current: number, last: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, current - 1);
    case 'ArrowRight':
      return Math.min(last, current + 1);
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
}

// Review only: a dropped piece snaps back, the board never changes the game.
const rejectMove = () => false;

export function ReviewView({ game }: { game: GameDetail }) {
  const fens = useMemo(() => buildFens(game.start_fen, game.moves_uci), [game.start_fen, game.moves_uci]);
  const last = fens.length - 1;
  const [ply, setPly] = useState(0);
  const current = Math.min(ply, last);
  const byPly = useMemo(() => new Map(game.analysis.map((a) => [a.ply, a] as const)), [game.analysis]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (isTyping(event.target)) return;
      const target = keyTarget(event.key, current, last);
      if (target === null) return;
      event.preventDefault();
      setPly(target);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, last]);

  const go = (target: number) => setPly(Math.min(last, Math.max(0, target)));
  const lastMoveIndex = current - 1;

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-4">
        <Board
          fen={fens[current]}
          orientation={game.color}
          onMove={rejectMove}
          lastMove={lastMoveIndex >= 0 ? game.moves_uci[lastMoveIndex] : null}
        />
        <nav aria-label="Move navigation" className="grid grid-cols-4 gap-2">
          <button type="button" className="btn" onClick={() => go(0)} disabled={current === 0}>
            First
          </button>
          <button
            type="button"
            className="btn"
            aria-label="Previous move"
            onClick={() => go(current - 1)}
            disabled={current === 0}
          >
            Prev
          </button>
          <button
            type="button"
            className="btn"
            aria-label="Next move"
            onClick={() => go(current + 1)}
            disabled={current === last}
          >
            Next
          </button>
          <button type="button" className="btn" onClick={() => go(last)} disabled={current === last}>
            Last
          </button>
        </nav>
        <p className="text-sm text-subtle" aria-live="polite">
          Position {current} of {last}. Use the arrow keys on a keyboard.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <EvalPanel
          gameId={game.id}
          san={lastMoveIndex >= 0 ? game.moves_san[lastMoveIndex] : null}
          analysis={lastMoveIndex >= 0 ? byPly.get(lastMoveIndex) : undefined}
          analysed={game.analysis.length > 0}
        />
        <MoveList sans={game.moves_san} analysis={game.analysis} current={current} onSelect={setPly} />
      </div>
    </div>
  );
}
