//! Browser-engine analysis over HTTP: the queue, the checks on posted evals, idempotency, ownership and
//! the inline refresh at the deep milestones. Needs Docker (Postgres); no engine runs on the server.
mod common;
#[path = "training/seed.rs"]
mod seed;

use axum::http::StatusCode;
use common::{call, env, TestEnv};
use serde_json::{json, Value};
use uuid::Uuid;

/// The two-ply game every test analyses: 1. e4 e5. White is the user, so one row (ply 0) is stored.
const MOVES: [&str; 2] = ["e2e4", "e7e5"];

/// A chess game of `user` waiting for analysis, ended `hours_ago` hours back.
async fn pending_game(t: &TestEnv, user: Uuid, hours_ago: i64) -> Uuid {
    sqlx::query_scalar(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, pgn, moves_uci, ply_count, \
         analysis_status) values ($1, $2, $3, 'rapid', '600', 'chess', true, now() - make_interval(hours => $4), \
         'white', 1000, 1000, 'opp', 'loss', 'resigned', 'checkmated', '', $5, 2, 'none') returning id",
    )
    .bind(user)
    .bind(Uuid::new_v4().to_string())
    .bind(format!("https://www.chess.com/game/live/{}", Uuid::new_v4()))
    .bind(hours_ago as i32)
    .bind(MOVES.iter().map(|m| m.to_string()).collect::<Vec<_>>())
    .fetch_one(&t.pool)
    .await
    .expect("insert pending game")
}

fn ev(best: &str, cp: i32) -> Value {
    json!({"best_uci": best, "cp": cp, "mate": null, "pv_uci": [best]})
}

/// Evals for the three positions of the test game: start, after 1. e4, after 1... e5.
fn good_evals() -> Value {
    json!({"evals": [ev("e2e4", 20), ev("e7e5", -20), ev("g1f3", 30)]})
}

async fn status_of(t: &TestEnv, game: Uuid) -> String {
    sqlx::query_scalar("select analysis_status from games where id = $1")
        .bind(game)
        .fetch_one(&t.pool)
        .await
        .unwrap()
}

#[tokio::test]
async fn the_queue_lists_deep_games_first_newest_first_with_their_node_budget() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_001, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "queue-token").await;
    // 102 games: the 100 newest are deep, the 2 oldest are background.
    sqlx::query(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, pgn, moves_uci, ply_count, \
         analysis_status) select $1, gen_random_uuid()::text, 'u' || i, 'rapid', '600', 'chess', true, \
         now() - make_interval(hours => i), 'white', 1000, 1000, 'opp', 'loss', 'resigned', 'checkmated', '', $2, 2, 'none' \
         from generate_series(0, 101) as i",
    )
    .bind(user)
    .bind(MOVES.iter().map(|m| m.to_string()).collect::<Vec<_>>())
    .execute(&t.pool)
    .await
    .unwrap();
    let newest: Uuid = sqlx::query_scalar("select id from games where user_id = $1 order by end_time desc limit 1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();

    let (status, body) = call(&t.app, "GET", "/v1/analysis/queue?n=3", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["deep_remaining"], 100);
    assert_eq!(body["background_remaining"], 2);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 3);
    assert_eq!(items[0]["game_id"], newest.to_string().as_str(), "the newest game comes first");
    assert_eq!(items[0]["kind"], "deep");
    assert_eq!(items[0]["nodes"], 150_000);
    assert_eq!(items[0]["ply_count"], 2);
    assert_eq!(items[0]["moves_uci"], json!(MOVES));
    assert_eq!(items[0]["start_fen"], "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");

    // Once every deep game is analysed, the two oldest are offered as background games.
    sqlx::query(
        "update games set analysis_status = 'done' where user_id = $1 and id not in \
         (select id from games where user_id = $1 order by end_time asc limit 2)",
    )
    .bind(user)
    .execute(&t.pool)
        .await
        .unwrap();
    let (_, body) = call(&t.app, "GET", "/v1/analysis/queue?n=5", Some(&token), None).await;
    assert_eq!(body["deep_remaining"], 0);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 2);
    assert!(items.iter().all(|i| i["kind"] == "background" && i["nodes"] == 60_000), "{body}");
}

