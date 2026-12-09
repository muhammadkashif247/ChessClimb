mod common;

use api::auth::codes::{hash_token, session_token};
use api::goals::{progress, refresh, week};
use api::lessons::topics;
use axum::http::StatusCode;
use chrono::{Days, Utc};
use common::{call, env};
use serde_json::{json, Value};
use sqlx::PgPool;
use uuid::Uuid;

const UNREACHABLE: &str = "http://127.0.0.1:9";

async fn user(pool: &PgPool, player: i64, rating: Option<i32>) -> Uuid {
    let class = rating.map(|_| "rapid");
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, game_rating, primary_time_class) \
         values ($1, $2, $3, $4) returning id",
    )
    .bind(player)
    .bind(format!("user{player}"))
    .bind(rating)
    .bind(class)
    .fetch_one(pool)
    .await
    .expect("insert user")
}

async fn sign_in(pool: &PgPool, uid: Uuid) -> String {
    let token = session_token();
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')")
        .bind(hash_token(&token))
        .bind(uid)
        .execute(pool)
        .await
        .expect("insert session");
    token
}

/// A rapid chess game (10 min + 5 s) ending now. `my_times` are the seconds spent on each user move.
async fn game(pool: &PgPool, uid: Uuid, result: &str, code: &str, my_times: Vec<f32>, plies: i32, analysed: bool) -> Uuid {
    sqlx::query_scalar(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, moves_uci, \
         my_times, ply_count, analysis_status) \
         values ($1, $2, 'https://www.chess.com/game/live/x', 'rapid', '600+5', 'chess', true, now(), 'white', \
         488, 500, 'bob', $3, $4, 'checkmated', '{}'::text[], $5, $6, $7) returning id",
    )
    .bind(uid)
    .bind(Uuid::new_v4().to_string())
    .bind(result)
    .bind(code)
    .bind(my_times)
    .bind(plies)
    .bind(if analysed { "done" } else { "none" })
    .fetch_one(pool)
    .await
    .expect("insert game")
}

async fn move_row(pool: &PgPool, game: Uuid, ply: i32, label: &str, cp_before: Option<i32>) {
    sqlx::query(
        "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, pv_san, \
         cp_before, win_before, win_after, label) \
         values ($1, $2, 'fen', 'e2e4', 'e4', 'e2e4', 'e4', '{}'::text[], $3, 50, 50, $4)",
    )
    .bind(game)
    .bind(ply)
    .bind(cp_before)
    .bind(label)
    .execute(pool)
    .await
    .expect("insert move");
}

async fn tag(pool: &PgPool, game: Uuid, name: &str, ply: i32) {
    sqlx::query("insert into game_tags (game_id, tag, ply) values ($1, $2, $3)")
        .bind(game)
        .bind(name)
        .bind(ply)
        .execute(pool)
        .await
        .expect("insert tag");
}

async fn puzzles(pool: &PgPool, uid: Uuid, solved: bool, n: usize) {
    for _ in 0..n {
        sqlx::query(
            "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) \
             values ($1, 'lichess-x', $2, 1000, 1000, 1010)",
        )
        .bind(uid)
        .bind(solved)
        .execute(pool)
        .await
        .expect("insert attempt");
    }
}

async fn set_weakness(pool: &PgPool, uid: Uuid, top: &[&str]) {
    let top: Vec<Value> = top.iter().map(|k| json!({"key": k, "score": 0.9, "evidence": "seeded"})).collect();
    sqlx::query("insert into profiles (user_id, all_games, weakness, computed_at) values ($1, '{}', $2, now())")
        .bind(uid)
        .bind(json!({"games": 100, "top": top}))
        .execute(pool)
        .await
        .expect("insert profile");
}

fn goal<'a>(body: &'a Value, kind: &str) -> &'a Value {
    body["goals"]
        .as_array()
        .expect("goals array")
        .iter()
        .find(|g| g["kind"] == kind)
        .unwrap_or_else(|| panic!("no {kind} goal in {body}"))
}

