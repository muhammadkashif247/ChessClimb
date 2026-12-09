//! Puzzles over HTTP and the training build: own puzzles and scenarios from analysed games, selection
//! order, attempts that move the Elo rating, due SRS items first, and user isolation. No engine needed.
mod common;
#[path = "training/seed.rs"]
mod seed;

use api::puzzles::training;
use axum::http::StatusCode;
use common::{call, env};
use serde_json::{json, Value};
use seed::MATE_FEN;

#[tokio::test]
async fn build_training_makes_own_puzzles_and_scenarios_once() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_001, Some(1100)).await;
    let blunder = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"], 2).await;
    let mate = seed::Ply { ply: 4, fen: MATE_FEN, best: "d1d8", pv: &["Rd8#"], label: "blunder", before: 60.0, after: 5.0 };
    seed::analysis(&t.pool, blunder, mate).await;
    seed::tag(&t.pool, blunder, "missed_mate", 4).await;
    let resigned = seed::game(&t.pool, user, "white", "loss", "resigned", &["e2e4", "e7e5"], 5).await;
    seed::tag(&t.pool, resigned, "early_resign", -1).await;

    training::run(&t.pool, user).await.expect("build_training");
    training::run(&t.pool, user).await.expect("a second build changes nothing");
    api::scenarios::extract::run(&t.pool, user).await.expect("extract scenarios");
    api::scenarios::extract::run(&t.pool, user).await.expect("a second extract changes nothing");

    let own: Vec<(String, i32)> =
        sqlx::query_as("select id, rating from puzzles where user_id = $1 order by id")
            .bind(user)
            .fetch_all(&t.pool)
            .await
            .unwrap();
    assert_eq!(own, vec![(format!("own-{blunder}-4"), 1400)]);

    let scenarios: Vec<(String, String)> =
        sqlx::query_as("select theme, objective from scenarios where user_id = $1 order by theme")
            .bind(user)
            .fetch_all(&t.pool)
            .await
            .unwrap();
    assert_eq!(
        scenarios,
        vec![
            ("dont_resign".to_string(), "hold".to_string()),
            ("missed_win".to_string(), "win".to_string()),
        ]
    );
}

