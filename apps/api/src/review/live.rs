//! `GET /v1/games/{id}/moves`: one of the user's games, fetched live from its chess.com monthly archive
//! and parsed with the sync parser. Nothing is stored.
use anyhow::Context;
use axum::http::StatusCode;
use chrono::{DateTime, Datelike, Utc};
use serde::Serialize;
use serde_json::json;
use sqlx::FromRow;
use uuid::Uuid;

use crate::{
    chesscom::{dto::MonthGame, ChessComError},
    error::AppError,
    state::AppState,
    sync::pgn,
};

/// Contract `LiveGame`. `clocks` is empty when the PGN has no clock on every ply.
#[derive(Debug, Serialize)]
pub struct LiveGame {
    pub id: Uuid,
    pub url: String,
    pub color: String,
    pub result: String,
    pub end_time: DateTime<Utc>,
    pub white: Player,
    pub black: Player,
    pub moves_uci: Vec<String>,
    pub clocks: Vec<f64>,
}

#[derive(Debug, Serialize)]
pub struct Player {
    pub username: String,
    pub rating: i32,
}

#[derive(FromRow)]
struct Stored {
    chesscom_uuid: String,
    url: String,
    color: String,
    result: String,
    end_time: DateTime<Utc>,
    username: String,
}

/// The game, or None when it is not the user's, is not a standard game, or is not in its chess.com archive month. chess.com
/// failing after the client's retries is a 502.
pub async fn load(state: &AppState, user_id: Uuid, game_id: Uuid) -> Result<Option<LiveGame>, AppError> {
    let Some(stored) = sqlx::query_as::<_, Stored>(
        "select g.chesscom_uuid, g.url, g.color, g.result, g.end_time, u.username \
         from games g join users u on u.id = g.user_id \
         where g.id = $1 and g.user_id = $2 and g.rules = 'chess'",
    )
    .bind(game_id)
    .bind(user_id)
    .fetch_optional(&state.db)
    .await?
    else {
        return Ok(None);
    };
    let games = state
        .chesscom
        .month_games(&archive_url(&stored.username, stored.end_time))
        .await
        .map_err(|err| unavailable(err, &stored.url))?;
    let Some(found) = find(&games, &stored.chesscom_uuid, &stored.url) else {
        return Ok(None);
    };
    let pgn_text = found.pgn.as_deref().context("chess.com game has no pgn")?;
    let parsed = pgn::parse(pgn_text)?;
    // The review counts as done once its moves are served (goals read games.reviewed_at).
    sqlx::query("update games set reviewed_at = coalesce(reviewed_at, now()) where id = $1 and user_id = $2")
        .bind(game_id)
        .bind(user_id)
        .execute(&state.db)
        .await?;
    Ok(Some(LiveGame {
        id: game_id,
        url: stored.url,
        color: stored.color,
        result: stored.result,
        end_time: stored.end_time,
        white: player(&found.white.username, found.white.rating),
        black: player(&found.black.username, found.black.rating),
        moves_uci: parsed.moves_uci,
        clocks: parsed.clocks.into_iter().collect::<Option<Vec<f64>>>().unwrap_or_default(),
    }))
}

fn player(username: &str, rating: i32) -> Player {
    Player {
        username: username.to_string(),
        rating,
    }
}

/// The archive month that holds a game: chess.com files it under the UTC month of `end_time`.
pub fn archive_url(username: &str, end_time: DateTime<Utc>) -> String {
    format!(
        "https://api.chess.com/pub/player/{username}/games/{:04}/{:02}",
        end_time.year(),
        end_time.month()
    )
}

/// The game with `uuid`, or failing that the one with the same non-empty `url`.
fn find<'a>(games: &'a [MonthGame], uuid: &str, url: &str) -> Option<&'a MonthGame> {
    games
        .iter()
        .find(|g| g.uuid == uuid)
        .or_else(|| games.iter().find(|g| !url.is_empty() && g.url == url))
}

/// The 502 names the game's chess.com url, so the browser can link to the game itself.
fn unavailable(err: ChessComError, url: &str) -> AppError {
    tracing::warn!(error = %err, "live game fetch from chess.com failed");
    AppError::api_with(
        StatusCode::BAD_GATEWAY,
        "chesscom_unavailable",
        "chess.com is unavailable right now.",
        json!({"url": url}),
    )
}

#[cfg(test)]
mod tests {
    use chrono::TimeZone;

    use super::*;

    #[test]
    fn archive_month_is_the_utc_month_of_end_time() {
        let end = Utc.with_ymd_and_hms(2025, 3, 31, 23, 30, 0).unwrap();
        assert_eq!(archive_url("kashifrb", end), "https://api.chess.com/pub/player/kashifrb/games/2025/03");
    }
}
