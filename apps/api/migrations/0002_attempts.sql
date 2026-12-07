alter table puzzle_attempts add constraint puzzle_attempts_once unique (user_id, puzzle_id, created_at);
create index puzzle_attempts_user_puzzle on puzzle_attempts (user_id, puzzle_id);
