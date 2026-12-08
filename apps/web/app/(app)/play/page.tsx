import { PlayClient } from '@/components/play/PlayClient';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { LadderResponse } from '@/lib/types';

// The rating from the ladder sets the default strength. Without one, the setup uses 800.
export default async function PlayPage() {
  const ladder = await loadOrNull(api<LadderResponse>('/ladder'));
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Play the computer</h1>
      <PlayClient defaultRating={ladder?.rating ?? null} />
    </div>
  );
}
