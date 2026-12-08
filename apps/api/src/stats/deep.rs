//! Deeper insights (spec 13 §7): phase classification, per-move accuracy and per-phase summaries, plus
//! the 24 hour buckets. Pure functions only; the queries live in `stats::mod`.
use std::collections::HashSet;

use serde::Serialize;
use uuid::Uuid;

/// A user's move from `move_analysis`, joined to its game.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct Move {
    pub game_id: Uuid,
    pub fen_before: String,
    pub ply: i32,
    pub win_before: f32,
    pub win_after: f32,
    pub label: String,
}

/// One hour bucket (UTC) of the user's games. `hour` is 0..=23.
#[derive(Debug, Clone, PartialEq, Serialize, sqlx::FromRow)]
pub struct Hour {
    pub hour: i32,
    pub games: i64,
    pub win: i64,
    pub loss: i64,
    pub draw: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Phase {
    Opening,
    Middlegame,
    Endgame,
}

/// Contract `PhaseStats`. Null fields when the phase has no moves.
#[derive(Debug, Serialize, PartialEq)]
pub struct PhaseStats {
    pub moves: i64,
    pub accuracy: Option<f64>,
    pub mistakes: Option<f64>,
    pub blunders: Option<f64>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Phases {
    pub opening: PhaseStats,
    pub middlegame: PhaseStats,
    pub endgame: PhaseStats,
}

/// Endgame when the board has at most 6 queens, rooks, bishops and knights in total; else opening before
/// ply 24; else middlegame.
pub fn phase(fen_before: &str, ply: i32) -> Phase {
    let placement = fen_before.split(' ').next().unwrap_or("");
    let heavy = placement.chars().filter(|c| "qrbnQRBN".contains(*c)).count();
    if heavy <= 6 {
        Phase::Endgame
    } else if ply < 24 {
        Phase::Opening
    } else {
        Phase::Middlegame
    }
}

/// Lichess-style accuracy for one move from the win chance it lost (0..100 each). Port of
/// `moveAccuracy` in apps/web/lib/review/score.ts.
pub fn move_accuracy(win_before: f64, win_after: f64) -> f64 {
    let raw = 103.1668 * (-0.04354 * (win_before - win_after)).exp() - 3.1669;
    raw.clamp(0.0, 100.0)
}

fn round1(x: f64) -> f64 {
    (x * 10.0).round() / 10.0
}

#[derive(Default)]
struct Bucket {
    moves: i64,
    accuracy_sum: f64,
    mistakes: i64,
    blunders: i64,
    games: HashSet<Uuid>,
}

impl Bucket {
    fn finish(&self) -> PhaseStats {
        if self.moves == 0 {
            return PhaseStats { moves: 0, accuracy: None, mistakes: None, blunders: None };
        }
        let games = self.games.len() as f64;
        PhaseStats {
            moves: self.moves,
            accuracy: Some(round1(self.accuracy_sum / self.moves as f64)),
            mistakes: Some(round1(self.mistakes as f64 / games)),
            blunders: Some(round1(self.blunders as f64 / games)),
        }
    }
}

/// Accuracy, mistakes and blunders per phase. Mistakes and blunders are per game with a move in the phase.
pub fn summarize(moves: &[Move]) -> Phases {
    let mut buckets: [Bucket; 3] = Default::default();
    for m in moves {
        let idx = match phase(&m.fen_before, m.ply) {
            Phase::Opening => 0,
            Phase::Middlegame => 1,
            Phase::Endgame => 2,
        };
        let b = &mut buckets[idx];
        b.moves += 1;
        b.accuracy_sum += move_accuracy(f64::from(m.win_before), f64::from(m.win_after));
        match m.label.as_str() {
            "mistake" => b.mistakes += 1,
            "blunder" => b.blunders += 1,
            _ => {}
        }
        b.games.insert(m.game_id);
    }
    Phases {
        opening: buckets[0].finish(),
        middlegame: buckets[1].finish(),
        endgame: buckets[2].finish(),
    }
}

/// Exactly 24 entries, hour 0 to 23. Hours with no games are zero.
pub fn fill_hours(rows: &[Hour]) -> Vec<Hour> {
    (0..24)
        .map(|h| {
            rows.iter().find(|r| r.hour == h).cloned().unwrap_or(Hour { hour: h, games: 0, win: 0, loss: 0, draw: 0 })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

    #[test]
    fn endgame_at_six_heavy_pieces_or_fewer() {
        // 6 Q/R/B/N in total: endgame even at ply 0.
        assert_eq!(phase("rrrbbn2/8/8/8/8/8/8/K7 w - - 0 1", 0), Phase::Endgame);
        // 7 heavy pieces: not endgame.
        assert_eq!(phase("rrrbbnq1/8/8/8/8/8/8/K7 w - - 0 1", 0), Phase::Opening);
        // Pawns and kings do not count.
        assert_eq!(phase("8/pppppppp/8/8/8/8/PPPPPPPP/4K2k w - - 0 1", 40), Phase::Endgame);
    }

    #[test]
    fn opening_before_ply_24_then_middlegame() {
        assert_eq!(phase(START, 0), Phase::Opening);
        assert_eq!(phase(START, 23), Phase::Opening);
        assert_eq!(phase(START, 24), Phase::Middlegame);
    }

    #[test]
    fn accuracy_matches_the_web_formula() {
        assert!((move_accuracy(50.0, 50.0) - 99.9999).abs() < 1e-3);
        assert!((move_accuracy(50.0, 30.0) - 40.0196).abs() < 1e-3);
        assert_eq!(move_accuracy(100.0, 0.0), 0.0);
        assert_eq!(move_accuracy(10.0, 90.0), 100.0);
    }

    fn mv(game: u128, fen: &str, ply: i32, wb: f32, wa: f32, label: &str) -> Move {
        Move {
            game_id: Uuid::from_u128(game),
            fen_before: fen.to_string(),
            ply,
            win_before: wb,
            win_after: wa,
            label: label.to_string(),
        }
    }

    #[test]
    fn summarize_counts_per_game_and_leaves_empty_phases_null() {
        let moves = vec![
            mv(1, START, 0, 50.0, 50.0, "best"),
            mv(1, START, 1, 50.0, 30.0, "mistake"),
            mv(1, START, 30, 60.0, 10.0, "blunder"),
            mv(2, START, 40, 50.0, 40.0, "mistake"),
        ];
        let p = summarize(&moves);
        assert_eq!(p.opening.moves, 2);
        assert_eq!(p.opening.mistakes, Some(1.0)); // one mistake, in one game with opening moves
        assert_eq!(p.opening.blunders, Some(0.0));
        assert_eq!(p.middlegame.moves, 2);
        assert_eq!(p.middlegame.mistakes, Some(0.5));
        assert_eq!(p.middlegame.blunders, Some(0.5));
        assert_eq!(p.endgame, PhaseStats { moves: 0, accuracy: None, mistakes: None, blunders: None });
    }

    #[test]
    fn fill_hours_returns_24_entries() {
        let rows = vec![Hour { hour: 15, games: 2, win: 1, loss: 1, draw: 0 }];
        let hours = fill_hours(&rows);
        assert_eq!(hours.len(), 24);
        assert_eq!(hours[15].games, 2);
        assert_eq!(hours[0], Hour { hour: 0, games: 0, win: 0, loss: 0, draw: 0 });
        assert_eq!(hours[23].hour, 23);
    }
}
