import type { Tutorial } from '@/lib/types';

// Free outside tutorials (spec 05): links open in a new tab.
export function TutorialList({ tutorials }: { tutorials: Tutorial[] }) {
  if (tutorials.length === 0) return null;
  return (
    <section aria-labelledby="tut-title" className="flex flex-col gap-2">
      <h2 id="tut-title" className="text-xl font-semibold">
        Free tutorials
      </h2>
      <ul className="flex flex-col gap-1">
        {tutorials.map((t) => (
          <li key={t.url}>
            <a href={t.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-4">
              {t.title} (opens in a new tab)
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