#[tokio::test]
async fn a_post_with_the_wrong_count_or_an_illegal_best_move_is_400() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_002, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "bad-evals-token").await;
    let game = pending_game(&t, user, 2).await;
    let uri = format!("/v1/analysis/{game}");

    let short = json!({"evals": [ev("e2e4", 20), ev("e7e5", -20)]});
    let (status, body) = call(&t.app, "POST", &uri, Some(&token), Some(short)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_evals");

    // e2e5 is not a legal first move from the start position.
    let illegal = json!({"evals": [ev("e2e5", 20), ev("e7e5", -20), ev("g1f3", 30)]});
    let (status, body) = call(&t.app, "POST", &uri, Some(&token), Some(illegal)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_evals");
    assert_eq!(status_of(&t, game).await, "none", "nothing is stored for a refused post");
}

#[tokio::test]
async fn a_valid_post_stores_the_users_moves_and_a_repeat_is_a_no_op() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_003, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "store-token").await;
    let game = pending_game(&t, user, 2).await;
    let uri = format!("/v1/analysis/{game}");

    let (status, body) = call(&t.app, "POST", &uri, Some(&token), Some(good_evals())).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    // The only deep game is also the last one, so this post hits the "all deep games done" milestone.
    assert_eq!(body, json!({"status": "done", "refreshed": true}));
    assert_eq!(status_of(&t, game).await, "done");

    let rows: Vec<(i32, String, String)> =
        sqlx::query_as("select ply, played_san, label from move_analysis where game_id = $1 order by ply")
            .bind(game)
            .fetch_all(&t.pool)
            .await
            .unwrap();
    assert_eq!(rows, vec![(0, "e4".to_string(), "best".to_string())], "only the user's move is stored");

    // A repeat is a 200 no-op, even with evals that would now fail the checks.
    let garbage = json!({"evals": [ev("a1a8", 0), ev("a1a8", 0), ev("a1a8", 0)]});
    let (status, body) = call(&t.app, "POST", &uri, Some(&token), Some(garbage)).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["refreshed"], false);
    let count: i64 = sqlx::query_scalar("select count(*) from move_analysis where game_id = $1")
        .bind(game)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(count, 1, "the repeat stores nothing new");
}

#[tokio::test]
async fn another_users_game_is_not_found() {
    let t = env("http://unused.invalid").await;
    let owner = seed::user(&t.pool, 730_004, Some(488)).await;
    let other = seed::user(&t.pool, 730_005, Some(488)).await;
    let other_token = seed::sign_in(&t.pool, other, "intruder-token").await;
    let game = pending_game(&t, owner, 2).await;
    let (status, body) = call(&t.app, "POST", &format!("/v1/analysis/{game}"), Some(&other_token), Some(good_evals())).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
    assert_eq!(status_of(&t, game).await, "none");
}

#[tokio::test]
async fn the_twentieth_deep_game_refreshes_the_profile_and_creates_goals() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_006, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "refresh-token").await;
    let mut games = Vec::new();
    for hours in 0..20 {
        games.push(pending_game(&t, user, hours + 1).await);
    }
    let uri = |g: &Uuid| format!("/v1/analysis/{g}");

    for game in &games[..19] {
        let (status, body) = call(&t.app, "POST", &uri(game), Some(&token), Some(good_evals())).await;
        assert_eq!(status, StatusCode::OK, "{body}");
        assert_eq!(body["refreshed"], false, "no milestone before 20");
    }
    let goals_before: i64 = sqlx::query_scalar("select count(*) from goals where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(goals_before, 0);

    let (status, body) = call(&t.app, "POST", &uri(&games[19]), Some(&token), Some(good_evals())).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["refreshed"], true, "the 20th deep game is a milestone");

    let profile: Option<Value> = sqlx::query_scalar("select weakness from profiles where user_id = $1")
        .bind(user)
        .fetch_optional(&t.pool)
        .await
        .unwrap();
    assert!(profile.is_some_and(|p| p.get("top").is_some()), "the weakness profile was rebuilt");
    let goals: i64 = sqlx::query_scalar("select count(*) from goals where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert!(goals > 0, "goals were created by the inline refresh");
    let ladder: i64 = sqlx::query_scalar("select count(*) from ladder where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(ladder, 1, "the ladder row was created too");
}

async fn goal_count(t: &TestEnv, user: Uuid) -> i64 {
    sqlx::query_scalar("select count(*) from goals where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap()
}

#[tokio::test]
async fn a_small_deep_window_refreshes_when_its_last_game_is_done() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_007, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "small-window-token").await;
    let games = [pending_game(&t, user, 3).await, pending_game(&t, user, 2).await, pending_game(&t, user, 1).await];
    for game in &games[..2] {
        let (status, body) = call(&t.app, "POST", &format!("/v1/analysis/{game}"), Some(&token), Some(good_evals())).await;
        assert_eq!(status, StatusCode::OK, "{body}");
        assert_eq!(body["refreshed"], false, "two of three is no milestone");
    }
    let (status, body) = call(&t.app, "POST", &format!("/v1/analysis/{}", games[2]), Some(&token), Some(good_evals())).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body, json!({"status": "done", "refreshed": true}), "all deep games done is a milestone");
    assert!(goal_count(&t, user).await > 0, "goals exist after the refresh");
}

