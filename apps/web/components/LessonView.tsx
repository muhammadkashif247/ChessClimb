'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Board } from './Board';
import { MarkdownLite } from './MarkdownLite';
import { QuizBoard } from './QuizBoard';
import { clientApi } from '@/lib/client-api';
import type { LessonDetail } from '@/lib/types';

const noMove = () => false;

type Props = { lesson: LessonDetail };

// Sections, static boards, then the quiz. Completing sends the number of correct quiz answers.
export function LessonView({ lesson }: Props) {
  const [answers, setAnswers] = useState<(boolean | null)[]>(() => lesson.quiz.map(() => null));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function record(index: number, correct: boolean) {
    setAnswers((prev) => prev.map((value, i) => (i === index ? correct : value)));
  }

  async function complete() {
    setSaving(true);
    setError(null);
    const quizScore = answers.filter((a) => a === true).length;
    try {
      await clientApi(`/lessons/${encodeURIComponent(lesson.id)}/complete`, {
        method: 'POST',
        body: { quiz_score: quizScore },
      });
      setDone(true);
    } catch {
      setError('Could not save your progress. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">{lesson.title}</h1>
        <p className="text-subtle">{lesson.summary}</p>
      </header>

      {lesson.sections.map((section, i) => (
        <section key={i} aria-labelledby={`section-${i}`} className="flex flex-col gap-4">
          <h2 id={`section-${i}`} className="text-xl font-semibold">
            {section.heading}
          </h2>
          <MarkdownLite source={section.body_md} />
          {section.fen && (
            <div className="flex flex-col gap-2">
              <Board fen={section.fen} onMove={noMove} />
            </div>
          )}
        </section>
      ))}

      {lesson.quiz.length > 0 && (
        <section aria-labelledby="quiz-title" className="flex flex-col gap-6">
          <h2 id="quiz-title" className="text-xl font-semibold">
            Quiz
          </h2>
          {lesson.quiz.map((item, i) => (
            <QuizBoard key={i} item={item} number={i + 1} onAnswer={(correct) => record(i, correct)} />
          ))}
        </section>
      )}

      {lesson.tutorials.length > 0 && (
        <section aria-labelledby="tut-title" className="flex flex-col gap-2">
          <h2 id="tut-title" className="text-xl font-semibold">
            Free tutorials
          </h2>
          <ul className="flex flex-col gap-1">
            {lesson.tutorials.map((t) => (
              <li key={t.url}>
                <a
                  href={t.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-accent underline underline-offset-4"
                >
                  {t.title} (opens in a new tab)
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card flex flex-col gap-3">
        {done ? (
          <>
            <p role="status" className="font-semibold">
              Lesson completed. Nice work.
            </p>
            <Link href="/lessons" className="btn w-fit">
              Back to lessons
            </Link>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary w-fit" onClick={() => void complete()} disabled={saving}>
              {saving ? 'Saving…' : 'Mark lesson complete'}
            </button>
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </section>
    </article>
  );
}
