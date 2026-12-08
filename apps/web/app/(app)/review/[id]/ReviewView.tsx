'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Board } from '@/components/Board';
import { PositionChat } from '@/components/PositionChat';
import { EvalGraph } from '@/components/EvalGraph';
import { MoveList } from '@/components/MoveList';
import { ratingBand } from '@/lib/review/facts';
import type { Analysis } from '@/lib/review/types';
import { EvalPanel } from './EvalPanel';
import { ReviewSummary } from './ReviewSummary';
import { RetryButton } from './RetryButton';
import { RetryMistakes } from './RetryMistakes';
import { Walkthrough } from './Walkthrough';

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

// The board, the graph and the move list for one game. `analysis` fills in while the engine runs.
export function ReviewView({ analysis }: { analysis: Analysis }) {
  const { game, fens, sans, moves, series, complete } = analysis;
  const last = fens.length - 1;
  const [ply, setPly] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const current = Math.min(ply, last);
  const lastIndex = current - 1;
  const byPly = useMemo(() => new Map(moves.map((m) => [m.ply, m] as const)), [moves]);
  const move = lastIndex >= 0 ? byPly.get(lastIndex) : undefined;

  // Retry mode has its own board, so the review's arrow keys are off while it runs.
  useEffect(() => {
    if (retrying) return;
    function onKey(event: KeyboardEvent) {
      if (isTyping(event.target)) return;
      const target = keyTarget(event.key, current, last);
      if (target === null) return;
      event.preventDefault();
      setPly(target);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, last, retrying]);

  // Stable, so the walkthrough timer is not restarted by every analysis update.
  const go = useCallback((target: number) => setPly(Math.min(last, Math.max(0, target))), [last]);

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-4">
        {retrying ? (
          <RetryMistakes analysis={analysis} onExit={() => setRetrying(false)} />
        ) : (
          <>
            <Board
              fen={fens[current]}
              orientation={game.color}
              onMove={rejectMove}
              lastMove={lastIndex >= 0 ? game.moves_uci[lastIndex] : null}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-subtle">Position {current} of {last}. Use the arrow keys on a keyboard.</p>
              <Link href={`/analysis?fen=${encodeURIComponent(fens[current])}`} className="btn">
                Open in analysis board
              </Link>
            </div>
            <Walkthrough current={current} last={last} move={move} complete={complete} go={go} />
            <RetryButton analysis={analysis} onStart={() => setRetrying(true)} />
            <EvalGraph series={series} total={fens.length} current={current} onSelect={go} />
          </>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <ReviewSummary
          game={game}
          moves={moves}
          series={series}
          sans={sans}
          complete={complete}
          onJump={go}
        />
        <EvalPanel
          game={game}
          fens={fens}
          san={lastIndex >= 0 ? sans[lastIndex] : null}
          move={move}
          complete={complete}
        />
        <PositionChat
          fen={fens[current]}
          band={ratingBand(game[game.color].rating)}
          context={`Move ${current} of your game`}
        />
        <MoveList sans={sans} analysis={moves} current={current} onSelect={setPly} />
      </div>
    </div>
  );
}
