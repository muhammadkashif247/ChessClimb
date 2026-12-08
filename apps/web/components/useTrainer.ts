import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { clientApi } from '@/lib/client-api';
import { applyUci } from '@/lib/chess';
import { queueAttempt, readBatch, saveBatch, takeCached, type PuzzleSource } from '@/lib/offline';
import {
  isUserTurn,
  playAutoMove,
  playUserMove,
  solutionSan,
  startSolve,
  type Solve,
} from '@/lib/puzzle-solve';
import type { Puzzle, PuzzleAttemptResponse, PuzzleBatchResponse } from '@/lib/types';
import type { AttemptView } from './PuzzleStatus';
import { useAttemptSync } from './useAttemptSync';

export const BATCH_N = 10;
const OWN_EMPTY_TEXT = 'No puzzles yet. Sync and let your games be analysed; each mistake becomes a puzzle.';
const LIBRARY_EMPTY_TEXT = 'No extra puzzles for you right now. Try again later.';
// Pause before the lichess setup move and the opponent's reply, so the user can see the last move.
const REPLY_DELAY_MS = 600;

// "Fix your mistakes": a fixed set, then onFinish instead of refilling.
export type TrainerSession = {
  size: number;
  emptyText: string;
  onPuzzleEnd: (puzzle: Puzzle, solved: boolean) => void;
  onFinish: () => void;
  renderAfter: (puzzle: Puzzle, solved: boolean) => ReactNode;
};

// All puzzle-trainer state and effects. The component only renders what this returns.
export function useTrainer(source: PuzzleSource, session?: TrainerSession) {
  const size = session?.size ?? BATCH_N;
  const fromSession = session !== undefined;
  const emptyText = session?.emptyText ?? (source === 'own' ? OWN_EMPTY_TEXT : LIBRARY_EMPTY_TEXT);
  const [theme, setTheme] = useState('');
  const [queue, setQueue] = useState<Puzzle[]>([]);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [solve, setSolve] = useState<Solve>({ fen: '', next: 0, status: 'failed' });
  const [startedAt, setStartedAt] = useState(0);
  const [solution, setSolution] = useState<string[]>([]);
  const [result, setResult] = useState<AttemptView | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Any hint used on this puzzle: a hinted solve is recorded as a miss (the attempt API has no hint field).
  const [hinted, setHinted] = useState(false);
  // The last wrong move, a legal UCI, for the "Why didn't that work?" card.
  const [wrongUci, setWrongUci] = useState<string | null>(null);

  const show = useCallback((p: Puzzle) => {
    setPuzzle(p);
    setSolve(startSolve(p));
    setStartedAt(Date.now());
    setSolution([]);
    setResult(null);
    setHinted(false);
    setWrongUci(null);
  }, []);

  // Online: the server picks the set. Offline (or the server is down): the saved batch. Sessions never use it.
  const refill = useCallback(
    async (pickedTheme: string) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ n: String(size) });
      params.set('source', source);
      if (pickedTheme) params.set('theme', pickedTheme);
      let items: Puzzle[];
      try {
        const res = await clientApi<PuzzleBatchResponse>(`/puzzles/next?${params}`);
        setRating(res.puzzle_rating);
        setOffline(false);
        items = res.items;
      } catch (err) {
        items = fromSession ? [] : takeCached(source, BATCH_N);
        if (items.length === 0) {
          setError(err instanceof Error ? err.message : 'Puzzles could not load.');
          setLoading(false);
          return;
        }
        setRating(readBatch(source)?.puzzle_rating ?? null);
        setOffline(true);
      }
      const [first, ...rest] = items;
      setQueue(rest);
      if (first) show(first);
      else setError(emptyText);
      setLoading(false);
    },
    [show, size, source, fromSession, emptyText],
  );

  useEffect(() => {
    void refill('');
    // Keep the offline cache fresh while online. Failure just leaves the old cache in place.
    clientApi<PuzzleBatchResponse>(`/puzzles/batch?n=50&source=${source}`)
      .then((batch) => saveBatch(source, batch))
      .catch(() => undefined);
  }, [refill, source]);

  const userId = useAttemptSync(setRating);

  // Posts the attempt, or queues it when the server cannot be reached.
  const record = useCallback(
    async (p: Puzzle, solved: boolean, ms: number) => {
      setResult({ solved, state: 'saving', delta: null });
      try {
        const res = await clientApi<PuzzleAttemptResponse>(`/puzzles/${encodeURIComponent(p.id)}/attempt`, {
          method: 'POST',
          body: { solved, ms },
        });
        setRating(res.puzzle_rating);
        setResult({ solved, state: 'saved', delta: res.delta });
      } catch {
        if (userId) {
          queueAttempt(userId, { puzzle_id: p.id, solved, ms, at: new Date().toISOString() });
          setResult({ solved, state: 'queued', delta: null });
        } else {
          // No user is known yet, so the attempt cannot be owned by anyone. Say so instead of queueing it.
          setResult({ solved, state: 'failed', delta: null });
        }
      }
    },
    [userId],
  );

  // Applies a solver step. When the puzzle ends, record it once.
  const commit = useCallback(
    (next: Solve) => {
      setSolve(next);
      if (!puzzle || next.status === 'playing') return;
      const solved = next.status === 'solved' && !hinted;
      setStreak((s) => (solved ? s + 1 : 0));
      setSolution(solved ? [] : solutionSan(puzzle));
      session?.onPuzzleEnd(puzzle, solved);
      void record(puzzle, solved, Date.now() - startedAt);
    },
    [puzzle, startedAt, hinted, record, session],
  );

  // The lichess setup move and the opponent's replies play themselves after a short pause.
  useEffect(() => {
    if (!puzzle || solve.status !== 'playing' || isUserTurn(puzzle, solve)) return;
    const timer = window.setTimeout(() => commit(playAutoMove(puzzle, solve)), REPLY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [puzzle, solve, commit]);

  function onUserMove(uci: string): boolean {
    if (!puzzle || solve.status !== 'playing' || !isUserTurn(puzzle, solve)) return false;
    const next = playUserMove(puzzle, solve, uci);
    // Only a legal wrong move can be explained; an illegal one gets no card.
    if (next.status === 'failed' && applyUci(solve.fen, uci) !== null) setWrongUci(uci);
    commit(next);
    return next.status !== 'failed';
  }

  function onNext() {
    const [first, ...rest] = queue;
    if (first) {
      setQueue(rest);
      show(first);
    } else if (session) {
      session.onFinish();
    } else {
      void refill(theme);
    }
  }

  function onTheme(value: string) {
    setTheme(value);
    setPuzzle(null);
    void refill(value);
  }

  return {
    theme,
    puzzle,
    solve,
    solution,
    result,
    rating,
    streak,
    loading,
    offline,
    error,
    nextLabel: session && queue.length === 0 ? 'See results' : undefined,
    retry: () => void refill(theme),
    hinted,
    wrongUci,
    onHinted: () => setHinted(true),
    onUserMove,
    onNext,
    onTheme,
  };
}
