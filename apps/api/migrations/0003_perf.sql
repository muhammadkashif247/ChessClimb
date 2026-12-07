-- Random pivot for puzzle selection: each row gets a random value once, at insert or here.
alter table puzzles add column rnd real not null default random();
create index puzzles_lichess_rnd on puzzles (rnd) where source = 'lichess';

-- Engine cache rows are pruned after 30 days.
alter table engine_cache add column created_at timestamptz not null default now();

create index coach_messages_user_recent on coach_messages (user_id, id desc);
create index goals_user_week on goals (user_id, week_start);
create index scenario_runs_user_created on scenario_runs (user_id, created_at);
create index scenario_runs_scenario on scenario_runs (scenario_id);
create index puzzle_attempts_user_created on puzzle_attempts (user_id, created_at);
create index games_user_analysis on games (user_id, analysis_status);