/// Seeds user A's week: three analysed games, one unanalysed draw, a win from last week, and
/// puzzles and scenario/lesson rows. Returns A's unreviewed blunder loss (G3) and the draw, the newest game.
/// A user's own puzzle (from one of their games), with no attempts yet.
async fn own_puzzle(pool: &PgPool, uid: Uuid, id: &str) {
    sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, user_id, ply) \
         values ($1, 'own', '8/8/8/8/8/8/8/K6k w - - 0 1', array['d1d8'], false, 1200, array['mate'], $2, 4)",
    )
    .bind(id)
    .bind(uid)
    .execute(pool)
    .await
    .expect("insert own puzzle");
}

/// `n` solved attempts by `uid` on puzzle `id`.
async fn own_attempts(pool: &PgPool, uid: Uuid, id: &str, n: usize) {
    for _ in 0..n {
        sqlx::query(
            "insert into puzzle_attempts (user_id, puzzle_id, solved, ms, rating_before, rating_after) \
             values ($1, $2, true, 1000, 1200, 1210)",
        )
        .bind(uid)
        .bind(id)
        .execute(pool)
        .await
        .expect("insert own attempt");
    }
}

async fn seed_user_a(pool: &PgPool, a: Uuid, b: Uuid) -> (Uuid, Uuid) {
    set_weakness(pool, a, &["piece_safety", "time_use", "resigning"]).await;
    let g1 = game(pool, a, "win", "win", vec![150.0, 150.0], 60, true).await; // 300 s, a won position
    move_row(pool, g1, 10, "good", Some(350)).await;
    let g2 = game(pool, a, "loss", "resigned", vec![50.0, 50.0], 50, true).await; // early resign, 2 blunders
    tag(pool, g2, "hung_piece", 20).await;
    move_row(pool, g2, 20, "blunder", Some(-100)).await;
    move_row(pool, g2, 30, "blunder", Some(-200)).await;
    sqlx::query("update games set reviewed_at = now() where id = $1").bind(g2).execute(pool).await.unwrap();
    let g3 = game(pool, a, "loss", "checkmated", vec![250.0, 250.0], 100, true).await; // 500 s, 1 blunder
    tag(pool, g3, "hung_piece", 40).await; // move 21: after the first 15 moves
    move_row(pool, g3, 40, "blunder", Some(-50)).await;
    let draw = game(pool, a, "draw", "agreed", vec![100.0, 100.0], 90, false).await; // not analysed: never counts
    let old = game(pool, a, "win", "win", vec![300.0], 70, true).await; // last week
    sqlx::query("update games set end_time = now() - interval '8 days' where id = $1")
        .bind(old)
        .execute(pool)
        .await
        .unwrap();
    puzzles(pool, a, true, 3).await;
    puzzles(pool, a, false, 1).await;
    puzzles(pool, b, true, 5).await; // another user's solves never count for A
    for ply in [1, 3, 5] {
        sqlx::query(
            "with s as (insert into scenarios (user_id, game_id, ply, fen, theme, objective) \
             values ($1, $2, $3, 'fen', 'dont_resign', 'hold') returning id) \
             insert into scenario_runs (scenario_id, user_id, fen, engine_skill, status) \
             select id, $1, 'fen', 3, $4 from s",
        )
        .bind(a)
        .bind(g1)
        .bind(ply)
        .bind(if ply == 5 { "failed" } else { "passed" })
        .execute(pool)
        .await
        .unwrap();
    }
    for lesson in ["L1", "L2"] {
        sqlx::query("insert into lesson_progress (user_id, lesson_id, completed_at) values ($1, $2, now())")
            .bind(a)
            .bind(lesson)
            .execute(pool)
            .await
            .unwrap();
    }
    (g3, draw)
}

