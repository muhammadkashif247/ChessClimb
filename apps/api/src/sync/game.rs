use anyhow::{bail, Context, Result};
use chrono::{DateTime, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use super::{clock, pgn};
use crate::chesscom::dto::{MonthGame, Side};

/// One `games` row, built from a chess.com month entry.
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
        url: g.url.clone(),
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

/// Inserts a game; a game already stored for this user is left untouched.
pub async fn insert(db: &PgPool, user_id: Uuid, g: &NewGame) -> Result<()> {
    sqlx::query(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, \
         color, my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, opening, pgn, \
         moves_uci, my_clocks, my_times, ply_count, analysis_status) \
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22) \
         on conflict (user_id, chesscom_uuid) do nothing",
    )
    .bind(user_id)
    .bind(&g.chesscom_uuid)
    .bind(&g.url)
    .bind(&g.time_class)
    .bind(&g.time_control)
    .bind(&g.rules)
    .bind(g.rated)
    .bind(g.end_time)
    .bind(g.color)
    .bind(g.my_rating)
    .bind(g.opp_rating)
    .bind(&g.opp_username)
    .bind(g.result)
    .bind(&g.my_result_code)
    .bind(&g.opp_result_code)
    .bind(&g.opening)
    .bind(&g.pgn)
    .bind(&g.moves_uci)
    .bind(&g.my_clocks)
    .bind(&g.my_times)
    .bind(g.ply_count)
    .bind(g.analysis_status)
    .execute(db)
    .await?;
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
    fn results_map_to_user_outcomes() {
        assert_eq!(outcome("win"), "win");
        assert_eq!(outcome("timevsinsufficient"), "draw");
        assert_eq!(outcome("resigned"), "loss");
        assert_eq!(outcome("timeout"), "loss");
    }
}