#[tokio::test]
async fn a_failed_refresh_still_answers_200_and_the_next_post_heals_it() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_008, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "heal-token").await;
    let games = [pending_game(&t, user, 3).await, pending_game(&t, user, 2).await, pending_game(&t, user, 1).await];
    for game in &games[..2] {
        call(&t.app, "POST", &format!("/v1/analysis/{game}"), Some(&token), Some(good_evals())).await;
    }
    // Hide the goals table so the refresh fails after the profile step.
    sqlx::query("alter table goals rename to goals_hidden").execute(&t.pool).await.unwrap();
    let uri = format!("/v1/analysis/{}", games[2]);
    let (status, body) = call(&t.app, "POST", &uri, Some(&token), Some(good_evals())).await;
    assert_eq!(status, StatusCode::OK, "a failed refresh is not a 500: {body}");
    assert_eq!(body, json!({"status": "done", "refreshed": false}));
    assert_eq!(status_of(&t, games[2]).await, "done", "the analysis itself is kept");

    sqlx::query("alter table goals_hidden rename to goals").execute(&t.pool).await.unwrap();
    // The repeat post stores nothing new, but the milestone that was lost is refreshed now.
    let (status, body) = call(&t.app, "POST", &uri, Some(&token), Some(good_evals())).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body, json!({"status": "done", "refreshed": true}));
    assert!(goal_count(&t, user).await > 0, "the owed refresh ran");
    let (_, body) = call(&t.app, "POST", &uri, Some(&token), Some(good_evals())).await;
    assert_eq!(body["refreshed"], false, "nothing is owed once refreshed");
}

#[tokio::test]
async fn only_standard_chess_games_waiting_for_analysis_are_found() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_009, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "scope-token").await;
    let variant = pending_game(&t, user, 2).await;
    sqlx::query("update games set rules = 'crazyhouse' where id = $1").bind(variant).execute(&t.pool).await.unwrap();
    let skipped = pending_game(&t, user, 3).await;
    sqlx::query("update games set analysis_status = 'skipped' where id = $1").bind(skipped).execute(&t.pool).await.unwrap();
    for game in [variant, skipped] {
        let (status, body) = call(&t.app, "POST", &format!("/v1/analysis/{game}"), Some(&token), Some(good_evals())).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
    }
    assert_eq!(status_of(&t, variant).await, "none");
}

#[tokio::test]
async fn a_body_or_query_the_extractors_refuse_is_a_contract_400() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 730_010, Some(488)).await;
    let token = seed::sign_in(&t.pool, user, "shape-token").await;
    let game = pending_game(&t, user, 2).await;
    let (status, body) = call(&t.app, "POST", &format!("/v1/analysis/{game}"), Some(&token), Some(json!("not evals"))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_request");
    let (status, body) = call(&t.app, "GET", "/v1/analysis/queue?n=abc", Some(&token), None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "bad_request");
}
