import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { clientApi } from '@/lib/client-api';
import { applyUci, uciToSan } from '@/lib/chess';
import { readBatch, saveBatch, type PuzzleSource } from '@/lib/offline';
import {
  acceptAlternative,
  isUserTurn,
  playAutoMove,
  playUserMove,
  solutionSan,
  startSolve,
  type Solve,
} from '@/lib/puzzle-solve';
import { ownThemeEmptyText } from '@/lib/training-labels';
import type { Puzzle, PuzzleBatchResponse, User } from '@/lib/types';
import { judgeAlsoGood } from './alsoGoodJudge';
import { BATCH_N, offlineItems, OWN_EMPTY_TEXT, LIBRARY_EMPTY_TEXT } from './trainerBatch';
import { useAttemptRecord } from './useAttemptRecord';
import { useAttemptSync } from './useAttemptSync';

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
  const [rating, setRating] = useState<number | null>(null);
  // The user's game rating sets the AI band (spec 16 §1.4). Null until /me loads: the band falls back to 400.
  const [gameRating, setGameRating] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Any hint used on this puzzle: a hinted solve is recorded as a miss (the attempt API has no hint field).
  // The ref is read at commit time, so a hint pressed during an engine check still counts.
  const [hinted, setHinted] = useState(false);
  const hintedRef = useRef(false);
  // The last wrong move, a legal UCI, for the "Why didn't that work?" card.
  const [wrongUci, setWrongUci] = useState<string | null>(null);
  // The engine is judging a move that is not the stored one (spec 16 §1.3).
  const [checking, setChecking] = useState(false);
  // Set when a move was judged also good: the stored answer in SAN.
  const [alsoGood, setAlsoGood] = useState<string | null>(null);
  // Bumped on every new puzzle, so a late engine verdict for an old puzzle is ignored.
  const showRef = useRef(0);
  const userId = useAttemptSync(setRating);
  const { result, setResult, record } = useAttemptRecord(userId, setRating);

  const show = useCallback((p: Puzzle) => {
    showRef.current += 1;
    setPuzzle(p);
    setSolve(startSolve(p));
    setStartedAt(Date.now());
    setSolution([]);
    setResult(null);
    hintedRef.current = false;
    setHinted(false);
    setWrongUci(null);
    setChecking(false);
    setAlsoGood(null);
  }, [setResult]);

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
        items = fromSession ? [] : offlineItems(source, pickedTheme);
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
      else setError(pickedTheme && source === 'own' ? ownThemeEmptyText(pickedTheme) : emptyText);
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

  useEffect(() => {
    clientApi<User>('/me')
      .then((me) => setGameRating(me.game_rating))
      .catch(() => undefined);
  }, []);


  // Applies a solver step. When the puzzle ends, record it once.
  const commit = useCallback(
    (next: Solve) => {
      setSolve(next);
      if (!puzzle || next.status === 'playing') return;
      const solved = next.status === 'solved' && !hintedRef.current;
      setStreak((s) => (solved ? s + 1 : 0));
      setSolution(solved ? [] : solutionSan(puzzle));
      session?.onPuzzleEnd(puzzle, solved);
      void record(puzzle, solved, Date.now() - startedAt);
    },
    [puzzle, startedAt, record, session],
  );

  // The lichess setup move and the opponent's replies play themselves after a short pause.
  useEffect(() => {
    if (!puzzle || solve.status !== 'playing' || isUserTurn(puzzle, solve)) return;
    const timer = window.setTimeout(() => commit(playAutoMove(puzzle, solve)), REPLY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [puzzle, solve, commit]);

  // A move that is not the stored one: the engine decides whether it is also good. Failing keeps the old rule.
  function judgeAlternative(p: Puzzle, s: Solve, uci: string) {
    const id = showRef.current;
    const stored = p.moves[s.next];
    setChecking(true);
    void judgeAlsoGood(s.fen, stored, uci).then((ok) => {
      if (id !== showRef.current) return;
      setChecking(false);
      if (ok) {
        setAlsoGood(uciToSan(s.fen, stored));
        commit(acceptAlternative(s, uci));
      } else {
        setWrongUci(uci);
        commit(playUserMove(p, s, uci));
      }
    });
  }

  function onUserMove(uci: string): boolean {
    if (!puzzle || checking || solve.status !== 'playing' || !isUserTurn(puzzle, solve)) return false;
    const next = playUserMove(puzzle, solve, uci);
    // A legal move that fails may still be good: wait for the engine. An illegal one is rejected at once.
    if (next.status === 'failed' && applyUci(solve.fen, uci) !== null) {
      judgeAlternative(puzzle, solve, uci);
      return false;
    }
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
    gameRating,
    streak,
    loading,
    offline,
    error,
    nextLabel: session && queue.length === 0 ? 'See results' : undefined,
    retry: () => void refill(theme),
    hinted,
    wrongUci,
    checking,
    alsoGood,
    onHinted: () => {
      hintedRef.current = true;
      setHinted(true);
    },
    onUserMove,
    onNext,
    onTheme,
  };
}
