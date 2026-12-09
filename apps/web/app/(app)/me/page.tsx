import Link from 'next/link';
import { DeviceCodeCard } from '@/components/DeviceCodeCard';
import { InstallRow } from './InstallRow';
import { MeActions } from '@/components/MeActions';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';

export default async function MePage() {
  const user = await api<User>('/me');
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Me</h1>
      <Link href="/settings/ai" className="inline-flex min-h-11 items-center text-accent underline">AI coach key</Link>
      <InstallRow />
      <DeviceCodeCard />
      <section className="card flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Your data</h2>
        <p className="text-subtle">
          We store your game summaries, analysis of your newest 100 games, puzzles from your mistakes and your
          progress. To remove it all, use Delete account below.
        </p>
        <Link href="/how-it-works" className="inline-flex min-h-11 items-center text-accent underline">
          How ChessClimb works
        </Link>
      </section>
      <MeActions user={user} />
    </div>
  );
}
