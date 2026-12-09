//! Openings over HTTP: the user's own openings and the early mistakes they repeat (spec 14 §3).
//! Rows are seeded directly, so no chess.com mock and no engine are needed.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

const FEN_AFTER_CHECK: &str = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 3 3";

/// One analysed move of the user, as the mistakes list reads it.
struct Mv<'a> {
    ply: i32,
    fen: &'a str,
    played: (&'a str, &'a str),
    best: (&'a str, &'a str),
    label: &'a str,
}

async fn set_opening(pool: &PgPool, game: Uuid, name: &str) {
    sqlx::query("update games set opening = $2 where id = $1")
        .bind(game)
        .bind(name)
        .execute(pool)
        .await
        .expect("set opening");
}

async fn mv(pool: &PgPool, game: Uuid, m: Mv<'_>) {
    sqlx::query(
        "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, pv_san, \
         win_before, win_after, label) values ($1, $2, $3, $4, $5, $6, $7, '{}'::text[], 50, 30, $8)",
    )
    .bind(game)
    .bind(m.ply)
    .bind(m.fen)
    .bind(m.played.0)
    .bind(m.played.1)
    .bind(m.best.0)
    .bind(m.best.1)
    .bind(m.label)
    .execute(pool)
    .await
    .expect("insert move_analysis");
}

/// A game of `color` with its opening set, ending `hours_ago` hours back.
async fn opened(pool: &PgPool, user: Uuid, color: &str, result: &str, opening: &str, hours_ago: i64) -> Uuid {
    let code = match result {
        "win" => "win",
        "draw" => "agreed",
        _ => "checkmated",
    };
    let game = seed::game(pool, user, color, result, code, &["e2e4", "e7e5"], hours_ago).await;
    set_opening(pool, game, opening).await;
    game
}

#[tokio::test]
async fn openings_group_the_newest_games_by_name_and_colour() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_001, Some(1200)).await;
    let other = seed::user(&t.pool, 730_002, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "opening-token").await;
    let other_token = seed::sign_in(&t.pool, other, "opening-other").await;

    opened(&t.pool, user, "white", "win", "Italian Game", 5).await;
    opened(&t.pool, user, "white", "loss", "Italian Game", 4).await;
    opened(&t.pool, user, "white", "draw", "Italian Game", 3).await;
    opened(&t.pool, user, "black", "win", "Sicilian Defense", 2).await;
    // No opening name: not an opening.
    seed::game(&t.pool, user, "white", "win", "win", &["e2e4"], 1).await;
    // Another user's game never appears.
    opened(&t.pool, other, "white", "win", "Italian Game", 1).await;

    let (status, body) = call(&t.app, "GET", "/v1/openings/mine", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(
        body["openings"],
        json!([
            {"name": "Italian Game", "color": "white", "games": 3, "win": 1, "loss": 1, "draw": 1},
            {"name": "Sicilian Defense", "color": "black", "games": 1, "win": 1, "loss": 0, "draw": 0},
        ]),
        "{body}"
    );
    assert_eq!(body["mistakes"], json!([]));

    let (_, body) = call(&t.app, "GET", "/v1/openings/mine", Some(&other_token), None).await;
    assert_eq!(body["openings"][0]["games"], 1, "{body}");
    assert_eq!(body["openings"].as_array().unwrap().len(), 1, "{body}");
}

#[tokio::test]
async fn openings_are_capped_at_ten_groups() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_003, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "opening-cap").await;
    for i in 0..11 {
        opened(&t.pool, user, "white", "win", &format!("Opening {i:02}"), i + 1).await;
    }
    let (status, body) = call(&t.app, "GET", "/v1/openings/mine", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["openings"].as_array().unwrap().len(), 10, "{body}");
}

#[tokio::test]
async fn only_the_newest_hundred_games_count() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_004, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "opening-window").await;
    for i in 0..100 {
        opened(&t.pool, user, "white", "win", "Italian Game", i + 1).await;
    }
    // The 101st newest game is outside the window.
    opened(&t.pool, user, "white", "win", "Old Line", 500).await;
    let (_, body) = call(&t.app, "GET", "/v1/openings/mine", Some(&token), None).await;
    assert_eq!(body["openings"], json!([{"name": "Italian Game", "color": "white", "games": 100, "win": 100, "loss": 0, "draw": 0}]));
}

