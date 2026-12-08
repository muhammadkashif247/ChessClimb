//! `GET /v1/endgames` (spec 14 §2): endgame mistakes from the newest 100 games, the win-chance floor, the goal
//! rule, newest first with a cap of 30, auth, and user isolation. No engine needed.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env};
use seed::MATE_FEN;
use serde_json::Value;
use uuid::Uuid;

const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const ENDGAME: &str = "8/8/4k3/8/8/4K3/4R3/8 w - - 0 1";

fn items(body: &Value) -> Vec<Value> {
    body["items"].as_array().expect("items array").clone()
}

#[tokio::test]
async fn endgame_mistakes_are_filtered_and_given_the_right_goal() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 750_001, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "endgames-token").await;

    let g1 = seed::game(&t.pool, user, "white", "win", "resigned", &["e2e4"], 3).await;
    let ply = |p: i32, fen: &'static str, label: &'static str, before: f64| seed::Ply {
        ply: p,
        fen,
        best: "e2e4",
        pv: &["Re7"],
        label,
        before,
        after: 0.0,
    };
    seed::analysis(&t.pool, g1, ply(40, ENDGAME, "mistake", 70.0)).await; // win
    seed::analysis(&t.pool, g1, ply(42, ENDGAME, "blunder", 50.0)).await; // draw
    seed::analysis(&t.pool, g1, ply(44, ENDGAME, "mistake", 34.9)).await; // below the floor
    seed::analysis(&t.pool, g1, ply(46, ENDGAME, "best", 80.0)).await; // not an error
    seed::analysis(&t.pool, g1, ply(48, ENDGAME, "inaccuracy", 60.0)).await; // not mistake or blunder

    let g2 = seed::game(&t.pool, user, "black", "loss", "checkmated", &["e2e4"], 5).await;
    seed::analysis(&t.pool, g2, ply(30, START, "mistake", 60.0)).await; // middlegame, not endgame
    seed::analysis(&t.pool, g2, ply(50, ENDGAME, "mistake", 65.0)).await; // win, on the boundary
    seed::analysis(&t.pool, g2, ply(52, ENDGAME, "blunder", 35.0)).await; // draw, on the floor

    let (status, body) = call(&t.app, "GET", "/v1/endgames", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let got = items(&body);
    let summary: Vec<(String, &str)> = got
        .iter()
        .map(|i| (i["id"].as_str().unwrap().to_string(), i["goal"].as_str().unwrap()))
        .collect();
    assert_eq!(
        summary,
        vec![
            (format!("{g1}-40"), "win"),
            (format!("{g1}-42"), "draw"),
            (format!("{g2}-50"), "win"),
            (format!("{g2}-52"), "draw"),
        ],
        "{body}"
    );

    let first = &got[0];
    assert_eq!(first["game_id"], g1.to_string());
    assert_eq!(first["ply"], 40);
    assert_eq!(first["fen"], ENDGAME);
    assert_eq!(first["color"], "white");
    assert_eq!(first["played_san"], "played");
    assert_eq!(first["best_san"], "Re7");
    assert_eq!(first["opp_username"], "opp");
    assert!(first["end_time"].is_string(), "{body}");
    assert_eq!(got[2]["color"], "black", "the colour is the user's in that game");
}

#[tokio::test]
async fn only_the_newest_100_standard_games_count_and_the_list_is_capped_at_30() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 750_002, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "endgames-window-token").await;

    // 100 newer games with only middlegame mistakes, then one older game with an endgame mistake: not in the window.
    for i in 1..=100 {
        let g = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4"], i).await;
        seed::analysis(
            &t.pool,
            g,
            seed::Ply { ply: 30, fen: START, best: "e2e4", pv: &["e4"], label: "mistake", before: 60.0, after: 20.0 },
        )
        .await;
    }
    let old = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4"], 500).await;
    seed::analysis(
        &t.pool,
        old,
        seed::Ply { ply: 40, fen: ENDGAME, best: "e2e4", pv: &["e4"], label: "blunder", before: 60.0, after: 5.0 },
    )
    .await;
    let (status, body) = call(&t.app, "GET", "/v1/endgames", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert!(items(&body).is_empty(), "the 101st game is outside the window: {body}");

    // 35 recent endgame mistakes, one per game: the newest 30 come back, newest first.
    let mut games = Vec::new();
    for i in 1..=35 {
        let g = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4"], i).await;
        seed::analysis(
            &t.pool,
            g,
            seed::Ply { ply: 40, fen: ENDGAME, best: "e2e4", pv: &["e4"], label: "mistake", before: 50.0, after: 20.0 },
        )
        .await;
        games.push(g);
    }
    let (status, body) = call(&t.app, "GET", "/v1/endgames", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let got = items(&body);
    assert_eq!(got.len(), 30, "{body}");
    for (i, item) in got.iter().enumerate() {
        assert_eq!(item["game_id"], games[i].to_string(), "item {i} is the {}th newest game", i + 1);
    }
}

#[tokio::test]
async fn endgames_need_auth_and_belong_to_their_owner() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 750_003, Some(1000)).await;
    let other = seed::user(&t.pool, 750_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "endgames-a-token").await;
    let other_token = seed::sign_in(&t.pool, other, "endgames-b-token").await;

    let mine = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4"], 2).await;
    seed::analysis(
        &t.pool,
        mine,
        seed::Ply { ply: 40, fen: ENDGAME, best: "e2e4", pv: &["e4"], label: "blunder", before: 70.0, after: 10.0 },
    )
    .await;
    let theirs: Uuid = seed::game(&t.pool, other, "black", "loss", "checkmated", &["e2e4"], 1).await;
    seed::analysis(
        &t.pool,
        theirs,
        seed::Ply { ply: 40, fen: MATE_FEN, best: "e2e4", pv: &["e4"], label: "blunder", before: 70.0, after: 10.0 },
    )
    .await;

    let (status, _) = call(&t.app, "GET", "/v1/endgames", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, body) = call(&t.app, "GET", "/v1/endgames", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(items(&body).len(), 1, "{body}");
    assert_eq!(items(&body)[0]["game_id"], mine.to_string());

    let (_, body) = call(&t.app, "GET", "/v1/endgames", Some(&other_token), None).await;
    let got = items(&body);
    assert_eq!(got.len(), 1, "{body}");
    assert_eq!(got[0]["game_id"], theirs.to_string());
    assert_eq!(got[0]["color"], "black");
    assert_eq!(got[0]["goal"], "win", "a win chance of 70 is a win goal");
}
