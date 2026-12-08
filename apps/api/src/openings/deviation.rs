//! Repertoire deviations (spec 05). For each of the last 100 games, the first ply where the user leaves
//! every line of their tree while the opponent is still in book.
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::repertoire::{self, Band};
use crate::analysis::san::{replay, san_of};

const GAMES: i64 = 100;

/// Contract `GET /openings/deviations` item.
#[derive(Debug, Serialize)]
pub struct Deviation {
    pub game_id: Uuid,
    pub end_time: DateTime<Utc>,
    pub color: String,
    pub ply: i32,
    pub played_san: String,
    pub expected_san: Vec<String>,
}

/// Where a game left the user's tree: the ply, and the moves the lines expected there.
#[derive(Debug, PartialEq)]
pub struct Departure {
    pub ply: usize,
    pub expected: Vec<String>,
}

#[derive(sqlx::FromRow)]
struct GameRow {
    id: Uuid,
    end_time: DateTime<Utc>,
    color: String,
    moves_uci: Option<Vec<String>>,
}

/// Deviations in the user's last 100 chess games, measured against their band's repertoire.
pub async fn report(db: &PgPool, user_id: Uuid) -> Result<Vec<Deviation>> {
    let band_name = repertoire::band_of_user(db, user_id).await?;
    let Some(band) = repertoire::band(band_name) else {
        return Ok(Vec::new());
    };
    let games = sqlx::query_as::<_, GameRow>(
        "select id, end_time, color, moves_uci from games \
         where user_id = $1 and rules = 'chess' order by end_time desc limit $2",
    )
    .bind(user_id)
    .bind(GAMES)
    .fetch_all(db)
    .await?;
    let mut out = Vec::new();
    for game in games {
        // A pruned game has no moves to check.
        let Some(moves_uci) = &game.moves_uci else {
            continue;
        };
        let positions = replay(moves_uci)?;
        let sans: Vec<String> = moves_uci
            .iter()
            .enumerate()
            .map(|(ply, uci)| san_of(&positions[ply], uci))
            .collect::<Result<_>>()?;
        let user_white = game.color == "white";
        let Some(lines) = user_lines(band, user_white, &sans) else {
            continue;
        };
        if let Some(d) = first_departure(lines, &sans, user_white) {
            out.push(Deviation {
                game_id: game.id,
                end_time: game.end_time,
                color: game.color.clone(),
                ply: d.ply as i32,
                played_san: sans[d.ply].clone(),
                expected_san: d.expected,
            });
        }
    }
    Ok(out)
}

/// The lines of `band` for the user's side. Black's tree follows the white player's first move.
pub fn user_lines<'a>(band: &'a Band, user_white: bool, sans: &[String]) -> Option<&'a [Vec<String>]> {
    let key = if user_white {
        "white"
    } else {
        black_tree(sans.first().map_or("", String::as_str))
    };
    repertoire::tree(band, key)
}

/// True when none of the user's moves in the first `plies` plies of `moves_uci` leave the tree for their
/// colour. The walk is the deviation walk, so an opponent who leaves book first is not held against the user.
pub fn stays_in_repertoire(band: &Band, user_white: bool, moves_uci: &[String], plies: usize) -> Result<bool> {
    let window = &moves_uci[..plies.min(moves_uci.len())];
    let positions = replay(window)?;
    let sans: Vec<String> = window
        .iter()
        .enumerate()
        .map(|(ply, uci)| san_of(&positions[ply], uci))
        .collect::<Result<_>>()?;
    Ok(user_lines(band, user_white, &sans).is_some_and(|lines| first_departure(lines, &sans, user_white).is_none()))
}

/// The black tree for the white player's first move.
fn black_tree(first_white: &str) -> &'static str {
    match normal(first_white) {
        "e4" => "black_vs_e4",
        "d4" => "black_vs_d4",
        _ => "black_vs_other",
    }
}

/// SAN without check or mate marks, for comparing moves.
fn normal(san: &str) -> &str {
    san.trim_end_matches(['+', '#'])
}

