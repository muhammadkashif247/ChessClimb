-- One goal per kind per week (spec 16 §1.6). Keep the row with the most progress of each duplicate group
-- (lowest id breaks ties), then enforce it.
delete from goals where id in (
  select id from (
    select id, row_number() over (partition by user_id, week_start, kind order by progress desc, id) as rn
    from goals
  ) ranked
  where ranked.rn > 1
);
create unique index goals_user_week_kind on goals (user_id, week_start, kind);
