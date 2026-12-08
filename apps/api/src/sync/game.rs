use anyhow::{bail, Context, Result};
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgConnection;
use uuid::Uuid;

use super::{clock, pgn};
use crate::chesscom::dto::{MonthGame, Side};

/// One `games` row, built from a chess.com month entry.
#[derive(Serialize)]
pub struct NewGame {
    pub chesscom_uuid: String,
    pub url: String,
    pub time_class: String,
    pub time_control: String,
    pub rules: String,
    pub rated: bool,
    pub end_time: DateTime<Utc>,
    pub color: &'static str,
    pub my_rating: i32,
    pub opp_rating: i32,
    pub opp_username: String,
    pub result: &'static str,
    pub my_result_code: String,
    pub opp_result_code: String,
    pub opening: Option<String>,
    pub pgn: String,
    pub moves_uci: Vec<String>,
    pub my_clocks: Vec<f32>,
    pub my_times: Vec<f32>,
    pub ply_count: i32,
    pub analysis_status: &'static str,
}

/// Maps a chess.com result code from the user's side to win, loss or draw.
pub fn outcome(code: &str) -> &'static str {
    match code {
        "win" => "win",
        "agreed" | "repetition" | "stalemate" | "insufficient" | "50move" | "timevsinsufficient" => "draw",
        _ => "loss",
    }
}

/// `ECOUrl` slug after `/openings/`, first four `-` tokens joined with spaces.
/// The chess.com game link, kept only when it is an https link on www.chess.com. Anything else is stored
/// as an empty string (the column is `not null`).
pub fn trusted_url(url: &str) -> String {
    if url.starts_with("https://www.chess.com/") {
        url.to_string()
    } else {
        String::new()
    }
}

pub fn opening_name(eco_url: Option<&str>) -> Option<String> {
    let slug = eco_url?.split("/openings/").nth(1)?.split(['?', '#']).next()?;
    let name = slug.split('-').take(4).collect::<Vec<_>>().join(" ");
    // chess.com sends the placeholder slug "Undefined" for games with no known opening.
    (!name.is_empty() && !name.eq_ignore_ascii_case("Undefined")).then_some(name)
}

pub fn build(username: &str, g: &MonthGame) -> Result<NewGame> {
    let (me, opp, color, my_side): (&Side, &Side, &'static str, usize) =
        if g.white.username.eq_ignore_ascii_case(username) {
            (&g.white, &g.black, "white", 0)
        } else if g.black.username.eq_ignore_ascii_case(username) {
            (&g.black, &g.white, "black", 1)
        } else {
            bail!("{username} is not a player in game {}", g.uuid);
        };
    let pgn_text = g.pgn.clone().context("game has no pgn")?;
    let parsed = pgn::parse(&pgn_text)?;
    let (base, inc) = clock::time_control(&g.time_control);
    let (my_clocks, my_times) = clock::my_series(&parsed.clocks, my_side, base, inc);
    let end_time = DateTime::from_timestamp(g.end_time, 0).context("end_time out of range")?;
    let ply_count = parsed.moves_uci.len() as i32;
    Ok(NewGame {
        chesscom_uuid: g.uuid.clone(),
        url: trusted_url(&g.url),
        time_class: g.time_class.clone(),
        time_control: g.time_control.clone(),
        rules: g.rules.clone(),
        rated: g.rated,
        end_time,
        color,
        my_rating: me.rating,
        opp_rating: opp.rating,
        opp_username: opp.username.clone(),
        result: outcome(&me.result),
        my_result_code: me.result.clone(),
        opp_result_code: opp.result.clone(),
        opening: opening_name(g.eco.as_deref()),
        pgn: pgn_text,
        moves_uci: parsed.moves_uci,
        my_clocks,
        my_times,
        ply_count,
        analysis_status: if g.rules == "chess" { "none" } else { "skipped" },
    })
}

/// Inserts a month's games in one statement. A game already stored for this user is left untouched.
/// The games travel as one JSON array, so a big month needs no bind-parameter chunking.
pub async fn insert_many(conn: &mut PgConnection, user_id: Uuid, games: &[NewGame]) -> Result<()> {
    if games.is_empty() {
        return Ok(());
    }
    sqlx::query(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, \
         color, my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, opening, pgn, \
         moves_uci, my_clocks, my_times, ply_count, analysis_status) \
         select $1::uuid, g.* from jsonb_to_recordset($2::jsonb) as g(chesscom_uuid text, url text, \
         time_class text, time_control text, rules text, rated bool, end_time timestamptz, color text, \
         my_rating int, opp_rating int, opp_username text, result text, my_result_code text, \
         opp_result_code text, opening text, pgn text, moves_uci text[], my_clocks real[], my_times real[], \
         ply_count int, analysis_status text) \
         on conflict (user_id, chesscom_uuid) do nothing",
    )
    .bind(user_id)
    .bind(serde_json::to_value(games)?)
    .execute(&mut *conn)
    .await
    .context("could not store the month's games")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opening_takes_first_four_tokens() {
        let url = "https://www.chess.com/openings/Vienna-Game-Anderssen-Defense-3.Bc4-Nf6";
        assert_eq!(opening_name(Some(url)).as_deref(), Some("Vienna Game Anderssen Defense"));
        assert_eq!(opening_name(None), None);
        assert_eq!(opening_name(Some("https://www.chess.com/openings/Undefined")), None);
        assert_eq!(opening_name(Some("https://www.chess.com/openings/")), None);
    }

    #[test]
    fn only_chess_com_https_links_are_stored() {
        assert_eq!(trusted_url("https://www.chess.com/game/live/1"), "https://www.chess.com/game/live/1");
        assert_eq!(trusted_url("http://www.chess.com/game/live/1"), "");
        assert_eq!(trusted_url("https://evil.example/www.chess.com/"), "");
        assert_eq!(trusted_url("javascript:alert(1)"), "");
    }

    #[test]
    fn results_map_to_user_outcomes() {
        assert_eq!(outcome("win"), "win");
        assert_eq!(outcome("timevsinsufficient"), "draw");
        assert_eq!(outcome("resigned"), "loss");
        assert_eq!(outcome("timeout"), "loss");
    }
}
