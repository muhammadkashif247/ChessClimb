import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { Endgame, EndgamesResponse } from '@/lib/types/endgames';

// The user's endgames (server only). Null when the load fails; an empty list when there are none.
// A redirect to sign-in (401, thrown by api()) still propagates.
export async function loadEndgames(): Promise<Endgame[] | null> {
  try {
    const data = await loadOrNull(api<EndgamesResponse>('/endgames'));
    return data?.items ?? [];
  } catch (err) {
    if (isRedirect(err)) throw err;
    return null;
  }
}

function isRedirect(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'digest' in err && String(err.digest).startsWith('NEXT_REDIRECT');
}
