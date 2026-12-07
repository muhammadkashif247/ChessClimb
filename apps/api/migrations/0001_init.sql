create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  chesscom_player_id bigint not null unique,
  username text not null,                -- lowercase
  avatar_url text,
  game_rating int,                       -- primary time class, refreshed on sync
  primary_time_class text,               -- 'rapid' | 'blitz' | 'bullet' | 'daily'
  puzzle_rating real not null default 1000,
  created_at timestamptz not null default now(),
  last_synced_at timestamptz,
  sync_state jsonb not null default '{}'  -- {status, months_done, months_total, games_total}
);
create table sessions (
  token_hash bytea primary key,          -- sha256(token)
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table verifications (
  id uuid primary key default gen_random_uuid(),
  username text not null, player_id bigint not null,
  code text not null, expires_at timestamptz not null, used boolean not null default false
);
create table archives (
  user_id uuid references users on delete cascade, url text,
  etag text, last_modified text, fetched_at timestamptz, complete boolean not null default false,
  primary key (user_id, url)
);
create table games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  chesscom_uuid text not null, url text not null,
  time_class text not null, time_control text not null, rules text not null, rated boolean not null,
  end_time timestamptz not null,
  color text not null,                   -- 'white' | 'black'
  my_rating int not null, opp_rating int not null, opp_username text not null,
  result text not null,                  -- 'win' | 'loss' | 'draw'
  my_result_code text not null, opp_result_code text not null,  -- chess.com codes
  opening text,                          -- from ECOUrl slug, first 4 tokens, '-'→' '
  pgn text not null,
  moves_uci text[] not null,             -- all plies
  my_clocks real[] not null default '{}',-- my remaining seconds after each of my moves
  my_times real[] not null default '{}', -- seconds spent per my move
  ply_count int not null,
  analysis_status text not null default 'none',  -- none|queued|done|failed|skipped
  analysis_depth int,
  reviewed_at timestamptz,               -- user opened the review page
  unique (user_id, chesscom_uuid)
);
create index on games (user_id, end_time desc);
create table move_analysis (            -- only the user's moves
  game_id uuid references games on delete cascade, ply int,   -- 0-based ply index
  fen_before text not null, played_uci text not null, played_san text not null,
  best_uci text not null, best_san text not null, pv_san text[] not null,
  cp_before int, mate_before int, cp_after int, mate_after int,  -- user (mover) POV
  win_before real not null, win_after real not null,
  label text not null,                   -- best|good|inaccuracy|mistake|blunder
  time_spent real,
  primary key (game_id, ply)
);
create table game_tags (
  game_id uuid references games on delete cascade, tag text not null,
  ply int not null default -1,           -- -1 = whole-game tag
  detail jsonb, primary key (game_id, tag, ply)
);
create table engine_cache (
  fen text, depth int, best_uci text not null, cp int, mate int, pv_uci text[] not null,
  primary key (fen, depth)               -- fen without halfmove/fullmove counters
);
create table profiles (
  user_id uuid primary key references users on delete cascade,
  all_games jsonb not null, weakness jsonb not null, computed_at timestamptz not null
);
create table ladder (
  user_id uuid primary key references users on delete cascade,
  time_class text not null, start_rating int not null, target_rating int not null,
  started_at timestamptz not null default now()
);
create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  week_start date not null, kind text not null, params jsonb not null,
  title text not null, progress int not null default 0, target int not null,
  status text not null default 'active'  -- active|done|expired
);
create table puzzles (
  id text primary key,                   -- lichess id, or 'own-'||uuid
  source text not null,                  -- lichess|own
  fen text not null, moves text[] not null,  -- uci; lichess: moves[0] is the setup move
  has_setup boolean not null, rating int not null, themes text[] not null,
  popularity int not null default 0,
  user_id uuid references users on delete cascade, game_id uuid, ply int
);
create index on puzzles (rating);
create index on puzzles using gin (themes);
create index on puzzles (user_id) where user_id is not null;
create table puzzle_attempts (
  user_id uuid references users on delete cascade, puzzle_id text, solved boolean not null,
  ms int not null, rating_before real not null, rating_after real not null,
  created_at timestamptz not null default now()
);
create table srs_items (
  user_id uuid references users on delete cascade,
  kind text, item_id text,               -- kind: puzzle|opening_line|drill
  ease real not null default 2.5, interval_days real not null default 0,
  reps int not null default 0, due_at timestamptz not null,
  primary key (user_id, kind, item_id)
);
create table scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade, game_id uuid not null, ply int not null,
  fen text not null, theme text not null,     -- dont_resign|convert|opening_trap|missed_win
  objective text not null,                    -- hold|convert|survive|win
  start_cp int, unique (user_id, game_id, ply)
);
create table scenario_runs (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references scenarios on delete cascade,
  user_id uuid not null references users on delete cascade,
  fen text not null, moves_uci text[] not null default '{}', engine_skill int not null,
  status text not null default 'active',      -- active|passed|failed
  final_cp int, debrief jsonb, created_at timestamptz not null default now()
);
create table lessons (
  id text primary key, band text not null, topic text not null,
  content jsonb not null, model text not null, created_at timestamptz not null default now()
);
create table lesson_progress (
  user_id uuid references users on delete cascade, lesson_id text, completed_at timestamptz,
  quiz_score int, primary key (user_id, lesson_id)
);
create table llm_cache (key text primary key, kind text not null, response jsonb not null,
  created_at timestamptz not null default now());
create table llm_usage (day date, user_id uuid, kind text, count int not null default 0,
  primary key (day, user_id, kind));    -- user_id = '00000000-…' for the global row
create table coach_messages (
  id bigserial primary key, user_id uuid not null references users on delete cascade,
  role text not null, content text not null, created_at timestamptz not null default now()
);
create table jobs (
  id bigserial primary key, kind text not null, payload jsonb not null default '{}',
  user_id uuid references users on delete cascade, priority int not null default 100,
  status text not null default 'queued', attempts int not null default 0,
  run_after timestamptz not null default now(), locked_at timestamptz, error text,
  created_at timestamptz not null default now()
);
create unique index jobs_one_active on jobs (kind, user_id) where status in ('queued','running');
create index on jobs (status, priority, run_after);
