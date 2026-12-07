//! Stockfish tests. They need a `stockfish` binary (STOCKFISH_PATH or PATH) and skip with a message
//! when none is found. The cache test also needs Docker for its Postgres container.
mod common;

use api::{
    analysis::san::{from_fen, parse_move, START_FEN},
    engine::{eval_cached, EnginePool},
};
use common::env;

const MATE_IN_ONE: &str = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";

fn engine_path() -> String {
    std::env::var("STOCKFISH_PATH").unwrap_or_else(|_| "stockfish".into())
}

/// A pool for the local engine, or None (with a message) when it cannot be started.
async fn pool() -> Option<EnginePool> {
    let path = engine_path();
    let pool = EnginePool::new(&path, 1);
    match pool.lease().await {
        Ok(_) => Some(pool),
        Err(err) => {
            eprintln!("skipping engine test: no Stockfish at {path} ({err:#})");
            None
        }
    }
}

#[tokio::test]
async fn start_position_is_roughly_equal_with_a_principal_variation() {
    let Some(pool) = pool().await else { return };
    let mut lease = pool.lease().await.unwrap();
    let eval = lease.uci().analyse(START_FEN, 8).await.unwrap();
    assert!(!eval.best_uci.is_empty());
    assert_eq!(eval.mate, None);
    let cp = eval.cp.expect("a centipawn score");
    assert!(cp.abs() < 100, "start position should be near equal, got {cp}");
    assert!(!eval.pv_uci.is_empty());
    let start = from_fen(START_FEN).unwrap();
    assert!(parse_move(&start, &eval.best_uci).is_ok(), "best move is legal");
}

#[tokio::test]
async fn mate_in_one_scores_mate_one() {
    let Some(pool) = pool().await else { return };
    let mut lease = pool.lease().await.unwrap();
    let eval = lease.uci().analyse(MATE_IN_ONE, 6).await.unwrap();
    assert_eq!(eval.mate, Some(1));
    assert_eq!(eval.best_uci, "d1d8");
}

#[tokio::test]
async fn play_returns_a_legal_move() {
    let Some(pool) = pool().await else { return };
    let mut lease = pool.lease().await.unwrap();
    let best = lease.uci().play(START_FEN, 0, 100).await.unwrap();
    let start = from_fen(START_FEN).unwrap();
    assert!(parse_move(&start, &best).is_ok(), "{best} should be legal");
}

#[tokio::test]
async fn analyse_after_play_runs_at_full_strength() {
    let Some(pool) = pool().await else { return };
    let mut lease = pool.lease().await.unwrap();
    // Skill 0 plays weakly; the next analysis on the same process must still find the mate.
    lease.uci().play(START_FEN, 0, 100).await.unwrap();
    let eval = lease.uci().analyse(MATE_IN_ONE, 6).await.unwrap();
    assert_eq!(eval.mate, Some(1));
    assert_eq!(eval.best_uci, "d1d8");
}

#[tokio::test]
async fn a_deeper_cached_eval_serves_a_shallower_request() {
    let Some(pool) = pool().await else { return };
    let t = env("http://127.0.0.1:9").await;
    let mut lease = pool.lease().await.unwrap();
    let deep = eval_cached(&t.pool, &mut lease, MATE_IN_ONE, 6).await.unwrap();
    assert_eq!(deep.mate, Some(1));

    let cached_rows: i64 = sqlx::query_scalar("select count(*) from engine_cache")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(cached_rows, 1);

    // Depth 4 with a different halfmove clock is the same position for the cache: a hit, no new row.
    let shallow_fen = MATE_IN_ONE.replace(" 0 1", " 3 9");
    let shallow = eval_cached(&t.pool, &mut lease, &shallow_fen, 4).await.unwrap();
    assert_eq!(shallow, deep);
    let rows_after: i64 = sqlx::query_scalar("select count(*) from engine_cache")
        .fetch_one(&t.pool)
        .await
        .unwrap();
    assert_eq!(rows_after, 1, "the shallow request was served from the cache");
}
