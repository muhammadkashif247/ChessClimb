'use client';

import { useState } from 'react';
import { Board } from './Board';
import { ScenarioEndScreen, type EndResult } from './ScenarioEndScreen';
import { isOver, opponentReply, scenarioFinal } from './train-engine';
import { clientApi } from '@/lib/client-api';
import { applyUci, uciToSan } from '@/lib/chess';
import { scenarioDebrief } from '@/lib/ai/debrief';
import { objectiveLabel } from '@/lib/training-labels';
import type {
  CoachContext,
  DebriefFacts,
  ScenarioFinishResponse,
  ScenarioRunResponse,
} from '@/lib/types';

type Turn = { you: string; engine: string | null };
type Phase = 'idle' | 'starting' | 'active' | 'engine' | 'finishing' | 'ended' | 'error';

const MAX_USER_MOVES = 12;
const noMove = () => false;

// Plays one scenario. The browser runs the opponent (spec 09): the user moves, the engine answers, and the run
// ends after 12 user moves or game over. Then the final eval is sent and the debrief is written.
export function ScenarioPlayer({ scenarioId }: { scenarioId: string }) {
  const [run, setRun] = useState<ScenarioRunResponse | null>(null);
  const [fen, setFen] = useState('');
  const [moves, setMoves] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [end, setEnd] = useState<EndResult | null>(null);

  async function start() {
    setPhase('starting');
    setTurns([]);
    setMoves([]);
    setEnd(null);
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

  // Shows the user's move at once. The engine's reply follows, then the game is checked for its end.
  function onMove(uci: string): boolean {
    if (phase !== 'active' || !run) return false;
    const you = uciToSan(fen, uci);
    const after = applyUci(fen, uci);
    if (you === null || after === null) return false;
    const played = [...moves, uci];
    const userMoves = turns.length + 1;
    setFen(after);
    setMoves(played);
    setTurns((t) => [...t, { you, engine: null }]);
    setMessage(null);
    if (isOver(after) || userMoves >= MAX_USER_MOVES) {
      void finish(run, played, after);
    } else {
      setPhase('engine');
      void reply(run, played, after);
    }
    return true;
  }

  async function reply(r: ScenarioRunResponse, played: string[], position: string) {
    try {
      const engineUci = await opponentReply(position, r.engine_skill);
      const next = applyUci(position, engineUci);
      if (next === null) throw new Error('engine gave an illegal move');
      const engineSan = uciToSan(position, engineUci);
      const line = [...played, engineUci];
      setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, engine: engineSan } : turn)));
      setFen(next);
      setMoves(line);
      if (isOver(next)) void finish(r, line, next);
      else setPhase('active');
    } catch {
      setMessage('The computer could not reply. Start the scenario again.');
      setPhase('error');
    }
  }

  async function finish(r: ScenarioRunResponse, played: string[], finalFen: string) {
    setPhase('finishing');
    try {
      const final = await scenarioFinal(finalFen, r.orientation);
      const res = await clientApi<ScenarioFinishResponse>(`/scenario-runs/${encodeURIComponent(r.run_id)}/finish`, {
        method: 'POST',
        body: { moves_uci: played, ...final },
      });
      setEnd({ status: res.status, finalCp: final.final_cp, finalMate: final.final_mate, debrief: 'pending' });
      setPhase('ended');
      void debrief(res.debrief_facts);
    } catch {
      setMessage('The run could not be finished. Start the scenario again.');
      setPhase('error');
    }
  }

  // The debrief needs the player's band from the coach context. Without it the result still shows.
  async function debrief(facts: DebriefFacts) {
    try {
      const ctx = await clientApi<CoachContext>('/coach/context');
      const { debrief: text, source } = await scenarioDebrief(facts, ctx.band);
      setEnd((prev) => prev && { ...prev, debrief: { debrief: text, source } });
    } catch {
      setEnd((prev) => prev && { ...prev, debrief: 'unavailable' });
    }
  }

  if (phase === 'idle' || phase === 'starting' || phase === 'error') {
    return (
      <section className="card flex flex-col gap-3">
        <p className="text-subtle">You play the side from the real game. The computer answers each move.</p>
        {message && <p role="alert">{message}</p>}
        <button type="button" className="btn btn-primary w-fit" onClick={() => void start()} disabled={phase === 'starting'}>
          {phase === 'starting' ? 'Starting…' : 'Start scenario'}
        </button>
      </section>
    );
  }
  if (!run) return null;

  if (phase === 'ended' && end) {
    return (
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <Board fen={fen} orientation={run.orientation} onMove={noMove} lastMove={null} />
        <section className="card" aria-live="polite">
          <ScenarioEndScreen scenarioId={scenarioId} end={end} onRetry={() => void start()} />
        </section>
      </div>
    );
  }

  const movesLeft = Math.max(0, run.moves_left - turns.length);
  const status =
    phase === 'engine' ? 'The computer is thinking…' : phase === 'finishing' ? 'Checking the final position…' : 'Your move.';
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board fen={fen} orientation={run.orientation} onMove={phase === 'active' ? onMove : noMove} lastMove={null} />

      <section className="card flex flex-col gap-4" aria-live="polite">
        <p className="rounded-lg bg-canvas p-3 font-semibold">Objective: {objectiveLabel(run.objective)}</p>
        <p>
          {status} Moves left: {movesLeft}
        </p>
        {message && <p role="alert">{message}</p>}
        {turns.length > 0 && (
          <ol className="flex flex-col gap-1 text-sm">
            {turns.map((t, i) => (
              <li key={i} className="tabular-nums">
                {i + 1}. You {t.you}
                {t.engine ? `, computer plays ${t.engine}` : ''}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
