// Auth, account and sync (api-contract.md: Auth and account, Sync and analysis).

// Every error response body.
// `url` is set on chess.com 502s from the live review: the game's chess.com link.
export type ErrorBody = { error: { code: string; message: string; url?: string } };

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

// Sign in on another device: POST /auth/device-code (issue) and /auth/device-code/redeem.
export type DeviceCodeResponse = { code: string };
export type DeviceCodeRedeemRequest = { code: string };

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

// ---- Sync (api-contract.md: Sync and analysis; spec 09 "Sync (browser-driven)") ----
// POST /sync/step: one chess.com month per call. `start: true` begins a round.
export type SyncStepRequest = { start?: boolean };
export type SyncStepResponse = { sync_state: SyncState; done: boolean; busy: boolean };

export type SyncStatusResponse = {
  sync_state: SyncState;
  analysis: { done: number; total: number };
};
