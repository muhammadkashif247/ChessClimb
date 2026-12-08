drop table jobs, engine_cache, llm_cache, llm_usage, coach_messages;
-- Lessons become per user (spec 09). The old generated rows are dropped.
drop table lessons;
create table lessons (user_id uuid not null references users on delete cascade, id text not null,
  content jsonb not null, model text not null, created_at timestamptz not null default now(),
  primary key (user_id, id));
create table auth_attempts (key text not null, window_start timestamptz not null,
  count int not null default 0, primary key (key, window_start));
