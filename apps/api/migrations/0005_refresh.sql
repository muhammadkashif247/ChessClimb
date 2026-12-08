-- Inline refresh bookkeeping (spec 09): when each game was analysed, and when the refresh last finished.
alter table games add column analysed_at timestamptz;
alter table profiles add column refreshed_at timestamptz;
