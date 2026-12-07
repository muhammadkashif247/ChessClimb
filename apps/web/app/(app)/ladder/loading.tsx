import { PageSkeleton } from '@/components/PageSkeleton';

export default function Loading() {
  return <PageSkeleton label="Loading ladder" heights={[160, 160, 120]} />;
}
