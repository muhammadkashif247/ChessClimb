'use client';

import { useState } from 'react';
import { clientApi } from '@/lib/client-api';
import { generateLesson, isBadLessonError } from '@/lib/ai/lesson';
import { quizMoveSound } from './train-engine';
import type { LessonContent, LessonDetail } from '@/lib/types';
import { Button, Notice, Section } from '@/components/ui';

type Made = { content: LessonContent; model: string };
type Props = { detail: LessonDetail; onSaved: (content: LessonContent) => void };

// Writes this lesson with the user's key, checks the quiz with the engine, and saves it. The server may reject
// a lesson (400 bad_lesson): that gets one new draft, then an error.
export function LessonGenerate({ detail, onSaved }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // clientApi throws a ClientApiError with status 400 and code 'bad_lesson', which isBadLessonError matches.
  async function save(made: Made) {
    await clientApi(`/lessons/${encodeURIComponent(detail.id)}`, { method: 'PUT', body: { content: made.content, model: made.model } });
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      let made = await generateLesson(detail.topic, quizMoveSound);
      try {
        await save(made);
      } catch (err) {
        if (!isBadLessonError(err)) throw err;
        made = await generateLesson(detail.topic, quizMoveSound);
        await save(made);
      }
      onSaved(made.content);
    } catch {
      setError('This lesson could not be written. Check your AI key and try again.');
      setBusy(false);
    }
  }

  return (
    <Section>
      <p className="text-subtle">Your lesson is written with your AI key and saved to your account.</p>
      <Button variant="primary" className="self-start" onClick={() => void run()} disabled={busy}>
        {busy ? 'Writing your lesson…' : 'Generate this lesson with your AI key'}
      </Button>
      {busy && <p role="status">This can take a minute.</p>}
      {error && <Notice tone="error">{error}</Notice>}
    </Section>
  );
}
