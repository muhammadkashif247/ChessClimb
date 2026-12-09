import { PageHeader, Section } from '@/components/ui';
import { TutorialList } from './TutorialList';
import type { LessonDetail } from '@/lib/types';

// The topic only: title, objectives and the free tutorials. Shown when the user has no generated lesson.
export function LessonOutline({ detail }: { detail: LessonDetail }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={detail.topic.title} />
      <Section title="What you will learn">
        <ul className="list-disc pl-5">
          {detail.topic.objectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </Section>
      <TutorialList tutorials={detail.tutorials} />
    </div>
  );
}
