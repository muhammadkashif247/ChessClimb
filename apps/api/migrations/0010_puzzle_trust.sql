-- Puzzles that are fair (spec 16 §1.1). Own puzzles are one user move, not a line.
update puzzles set moves = moves[1:1] where source = 'own';
-- Users with no attempts start at their game rating, not chess.com's tactics rating.
update users u set puzzle_rating = coalesce(u.game_rating, 800)
where not exists (select 1 from puzzle_attempts a where a.user_id = u.id);
-- When each drill answer was given, so the streak can count it (spec 16 §3.5).
alter table srs_items add column if not exists answered_at timestamptz;
-- The transfer weakness key is gone (spec 16 §2): drop it from stored top weaknesses, keep the rest.
update profiles p set weakness = jsonb_set(p.weakness, '{top}', (
  select coalesce(jsonb_agg(t.e order by t.ord), '[]'::jsonb)
  from jsonb_array_elements(p.weakness->'top') with ordinality as t(e, ord)
  where t.e->>'key' is distinct from 'transfer'
))
where jsonb_typeof(p.weakness->'top') = 'array';
