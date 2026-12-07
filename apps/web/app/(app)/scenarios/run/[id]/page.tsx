import Link from 'next/link';
import { ScenarioPlayer } from '@/components/ScenarioPlayer';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex flex-col gap-6">
      <Link href="/scenarios" className="w-fit font-semibold text-accent underline underline-offset-4">
        All scenarios
      </Link>
      <h1 className="text-2xl font-bold">Game scenario</h1>
      <ScenarioPlayer scenarioId={id} />
    </div>
  );
}
