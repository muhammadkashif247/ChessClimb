import { MeActions } from '@/components/MeActions';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';

export default async function MePage() {
  const user = await api<User>('/me');
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Me</h1>
      <MeActions user={user} />
    </div>
  );
}
