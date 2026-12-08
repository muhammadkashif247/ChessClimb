import { TutorialList } from './TutorialList';
import type { LessonDetail } from '@/lib/types';

// The topic only: title, objectives and the free tutorials. Shown when the user has no generated lesson.
export function LessonOutline({ detail }: { detail: LessonDetail }) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">{detail.topic.title}</h1>
      </header>
      <section aria-labelledby="obj-title" className="card flex flex-col gap-2">
        <h2 id="obj-title" className="text-lg font-semibold">
          What you will learn
        </h2>
        <ul className="list-disc pl-5">
          {detail.topic.objectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </section>
      <TutorialList tutorials={detail.tutorials} />
    </div>
  );
}
