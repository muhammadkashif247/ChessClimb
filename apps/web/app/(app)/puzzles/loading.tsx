import { PageSkeleton } from '@/components/PageSkeleton';

export default function Loading() {
  return <PageSkeleton label="Loading puzzles" heights={[56, 420]} />;
}
