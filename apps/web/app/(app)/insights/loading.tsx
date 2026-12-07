import { PageSkeleton } from '@/components/PageSkeleton';

export default function Loading() {
  return <PageSkeleton label="Loading insights" heights={[240, 200, 160, 160]} />;
}
