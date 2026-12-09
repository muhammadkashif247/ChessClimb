'use client';

import { useEffect, useState } from 'react';
import { Button, Section } from '@/components/ui';
import { actionRef } from '@/lib/ai/actions';
import { coachNote, type CoachNote, type NoteFacts } from '@/lib/ai/note';
import { coachNoteTemplate } from '@/lib/ai/note-template';
import { getSettings } from '@/lib/ai/settings';

// Shows the template note at once. With a stored key, swaps in the AI note once it is ready.
export function CoachNoteCard({ facts }: { facts: NoteFacts }) {
  const [note, setNote] = useState<CoachNote>(() => coachNoteTemplate(facts));

  useEffect(() => {
    let live = true;
    const settings = getSettings();
    if (settings) {
      void coachNote(facts, settings).then((next) => {
        if (live) setNote(next);
      });
    }
    return () => {
      live = false;
    };
  }, [facts]);

  const action = actionRef(note.action.id);
  return (
    <Section title={note.title}>
      <p>{note.body}</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href={action.href}>{action.label}</Button>
        <p className="text-sm text-faint">{note.source === 'ai' ? 'Written by your AI' : 'Built from your stats'}</p>
      </div>
    </Section>
  );
}
