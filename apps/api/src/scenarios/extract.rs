//! Scenario extraction (spec 05): key moments from the latest 100 analysed games, newest first, at most
//! 30. Scenarios that have been played are kept, so a run's history never disappears.
use anyhow::Result;
use chrono::{DateTime, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use super::rules::MAX_SCENARIOS;
use crate::analysis::{pending::{RANKED, WINDOW}, san::{fen_of, replay}};

/// One key moment, ready to store.
#[derive(Debug, Clone, PartialEq)]
pub struct Moment {
    pub game_id: Uuid,
    pub ply: i32,
    pub fen: String,
    pub start_cp: Option<i32>,
    pub theme: &'static str,
    pub objective: &'static str,
    pub end_time: DateTime<Utc>,
}

#[derive(Debug, sqlx::FromRow)]
struct TaggedRow {
    game_id: Uuid,
    ply: i32,
    tag: String,
    fen_before: String,
    cp_before: Option<i32>,
    end_time: DateTime<Utc>,
}

#[derive(Debug, sqlx::FromRow)]
struct ResignRow {
    game_id: Uuid,
    moves_uci: Option<Vec<String>>,
    end_time: DateTime<Utc>,
}

/// Tags at a move (or at the move a failed conversion names) become a theme and an objective.
fn mapping(tag: &str) -> Option<(&'static str, &'static str)> {
    match tag {
        "failed_conversion" => Some(("convert", "convert")),
        "opening_error" => Some(("opening_trap", "survive")),
        "missed_tactic" | "missed_mate" => Some(("missed_win", "win")),
        _ => None,
    }
}

/// The final position of an early-resigned game. The user resigns on their own move, so the fen is the
/// position where the game stopped.
fn resign_moment(row: &ResignRow) -> Option<Moment> {
    let moves = row.moves_uci.as_ref()?;
    let positions = replay(moves).ok()?;
    let last = positions.last()?;
    Some(Moment {
        game_id: row.game_id,
        ply: moves.len() as i32,
        fen: fen_of(last),
        start_cp: None,
        theme: "dont_resign",
        objective: "hold",
        end_time: row.end_time,
    })
}

/// Key moments of the latest analysed games, newest first, one per game and ply, at most 30.
pub async fn collect(db: &PgPool, user_id: Uuid) -> Result<Vec<Moment>> {
    let tagged_sql = format!(
        "{RANKED} select t.game_id, m.ply, t.tag, m.fen_before, m.cp_before, g.end_time \
         from ranked r join games g on g.id = r.id \
         join game_tags t on t.game_id = g.id \
         join move_analysis m on m.game_id = t.game_id \
           and m.ply = (case when t.tag = 'failed_conversion' then (t.detail->>'ply')::int else t.ply end) \
         where r.rn <= $2 and t.tag in ('failed_conversion', 'opening_error', 'missed_tactic', 'missed_mate')"
    );
    let tagged = sqlx::query_as::<_, TaggedRow>(&tagged_sql)
        .bind(user_id)
        .bind(WINDOW)
        .fetch_all(db)
        .await?;
    let resign_sql = format!(
        "{RANKED} select g.id as game_id, g.moves_uci, g.end_time from ranked r \
         join games g on g.id = r.id join game_tags t on t.game_id = g.id and t.tag = 'early_resign' \
         where r.rn <= $2"
    );
    let resigned = sqlx::query_as::<_, ResignRow>(&resign_sql)
        .bind(user_id)
        .bind(WINDOW)
        .fetch_all(db)
        .await?;

    let mut moments: Vec<Moment> = tagged
        .into_iter()
        .filter_map(|r| {
            let (theme, objective) = mapping(&r.tag)?;
            Some(Moment {
                game_id: r.game_id,
                ply: r.ply,
                fen: r.fen_before,
                start_cp: r.cp_before,
                theme,
                objective,
                end_time: r.end_time,
            })
        })
        .chain(resigned.iter().filter_map(resign_moment))
        .collect();
    moments.sort_by(|a, b| b.end_time.cmp(&a.end_time).then(a.ply.cmp(&b.ply)));
    let mut seen = std::collections::HashSet::new();
    moments.retain(|m| seen.insert((m.game_id, m.ply)));
    moments.truncate(MAX_SCENARIOS);
    Ok(moments)
}

/// Replaces the user's unplayed scenarios with the current key moments. Played scenarios stay.
pub async fn run(db: &PgPool, user_id: Uuid) -> Result<()> {
    let moments = collect(db, user_id).await?;
    let keys: Vec<String> = moments.iter().map(|m| format!("{}:{}", m.game_id, m.ply)).collect();
    let mut tx = db.begin().await?;
    sqlx::query(
        "delete from scenarios s where s.user_id = $1 \
         and not exists (select 1 from scenario_runs r where r.scenario_id = s.id) \
         and not ((s.game_id::text || ':' || s.ply::text) = any($2))",
    )
    .bind(user_id)
    .bind(&keys)
    .execute(&mut *tx)
    .await?;
    for m in &moments {
        sqlx::query(
            "insert into scenarios (user_id, game_id, ply, fen, theme, objective, start_cp) \
             values ($1, $2, $3, $4, $5, $6, $7) on conflict (user_id, game_id, ply) do nothing",
        )
        .bind(user_id)
        .bind(m.game_id)
        .bind(m.ply)
        .bind(&m.fen)
        .bind(m.theme)
        .bind(m.objective)
        .bind(m.start_cp)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::san::START_FEN;

    #[test]
    fn a_resigned_game_is_held_at_its_final_position() {
        let row = ResignRow {
            game_id: Uuid::nil(),
            moves_uci: Some(vec!["e2e4".into(), "e7e5".into()]),
            end_time: Utc::now(),
        };
        let m = resign_moment(&row).unwrap();
        assert_eq!((m.ply, m.theme, m.objective), (2, "dont_resign", "hold"));
        assert_ne!(m.fen, START_FEN);
        assert!(m.fen.contains(" w "));
    }

    #[test]
    fn tags_map_to_themes_and_objectives() {
        assert_eq!(mapping("failed_conversion"), Some(("convert", "convert")));
        assert_eq!(mapping("opening_error"), Some(("opening_trap", "survive")));
        assert_eq!(mapping("missed_mate"), Some(("missed_win", "win")));
        assert_eq!(mapping("hung_piece"), None);
    }
}
