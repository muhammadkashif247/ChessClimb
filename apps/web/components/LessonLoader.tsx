'use client';

import { useEffect, useState } from 'react';
import { LessonView } from './LessonView';
import { clientApi } from '@/lib/client-api';
import type { LessonDetail, LessonResponse } from '@/lib/types';

// The API answers 202 while the lesson is generated; poll until it is ready.
const POLL_MS = 3000;

type State = { kind: 'loading' } | { kind: 'generating' } | { kind: 'ready'; lesson: LessonDetail } | { kind: 'error' };

export function LessonLoader({ lessonId }: { lessonId: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function poll() {
      try {
        const res = await clientApi<LessonResponse>(`/lessons/${encodeURIComponent(lessonId)}`);
        if (cancelled) return;
        if ('status' in res) {
          setState({ kind: 'generating' });
          timer = window.setTimeout(poll, POLL_MS);
        } else {
          setState({ kind: 'ready', lesson: res });
        }
      } catch {
        if (!cancelled) setState({ kind: 'error' });
      }
    }

    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lessonId]);

  if (state.kind === 'ready') return <LessonView lesson={state.lesson} />;
  if (state.kind === 'error') {
    return (
      <section role="alert" className="card">
        <p>This lesson could not load. Check your connection and try again.</p>
      </section>
    );
  }
  return (
    <div role="status" aria-label="Lesson loading" className="card flex items-center gap-3">
      <span
        aria-hidden="true"
        className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none"
      />
      <p>{state.kind === 'generating' ? 'Writing your lesson. This takes a moment…' : 'Loading lesson…'}</p>
    </div>
  );
}
