//! Safety-check drill (spec 05). Positions come from the user's `hung_piece` and `opening_error` moves.
//! Step 1 asks what the opponent's last move threatens. Step 2 scores the user's move with the engine
//! (depth 10, cached): it passes when the win chance drops by less than 10 points.
use std::collections::{HashMap, HashSet};

use axum::http::StatusCode;
use serde::Serialize;
use shakmaty::{Color, Position};
use sqlx::PgPool;
use uuid::Uuid;

use super::{drill_options::{self, DrillOption}, srs};
use crate::{
    analysis::{evals, san::{from_fen, parse_move, san_of}, win::win_percent},
    error::AppError,
    state::AppState,
};

const QUESTION: &str = "What does your opponent's last move threaten?";
const DRILL_DEPTH: u32 = 10;
const MAX_DROP: f64 = 10.0;
const CANDIDATE_LIMIT: i64 = 200;

/// Contract `GET /drill/next`.
#[derive(Debug, Serialize)]
pub struct DrillView {
    pub id: String,
    pub fen: String,
    pub orientation: &'static str,
    pub last_move_uci: Option<String>,
    pub question: &'static str,
    pub options: Vec<DrillOption>,
}

/// Contract `POST /drill/{id}/answer`.
#[derive(Debug, Serialize)]
pub struct Answer {
    pub threat_correct: bool,
    pub move_ok: bool,
    pub correct_option_id: String,
    pub best_san: String,
    pub passed: bool,
}

#[derive(Debug, sqlx::FromRow)]
struct Spot {
    game_id: Uuid,
    ply: i32,
    fen_before: String,
    color: String,
    moves_uci: Vec<String>,
}

fn spot_id(game_id: Uuid, ply: i32) -> String {
    format!("{game_id}:{ply}")
}

fn parse_id(id: &str) -> Option<(Uuid, i32)> {
    let (game, ply) = id.split_once(':')?;
    Some((Uuid::parse_str(game).ok()?, ply.parse().ok()?))
}

fn user_color(color: &str) -> Color {
    if color == "white" {
        Color::White
    } else {
        Color::Black
    }
}

/// The next drill: a due one first, then one never drilled. `None` when the user has no such moves.
pub async fn next(db: &PgPool, user_id: Uuid) -> Result<Option<DrillView>, AppError> {
    let spots = candidates(db, user_id).await?;
    let queue: HashMap<String, bool> = sqlx::query_as::<_, (String, bool)>(
        "select item_id, due_at <= now() from srs_items where user_id = $1 and kind = 'drill'",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?
    .into_iter()
    .collect();
    let pick = spots
        .iter()
        .find(|s| queue.get(&spot_id(s.game_id, s.ply)) == Some(&true))
        .or_else(|| spots.iter().find(|s| !queue.contains_key(&spot_id(s.game_id, s.ply))));
    let Some(spot) = pick else {
        return Ok(None);
    };
    let pos = from_fen(&spot.fen_before)?;
    let color = user_color(&spot.color);
    let last_move_uci = usize::try_from(spot.ply - 1)
        .ok()
        .and_then(|i| spot.moves_uci.get(i).cloned());
    Ok(Some(DrillView {
        id: spot_id(spot.game_id, spot.ply),
        fen: spot.fen_before.clone(),
        orientation: if color == Color::White { "white" } else { "black" },
        last_move_uci,
        question: QUESTION,
        options: drill_options::build(&pos, color).options,
    }))
}

/// The user's drill positions, newest game first, each position once.
async fn candidates(db: &PgPool, user_id: Uuid) -> Result<Vec<Spot>, AppError> {
    let rows = sqlx::query_as::<_, Spot>(
        "select t.game_id, t.ply, m.fen_before, g.color, g.moves_uci from game_tags t \
         join games g on g.id = t.game_id \
         join move_analysis m on m.game_id = t.game_id and m.ply = t.ply \
         where g.user_id = $1 and t.tag in ('hung_piece', 'opening_error') \
         order by g.end_time desc limit $2",
    )
    .bind(user_id)
    .bind(CANDIDATE_LIMIT)
    .fetch_all(db)
    .await?;
    let mut seen = HashSet::new();
    Ok(rows.into_iter().filter(|s| seen.insert((s.game_id, s.ply))).collect())
}

/// Judges both steps of an answer and records the result in the SRS queue.
pub async fn answer(
    state: &AppState,
    user_id: Uuid,
    drill_id: &str,
    option_id: &str,
    uci: &str,
) -> Result<Answer, AppError> {
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Drill not found.");
    let (game_id, ply) = parse_id(drill_id).ok_or_else(not_found)?;
    let spot: (String, String) = sqlx::query_as(
        "select m.fen_before, g.color from move_analysis m join games g on g.id = m.game_id \
         where g.user_id = $1 and m.game_id = $2 and m.ply = $3 and exists (select 1 from game_tags t \
           where t.game_id = m.game_id and t.ply = m.ply and t.tag in ('hung_piece', 'opening_error'))",
    )
    .bind(user_id)
    .bind(game_id)
    .bind(ply)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(not_found)?;
    let pos = from_fen(&spot.0)?;
    let color = user_color(&spot.1);
    let correct = drill_options::build(&pos, color).correct;
    let mv = parse_move(&pos, uci)
        .map_err(|_| AppError::api(StatusCode::BAD_REQUEST, "illegal_move", "That move is not legal here."))?;
    let mut after = pos.clone();
    after.play_unchecked(mv);

    let mut lease = state.engine_pool.lease_interactive().await?;
    let evals = evals::evaluate(&state.db, &mut lease, &[pos.clone(), after], DRILL_DEPTH).await?;
    let drop = win_percent(&evals[0]) - (100.0 - win_percent(&evals[1]));
    let move_ok = drop < MAX_DROP;
    let threat_correct = option_id == correct;
    let passed = threat_correct && move_ok;

    let mut tx = state.db.begin().await?;
    srs::record(&mut tx, user_id, "drill", drill_id, passed).await?;
    tx.commit().await?;
    Ok(Answer {
        threat_correct,
        move_ok,
        correct_option_id: correct,
        best_san: san_of(&pos, &evals[0].best_uci)?,
        passed,
    })
}
