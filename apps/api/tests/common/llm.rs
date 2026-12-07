//! LLM test helpers: a wiremock OpenAI-compatible server, and seeded users, sessions and analysed games.
use api::auth::codes::{hash_token, session_token};
use serde_json::{json, Value};
use sqlx::PgPool;
use uuid::Uuid;
use wiremock::{
    matchers::{body_partial_json, body_string_contains, method, path},
    Mock, MockServer, ResponseTemplate,
};

use super::{env_with, TestEnv};

/// The app with its LLM pointed at `server` and the given Groq models.
pub async fn llm_env(server: &MockServer, models: &[&str], budget: i64, coach_limit: i64) -> TestEnv {
    let base = format!("{}/v1", server.uri());
    let models: Vec<String> = models.iter().map(|m| m.to_string()).collect();
    env_with("http://127.0.0.1:9", move |cfg| {
        cfg.llm_base_url_groq = base;
        cfg.groq_api_key = "test-key".into();
        cfg.groq_models = models;
        cfg.llm_daily_budget = budget;
        cfg.coach_daily_limit = coach_limit;
    })
    .await
}

/// A chat completion carrying `content`.
pub fn reply(content: &str) -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_json(json!({
        "choices": [{"message": {"role": "assistant", "content": content}}]
    }))
}

/// Answers chat calls for `model` whose body contains `needle`, expecting exactly `calls` of them.
pub async fn on_chat(server: &MockServer, model: &str, needle: &str, response: ResponseTemplate, calls: u64) {
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .and(body_partial_json(json!({"model": model})))
        .and(body_string_contains(needle))
        .respond_with(response)
        .expect(calls)
        .mount(server)
        .await;
}

pub async fn seed_user(pool: &PgPool, player: i64, rating: Option<i32>) -> Uuid {
    sqlx::query_scalar(
        "insert into users (chesscom_player_id, username, game_rating, primary_time_class) \
         values ($1, $2, $3, 'rapid') returning id",
    )
    .bind(player)
    .bind(format!("coach{player}"))
    .bind(rating)
    .fetch_one(pool)
    .await
    .expect("insert user")
}

pub async fn sign_in(pool: &PgPool, uid: Uuid) -> String {
    let token = session_token();
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 day')")
        .bind(hash_token(&token))
        .bind(uid)
        .execute(pool)
        .await
        .expect("insert session");
    token
}

/// A game of `uid` with one analysed user move at ply 2 (1.e4 e5 2.Qh5?? played, Nf3 best) tagged hung_piece.
pub async fn seed_game(pool: &PgPool, uid: Uuid) -> Uuid {
    let game: Uuid = sqlx::query_scalar(
        "insert into games (user_id, chesscom_uuid, url, time_class, time_control, rules, rated, end_time, color, \
         my_rating, opp_rating, opp_username, result, my_result_code, opp_result_code, pgn, moves_uci, ply_count, opening) \
         values ($1, $2, 'https://www.chess.com/game/live/1', 'rapid', '600', 'chess', true, now(), 'white', \
         500, 510, 'rival', 'loss', 'checkmated', 'win', '', '{}', 4, 'King Pawn') returning id",
    )
    .bind(uid)
    .bind(Uuid::new_v4().to_string())
    .fetch_one(pool)
    .await
    .expect("insert game");
    sqlx::query(
        "insert into move_analysis (game_id, ply, fen_before, played_uci, played_san, best_uci, best_san, pv_san, \
         cp_before, mate_before, cp_after, mate_after, win_before, win_after, label, time_spent) \
         values ($1, 2, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd1h5', 'Qh5', 'g1f3', 'Nf3', \
         $2, 40, null, -310, null, 52.0, 28.0, 'blunder', 12.0)",
    )
    .bind(game)
    .bind(vec!["Nf3".to_string(), "Nc6".to_string(), "Bc4".to_string()])
    .execute(pool)
    .await
    .expect("insert move analysis");
    sqlx::query("insert into game_tags (game_id, tag, ply, detail) values ($1, 'hung_piece', 2, null)")
        .bind(game)
        .execute(pool)
        .await
        .expect("insert tag");
    game
}

/// The explanation JSON an LLM would answer with, naming the played and best moves.
pub fn explanation_json(text: &str) -> String {
    let value: Value = json!({
        "summary": text,
        "what_went_wrong": "Qh5 left the queen open.",
        "better_idea": "Nf3 kept the pieces protected.",
        "habit_tip": "Before moving, ask what your opponent's last move attacks.",
    });
    value.to_string()
}
