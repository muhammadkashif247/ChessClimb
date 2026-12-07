'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Board } from './Board';
import { clientApi } from '@/lib/client-api';
import { applyUci, uciToSan } from '@/lib/chess';
import { formatEval } from '@/lib/format';
import { nextUnpassed } from '@/lib/next-scenario';
import { objectiveLabel } from '@/lib/training-labels';
import type { ScenarioItem, ScenarioMoveResponse, ScenarioRunResponse, ScenariosResponse } from '@/lib/types';

type Turn = { you: string; engine: string | null };
type Phase = 'idle' | 'starting' | 'active' | 'busy' | 'ended' | 'error';

const noMove = () => false;

// Plays one scenario: the user moves, the engine answers, and the run ends after 12 moves or mate.
export function ScenarioPlayer({ scenarioId }: { scenarioId: string }) {
  const [run, setRun] = useState<ScenarioRunResponse | null>(null);
  const [fen, setFen] = useState('');
  const [pendingFen, setPendingFen] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [last, setLast] = useState<ScenarioMoveResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function start() {
    setPhase('starting');
    setTurns([]);
    setLast(null);
    setMessage(null);
    try {
      const res = await clientApi<ScenarioRunResponse>(`/scenarios/${encodeURIComponent(scenarioId)}/runs`, {
        method: 'POST',
      });
      setRun(res);
      setFen(res.fen);
      setPhase('active');
    } catch {
      setMessage('This scenario could not start. Try again.');
      setPhase('error');
    }
  }

  // Shows the user's move at once. The engine's reply arrives with the server's answer.
  function onMove(uci: string): boolean {
    if (phase !== 'active' || !run) return false;
    const you = uciToSan(fen, uci);
    const after = applyUci(fen, uci);
    if (you === null || after === null) return false;
    setPendingFen(after);
    setPhase('busy');
    setMessage(null);
    clientApi<ScenarioMoveResponse>(`/scenario-runs/${encodeURIComponent(run.run_id)}/move`, {
      method: 'POST',
      body: { uci },
    })
      .then((res) => {
        setTurns((t) => [...t, { you, engine: res.engine_san ?? null }]);
        setFen(res.fen);
        setPendingFen(null);
        setLast(res);
        setPhase(res.status === 'active' ? 'active' : 'ended');
      })
      .catch(() => {
        setPendingFen(null);
        setMessage('That move was not sent. Try again.');
        setPhase('active');
      });
    return true;
  }

  if (phase === 'idle' || phase === 'starting' || phase === 'error') {
    return (
      <section className="card flex flex-col gap-3">
        <p className="text-subtle">You play the side from the real game. The engine answers each move.</p>
        {message && <p role="alert">{message}</p>}
        <button type="button" className="btn btn-primary w-fit" onClick={() => void start()} disabled={phase === 'starting'}>
          {phase === 'starting' ? 'Starting…' : 'Start scenario'}
        </button>
      </section>
    );
  }
  if (!run) return null;

  const movesLeft = last?.moves_left ?? run.moves_left;
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board
        fen={pendingFen ?? fen}
        orientation={run.orientation}
        onMove={phase === 'active' ? onMove : noMove}
        lastMove={null}
      />

      <section className="card flex flex-col gap-4" aria-live="polite">
        <p className="rounded-lg bg-canvas p-3 font-semibold">Objective: {objectiveLabel(run.objective)}</p>
        {phase === 'ended' && last ? (
          <EndScreen scenarioId={scenarioId} last={last} onRetry={() => void start()} />
        ) : (
          <>
            <p>
              {phase === 'busy' ? 'The engine is thinking…' : 'Your move.'} Moves left: {movesLeft}
            </p>
            {message && <p role="alert">{message}</p>}
          </>
        )}
        {turns.length > 0 && (
          <ol className="flex flex-col gap-1 text-sm">
            {turns.map((t, i) => (
              <li key={i} className="tabular-nums">
                {i + 1}. You {t.you}
                {t.engine ? `, engine ${t.engine}` : ''}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function EndScreen({
  scenarioId,
  last,
  onRetry,
}: {
  scenarioId: string;
  last: ScenarioMoveResponse;
  onRetry: () => void;
}) {
  const [next, setNext] = useState<ScenarioItem | null>(null);

  // The next unpassed scenario comes from the list, so the link goes to a real one or is left out.
  useEffect(() => {
    clientApi<ScenariosResponse>('/scenarios')
      .then((data) => setNext(nextUnpassed(data, scenarioId)))
      .catch(() => setNext(null));
  }, [scenarioId]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xl font-bold">{last.status === 'passed' ? 'Passed' : 'Not passed'}</p>
      {last.final_cp !== undefined && (
        <p>
          Final evaluation (you): <span className="font-semibold tabular-nums">{formatEval(last.final_cp, null)}</span>
        </p>
      )}
      {last.debrief && (
        <div className="flex flex-col gap-2">
          <p>
            <span className="font-semibold">Verdict:</span> {last.debrief.verdict}
          </p>
          <p>
            <span className="font-semibold">Key moment:</span> {last.debrief.key_moment}
          </p>
          <p>
            <span className="font-semibold">Tip:</span> {last.debrief.tip}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary w-fit" onClick={onRetry}>
          Try again
        </button>
        {next && (
          <Link href={`/scenarios/run/${next.id}`} className="btn w-fit">
            Next scenario
          </Link>
        )}
        <Link href="/scenarios" className="btn w-fit">
          All scenarios
        </Link>
      </div>
    </div>
  );
}
