import { PageSkeleton } from '@/components/PageSkeleton';

export default function Loading() {
  return <PageSkeleton label="Loading today" heights={[200, 120, 160]} />;
}
