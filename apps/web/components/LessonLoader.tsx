'use client';

import { useEffect, useState } from 'react';
import { LessonGenerate } from './LessonGenerate';
import { LessonOutline } from './LessonOutline';
import { LessonView } from './LessonView';
import { NoKeyNotice } from './NoKeyNotice';
import { clientApi } from '@/lib/client-api';
import { getSettings } from '@/lib/ai/settings';
import type { LessonContent, LessonDetail } from '@/lib/types';

type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; detail: LessonDetail; keyed: boolean };

// Shows the user's own lesson. Without one: a key generates it, no key shows the outline and tutorials.
export function LessonLoader({ lessonId }: { lessonId: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    clientApi<LessonDetail>(`/lessons/${encodeURIComponent(lessonId)}`)
      .then((detail) => {
        if (!cancelled) setState({ kind: 'ready', detail, keyed: getSettings() !== null });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  if (state.kind === 'loading') {
    return (
      <div role="status" aria-label="Lesson loading" className="card flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none"
        />
        <p>Loading lesson…</p>
      </div>
    );
  }
  if (state.kind === 'error') {
    return (
      <section role="alert" className="card">
        <p>This lesson could not load. Check your connection and try again.</p>
      </section>
    );
  }

  const { detail, keyed } = state;
  if (detail.content) {
    return <LessonView id={detail.id} content={detail.content} tutorials={detail.tutorials} />;
  }
  const onSaved = (content: LessonContent) => setState({ kind: 'ready', detail: { ...detail, content }, keyed });
  return (
    <div className="flex flex-col gap-6">
      <LessonOutline detail={detail} />
      {keyed ? (
        <LessonGenerate detail={detail} onSaved={onSaved} />
      ) : (
        <NoKeyNotice reason="Your own lesson is written with your AI key." />
      )}
    </div>
  );
}
