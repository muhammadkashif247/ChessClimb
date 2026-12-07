import Link from 'next/link';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import { humanize } from '@/lib/labels';
import type { LessonsResponse } from '@/lib/types';

type Topic = LessonsResponse['items'][number];

function TopicCard({ topic }: { topic: Topic }) {
  return (
    <li className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {topic.recommended && (
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink">Recommended</span>
        )}
        {topic.completed && (
          <span className="rounded-full border border-accent px-2.5 py-0.5 text-xs font-bold text-accent">
            ✓ Completed
          </span>
        )}
        <span className="text-xs text-subtle">
          {topic.band} · {humanize(topic.theme)}
        </span>
      </div>
      <h2 className="text-lg font-semibold">{topic.title}</h2>
      {topic.tutorials.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-sm text-subtle">Free tutorials</p>
          <ul className="flex flex-col gap-1">
            {topic.tutorials.map((t) => (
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
        </div>
      )}
      <Link href={`/lessons/${topic.id}`} className="btn btn-primary w-fit">
        Open lesson
      </Link>
    </li>
  );
}

export default async function Page() {
  const data = await loadOrNull(api<LessonsResponse>('/lessons'));
  const items = data?.items ?? [];
  // Recommended topics first; the API order is kept within each group.
  const recommended = items.filter((t) => t.recommended);
  const others = items.filter((t) => !t.recommended);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Lessons</h1>
        {data && <p className="text-subtle">Topics for the {data.band} band.</p>}
      </header>

      {items.length === 0 ? (
        <p className="card text-subtle">Lessons appear once your rating is known.</p>
      ) : (
        <>
          {recommended.length > 0 && (
            <section aria-labelledby="rec-title" className="flex flex-col gap-3">
              <h2 id="rec-title" className="text-lg font-semibold">
                Recommended for you
              </h2>
              <ul className="flex flex-col gap-3">
                {recommended.map((t) => (
                  <TopicCard key={t.id} topic={t} />
                ))}
              </ul>
            </section>
          )}
          {others.length > 0 && (
            <section aria-labelledby="more-title" className="flex flex-col gap-3">
              <h2 id="more-title" className="text-lg font-semibold">
                More topics
              </h2>
              <ul className="flex flex-col gap-3">
                {others.map((t) => (
                  <TopicCard key={t.id} topic={t} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
