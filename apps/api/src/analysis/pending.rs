//! Which games still need analysis (queue and status share this), and the ranking they use. Ranks are by
//! `end_time` (newest first, ties by id), chess games only. The deep window is the latest `WINDOW` games.

/// The deep window: the latest 100 chess games.
pub const WINDOW: i64 = 100;

/// Games still waiting for the browser: never analysed, queued, or failed.
pub const PENDING: &str = "analysis_status in ('none', 'queued', 'failed')";

/// CTE `ranked`: the user's chess games, newest first as `rn` (bind the user id as `$1`).
pub const RANKED: &str = "with ranked as (select id, time_class, result, analysis_status, \
    row_number() over (order by end_time desc, id) as rn from games where user_id = $1 and rules = 'chess')";