#[tokio::test]
async fn selection_attempts_and_due_items() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_002, Some(1000)).await;
    let other = seed::user(&t.pool, 710_003, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "puzzle-token").await;
    let other_token = seed::sign_in(&t.pool, other, "other-puzzle-token").await;
    seed::lichess_puzzles(&t.pool, 12, 1000).await;
    seed::own_puzzle(&t.pool, user, "own-test-1", 1200).await;
    // Own puzzles come from a game, and only the newest 100 games count for unattempted ones.
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    sqlx::query("update puzzles set game_id = $1 where id = 'own-test-1'").bind(game).execute(&t.pool).await.unwrap();

    let (status, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=library", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["items"].as_array().unwrap().len(), 10);
    assert_eq!(body["puzzle_rating"].as_f64(), Some(1000.0));
    // Pick a rating-1000 Lichess puzzle for the Elo checks.
    let first = ids(&body).into_iter().find(|id| id.starts_with("lp-")).unwrap();

    // A miss at equal rating costs 16 points and enters the SRS queue, due tomorrow.
    let (status, body) = call(
        &t.app,
        "POST",
        &format!("/v1/puzzles/{first}/attempt"),
        Some(&token),
        Some(json!({"solved": false, "ms": 4000})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["puzzle_rating"].as_f64(), Some(984.0));
    assert_eq!(body["delta"].as_f64(), Some(-16.0));
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=library", Some(&token), None).await;
    assert!(!ids(&body).contains(&first), "a fresh miss is not due yet");

    // Two days later the miss is due and comes first.
    let (status, _) = call(&t.app, "POST", "/v1/__test/time-travel", Some(&token), Some(json!({"days": 2}))).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/next?n=10&source=library", Some(&token), None).await;
    assert_eq!(body["items"][0]["id"].as_str(), Some(first.as_str()));

    // Solving it now raises the rating.
    let (_, body) = call(
        &t.app,
        "POST",
        &format!("/v1/puzzles/{first}/attempt"),
        Some(&token),
        Some(json!({"solved": true, "ms": 2000})),
    )
    .await;
    assert!(body["delta"].as_f64().unwrap() > 0.0, "{body}");

    // Own puzzles belong to their owner: the other user gets 404 and never sees them.
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/batch?n=50", Some(&token), None).await;
    assert!(ids(&body).contains(&"own-test-1".to_string()));
    let (status, _) = call(
        &t.app,
        "POST",
        "/v1/puzzles/own-test-1/attempt",
        Some(&other_token),
        Some(json!({"solved": true, "ms": 1000})),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (_, body) = call(&t.app, "GET", "/v1/puzzles/batch?n=50", Some(&other_token), None).await;
    assert!(!ids(&body).contains(&"own-test-1".to_string()));

    // Offline attempts: the owner's own puzzle and a Lichess puzzle both count.
    let at = chrono::Utc::now().to_rfc3339();
    let (status, body) = call(
        &t.app,
        "POST",
        "/v1/puzzles/attempts/bulk",
        Some(&token),
        Some(json!({"items": [
            {"puzzle_id": "lp-11", "solved": true, "ms": 3000, "at": at},
            {"puzzle_id": "own-test-1", "solved": true, "ms": 3000, "at": at}
        ]})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let attempts: i64 = sqlx::query_scalar("select count(*) from puzzle_attempts where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(attempts, 4, "miss, solve, and two bulk solves");
}

#[tokio::test]
async fn drill_offers_the_threat_question_and_judges_both_steps() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "drill-token").await;
    // The white knight on c3 hangs to the pawn on d4. The user's move at ply 4 was the blunder.
    const DRILL_FEN: &str = "4k3/8/8/8/3p4/2N5/8/4K3 w - - 0 1";
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "d7d5", "e4d5", "d8d5", "b1c3"], 2).await;
    let hung = seed::Ply { ply: 4, fen: DRILL_FEN, best: "c3e4", pv: &["Ne4"], label: "blunder", before: 50.0, after: 20.0 };
    seed::analysis(&t.pool, game, hung).await;
    seed::tag(&t.pool, game, "hung_piece", 4).await;

    let (status, view) = call(&t.app, "GET", "/v1/drill/next", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK, "{view}");
    let drill_id = format!("{game}:4");
    assert_eq!(view["id"], drill_id.as_str());
    assert_eq!(view["orientation"], "white");
    assert_eq!(view["last_move_uci"], "d8d5");
    assert_eq!(view["origin"]["game_id"], game.to_string().as_str(), "{view}");
    assert_eq!(view["origin"]["opp_username"], "opp");
    assert_eq!(view["origin"]["move_no"], 3, "ply 4 is the user's third move");
    assert!(view["origin"]["end_time"].is_string(), "{view}");
    assert!(view["options"].as_array().unwrap().iter().any(|o| o["id"] == "c3"));

    let answer = format!("/v1/drill/{drill_id}/answer");
    let (status, body) = call(
        &t.app,
        "POST",
        &answer,
        Some(&token),
        Some(json!({"option_id": "c3", "move_uci": "a1a8", "move_ok": false})),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
    assert_eq!(body["error"]["code"], "illegal_move");

    let (status, body) = call(
        &t.app,
        "POST",
        &answer,
        Some(&token),
        Some(json!({"option_id": "c3", "move_uci": "c3e4", "move_ok": true})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["threat_correct"], true);
    assert_eq!(body["move_ok"], true);
    assert_eq!(body["passed"], true, "both steps right");
    assert_eq!(body["correct_option_id"], "c3");
    assert_eq!(body["best_san"], "Ne4", "the best SAN is the stored analysis");
    let queued: i64 = sqlx::query_scalar("select count(*) from srs_items where user_id = $1 and kind = 'drill'")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(queued, 1, "either outcome puts the position in the drill queue");
    let (status, body) = call(&t.app, "GET", "/v1/drill/next", Some(&token), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "a queued, not yet due position is not offered: {body}");
}

fn ids(body: &Value) -> Vec<String> {
    body["items"]
        .as_array()
        .map(|items| items.iter().filter_map(|i| i["id"].as_str().map(str::to_string)).collect())
        .unwrap_or_default()
}

#[tokio::test]
async fn replayed_offline_attempts_move_the_rating_once() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_004, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "replay-token").await;
    seed::lichess_puzzles(&t.pool, 12, 1000).await;
    let at = chrono::Utc::now() - chrono::Duration::hours(2);
    let item = json!({"puzzle_id": "lp-11", "solved": true, "ms": 3000, "at": at.to_rfc3339()});

    // The same item twice in one call, then again in a second call: one attempt, one rating change.
    let (status, body) = call(&t.app, "POST", "/v1/puzzles/attempts/bulk", Some(&token), Some(json!({"items": [item, item]}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["puzzle_rating"].as_f64(), Some(1016.0));
    let (status, body) = call(&t.app, "POST", "/v1/puzzles/attempts/bulk", Some(&token), Some(json!({"items": [item]}))).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["puzzle_rating"].as_f64(), Some(1016.0));
    let attempts: i64 = sqlx::query_scalar("select count(*) from puzzle_attempts where user_id = $1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(attempts, 1);
}

#[tokio::test]
async fn bulk_times_are_clamped_to_the_last_thirty_days_and_ms_to_zero() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_007, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "clamp-token").await;
    seed::lichess_puzzles(&t.pool, 12, 1000).await;
    let old = chrono::Utc::now() - chrono::Duration::days(90);
    let future = chrono::Utc::now() + chrono::Duration::days(3);
    let (status, body) = call(
        &t.app,
        "POST",
        "/v1/puzzles/attempts/bulk",
        Some(&token),
        Some(json!({"items": [
            {"puzzle_id": "lp-1", "solved": false, "ms": -5, "at": old.to_rfc3339()},
            {"puzzle_id": "lp-2", "solved": false, "ms": 100, "at": future.to_rfc3339()}
        ]})),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let rows: Vec<(String, i32, chrono::DateTime<chrono::Utc>)> =
        sqlx::query_as("select puzzle_id, ms, created_at from puzzle_attempts where user_id = $1 order by puzzle_id")
            .bind(user)
            .fetch_all(&t.pool)
            .await
            .unwrap();
    let now = chrono::Utc::now();
    assert_eq!(rows[0].0, "lp-1");
    assert_eq!(rows[0].1, 0);
    assert!(rows[0].2 >= now - chrono::Duration::days(30) - chrono::Duration::minutes(1) && rows[0].2 < now - chrono::Duration::days(29));
    assert_eq!(rows[1].0, "lp-2");
    assert!(rows[1].2 <= now);
}

#[tokio::test]
async fn a_learned_puzzle_stays_queued_but_is_never_due() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_005, Some(1000)).await;
    let mut conn = t.pool.acquire().await.unwrap();
    // Six straight passes push the interval past 60 days: the item is learned on the sixth.
    let mut last = None;
    for _ in 0..6 {
        last = api::puzzles::srs::record(&mut conn, user, "puzzle", "lp-x", true).await.unwrap();
    }
    assert_eq!(last, None);
    let (due, due_now): (chrono::DateTime<chrono::Utc>, bool) =
        sqlx::query_as("select due_at, due_at <= now() from srs_items where user_id = $1 and item_id = 'lp-x'")
            .bind(user)
            .fetch_one(&t.pool)
            .await
            .expect("the learned row is kept");
    assert!(due > chrono::Utc::now() + chrono::Duration::days(365 * 50));
    assert!(!due_now);
}

