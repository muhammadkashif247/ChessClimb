'use client';

import { useCallback, useEffect, useState } from 'react';
import { Board } from './Board';
import { clientApi, ClientApiError } from '@/lib/client-api';
import { applyUci } from '@/lib/chess';
import { formatDate } from '@/lib/format';
import { drillMoveOk } from './train-engine';
import type { DrillAnswerRequest, DrillAnswerResponse, DrillNextResponse } from '@/lib/types';

type Phase = 'loading' | 'empty' | 'error' | 'choose' | 'move' | 'saving' | 'answered';

const noMove = () => false;

// Two steps: pick what the opponent's last move threatens, then play your move. Both are sent together.
export function DrillQuestion() {
  const [question, setQuestion] = useState<DrillNextResponse | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [optionId, setOptionId] = useState<string | null>(null);
  const [movedFen, setMovedFen] = useState<string | null>(null);
  const [answer, setAnswer] = useState<DrillAnswerResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhase('loading');
    setOptionId(null);
    setMovedFen(null);
    setAnswer(null);
    setMessage(null);
    try {
      setQuestion(await clientApi<DrillNextResponse>('/drill/next'));
      setPhase('choose');
    } catch (err) {
      // The API answers 404 `none` when there are no drill positions yet.
      const none = err instanceof ClientApiError && err.status === 404;
      setPhase(none ? 'empty' : 'error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Board callback: the move is shown at once, checked by the browser engine, then saved. A failure puts the piece back.
  function onMove(uci: string): boolean {
    if (phase !== 'move' || !question || !optionId) return false;
    const after = applyUci(question.fen, uci);
    if (after === null) return false;
    const chosen = optionId;
    setMovedFen(after);
    setPhase('saving');
    drillMoveOk(question.fen, uci)
      .then((moveOk) => {
        const body: DrillAnswerRequest = { option_id: chosen, move_uci: uci, move_ok: moveOk };
        return clientApi<DrillAnswerResponse>(`/drill/${encodeURIComponent(question.id)}/answer`, {
          method: 'POST',
          body,
        });
      })
      .then((res) => {
        setAnswer(res);
        setPhase('answered');
      })
      .catch(() => {
        setMovedFen(null);
        setMessage('Your move could not be checked or saved. Play the move again.');
        setPhase('move');
      });
    return true;
  }

  if (phase === 'loading') {
    return (
      <p role="status" className="text-subtle">
        Loading your drill…
      </p>
    );
  }
  if (phase === 'empty') {
    return (
      <section className="card flex flex-col gap-2">
        <h2 className="text-lg font-semibold">No drill positions yet</h2>
        <p className="text-subtle">Play and sync more games. The drill uses your own blunders.</p>
      </section>
    );
  }
  if (phase === 'error' || !question) {
    return (
      <section role="alert" className="card flex flex-col gap-3">
        <p>The drill could not load.</p>
        <button type="button" className="btn w-fit" onClick={() => void load()}>
          Try again
        </button>
      </section>
    );
  }

  const boardFen = movedFen ?? question.fen;
  const correctText = answer
    ? (question.options.find((o) => o.id === answer.correct_option_id)?.text ?? '')
    : '';

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board
        fen={boardFen}
        orientation={question.orientation}
        lastMove={question.last_move_uci}
        onMove={phase === 'move' ? onMove : noMove}
      />

      <section className="card flex flex-col gap-4">
        {question.origin && (
          <p className="text-sm text-subtle">
            {`From your game vs ${question.origin.opp_username} · ${formatDate(question.origin.end_time)} · move ${question.origin.move_no}`}
          </p>
        )}
        {phase === 'choose' && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold text-subtle">Step 1 of 2</legend>
            <p className="text-lg font-semibold">{question.question}</p>
            {question.options.map((option) => (
              <label key={option.id} className="btn justify-start gap-3 text-left">
                <input
                  type="radio"
                  name="drill-option"
                  value={option.id}
                  checked={optionId === option.id}
                  onChange={() => setOptionId(option.id)}
                />
                {option.text}
              </label>
            ))}
            <button
              type="button"
              className="btn btn-primary w-fit"
              disabled={optionId === null}
              onClick={() => setPhase('move')}
            >
              Next: play your move
            </button>
          </fieldset>
        )}

        {(phase === 'move' || phase === 'saving') && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-subtle">Step 2 of 2</p>
            <p className="text-lg font-semibold">Play your best move on the board.</p>
            {phase === 'saving' && <p role="status">Checking your move…</p>}
            {message && <p role="alert" className="text-danger">{message}</p>}
          </div>
        )}

        {phase === 'answered' && answer && (
          <div className="flex flex-col gap-3" aria-live="polite">
            <p className="text-lg font-semibold">{answer.passed ? 'Passed' : 'Not passed this time'}</p>
            <p>{answer.threat_correct ? 'Your answer about the threat was right.' : `The threat was: ${correctText}.`}</p>
            <p>{answer.move_ok ? 'Your move was good.' : `A better move was ${answer.best_san}.`}</p>
            <button type="button" className="btn btn-primary w-fit" onClick={() => void load()}>
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
