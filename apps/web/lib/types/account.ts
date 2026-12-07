// Auth, account and sync (api-contract.md: Auth and account, Sync and analysis).

// Every error response body.
export type ErrorBody = { error: { code: string; message: string } };

// ---- Auth and account ----
export type AuthStartRequest = { username: string };
export type AuthStartResponse = {
  verification_id: string;
  code: string;
  username: string;
  expires_at: string;
};

export type AuthVerifyRequest = { verification_id: string };
export type AuthVerifyResponse = { token: string; user: User };

export type SyncStatus = 'idle' | 'syncing' | 'done' | 'error';

export type SyncState = {
  status: SyncStatus;
  months_done: number;
  months_total: number;
  games_total: number;
};

export type User = {
  id: string;
  username: string;
  avatar_url: string | null;
  game_rating: number | null;
  primary_time_class: string | null;
  puzzle_rating: number | null;
  last_synced_at: string | null;
  sync_state: SyncState;
};

// ---- Sync and analysis ----
export type SyncQueuedResponse = { queued: true };

export type SyncStatusResponse = {
  sync_state: SyncState;
  analysis: { done: number; total: number; background_remaining: number };
};
