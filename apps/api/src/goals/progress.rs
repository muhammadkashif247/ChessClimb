use anyhow::Result;
use chrono::{DateTime, Utc};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

/// Progress for one goal in `[from, to)`, counted from this user's rows only. Game-based goals count
/// only standard games of the ladder's time class.
pub async fn measure(
    db: &PgPool,
    user_id: Uuid,
    time_class: &str,
    kind: &str,
    params: &Value,
    (from, to): (DateTime<Utc>, DateTime<Utc>),
) -> Result<i32> {
    let int = |key: &str, default: i64| params[key].as_i64().unwrap_or(default);
    let count = |sql: &'static str| sqlx::query_scalar::<_, i64>(sql).bind(user_id).bind(from).bind(to);
    // Game queries bind the time class as $4 and their own parameter as $5.
    let games = |sql: &'static str| count(sql).bind(time_class);
    let n: i64 = match kind {
        "no_hung_piece_games" => {
            // fullmove <= N is ply < 2N (plies are 0-based).
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 and g.analysis_status = 'done' \
                 and g.moves_uci is not null and not exists (select 1 from game_tags t \
                   where t.game_id = g.id and t.tag = 'hung_piece' and t.ply < $5)",
            )
            .bind(int("before_move", 15) * 2)
            .fetch_one(db)
            .await?
        }
        "clock_use_games" => {
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 \
                 and coalesce((select sum(x)::float8 from unnest(g.my_times) as x), 0) >= $5",
            )
            .bind(int("min_seconds_used", 240) as f64)
            .fetch_one(db)
            .await?
        }
        "no_early_resign" => {
            // Resigned before move N means fewer than 2N - 1 plies. Wins never count: the user cannot
            // resign a won game, so they would make the goal trivial.
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 and g.result <> 'win' \
                 and not (g.my_result_code = 'resigned' and g.ply_count < $5)",
            )
            .bind(int("min_move", 40) * 2 - 1)
            .fetch_one(db)
            .await?
        }
        "low_blunder_games" => {
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 and g.analysis_status = 'done' \
                 and g.moves_uci is not null and (select count(*) from move_analysis m \
                   where m.game_id = g.id and m.label = 'blunder') <= $5",
            )
            .bind(int("max_blunders", 1))
            .fetch_one(db)
            .await?
        }
        "clean_opening_games" => {
            // No mistake or blunder before ply 30 (the first 15 moves), the opening cutoff. Pruned games have no
            // moves: never count.
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 and g.analysis_status = 'done' \
                 and g.moves_uci is not null and not exists (select 1 from move_analysis m \
                   where m.game_id = g.id and m.ply < 30 and m.label in ('mistake', 'blunder'))",
            )
            .fetch_one(db)
            .await?
        }
        "convert_wins" => {
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 and g.result = 'win' \
                 and exists (select 1 from move_analysis m where m.game_id = g.id \
                   and (m.cp_before >= 300 or m.mate_before > 0))",
            )
            .fetch_one(db)
            .await?
        }
        "puzzles_solved" => {
            count(
                "select count(*) from puzzle_attempts a join puzzles p on p.id = a.puzzle_id \
                 where a.user_id = $1 and a.solved and p.source = 'own' \
                 and a.created_at >= $2 and a.created_at < $3",
            )
            .fetch_one(db)
            .await?
        }
        "review_losses" => {
            games(
                "select count(*) from games g where g.user_id = $1 and g.end_time >= $2 and g.end_time < $3 \
                 and g.rules = 'chess' and g.time_class = $4 and g.result = 'loss' and g.reviewed_at is not null",
            )
            .fetch_one(db)
            .await?
        }
        "scenarios_passed" => {
            count(
                "select count(*) from scenario_runs where user_id = $1 and status = 'passed' \
                 and created_at >= $2 and created_at < $3",
            )
            .fetch_one(db)
            .await?
        }
        "lessons_completed" => {
            count(
                "select count(*) from lesson_progress where user_id = $1 \
                 and completed_at >= $2 and completed_at < $3",
            )
            .fetch_one(db)
            .await?
        }
        _ => 0,
    };
    Ok(i32::try_from(n).unwrap_or(i32::MAX))
}
