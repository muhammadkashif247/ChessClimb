'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Board } from '@/components/Board';
import { EvalGraph } from '@/components/EvalGraph';
import { MoveList } from '@/components/MoveList';
import { GameAssistant } from '@/components/GameAssistant';
import { ShowWhy } from '@/components/ShowWhy';
import { Button } from '@/components/ui';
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
  const current = Math.min(ply, last);
  const lastIndex = current - 1;
  const byPly = useMemo(() => new Map(moves.map((m) => [m.ply, m] as const)), [moves]);
  const move = lastIndex >= 0 ? byPly.get(lastIndex) : undefined;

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
  const split = assistantOpen ? '' : 'lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8';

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
        />
      </div>
    );
  }

  const whyFen = whyMove === null ? '' : fens[whyMove + 1];
  return (
    <div className={shell}>
      <div className="flex justify-end">{assistant}</div>
      <div className={`flex flex-col gap-6 ${split}`}>
        <div className="flex flex-col gap-4">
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
              <Board
                fen={fens[current]}
                orientation={game.color}
                onMove={rejectMove}
                lastMove={lastIndex >= 0 ? game.moves_uci[lastIndex] : null}
              />
              <ReviewNav current={current} last={last} nextMistake={nextMistake} go={go} />
              <p className="text-sm text-subtle">Position {current} of {last}. Use the arrow keys on a keyboard.</p>
              <div role="group" aria-label="More actions" className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-subtle">More</span>
                <Button variant="ghost" aria-pressed={walking} onClick={() => setWalking((v) => !v)}>
                  Walk through
                </Button>
                <RetryButton analysis={analysis} onStart={() => setRetrying(true)} />
                <Button variant="ghost" href={`/analysis?fen=${encodeURIComponent(fens[current])}`}>
                  Analysis board
                </Button>
              </div>
              <Walkthrough on={walking} current={current} last={last} move={move} complete={complete} go={go} />
              <EvalGraph series={series} total={fens.length} current={current} onSelect={go} marks={marks} />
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
          <MoveList sans={sans} analysis={moves} current={current} onSelect={setPly} times={times} />
        </div>
      </div>
    </div>
  );
}
