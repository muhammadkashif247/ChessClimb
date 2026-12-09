import { GameStoryCard } from '@/components/GameStoryCard';
import { Button, Section, Stat } from '@/components/ui';
import { MoveGlyph } from '@/components/MoveGlyph';
import { GLYPH_WORDS, type GlyphKind } from '@/lib/review/glyph';
import { keyMoments, sideSummary, type Side } from '@/lib/review/score';
import type { LiveGame, LiveMove } from '@/lib/review/types';

const ORDER: GlyphKind[] = ['brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'];

type Props = {
  game: LiveGame;
  moves: LiveMove[];
  series: number[];
  sans: string[];
  complete: boolean;
  onStart: () => void;
  // Jumps to a ply (the position after a move) in step mode.
  onJump: (ply: number) => void;
  // False while the Assistant panel is open: the summary stacks in one column.
  twoColumn?: boolean;
};

// "12. Nf3" for the move that led to ply `ply`; black's moves use "12... e5".
function moveName(ply: number, sans: string[]): string {
  const index = ply - 1;
  const number = Math.floor(index / 2) + 1;
  return `${number}${index % 2 === 0 ? '.' : '...'} ${sans[index] ?? ''}`;
}

// The first thing on the review page (spec 16 §2.3): both accuracies, the user's label counts, three key moments.
export function ReviewSummary({ game, moves, series, sans, complete, onStart, onJump, twoColumn = true }: Props) {
  const scored = moves.map((m) => ({
    side: m.side,
    label: m.label,
    accuracy: m.accuracy,
  }));
  const players: { side: Side; name: string; rating: number | null }[] = [
    { side: 'white', name: game.white.username, rating: game.white.rating },
    { side: 'black', name: game.black.username, rating: game.black.rating },
  ];
  const mine = sideSummary(scored, game.color);
  const counts: Record<GlyphKind, number> = {
    ...mine.counts,
    brilliant: moves.filter((m) => m.side === game.color && m.brilliant).length,
  };
  const moments = complete ? keyMoments(series) : [];

  return (
    <div
      className={`flex flex-col gap-6 ${twoColumn ? 'lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)] lg:items-start lg:gap-4' : ''}`}
    >
      <Section title="Summary">
        <div className="grid grid-cols-2 gap-4">
          {players.map(({ side, name, rating }) => {
            const summary = sideSummary(scored, side);
            return (
              <Stat
                key={side}
                label={game.color === side ? `${name} (you)` : name}
                value={summary.accuracy === null ? '—' : `${Math.round(summary.accuracy)}%`}
                hint={`Accuracy · rated ${rating ?? '—'}`}
              />
            );
          })}
        </div>
        <ul aria-label="Your move labels" className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {ORDER.map((kind) => (
            <li key={kind} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <MoveGlyph kind={kind} size={18} />
              <span>{GLYPH_WORDS[kind]}</span>
              <span className="font-semibold tabular-nums">{counts[kind]}</span>
            </li>
          ))}
        </ul>
        <Button variant="primary" className="max-w-full self-start" onClick={onStart}>
          Start review
        </Button>
      </Section>

      <div className="flex flex-col gap-6">
        {moments.length > 0 && (
          <Section title="Key moments">
            <div className="flex flex-col gap-2">
              {moments.map((m) => (
                <Button
                  key={m.ply}
                  block
                  onClick={() => onJump(m.ply)}
                  aria-label={`Jump to ${moveName(m.ply, sans)}, a swing of ${Math.round(m.swing)} points`}
                >
                  {moveName(m.ply, sans)}
                </Button>
              ))}
            </div>
          </Section>
        )}

        {complete && <GameStoryCard game={game} moves={moves} series={series} sans={sans} />}
      </div>
    </div>
  );
}
