// "Game story" card (spec 12 section 1). Browser only. Facts are built from the finished live review;
// the AI only words them. Any failure, or no key, gives the template below.
import { keyMoments, sideSummary, type ScoredMove, type Side } from '@/lib/review/score';
import { ratingBand } from '@/lib/review/facts';
import type { Analysis, LiveMove } from '@/lib/review/types';
import type { Label } from '@/lib/engine/win';
import { evalBucket } from '@/lib/review/plain-eval';
import { grounded } from './grounded';
import { explainSystem } from './prompts';
import { allMovesAllowed, numbersFromFacts } from './validate';

export type StoryInput = Pick<Analysis, 'game' | 'moves' | 'series' | 'sans'>;

export type StoryFacts = {
  result: string;
  you: Side;
  players: Record<Side, { name: string; rating: number | null; accuracy: number | null; counts: Record<Label, number> }>;
  key_moments: {
    move_number: number;
    side: Side;
    played_san: string;
    best_san: string;
    label: Label;
    // Plain buckets for the mover, e.g. "about equal" or "clearly worse". No numbers.
    before: string;
    after: string;
  }[];
  player_band: string;
};

export type GameStory = { headline: string; story: string; lesson: string };

const MAX = { headline: 60, story: 400, lesson: 160 } as const;

// `index` is the move's index in moves_uci: 0 is white's first move (move 1), 1 is black's (move 1 too).
function moveNumber(index: number): number {
  return Math.floor(index / 2) + 1;
}

/** Deterministic facts for one finished game. The top three swings are the key moments. */
export function storyFacts({ game, moves, series }: StoryInput): StoryFacts {
  const scored: ScoredMove[] = moves.map((m) => ({ side: m.side, label: m.label, accuracy: m.accuracy }));
  const side = (s: Side) => {
    const sum = sideSummary(scored, s);
    const p = game[s];
    return {
      name: p.username,
      rating: p.rating,
      accuracy: sum.accuracy === null ? null : Math.round(sum.accuracy),
      counts: sum.counts,
    };
  };
  const key_moments = keyMoments(series, 3).flatMap((km) => {
    const move: LiveMove | undefined = moves.find((m) => m.ply === km.ply - 1);
    if (!move) return [];
    return [
      {
        move_number: moveNumber(move.ply),
        side: move.side,
        played_san: move.played_san,
        best_san: move.best_san,
        label: move.label,
        before: evalBucket(move.cp_before, move.mate_before),
        after: evalBucket(move.cp_after, move.mate_after),
      },
    ];
  });
  return {
    result: game.result,
    you: game.color,
    players: { white: side('white'), black: side('black') },
    key_moments,
    player_band: ratingBand(game[game.color].rating),
  };
}

const storySchema = {
  type: 'object',
  properties: { headline: { type: 'string' }, story: { type: 'string' }, lesson: { type: 'string' } },
  required: ['headline', 'story', 'lesson'],
  additionalProperties: false,
};

function storySystem(band: string): string {
  return (
    `${explainSystem(band)} For this whole game, reply as JSON with: headline (at most ${MAX.headline} ` +
    `characters), story (two or three short sentences, at most ${MAX.story} characters, saying how the game ` +
    `went and the turning point) and lesson (one short takeaway, at most ${MAX.lesson} characters).`
  );
}

const RESULT_WORD: Record<string, string> = { win: 'won', loss: 'lost', draw: 'drew' };
const KIND_PHRASE: Partial<Record<Label, string>> = { blunder: 'a big mistake', mistake: 'a mistake', inaccuracy: 'an inaccuracy' };

/** The deterministic story: no key, or any AI failure. */
export function storyTemplate(facts: StoryFacts): GameStory {
  const you = facts.players[facts.you];
  const word = RESULT_WORD[facts.result] ?? 'finished';
  const headline =
    you.accuracy === null ? `You ${word} this game` : `You ${word} with ${you.accuracy}% accuracy`;

  const km = facts.key_moments[0];
  const whose = km?.side === facts.you ? 'you' : 'them';
  const story = km
    ? km.played_san === km.best_san
      ? `Move ${km.move_number}: ${whose === 'you' ? 'you' : 'they'} played ${km.played_san}, the best move. For ${whose}, the position went from ${km.before} to ${km.after}.`
      : `Move ${km.move_number}: ${whose === 'you' ? 'you' : 'they'} played ${km.played_san}; ${km.best_san} was stronger. For ${whose}, the position went from ${km.before} to ${km.after}.`
    : 'No big swings showed up in this game.';

  const common = (['blunder', 'mistake', 'inaccuracy'] as Label[]).reduce<Label | null>(
    (top, l) => (you.counts[l] > (top ? you.counts[top] : 0) ? l : top),
    null,
  );
  const lesson = common
    ? `Your most common kind of mistake was ${KIND_PHRASE[common]}. Pause before each move.`
    : 'Keep this same care in your next game.';

  return { headline, story, lesson };
}

/** Length caps, no move but the facts' SANs, and no number that is not in the facts. */
export function passesStoryChecks(story: GameStory, facts: StoryFacts): boolean {
  if (story.headline.length > MAX.headline || story.story.length > MAX.story || story.lesson.length > MAX.lesson) {
    return false;
  }
  const texts = [story.headline, story.story, story.lesson];
  const sans = facts.key_moments.flatMap((m) => [m.played_san, m.best_san]);
  if (!texts.every((t) => t.trim() !== '')) return false;
  if (!allMovesAllowed(texts, sans)) return false;
  return numbersFromFacts(texts, facts);
}

export async function gameStory(analysis: StoryInput): Promise<{ story: GameStory; source: 'ai' | 'template' }> {
  const facts = storyFacts(analysis);
  const result = await grounded<GameStory>({
    kind: 'game_story',
    facts,
    system: storySystem(facts.player_band),
    schemaName: 'game_story',
    schema: storySchema,
    maxTokens: 300,
    fields: ['headline', 'story', 'lesson'],
    valid: (s) => passesStoryChecks(s, facts),
    template: () => storyTemplate(facts),
  });
  return { story: result.value, source: result.source };
}
