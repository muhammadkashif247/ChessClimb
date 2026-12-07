import { PageSkeleton } from '@/components/PageSkeleton';

export default function Loading() {
  return <PageSkeleton label="Loading game review" heights={[560, 200, 300]} />;
}
