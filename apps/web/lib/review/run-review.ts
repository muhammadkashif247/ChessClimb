// One review from start to finish: fetch the moves, evaluate every position, report each step, cache when done.
import { uciToSan } from '@/lib/chess';
import { isChessComUrl } from '@/lib/chesscom-url';
import { ClientApiError, clientApi } from '@/lib/client-api';
import type { Engine } from '@/lib/engine/engine';
import type { Eval } from '@/lib/types/analysis';
import { evaluateAll, START_FEN } from './analyse';
import { buildMoves, whiteWinSeries } from './plies';
import { dropReview, readReview, writeReview, type CachedReview } from './review-cache';
import type { Analysis, LiveGame, ReviewState } from './types';
import { positionsOf } from '@/lib/runner/analysis';

type Prepared = { game: LiveGame; fens: string[]; sans: string[] };

function prepare(game: LiveGame): Prepared {
  const fens = positionsOf({ start_fen: START_FEN, moves_uci: game.moves_uci });
  return { game, fens, sans: game.moves_uci.map((uci, i) => uciToSan(fens[i], uci) ?? uci) };
}

function analysisOf({ game, fens, sans }: Prepared, evals: Eval[]): Analysis {
  return {
    game,
    fens,
    sans,
    evals,
    moves: buildMoves(game.moves_uci, fens, evals),
    series: whiteWinSeries(fens, evals),
    complete: evals.length === fens.length,
  };
}

// The finished review from the tab cache, or null when it does not prepare (the caller then fetches afresh).
function fromCache(cached: CachedReview): Analysis | null {
  try {
    return analysisOf(prepare(cached.game), cached.evals);
  } catch {
    return null;
  }
}

// The server names the game's chess.com url on a 502, so no second request is needed for the link.
function failureOf(err: unknown): ReviewState {
  if (!(err instanceof ClientApiError)) return { status: 'error', reason: 'other' };
  if (err.status === 404) return { status: 'error', reason: 'not_found' };
  if (err.status === 502) {
    return { status: 'error', reason: 'unavailable', url: isChessComUrl(err.url) ? err.url : undefined };
  }
  return { status: 'error', reason: 'other' };
}

export type RunOptions = {
  engine: Pick<Engine, 'evaluate'>;
  report: (state: ReviewState) => void;
  cancelled: () => boolean;
};

// Shows the finished review from the tab cache. Returns false when there is none that prepares.
function showCached(cacheKey: string, report: RunOptions['report']): boolean {
  const cached = readReview(cacheKey);
  if (!cached) return false;
  const analysis = fromCache(cached);
  if (analysis) {
    report({ status: 'review', analysis });
    return true;
  }
  dropReview(cacheKey);
  return false;
}

// Evaluates every position of a game, reporting progress, then caches the finished review under cacheKey.
export async function analyseGame(
  game: LiveGame,
  cacheKey: string,
  { engine, report, cancelled }: RunOptions,
): Promise<void> {
  if (showCached(cacheKey, report)) return;

  let prepared: Prepared;
  try {
    prepared = prepare(game);
  } catch {
    report({ status: 'error', reason: 'other' });
    return;
  }
  report({ status: 'review', analysis: analysisOf(prepared, []) });

  let evals: Eval[];
  try {
    evals = await evaluateAll(prepared.fens, engine, {
      cancelled,
      onEval: (so) => report({ status: 'review', analysis: analysisOf(prepared, so) }),
    });
  } catch {
    if (!cancelled()) report({ status: 'error', reason: 'engine' });
    return;
  }
  if (cancelled()) return;

  const done = analysisOf(prepared, evals);
  if (done.complete) writeReview(cacheKey, { game, evals });
  report({ status: 'review', analysis: done });
}

// A server game: the tab cache first, then the moves from the server, then analyseGame.
export async function runReview(gameId: string, opts: RunOptions): Promise<void> {
  if (showCached(gameId, opts.report)) return;

  let game: LiveGame;
  try {
    game = await clientApi<LiveGame>(`/games/${encodeURIComponent(gameId)}/moves`);
  } catch (err) {
    if (!opts.cancelled()) opts.report(failureOf(err));
    return;
  }
  if (opts.cancelled()) return;

  await analyseGame(game, gameId, opts);
}