/// Walks `game` (SAN from the start) through `lines`. Returns the first user ply that no remaining line
/// allows, provided the opponent's moves so far were all in the tree. A game that leaves the lines on
/// the opponent's side, or ends inside them, has no departure.
pub fn first_departure(lines: &[Vec<String>], game: &[String], user_white: bool) -> Option<Departure> {
    let user_parity = usize::from(!user_white);
    let mut alive: Vec<&Vec<String>> = lines.iter().collect();
    for (ply, played) in game.iter().enumerate() {
        let played = normal(played);
        let next: Vec<&Vec<String>> = alive
            .iter()
            .copied()
            .filter(|line| line.get(ply).is_some_and(|san| normal(san) == played))
            .collect();
        if next.is_empty() {
            if ply % 2 != user_parity {
                return None;
            }
            let mut expected: Vec<String> = Vec::new();
            for san in alive.iter().filter_map(|line| line.get(ply)) {
                if !expected.contains(san) {
                    expected.push(san.clone());
                }
            }
            if expected.is_empty() {
                return None;
            }
            return Some(Departure { ply, expected });
        }
        alive = next;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(text: &str) -> Vec<String> {
        text.split_whitespace().map(str::to_string).collect()
    }

    #[test]
    fn a_white_departure_names_the_expected_book_move() {
        let lines = vec![line("e4 e5 Nf3 Nc6 Bc4"), line("e4 c5")];
        let game = line("e4 e5 Nf3 Nc6 Bb5");
        let d = first_departure(&lines, &game, true).unwrap();
        assert_eq!(d, Departure { ply: 4, expected: vec!["Bc4".into()] });
    }

    #[test]
    fn a_game_that_stays_in_book_has_no_departure() {
        let lines = vec![line("e4 e5 Nf3 Nc6 Bc4")];
        assert!(first_departure(&lines, &line("e4 e5 Nf3 Nc6 Bc4"), true).is_none());
    }

    #[test]
    fn an_opponent_who_leaves_the_tree_is_not_a_user_departure() {
        let lines = vec![line("e4 e5 Nf3")];
        assert!(first_departure(&lines, &line("e4 d5 Nf3"), true).is_none());
    }

    #[test]
    fn a_black_departure_uses_the_black_plies() {
        let lines = vec![line("e4 e5 Nf3 Nc6 Bc4 Nf6")];
        let game = line("e4 e5 Nf3 Nc6 Bc4 Bc5");
        let d = first_departure(&lines, &game, false);
        assert_eq!(d, Some(Departure { ply: 5, expected: vec!["Nf6".into()] }));
    }

    #[test]
    fn check_marks_do_not_count_as_a_departure() {
        let lines = vec![line("e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7")];
        let game = line("e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7+");
        assert!(first_departure(&lines, &game, true).is_none());
    }

    fn uci(text: &str) -> Vec<String> {
        text.split_whitespace().map(str::to_string).collect()
    }

    #[test]
    fn repertoire_window_counts_only_the_first_plies() {
        let band = Band { white: vec![line("e4 e5 Nf3 Nc6 Bc4")], ..Band::default() };
        // Ply 4 is Bb5, which leaves the Bc4 line.
        let game = uci("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6");
        assert!(!stays_in_repertoire(&band, true, &game, 6).unwrap());
        assert!(stays_in_repertoire(&band, true, &game, 4).unwrap(), "the departure is past the window");
    }

    #[test]
    fn black_repertoire_uses_the_black_plies_of_the_vs_e4_tree() {
        let band = Band { black_vs_e4: vec![line("e4 e5 Nf3 Nc6 Bc4 Nf6")], ..Band::default() };
        assert!(stays_in_repertoire(&band, false, &uci("e2e4 e7e5 g1f3 b8c6 f1c4 g8f6"), 6).unwrap());
        assert!(!stays_in_repertoire(&band, false, &uci("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5"), 6).unwrap());
    }

    #[test]
    fn black_tree_follows_the_first_white_move() {
        assert_eq!(black_tree("e4"), "black_vs_e4");
        assert_eq!(black_tree("d4+"), "black_vs_d4");
        assert_eq!(black_tree("Nf3"), "black_vs_other");
    }
}
