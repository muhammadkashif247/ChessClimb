import { ExplainCard } from '@/components/ExplainCard';
import { MoveLabelBadge } from '@/components/MoveList';
import { formatEval } from '@/lib/format';
import type { MoveAnalysis } from '@/lib/types';

type Props = {
  gameId: string;
  // The move just played, or null at the start of the game.
  san: string | null;
  // Present only for the user's own moves.
  analysis?: MoveAnalysis;
  analysed: boolean;
};

function Note({ text }: { text: string }) {
  return <p className="card text-subtle">{text}</p>;
}

// Explains the move just played. Scores are from the user's point of view.
export function EvalPanel({ gameId, san, analysis, analysed }: Props) {
  if (san === null) {
    return <Note text="Step through the game with the buttons or the arrow keys." />;
  }
  if (!analysed) return <Note text={`${san} was played. This game has no analysis yet.`} />;
  if (!analysis) return <Note text={`${san} is your opponent’s move. Only your moves are scored.`} />;

  const evalBefore = formatEval(analysis.cp_before, analysis.mate_before);
  const evalAfter = formatEval(analysis.cp_after, analysis.mate_after);
  // Only blunders, mistakes and inaccuracies get an explanation.
  const flagged = analysis.label !== 'best' && analysis.label !== 'good';
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="eval-title" className="card flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="eval-title" className="text-lg font-semibold">
            Your move: {analysis.played_san}
          </h2>
          <MoveLabelBadge label={analysis.label} />
        </div>
        <p>
          Evaluation (you):{' '}
          <span className="font-semibold tabular-nums">
            {evalBefore} → {evalAfter}
          </span>
        </p>
        {analysis.played_san === analysis.best_san ? (
          <p>You played the best move.</p>
        ) : (
          <p>
            Best move: <span className="font-semibold">{analysis.best_san}</span>
          </p>
        )}
        {analysis.pv_san.length > 0 && <p className="text-sm text-subtle">Line: {analysis.pv_san.join(' ')}</p>}
      </section>
      {/* Keyed by ply so stepping to another move never shows the previous explanation. */}
      {flagged && <ExplainCard key={analysis.ply} gameId={gameId} ply={analysis.ply} />}
    </div>
  );
}
