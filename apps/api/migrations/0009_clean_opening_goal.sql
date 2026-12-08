-- The repertoire goal becomes "no opening mistakes" (spec 14 §3). Target stays 5; progress is recomputed on read.
update goals
set kind = 'clean_opening_games',
    params = '{}'::jsonb,
    title = 'Play 5 games with no opening mistakes'
where kind = 'repertoire_games';
