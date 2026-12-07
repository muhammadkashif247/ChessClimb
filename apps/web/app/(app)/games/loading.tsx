import { PageSkeleton } from '@/components/PageSkeleton';

export default function Loading() {
  return <PageSkeleton label="Loading games" heights={[40, 96, 96, 96]} />;
}
