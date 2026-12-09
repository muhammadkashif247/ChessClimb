//! Safety-check drill (spec 05). Positions come from the user's `hung_piece` and `opening_error` moves.
//! Step 1 asks what the opponent's last move threatens. Step 2 is the user's move: the browser engine
//! judges it (`move_ok`, spec 09) and the server checks the move is legal and keeps the score.
use std::collections::{HashMap, HashSet};

use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use serde::Serialize;
use shakmaty::Color;
use sqlx::PgPool;
use uuid::Uuid;

use super::{drill_options::{self, DrillOption}, srs};
use crate::{
    analysis::san::{from_fen, parse_move},
    error::AppError,
};

const QUESTION: &str = "What does your opponent's last move threaten?";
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
    pub origin: DrillOrigin,
}

/// The game a drill position came from (spec 16 §3.1). `move_no` is the full-move number of the user's move.
#[derive(Debug, Serialize, PartialEq)]
pub struct DrillOrigin {
    pub game_id: Uuid,
    pub opp_username: String,
    pub end_time: DateTime<Utc>,
    pub move_no: i32,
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
    moves_uci: Option<Vec<String>>,
    opp_username: String,
    end_time: DateTime<Utc>,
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
        .and_then(|i| spot.moves_uci.as_ref()?.get(i).cloned());
    Ok(Some(DrillView {
        id: spot_id(spot.game_id, spot.ply),
        fen: spot.fen_before.clone(),
        orientation: if color == Color::White { "white" } else { "black" },
        last_move_uci,
        question: QUESTION,
        options: drill_options::build(&pos, color).options,
        origin: DrillOrigin {
            game_id: spot.game_id,
            opp_username: spot.opp_username.clone(),
            end_time: spot.end_time,
            move_no: spot.ply / 2 + 1,
        },
    }))
}

/// The user's drill positions, newest game first, each position once.
async fn candidates(db: &PgPool, user_id: Uuid) -> Result<Vec<Spot>, AppError> {
    let rows = sqlx::query_as::<_, Spot>(
        "select t.game_id, t.ply, m.fen_before, g.color, g.moves_uci, g.opp_username, g.end_time from game_tags t \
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

/// Judges both steps of an answer and records the result in the SRS queue. `move_ok` is the browser
/// engine's verdict on the move (win chance drop under 10); the server only checks the move is legal.
pub async fn answer(
    db: &PgPool,
    user_id: Uuid,
    drill_id: &str,
    option_id: &str,
    uci: &str,
    move_ok: bool,
) -> Result<Answer, AppError> {
    let not_found = || AppError::api(StatusCode::NOT_FOUND, "not_found", "Drill not found.");
    let (game_id, ply) = parse_id(drill_id).ok_or_else(not_found)?;
    // The SRS item is the canonical id, never the raw path segment the client sent.
    let item_id = spot_id(game_id, ply);
    let spot: (String, String, String) = sqlx::query_as(
        "select m.fen_before, g.color, m.best_san from move_analysis m join games g on g.id = m.game_id \
         where g.user_id = $1 and m.game_id = $2 and m.ply = $3 and exists (select 1 from game_tags t \
           where t.game_id = m.game_id and t.ply = m.ply and t.tag in ('hung_piece', 'opening_error'))",
    )
    .bind(user_id)
    .bind(game_id)
    .bind(ply)
    .fetch_optional(db)
    .await?
    .ok_or_else(not_found)?;
    let pos = from_fen(&spot.0)?;
    let color = user_color(&spot.1);
    let correct = drill_options::build(&pos, color).correct;
    parse_move(&pos, uci)
        .map_err(|_| AppError::api(StatusCode::BAD_REQUEST, "illegal_move", "That move is not legal here."))?;
    let threat_correct = option_id == correct;
    let passed = threat_correct && move_ok;

    let mut tx = db.begin().await?;
    srs::record(&mut tx, user_id, "drill", &item_id, passed).await?;
    tx.commit().await?;
    Ok(Answer {
        threat_correct,
        move_ok,
        correct_option_id: correct,
        best_san: spot.2,
        passed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn non_canonical_ids_map_to_the_canonical_spot_id() {
        let game = Uuid::parse_str("0F8E1C2A-1111-4222-8333-944455556666").unwrap();
        let (parsed_game, ply) = parse_id(&format!("{}:7", game.to_string().to_uppercase())).unwrap();
        assert_eq!(spot_id(parsed_game, ply), format!("{game}:7"));
    }

    #[test]
    fn malformed_ids_are_rejected() {
        assert!(parse_id("not-a-uuid:3").is_none());
        assert!(parse_id("0f8e1c2a-1111-4222-8333-944455556666").is_none());
    }
}
