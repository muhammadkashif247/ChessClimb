'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Board, type BoardArrow } from '@/components/Board';
import { EvalBar } from '@/components/EvalBar';
import { EvalGraph } from '@/components/EvalGraph';
import { GameAssistant } from '@/components/GameAssistant';
import { MoveGlyph } from '@/components/MoveGlyph';
import { MoveList } from '@/components/MoveList';
import { ShowWhy } from '@/components/ShowWhy';
import { Button } from '@/components/ui';
import { parseUci } from '@/lib/chess';
import { whiteEvalLabel } from '@/lib/review/coach';
import { hasGlyph, kindOf } from '@/lib/review/glyph';
import { ratingBand } from '@/lib/review/facts';
import { retryTargets } from '@/lib/review/retry';
import type { Analysis } from '@/lib/review/types';
import { fastFlags } from '@/lib/review/time-flag';
import { EvalPanel } from './EvalPanel';
import { isTyping, keyTarget } from './keys';
import { ReviewNav } from './ReviewNav';
import { ReviewSummary } from './ReviewSummary';
import { RetryButton } from './RetryButton';
import { RetryMistakes } from './RetryMistakes';
import { Walkthrough } from './Walkthrough';

// Review only: a dropped piece snaps back, the board never changes the game.
const rejectMove = () => false;

type Props = {
  analysis: Analysis;
  // Opens in step mode at this position (?ply=N). Null opens on the summary.
  initialPly?: number | null;
};

