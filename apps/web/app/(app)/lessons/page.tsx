import { EmptyState, ListRow, Page, PageHeader, Section } from '@/components/ui';
import { api } from '@/lib/api';
import { humanize, WEAKNESS_LABELS } from '@/lib/labels';
import { loadOrNull } from '@/lib/load';
import type { LessonsResponse } from '@/lib/types';

type Topic = LessonsResponse['items'][number];

// The topic's plain name, e.g. "Spotting tactics" for tactics_vision.
function themeName(theme: string): string {
  return (WEAKNESS_LABELS as Record<string, string | undefined>)[theme] ?? humanize(theme);
}

const CheckIcon = () => (
  <svg role="img" aria-label="Completed" viewBox="0 0 16 16" className="size-5 text-accent">
    <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// One lesson row: title, "Spotting tactics · 400–600", and a check when it is done.
function LessonRow({ topic }: { topic: Topic }) {
  return (
    <li>
      <ListRow
        href={`/lessons/${topic.id}`}
        title={topic.title}
        meta={`${themeName(topic.theme)} · ${topic.band}`}
        trailing={topic.completed ? <CheckIcon /> : undefined}
      />
    </li>
  );
}

function LessonGroup({ title, topics }: { title: string; topics: Topic[] }) {
  return (
    <Section title={title}>
      <ul className="flex flex-col divide-y divide-line">
        {topics.map((t) => (
          <LessonRow key={t.id} topic={t} />
        ))}
      </ul>
    </Section>
  );
}

export default async function LessonsPage() {
  const data = await loadOrNull(api<LessonsResponse>('/lessons'));
  const items = data?.items ?? [];
  const recommended = items.filter((t) => t.recommended);
  const rest = items.filter((t) => !t.recommended);

  return (
    <Page>
      <PageHeader title="Lessons" subtitle={data ? `Topics for players rated ${data.band}.` : undefined} />

      {items.length === 0 ? (
        <EmptyState title="Lessons appear once your rating is known." />
      ) : (
        <>
          {recommended.length > 0 && <LessonGroup title="Recommended for you" topics={recommended} />}
          {rest.length > 0 && <LessonGroup title="All lessons" topics={rest} />}
        </>
      )}
    </Page>
  );
}
