import { ExplainCard } from '@/components/ExplainCard';
import { MoveGlyph } from '@/components/MoveGlyph';
import { Button, Section } from '@/components/ui';
import { explainFacts } from '@/lib/review/facts';
import { coachSentence, evalLine } from '@/lib/review/coach';
import { kindOf } from '@/lib/review/glyph';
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

const FLAGGED = ['inaccuracy', 'mistake', 'blunder'];

// The coach line for the move on the board: what the move was, the best move, and the evaluation.
export function EvalPanel({ game, fens, san, move, complete, onShowWhy, playedIn }: Props) {
  if (san === null) {
    return <p className="text-subtle">Step through the game with the buttons or the arrow keys.</p>;
  }
  if (!move) {
    return (
      <p className="text-subtle">{complete ? `${san} has no analysis.` : `${san} was played. Analysing this move…`}</p>
    );
  }

  const mine = move.side === game.color;
  // Only inaccuracies, mistakes and blunders get an explanation.
  const flagged = FLAGGED.includes(move.label);
  const canShowWhy = mine && (move.label === 'mistake' || move.label === 'blunder') && onShowWhy !== undefined;
  const cacheKey = `${game.id}:${move.ply}`;
  return (
    <div className="flex flex-col gap-4">
      <Section
        title={`${mine ? 'Your move' : 'Opponent’s move'}: ${move.played_san}`}
        action={<MoveGlyph kind={kindOf(move)} size={24} />}
      >
        <p className="text-base">{coachSentence(move)}</p>
        <p className="text-sm text-subtle">{evalLine(move)}</p>
        {move.pv_san.length > 0 && <p className="text-sm text-subtle">Line: {move.pv_san.join(' ')}</p>}
        {playedIn !== undefined && <p className="text-sm font-semibold text-warn">Played in {playedIn} s</p>}
        {canShowWhy && (
          <Button className="self-start" onClick={onShowWhy}>
            Show why
          </Button>
        )}
      </Section>
      {/* Keyed by ply so stepping to another move never shows the previous explanation. */}
      {flagged && <ExplainCard key={cacheKey} cacheKey={cacheKey} facts={explainFacts(game, move, fens[move.ply])} />}
    </div>
  );
}
