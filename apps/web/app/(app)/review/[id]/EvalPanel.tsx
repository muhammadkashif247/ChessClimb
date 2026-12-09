import { ExplainCard } from '@/components/ExplainCard';
import { MoveLabelBadge } from '@/components/MoveList';
import { formatEval } from '@/lib/format';
import { explainFacts } from '@/lib/review/facts';
import type { LiveGame, LiveMove } from '@/lib/review/types';

type Props = {
  game: LiveGame;
  // Every position of the game, so the explanation can use the position before the move.
  fens: string[];
  // The move just played, or null at the start of the game.
  san: string | null;
  // The analysed row for that move. Missing while the engine has not reached it yet.
  move?: LiveMove;
  complete: boolean;
  // Opens "Show why" for the user's own mistake or blunder (spec 16 §2.1).
  onShowWhy?: () => void;
  // Seconds the move took, when it was one of the user's fast mistakes (spec 16 §3.3).
  playedIn?: number;
};

function Note({ text }: { text: string }) {
  return <p className="card text-subtle">{text}</p>;
}

const FLAGGED = ['inaccuracy', 'mistake', 'blunder'];

// Explains the move just played, for either side. Evals are from the mover's point of view.
export function EvalPanel({ game, fens, san, move, complete, onShowWhy, playedIn }: Props) {
  if (san === null) {
    return <Note text="Step through the game with the buttons or the arrow keys." />;
  }
  if (!move) {
    return <Note text={complete ? `${san} has no analysis.` : `${san} was played. Analysing this move…`} />;
  }

  const mine = move.side === game.color;
  const evalBefore = formatEval(move.cp_before, move.mate_before);
  const evalAfter = formatEval(move.cp_after, move.mate_after);
  // Only inaccuracies, mistakes and blunders get an explanation.
  const flagged = FLAGGED.includes(move.label);
  const canShowWhy = mine && (move.label === 'mistake' || move.label === 'blunder') && onShowWhy !== undefined;
  const cacheKey = `${game.id}:${move.ply}`;
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="eval-title" className="card flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="eval-title" className="text-lg font-semibold">
            {mine ? 'Your move' : 'Opponent’s move'}: {move.played_san}
          </h2>
          <MoveLabelBadge label={move.label} />
        </div>
        <p>
          Evaluation (for the side that moved):{' '}
          <span className="font-semibold tabular-nums">
            {evalBefore} → {evalAfter}
          </span>
        </p>
        {move.played_san === move.best_san ? (
          <p>This is the engine’s best move.</p>
        ) : (
          <p>
            Best move: <span className="font-semibold">{move.best_san}</span>
          </p>
        )}
        {move.pv_san.length > 0 && <p className="text-sm text-subtle">Line: {move.pv_san.join(' ')}</p>}
        {playedIn !== undefined && <p className="text-sm font-semibold text-warn">Played in {playedIn} s</p>}
        {canShowWhy && (
          <button type="button" className="btn w-fit" onClick={onShowWhy}>
            Show why
          </button>
        )}
      </section>
      {/* Keyed by ply so stepping to another move never shows the previous explanation. */}
      {flagged && (
        <ExplainCard key={cacheKey} cacheKey={cacheKey} facts={explainFacts(game, move, fens[move.ply])} />
      )}
    </div>
  );
}
