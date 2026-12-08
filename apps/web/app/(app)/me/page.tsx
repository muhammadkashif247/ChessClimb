import Link from 'next/link';
import { DeviceCodeCard } from '@/components/DeviceCodeCard';
import { MeActions } from '@/components/MeActions';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';

export default async function MePage() {
  const user = await api<User>('/me');
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Me</h1>
      <Link href="/settings/ai" className="inline-flex min-h-11 items-center text-accent underline">AI coach key</Link>
      <DeviceCodeCard />
      <MeActions user={user} />
    </div>
  );
}
