'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { clientApi } from '@/lib/client-api';
import { nextUnpassed } from '@/lib/next-scenario';
import { evalText } from '@/lib/ai/format';
import type { Debrief } from '@/lib/ai/debrief';
import type { ScenarioItem, ScenariosResponse } from '@/lib/types';

export type DebriefState = 'pending' | 'unavailable' | { debrief: Debrief; source: 'ai' | 'template' };

export type EndResult = {
  status: 'passed' | 'failed';
  finalCp: number | null;
  finalMate: number | null;
  debrief: DebriefState;
};

type Props = { scenarioId: string; end: EndResult; onRetry: () => void };

// The result of a finished run: pass or not, the final eval, and the debrief (AI or template).
export function ScenarioEndScreen({ scenarioId, end, onRetry }: Props) {
  const [next, setNext] = useState<ScenarioItem | null>(null);

  // The next unpassed scenario comes from the list, so the link goes to a real one or is left out.
  useEffect(() => {
    clientApi<ScenariosResponse>('/scenarios')
      .then((data) => setNext(nextUnpassed(data, scenarioId)))
      .catch(() => setNext(null));
  }, [scenarioId]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xl font-bold">{end.status === 'passed' ? 'Passed' : 'Not passed'}</p>
      {(end.finalCp !== null || end.finalMate !== null) && (
        <p>
          At the end the evaluation was <span className="font-semibold">{evalText(end.finalCp, end.finalMate)}</span> for you
        </p>
      )}
      <Debrief state={end.debrief} />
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

function Debrief({ state }: { state: DebriefState }) {
  if (state === 'pending') return <p role="status">Writing your debrief…</p>;
  if (state === 'unavailable') return <p className="text-subtle">The debrief is not available right now.</p>;
  const { debrief, source } = state;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold text-subtle">{source === 'ai' ? 'Written by your AI key' : 'Template debrief'}</p>
      <p>
        <span className="font-semibold">Verdict:</span> {debrief.verdict}
      </p>
      <p>
        <span className="font-semibold">Key moment:</span> {debrief.key_moment}
      </p>
      <p>
        <span className="font-semibold">Tip:</span> {debrief.tip}
      </p>
    </div>
  );
}
