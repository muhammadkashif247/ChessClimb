'use client';

import { useCallback, useEffect, useState } from 'react';
import { Board } from './Board';
import { PuzzleStatus, type AttemptView } from './PuzzleStatus';
import { ThemePicker } from './ThemePicker';
import { clientApi } from '@/lib/client-api';
import {
  flushQueue,
  queueAttempt,
  readBatch,
  readUserId,
  saveBatch,
  saveUserId,
  takeCached,
} from '@/lib/offline';
import {
  isUserTurn,
  playAutoMove,
  playUserMove,
  solutionSan,
  startSolve,
  userColor,
  type Solve,
} from '@/lib/puzzle-solve';
import type {
  Puzzle,
  PuzzleAttemptResponse,
  PuzzleBatchResponse,
  PuzzleBulkResponse,
  User,
} from '@/lib/types';

const BATCH_N = 10;
// Pause before the lichess setup move and the opponent's reply, so the user can see the last move.
const REPLY_DELAY_MS = 600;
const WEAKNESSES = '';

export function PuzzleTrainer() {
  const [theme, setTheme] = useState(WEAKNESSES);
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
  // Owner of the offline queue: the signed-in user, or the last one confirmed on this device.
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const show = useCallback((p: Puzzle) => {
    setPuzzle(p);
    setSolve(startSolve(p));
    setStartedAt(Date.now());
    setSolution([]);
    setResult(null);
  }, []);

  // Online: the server picks the set. Offline (or the server is down): the saved batch.
  const refill = useCallback(
    async (pickedTheme: string) => {
      setLoading(true);
      setError(null);
      const query = `?n=${BATCH_N}${pickedTheme ? `&theme=${encodeURIComponent(pickedTheme)}` : ''}`;
      let items: Puzzle[];
      try {
        const res = await clientApi<PuzzleBatchResponse>(`/puzzles/next${query}`);
        setRating(res.puzzle_rating);
        setOffline(false);
        items = res.items;
      } catch (err) {
        items = takeCached(BATCH_N);
        if (items.length === 0) {
          setError(err instanceof Error ? err.message : 'Puzzles could not load.');
          setLoading(false);
          return;
        }
        setRating(readBatch()?.puzzle_rating ?? null);
        setOffline(true);
      }
      const [first, ...rest] = items;
      setQueue(rest);
      if (first) show(first);
      else setError('No puzzles yet. Sync and analyse more games.');
      setLoading(false);
    },
    [show],
  );

  useEffect(() => {
    void refill(WEAKNESSES);
    // Keep the offline cache fresh while online. Failure just leaves the old cache in place.
    clientApi<PuzzleBatchResponse>('/puzzles/batch?n=50')
      .then(saveBatch)
      .catch(() => undefined);
  }, [refill]);

  useEffect(() => {
    clientApi<User>('/me')
      .then((me) => {
        saveUserId(me.id);
        setUserId(me.id);
      })
      .catch(() => setUserId(readUserId()));
  }, []);

  // Sends this user's queued attempts on load and whenever the device comes back online.
  useEffect(() => {
    if (!userId) return;
    const sync = () =>
      void flushQueue(userId, (items) =>
        clientApi<PuzzleBulkResponse>('/puzzles/attempts/bulk', { method: 'POST', body: { items } }),
      ).then((res) => {
        if (res) setRating(res.puzzle_rating);
      });
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [userId]);

  // Posts the attempt, or queues it when the server cannot be reached.
  const record = useCallback(async (p: Puzzle, solved: boolean, ms: number) => {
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
  }, [userId]);

  // Applies a solver step. When the puzzle ends, record it once.
  const commit = useCallback(
    (next: Solve) => {
      setSolve(next);
      if (!puzzle || next.status === 'playing') return;
      const solved = next.status === 'solved';
      setStreak((s) => (solved ? s + 1 : 0));
      setSolution(solved ? [] : solutionSan(puzzle));
      void record(puzzle, solved, Date.now() - startedAt);
    },
    [puzzle, startedAt, record],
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
    commit(next);
    return next.status !== 'failed';
  }

  function onNext() {
    const [first, ...rest] = queue;
    if (first) {
      setQueue(rest);
      show(first);
    } else {
      void refill(theme);
    }
  }

  function onTheme(value: string) {
    setTheme(value);
    setPuzzle(null);
    void refill(value);
  }

  const lastMove = puzzle && solve.next > 0 ? puzzle.moves[solve.next - 1] : null;
  const fen = solve.fen || puzzle?.fen || '';

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-4">
        <ThemePicker value={theme} disabled={loading} onChange={onTheme} />
        {loading && (
          <p role="status" className="text-subtle">
            Loading puzzles…
          </p>
        )}
        {error && !loading && (
          <div role="alert" className="card flex flex-col gap-3">
            <p>{error}</p>
            <button type="button" className="btn w-fit" onClick={() => void refill(theme)}>
              Try again
            </button>
          </div>
        )}
        {puzzle && (
          <Board
            fen={fen}
            orientation={userColor(puzzle)}
            onMove={onUserMove}
            lastMove={lastMove}
          />
        )}
      </div>

      {puzzle && (
        <PuzzleStatus
          puzzle={puzzle}
          solve={solve}
          result={result}
          rating={rating}
          streak={streak}
          solution={solution}
          offline={offline}
          loading={loading}
          onNext={onNext}
        />
      )}
    </div>
  );
}