#[tokio::test]
async fn refresh_twice_is_idempotent_and_goal_progress_matches_seed() {
    let e = env(UNREACHABLE).await;
    let (a, b) = (user(&e.pool, 1, Some(488)).await, user(&e.pool, 2, Some(900)).await);
    let token = sign_in(&e.pool, a).await;
    seed_user_a(&e.pool, a, b).await;
    // Own puzzles solved this week count toward puzzles_solved; the three Lichess solves do not.
    own_puzzle(&e.pool, a, "own-week").await;
    own_attempts(&e.pool, a, "own-week", 2).await;
    // A blitz game this week must not count toward rapid goals.
    let blitz = game(&e.pool, a, "loss", "checkmated", vec![500.0], 100, false).await;
    sqlx::query("update games set time_class = 'blitz' where id = $1").bind(blitz).execute(&e.pool).await.unwrap();
    // Another user's game this week must not leak into A's counts.
    let other = game(&e.pool, b, "win", "win", vec![400.0], 60, true).await;
    move_row(&e.pool, other, 2, "blunder", Some(400)).await;
    let last_week = week::week_start(Utc::now().date_naive()) - Days::new(7);
    sqlx::query("insert into goals (user_id, week_start, kind, params, title, target) values ($1, $2, 'puzzles_solved', '{}', 'old', 50)")
        .bind(a)
        .bind(last_week)
        .execute(&e.pool)
        .await
        .unwrap();

    refresh::run(&e.pool, a).await.unwrap();
    refresh::run(&e.pool, a).await.unwrap();

    let this_week = week::week_start(Utc::now().date_naive());
    let count: i64 = sqlx::query_scalar("select count(*) from goals where user_id = $1 and week_start = $2")
        .bind(a)
        .bind(this_week)
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert_eq!(count, 5, "two refreshes create the week once");
    let expired: String = sqlx::query_scalar("select status from goals where user_id = $1 and week_start = $2")
        .bind(a)
        .bind(last_week)
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert_eq!(expired, "expired");

    let (status, body) = call(&e.app, "GET", "/v1/goals", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["week_start"], this_week.to_string());
    assert_eq!(body["goals"].as_array().map(Vec::len), Some(5));
    assert_eq!(goal(&body, "no_hung_piece_games")["progress"], 2);
    assert_eq!(goal(&body, "clock_use_games")["progress"], 2);
    // Not a picked goal for this profile, so measure it directly. Wins and the early resignation are
    // out: the 100-ply loss and the 90-ply draw count.
    let early = progress::measure(&e.pool, a, "rapid", "no_early_resign", &json!({"min_move": 40}), week::bounds(this_week))
        .await
        .unwrap();
    assert_eq!(early, 2);
    assert_eq!(goal(&body, "puzzles_solved")["progress"], 2);
    assert_eq!(goal(&body, "review_losses")["progress"], 1);
    let extra = if week::is_even_iso_week(this_week) { "scenarios_passed" } else { "lessons_completed" };
    assert_eq!(goal(&body, extra)["progress"], 2);
    assert_eq!(goal(&body, "no_hung_piece_games")["status"], "active");
    assert_eq!(goal(&body, "puzzles_solved")["target"], 50);
    assert_eq!(goal(&body, "clock_use_games")["title"], "Use at least 240 seconds on each of 5 games");
    let (status, _) = call(&e.app, "GET", "/v1/goals", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn ladder_and_plan_match_the_contract() {
    let e = env(UNREACHABLE).await;
    let (a, b) = (user(&e.pool, 1, Some(488)).await, user(&e.pool, 2, Some(900)).await);
    let token = sign_in(&e.pool, a).await;
    let (_, draw) = seed_user_a(&e.pool, a, b).await;
    // Two own puzzles solved today: the plan counts these, not the three Lichess solves above.
    own_puzzle(&e.pool, a, "own-plan-1").await;
    own_puzzle(&e.pool, a, "own-plan-2").await;
    own_attempts(&e.pool, a, "own-plan-1", 1).await;
    own_attempts(&e.pool, a, "own-plan-2", 1).await;
    refresh::run(&e.pool, a).await.unwrap();

    let (status, ladder) = call(&e.app, "GET", "/v1/ladder", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(ladder["time_class"], "rapid");
    assert_eq!(ladder["rating"], 488);
    assert_eq!(ladder["target"], 500);
    assert_eq!(ladder["start_rating"], 488);
    assert!(ladder["started_at"].is_string());
    let rungs = ladder["rungs"].as_array().expect("rungs");
    assert_eq!(rungs.len(), 17, "1 passed + current + 15 next");
    assert_eq!(rungs[0], json!({"rating": 400, "state": "passed"}));
    assert_eq!(rungs[1], json!({"rating": 500, "state": "current"}));
    assert_eq!(rungs[16], json!({"rating": 2000, "state": "next"}));

    let (status, plan) = call(&e.app, "GET", "/v1/plan/today", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    let items = plan["items"].as_array().expect("items");
    let kinds: Vec<&str> = items.iter().filter_map(|i| i["kind"].as_str()).collect();
    assert_eq!(kinds, ["puzzles", "lesson", "scenario", "review", "play", "tutorial"]);
    // The two own puzzles have no game, so none is due: the title counts 0 positions and the target is 1.
    assert_eq!(items[0], json!({"kind": "puzzles", "title": "From your games: 0 positions waiting", "done": 1, "target": 1, "href": "/puzzles"}));
    // Two hung-piece games make that the top habit: the first uncompleted piece-safety lesson, with a reason.
    let lesson_id = items[1]["lesson_id"].as_str().expect("lesson id");
    assert_eq!(lesson_id, "400-piece-safety");
    assert_eq!(items[1]["reason"], "Because you hung a piece in 2 of your last 100 games");
    assert_eq!(items[1]["done"], 1, "two lessons completed today, capped at the target of 1");
    assert_eq!(items[1]["href"], format!("/lessons/{lesson_id}"));
    assert_eq!(items[1]["title"], topics::find(lesson_id).expect("a topic").title);
    assert_eq!(items[5]["kind"], "tutorial");
    assert_eq!(items[5]["url"], topics::find(lesson_id).expect("a topic").tutorials[0].url);
    assert_eq!(items[5]["done"], 0);
    // Scenario 5 is the only one not passed (the run failed); the other two were passed today.
    assert_eq!(items[2]["title"], "Don't resign this: game vs bob, move 3");
    assert_eq!(items[2]["done"], 1, "two runs passed today, capped at the target of 1");
    assert_eq!(items[2]["href"], format!("/scenarios/run/{}", items[2]["scenario_id"].as_str().unwrap()));
    // The newest chess game without a review is the draw (not analysed, but still a game); g3 is older.
    assert_eq!(items[3]["game_id"], draw.to_string());
    assert_eq!(items[3]["done"], 0);
    assert_eq!(items[3]["href"], format!("/review/{draw}"));
    assert_eq!(items[3]["title"], "Review your last game vs bob");
    assert_eq!(items[4]["done"], 2, "four games ended today, capped at the target of 2");
    assert_eq!(items[4]["target"], 2);
    assert_eq!(items[4]["href"], "https://www.chess.com/play/online");
}

#[tokio::test]
async fn clean_opening_games_count_only_games_without_an_early_mistake() {
    let e = env(UNREACHABLE).await;
    let a = user(&e.pool, 9, Some(488)).await;
    let this_week = week::week_start(Utc::now().date_naive());
    // Clean: a blunder at ply 30 is after the opening (plies 0-29), so it does not count against the game.
    let clean = game(&e.pool, a, "win", "win", vec![100.0], 60, true).await;
    move_row(&e.pool, clean, 30, "blunder", Some(-300)).await;
    // A mistake at ply 10 in the opening: not clean.
    let early = game(&e.pool, a, "loss", "checkmated", vec![100.0], 60, true).await;
    move_row(&e.pool, early, 10, "mistake", Some(10)).await;
    // Pruned (no moves recorded): never counts.
    let pruned = game(&e.pool, a, "draw", "agreed", vec![100.0], 60, true).await;
    sqlx::query("update games set moves_uci = null where id = $1").bind(pruned).execute(&e.pool).await.unwrap();
    // Not analysed: never counts.
    game(&e.pool, a, "win", "win", vec![100.0], 60, false).await;
    // A mistake at ply 26 is still the opening (the cutoff is ply 30, as for `opening_error`): not clean.
    let late_mistake = game(&e.pool, a, "loss", "checkmated", vec![100.0], 60, true).await;
    move_row(&e.pool, late_mistake, 26, "mistake", Some(10)).await;
    let n = progress::measure(&e.pool, a, "rapid", "clean_opening_games", &json!({}), week::bounds(this_week))
        .await
        .unwrap();
    assert_eq!(n, 1);
}

#[tokio::test]
async fn ladder_advances_across_several_rungs_and_missing_rating_is_not_ready() {
    let e = env(UNREACHABLE).await;
    let c = user(&e.pool, 3, Some(488)).await;
    let token = sign_in(&e.pool, c).await;
    refresh::run(&e.pool, c).await.unwrap();
    sqlx::query("update users set game_rating = 1250 where id = $1").bind(c).execute(&e.pool).await.unwrap();
    refresh::run(&e.pool, c).await.unwrap();
    let (_, ladder) = call(&e.app, "GET", "/v1/ladder", Some(&token), None).await;
    assert_eq!(ladder["target"], 1300);
    assert_eq!(ladder["start_rating"], 488, "start rating is kept");
    let passed = ladder["rungs"].as_array().unwrap().iter().filter(|r| r["state"] == "passed").count();
    assert_eq!(passed, 9, "400 through 1200");
    assert_eq!(ladder["rungs"][9], json!({"rating": 1300, "state": "current"}));

    let d = user(&e.pool, 4, None).await;
    let token_d = sign_in(&e.pool, d).await;
    refresh::run(&e.pool, d).await.unwrap();
    let (status, body) = call(&e.app, "GET", "/v1/ladder", Some(&token_d), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"]["code"], "not_ready");
    let (status, goals) = call(&e.app, "GET", "/v1/goals", Some(&token_d), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(goals["goals"].as_array().map(Vec::len), Some(0), "no profile: no goals yet");
}

#[tokio::test]
async fn a_profile_gets_this_weeks_goals_on_refresh() {
    let e = env(UNREACHABLE).await;
    let with_profile = user(&e.pool, 5, Some(488)).await;
    set_weakness(&e.pool, with_profile, &["piece_safety"]).await;
    refresh::run(&e.pool, with_profile).await.unwrap();
    let goals: i64 = sqlx::query_scalar("select count(*) from goals where user_id = $1")
        .bind(with_profile)
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert!(goals > 0, "a profile gets goals");
}

#[tokio::test]
async fn changing_primary_time_class_restarts_the_ladder() {
    let e = env(UNREACHABLE).await;
    let g = user(&e.pool, 7, Some(488)).await;
    let token = sign_in(&e.pool, g).await;
    refresh::run(&e.pool, g).await.unwrap();
    sqlx::query("update ladder set started_at = now() - interval '30 days' where user_id = $1")
        .bind(g)
        .execute(&e.pool)
        .await
        .unwrap();
    sqlx::query("update users set primary_time_class = 'blitz', game_rating = 735 where id = $1")
        .bind(g)
        .execute(&e.pool)
        .await
        .unwrap();
    refresh::run(&e.pool, g).await.unwrap();
    let (_, ladder) = call(&e.app, "GET", "/v1/ladder", Some(&token), None).await;
    assert_eq!(ladder["time_class"], "blitz");
    assert_eq!(ladder["start_rating"], 735);
    assert_eq!(ladder["target"], 800);
    let fresh: bool = sqlx::query_scalar("select started_at > now() - interval '1 hour' from ladder where user_id = $1")
        .bind(g)
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert!(fresh, "the restarted rung starts now");
}

/// A game the cron pruned keeps `analysis_status = 'done'` but loses its moves and tags' analysis. It must
/// not count as a game with no blunders or no hung pieces.
#[tokio::test]
async fn a_pruned_done_game_is_not_counted_by_analysis_goals() {
    let t = env(UNREACHABLE).await;
    let a = user(&t.pool, 9_501, Some(488)).await;
    game(&t.pool, a, "win", "win", vec![100.0], 40, true).await;
    let pruned = game(&t.pool, a, "win", "win", vec![100.0], 40, true).await;
    sqlx::query("update games set moves_uci = null, my_times = null where id = $1")
        .bind(pruned)
        .execute(&t.pool)
        .await
        .unwrap();
    let window = (Utc::now() - Days::new(1), Utc::now() + Days::new(1));
    let low_blunder = progress::measure(&t.pool, a, "rapid", "low_blunder_games", &json!({"max_blunders": 1}), window)
        .await
        .unwrap();
    let no_hung = progress::measure(&t.pool, a, "rapid", "no_hung_piece_games", &json!({"before_move": 15}), window)
        .await
        .unwrap();
    assert_eq!(low_blunder, 1, "only the game with moves counts");
    assert_eq!(no_hung, 1, "only the game with moves counts");
}

#[tokio::test]
async fn plan_puzzles_item_is_own_only_and_left_out_without_own_puzzles() {
    let e = env(UNREACHABLE).await;
    let a = user(&e.pool, 30, Some(900)).await;
    let token = sign_in(&e.pool, a).await;
    // Lichess-only solves: no own puzzles, so the "Solve N puzzles" item is left out.
    puzzles(&e.pool, a, true, 4).await;
    let (status, plan) = call(&e.app, "GET", "/v1/plan/today", Some(&token), None).await;
    assert_eq!(status, StatusCode::OK);
    let kinds: Vec<&str> = plan["items"].as_array().unwrap().iter().filter_map(|i| i["kind"].as_str()).collect();
    assert!(!kinds.contains(&"puzzles"), "{plan}");

    // With an own puzzle, the item shows and counts only own attempts (the four Lichess solves do not count).
    own_puzzle(&e.pool, a, "own-only-1").await;
    own_attempts(&e.pool, a, "own-only-1", 1).await;
    let (_, plan) = call(&e.app, "GET", "/v1/plan/today", Some(&token), None).await;
    let item = &plan["items"][0];
    assert_eq!(item["kind"], "puzzles", "{plan}");
    assert_eq!(item["done"], 1, "{plan}");
}

/// A chess game of `uid` that ended `hours_ago` hours back, with `reviewed` set or not.
async fn timed_game(pool: &PgPool, uid: Uuid, result: &str, hours_ago: i64, reviewed: bool) -> Uuid {
    let id = game(pool, uid, result, "checkmated", vec![100.0], 40, true).await;
    sqlx::query("update games set end_time = now() - make_interval(hours => $2::int), reviewed_at = case when $3 then now() end where id = $1")
        .bind(id)
        .bind(hours_ago)
        .bind(reviewed)
        .execute(pool)
        .await
        .expect("time game");
    id
}

#[tokio::test]
async fn plan_review_is_the_newest_unreviewed_game_whatever_its_result() {
    let e = env(UNREACHABLE).await;
    let a = user(&e.pool, 40, Some(900)).await;
    let token = sign_in(&e.pool, a).await;
    let older_win = timed_game(&e.pool, a, "win", 3, false).await;
    timed_game(&e.pool, a, "loss", 2, true).await; // reviewed: skipped
    let newest_loss = timed_game(&e.pool, a, "loss", 1, false).await;

    let review = |body: &Value| body["items"].as_array().unwrap().iter().find(|i| i["kind"] == "review").cloned();
    let (_, plan) = call(&e.app, "GET", "/v1/plan/today", Some(&token), None).await;
    let item = review(&plan).expect("a review item");
    assert_eq!(item["game_id"], newest_loss.to_string());
    assert_eq!(item["title"], "Review your last game vs bob");

    sqlx::query("update games set reviewed_at = now() where id = $1").bind(newest_loss).execute(&e.pool).await.unwrap();
    let (_, plan) = call(&e.app, "GET", "/v1/plan/today", Some(&token), None).await;
    assert_eq!(review(&plan).expect("review item")["game_id"], older_win.to_string(), "a win counts too");
}