#[tokio::test]
async fn drill_answers_only_for_the_owners_tagged_moves() {
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_006, Some(1000)).await;
    let other = seed::user(&t.pool, 710_008, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "drill-owner-token").await;
    let other_token = seed::sign_in(&t.pool, other, "drill-other-token").await;
    let game = seed::game(&t.pool, user, "white", "loss", "checkmated", &["e2e4", "e7e5"], 2).await;
    let mate = seed::Ply { ply: 2, fen: MATE_FEN, best: "d1d8", pv: &["Rd8#"], label: "blunder", before: 60.0, after: 5.0 };
    seed::analysis(&t.pool, game, mate).await;
    let body = json!({"option_id": "x", "move_uci": "d1d8", "move_ok": true});
    let uri = format!("/v1/drill/{game}:2/answer");

    // Analysed but not a drill candidate (no hung_piece or opening_error tag): not found.
    let (status, _) = call(&t.app, "POST", &uri, Some(&token), Some(body.clone())).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    // A tagged position of another user is not found either.
    seed::tag(&t.pool, game, "hung_piece", 2).await;
    let (status, _) = call(&t.app, "POST", &uri, Some(&other_token), Some(body)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn random_window_selection_returns_distinct_puzzles_and_skips_recent_attempts() {
    use api::puzzles::select;
    let t = env("http://unused.invalid").await;
    let user = seed::user(&t.pool, 710_005, Some(1000)).await;
    seed::lichess_puzzles(&t.pool, 30, 1000).await;
    // Ten puzzles were attempted today: the 30-day exclusion must keep them out.
    sqlx::query(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) \
         select $1, 'lp-' || i, true, 1000, 1000, 1000 from generate_series(0, 9) as i",
    )
    .bind(user)
    .execute(&t.pool)
    .await
    .unwrap();

    // The random pivot sometimes runs out above it and wraps round, so repeat to cover both paths.
    for _ in 0..30 {
        let (puzzles, _) = select::pick(&t.pool, user, 10, None, select::Source::Library).await.unwrap();
        let mut ids: Vec<&str> = puzzles.iter().map(|p| p.id.as_str()).collect();
        assert_eq!(ids.len(), 10, "{ids:?}");
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), 10, "duplicates in {ids:?}");
        assert!(puzzles.iter().all(|p| p.source == "lichess" && !attempted_recently(&p.id)), "{ids:?}");
    }
}

