'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Board, type BoardArrow } from '@/components/Board';
import { parseUci } from '@/lib/chess';
import { getEngine } from '@/lib/engine/engine';
import { describeOutcome, sanList } from '@/lib/play/game';
import { nearestStrength } from '@/lib/play/strength';
import { saveCurrent, saveLast, type LastGame, type SavedGame } from '@/lib/play/storage';
import { useEngineGame } from '@/lib/play/useEngineGame';
import { START_FEN } from '@/lib/review/analyse';
import { GameEnd } from './GameEnd';
import { MoveSans } from './MoveSans';

// One hint is one search, same node budget as the other engine checks.
const HINT_NODES = 80_000;

type Hint = { fen: string; uci: string };

// A game against the computer. It saves after every move and hint, so a reload resumes it.
export function GameView({ saved, onNew }: { saved: SavedGame; onNew: () => void }) {
  const router = useRouter();
  const level = nearestStrength(saved.strength);
  const { color, takebacks, started_at } = saved;
  const { game, error, canTakeback, makeMove, takeback, resign, retry } = useEngineGame({
    startFen: START_FEN,
    userColor: color,
    skill: level.skill,
    movetime: level.movetime,
    initialMoves: saved.moves_uci,
    resigned: saved.resigned,
  });
  const { fen, moves_uci: moves, status, outcome } = game;
  const [hints, setHints] = useState(saved.hints);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const [hintFailed, setHintFailed] = useState(false);

  useEffect(() => {
    saveCurrent({
      strength: saved.strength,
      color,
      takebacks,
      moves_uci: moves,
      hints,
      started_at,
      resigned: outcome?.reason === 'resign',
    });
  }, [saved.strength, color, takebacks, moves, hints, started_at, outcome]);

  async function showHint() {
    setHintBusy(true);
    setHintFailed(false);
    try {
      const ev = await getEngine().evaluate(fen, { nodes: HINT_NODES });
      if (ev.best_uci) {
        setHint({ fen, uci: ev.best_uci });
        setHints((n) => n + 1);
      }
    } catch {
      setHintFailed(true);
    } finally {
      setHintBusy(false);
    }
  }

  // The hint only shows for the position it was asked about.
  const hintMove = hint && hint.fen === fen ? parseUci(hint.uci) : null;
  const arrows: BoardArrow[] = hintMove ? [{ from: hintMove.from, to: hintMove.to }] : [];

  // The review needs the finished game in localStorage, then /play/review reads it.
  function reviewGame() {
    if (!outcome) return;
    const computer = `Computer (about ${level.rating})`;
    const last: LastGame = {
      id: 'local:' + started_at,
      url: '',
      color,
      result: outcome.result,
      end_time: new Date().toISOString(),
      white: { username: color === 'white' ? 'You' : computer, rating: null },
      black: { username: color === 'black' ? 'You' : computer, rating: null },
      moves_uci: moves,
      clocks: [],
      started_at,
    };
    saveLast(last);
    router.push('/play/review');
  }

  const finished = status === 'over' && outcome !== null;
  const statusText = status === 'you' ? 'Your move.' : status === 'engine' ? 'Computer is thinking…' : 'Game over.';

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board
        fen={fen}
        orientation={color}
        onMove={makeMove}
        lastMove={moves.length > 0 ? moves[moves.length - 1] : null}
        arrows={arrows}
      />
      <div className="flex flex-col gap-4">
        <section className="card flex flex-col gap-3" aria-label="Game">
          <p className="text-lg font-bold" aria-live="polite">
            {statusText}
          </p>
          <p className="text-sm text-subtle">
            You play {color}. Computer is about {level.rating}. Hints used: {hints}.
          </p>
          {error && (
            <p role="alert" className="flex flex-wrap items-center gap-2 text-danger">
              {error}
              <button type="button" className="btn" onClick={retry}>
                Try again
              </button>
            </p>
          )}
          {hintFailed && <p role="alert">The hint could not load. Try again.</p>}
          {finished ? (
            <GameEnd heading={describeOutcome(outcome, color)} onReview={reviewGame} onAgain={onNew} />
          ) : (
            <div className="flex flex-wrap gap-2">
              {takebacks && (
                <button type="button" className="btn" disabled={!canTakeback} onClick={takeback}>
                  Takeback
                </button>
              )}
              <button type="button" className="btn" disabled={status !== 'you' || hintBusy} onClick={() => void showHint()}>
                Hint
              </button>
              <button type="button" className="btn" onClick={resign}>
                Resign
              </button>
              <button type="button" className="btn" onClick={onNew}>
                New game
              </button>
            </div>
          )}
        </section>
        <section className="card" aria-label="Moves">
          <MoveSans sans={sanList(START_FEN, moves)} />
        </section>
      </div>
    </div>
  );
}