#[tokio::test]
async fn mistakes_are_early_errors_grouped_by_position_and_move() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_005, Some(1200)).await;
    let other = seed::user(&t.pool, 730_006, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "mistake-token").await;

    // The same position twice, with different move counters: one group of two games. The newest is `a`.
    let a = opened(&t.pool, user, "black", "loss", "Italian Game", 1).await;
    mv(&t.pool, a, Mv { ply: 5, fen: FEN_AFTER_CHECK, played: ("f8c5", "Bc5"), best: ("g1f3", "Nf3"), label: "mistake" })
        .await;
    let b = opened(&t.pool, user, "black", "loss", "Italian Game", 2).await;
    let older_counters = FEN_AFTER_CHECK.replace(" 3 3", " 5 3");
    mv(&t.pool, b, Mv { ply: 5, fen: &older_counters, played: ("f8c5", "Bc5"), best: ("g1f3", "Nf3"), label: "mistake" })
        .await;
    // A blunder at ply 2 in a game of its own.
    let c = opened(&t.pool, user, "black", "win", "Italian Game", 3).await;
    mv(&t.pool, c, Mv { ply: 2, fen: "fen-c", played: ("h7h5", "h5"), best: ("d2d4", "d4"), label: "blunder" }).await;
    // Ply 29 is still the opening; ply 30 is not (the cutoff matches `opening_error`).
    let d = opened(&t.pool, user, "white", "win", "Italian Game", 4).await;
    mv(&t.pool, d, Mv { ply: 29, fen: "fen-d", played: ("a2a4", "a4"), best: ("c2c3", "c3"), label: "blunder" }).await;
    let late = opened(&t.pool, user, "white", "win", "Italian Game", 5).await;
    mv(&t.pool, late, Mv { ply: 30, fen: "fen-late", played: ("a2a3", "a3"), best: ("c2c3", "c3"), label: "blunder" })
        .await;
    // Not mistakes: an inaccuracy, and a good move in the opening.
    let e = opened(&t.pool, user, "white", "win", "Italian Game", 6).await;
    mv(&t.pool, e, Mv { ply: 4, fen: "fen-e", played: ("b2b3", "b3"), best: ("c2c3", "c3"), label: "inaccuracy" }).await;
    mv(&t.pool, e, Mv { ply: 6, fen: "fen-e2", played: ("d2d4", "d4"), best: ("d2d4", "d4"), label: "good" }).await;
    // Another user's identical mistake is not counted.
    let theirs = opened(&t.pool, other, "black", "loss", "Italian Game", 1).await;
    mv(&t.pool, theirs, Mv { ply: 5, fen: FEN_AFTER_CHECK, played: ("f8c5", "Bc5"), best: ("g1f3", "Nf3"), label: "mistake" })
        .await;

    let (status, body) = call(&t.app, "GET", "/v1/openings/mine", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let mistakes = body["mistakes"].as_array().unwrap();
    assert_eq!(mistakes.len(), 3, "{body}");

    // Count first: the repeated mistake, shown with its newest game and the full FEN.
    assert_eq!(mistakes[0]["count"], 2, "{body}");
    assert_eq!(mistakes[0]["id"], format!("{a}-5"));
    assert_eq!(mistakes[0]["game_id"], a.to_string());
    assert_eq!(mistakes[0]["ply"], 5);
    assert_eq!(mistakes[0]["fen"], FEN_AFTER_CHECK);
    assert_eq!(mistakes[0]["color"], "black");
    assert_eq!(mistakes[0]["opening"], "Italian Game");
    assert_eq!(mistakes[0]["played_san"], "Bc5");
    assert_eq!(mistakes[0]["best_san"], "Nf3");
    assert_eq!(mistakes[0]["best_uci"], "g1f3");
    assert_eq!(mistakes[0]["label"], "mistake");

    // Then the single mistakes, newest first. Ply 30 is left out.
    assert_eq!(mistakes[1]["count"], 1);
    assert_eq!(mistakes[1]["game_id"], c.to_string());
    assert_eq!(mistakes[2]["game_id"], d.to_string());
    assert_eq!(mistakes[2]["ply"], 29);
}

#[tokio::test]
async fn mistakes_are_capped_at_twenty() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_007, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "mistake-cap").await;
    let game = opened(&t.pool, user, "white", "loss", "Italian Game", 1).await;
    for ply in 0..21 {
        let played = format!("p{ply}");
        mv(&t.pool, game, Mv { ply, fen: &format!("fen-{ply}"), played: (played.as_str(), "x"), best: ("e2e4", "e4"), label: "blunder" })
            .await;
    }
    let (status, body) = call(&t.app, "GET", "/v1/openings/mine", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["mistakes"].as_array().unwrap().len(), 20, "{body}");
}

#[tokio::test]
async fn openings_mine_needs_a_session_and_the_old_routes_are_gone() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_008, Some(1200)).await;
    let token = seed::sign_in(&t.pool, user, "opening-auth").await;
    let (status, _) = call(&t.app, "GET", "/v1/openings/mine", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(&t.app, "GET", "/v1/openings/repertoire", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}