fn attempted_recently(id: &str) -> bool {
    id.strip_prefix("lp-").and_then(|n| n.parse::<u32>().ok()).is_some_and(|n| n < 10)
}

/// Stores `n` attempts from the last day for `user`, against a placeholder puzzle id.
async fn fill_day(pool: &sqlx::PgPool, user: uuid::Uuid, n: i64) {
    sqlx::query(
        "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after, created_at) \
         select $1, 'filler-' || g, true, 1000, 1500, 1500, now() - (g * interval '1 second') \
         from generate_series(1, $2) g",
    )
    .bind(user)
    .bind(n)
    .execute(pool)
    .await
    .unwrap();
}

#[tokio::test]
async fn single_attempts_stop_at_the_daily_cap_and_solve_time_is_clamped() {
    let t = env("http://unused.invalid").await;
    seed::lichess_puzzles(&t.pool, 1, 1500).await;
    let user = seed::user(&t.pool, 730_001, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "cap-token").await;
    let puzzle: String = sqlx::query_scalar("select id from puzzles where source = 'lichess' limit 1")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    let path = format!("/v1/puzzles/{puzzle}/attempt");

    fill_day(&t.pool, user, 1999).await;
    let body = json!({"solved": true, "ms": 9_999_999});
    let (status, res) = call(&t.app, "POST", &path, Some(&token), Some(body.clone())).await;
    assert_eq!(status, StatusCode::OK, "{res}");
    let ms: i32 = sqlx::query_scalar("select ms from puzzle_attempts where user_id = $1 order by created_at desc limit 1")
        .bind(user)
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(ms, 600_000, "solve time is clamped to ten minutes");

    let (status, res) = call(&t.app, "POST", &path, Some(&token), Some(body)).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{res}");
    assert_eq!(res["error"]["code"], "rate_limited");
}

#[tokio::test]
async fn bulk_items_count_toward_the_daily_cap() {
    let t = env("http://unused.invalid").await;
    seed::lichess_puzzles(&t.pool, 1, 1500).await;
    let user = seed::user(&t.pool, 730_002, Some(1000)).await;
    let token = seed::sign_in(&t.pool, user, "bulk-cap-token").await;
    let puzzle: String = sqlx::query_scalar("select id from puzzles where source = 'lichess' limit 1")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    let items = |n: i64| -> serde_json::Value {
        let now = chrono::Utc::now();
        let items: Vec<_> = (1..=n)
            .map(|i| json!({"puzzle_id": puzzle, "solved": true, "ms": 1000, "at": (now - chrono::Duration::minutes(i)).to_rfc3339()}))
            .collect();
        json!({ "items": items })
    };

    fill_day(&t.pool, user, 1995).await;
    let (status, res) = call(&t.app, "POST", "/v1/puzzles/attempts/bulk", Some(&token), Some(items(6))).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "six items would pass 2000: {res}");
    let (status, res) = call(&t.app, "POST", "/v1/puzzles/attempts/bulk", Some(&token), Some(items(5))).await;
    assert_eq!(status, StatusCode::OK, "{res}");
    let (status, _) = call(&t.app, "POST", "/v1/puzzles/attempts/bulk", Some(&token), Some(items(1))).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
}