// The summary first, then the board, graph and move list for one game (spec 16 §2.3).
export function ReviewView({ analysis, initialPly = null }: Props) {
  const { game, fens, sans, moves, series, complete, evals } = analysis;
  const last = fens.length - 1;
  const [started, setStarted] = useState(initialPly !== null);
  const [ply, setPly] = useState(() => Math.min(initialPly ?? 0, last));
  const [retrying, setRetrying] = useState(false);
  // The move index being explained by "Show why", or null.
  const [whyMove, setWhyMove] = useState<number | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [walking, setWalking] = useState(false);
  // "Best" draws the engine's best move for the move on screen, from the position before it.
  const [showBest, setShowBest] = useState(false);
  const current = Math.min(ply, last);
  const lastIndex = current - 1;
  const byPly = useMemo(() => new Map(moves.map((m) => [m.ply, m] as const)), [moves]);
  const move = lastIndex >= 0 ? byPly.get(lastIndex) : undefined;
  const lastUci = lastIndex >= 0 ? game.moves_uci[lastIndex] : null;
  const bestUci = lastIndex >= 0 ? (evals[lastIndex]?.best_uci ?? '') : '';
  const bestParts = bestUci ? parseUci(bestUci) : null;
  const arrows: BoardArrow[] = showBest && bestParts ? [{ from: bestParts.from, to: bestParts.to }] : [];
  // The glyph sits on the square the move went to.
  const lastTo = lastUci ? parseUci(lastUci)?.to : undefined;
  const badge =
    move && lastTo && hasGlyph(kindOf(move))
      ? { square: lastTo, glyph: <MoveGlyph kind={kindOf(move)} size="5cqw" /> }
      : undefined;
  const whiteWin = series[current] ?? 50;
  const flipped = game.color === 'black';

  const mistakes = useMemo(() => retryTargets(moves, game.color), [moves, game.color]);
  // A mistake's position is the one after it, so the move panel shows it and the graph dot lands there.
  const marks = useMemo(() => mistakes.map((m) => ({ ply: m.ply + 1, label: m.label })), [mistakes]);
  const nextMistake = marks.find((m) => m.ply > current)?.ply ?? null;
  const times = useMemo(() => fastFlags(game, moves), [game, moves]);

  const showingBoard = started && !retrying && whyMove === null;
  useEffect(() => {
    if (!showingBoard) return;
    function onKey(event: KeyboardEvent) {
      if (isTyping(event.target)) return;
      const target = keyTarget(event.key, current, last);
      if (target === null) return;
      event.preventDefault();
      setPly(target);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, last, showingBoard]);

  // Stable, so the walkthrough timer is not restarted by every analysis update.
  const go = useCallback((target: number) => setPly(Math.min(last, Math.max(0, target))), [last]);
  const start = (target: number) => {
    go(target);
    setStarted(true);
  };

  // The assistant sits above both views. Its panel is a fixed 24rem column on lg: while it is open the review
  // keeps clear of it (one column, margin on the right).
  const assistant = (
    <GameAssistant
      analysis={analysis}
      current={current}
      band={ratingBand(game[game.color].rating)}
      open={assistantOpen}
      onOpenChange={setAssistantOpen}
      onJump={(target) => {
        setRetrying(false);
        setWhyMove(null);
        start(target);
      }}
    />
  );
  const shell = `flex flex-col gap-6 ${assistantOpen ? 'lg:mr-[24rem]' : ''}`;
  // Two columns from lg: board about 55% of the content, panel 40% (min 320px). An open Assistant stacks everything.
  const split = assistantOpen ? '' : 'lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)] lg:items-start lg:gap-4';

  if (!started) {
    return (
      <div className={shell}>
        <div className="flex justify-end">{assistant}</div>
        <ReviewSummary
          game={game}
          moves={moves}
          series={series}
          sans={sans}
          complete={complete}
          onStart={() => start(0)}
          onJump={start}
          twoColumn={!assistantOpen}
        />
      </div>
    );
  }

  const whyFen = whyMove === null ? '' : fens[whyMove + 1];
  return (
    <div className={shell}>
      <div className="flex justify-end">{assistant}</div>
      <div className={`flex flex-col gap-6 ${split}`}>
        {/* The board stays in view while the move list scrolls. Only the board view is sticky: a tall retry list must not be cut off. */}
        <div className={`flex flex-col gap-4 ${split && showingBoard ? 'lg:sticky lg:top-8 lg:self-start' : ''}`}>
          {retrying ? (
            <RetryMistakes analysis={analysis} onExit={() => setRetrying(false)} />
          ) : whyMove !== null ? (
            <ShowWhy
              key={whyMove}
              fen={whyFen}
              moves={evals[whyMove + 1]?.pv_uci ?? []}
              userColor={game.color}
              onClose={() => setWhyMove(null)}
            />
          ) : (
            <>
              {/* Eval bar and board: a column on phones is strip, board; from lg the bar sits left of the board. */}
              <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch lg:gap-1">
                <EvalBar whiteWin={whiteWin} label={whiteEvalLabel(fens[current], evals[current])} flipped={flipped} />
                <Board
                  fen={fens[current]}
                  orientation={game.color}
                  onMove={rejectMove}
                  lastMove={lastUci}
                  arrows={arrows}
                  badge={badge}
                  wide
                />
              </div>
              {walking && (
                <Walkthrough on={walking} current={current} last={last} move={move} complete={complete} go={go} />
              )}
            </>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <EvalPanel
            game={game}
            fens={fens}
            san={lastIndex >= 0 ? sans[lastIndex] : null}
            move={move}
            complete={complete}
            onShowWhy={move ? () => setWhyMove(move.ply) : undefined}
            playedIn={move ? times.get(move.ply) : undefined}
          />
          {showingBoard && (
            <>
              <ReviewNav
                current={current}
                last={last}
                nextMistake={nextMistake}
                go={go}
                actions={
                  <>
                    <Button aria-pressed={showBest} disabled={!bestParts} onClick={() => setShowBest((v) => !v)}>
                      Best
                    </Button>
                    <RetryButton analysis={analysis} onStart={() => setRetrying(true)} />
                  </>
                }
              />
              <p className="text-sm text-subtle">
                Position {current} of {last}. Use the arrow keys on a keyboard.
              </p>
            </>
          )}
          <MoveList sans={sans} analysis={moves} current={current} onSelect={setPly} times={times} />
          {showingBoard && (
            <>
              <EvalGraph series={series} total={fens.length} current={current} onSelect={go} marks={marks} />
              <div role="group" aria-label="More actions" className="flex flex-wrap items-center gap-2">
                <span className="mr-2 text-sm text-subtle">More</span>
                {/* Only the first ghost button hangs its padding into the margin (-ml-4); a second one would overlap it. */}
                <Button className="-ml-4" variant="ghost" aria-pressed={walking} onClick={() => setWalking((v) => !v)}>
                  Walk through
                </Button>
                <Button variant="ghost" href={`/analysis?fen=${encodeURIComponent(fens[current])}`}>
                  Analysis board
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
