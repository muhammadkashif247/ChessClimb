import Link from 'next/link';
import { LessonLoader } from '@/components/LessonLoader';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex flex-col gap-6">
      <Link href="/lessons" className="w-fit font-semibold text-accent underline underline-offset-4">
        All lessons
      </Link>
      <LessonLoader lessonId={id} />
    </div>
  );
}
