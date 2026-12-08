-- A sync round start time, so a repeated start is ignored for a minute (spec 09 sync guard).
alter table users add column sync_started_at timestamptz;
