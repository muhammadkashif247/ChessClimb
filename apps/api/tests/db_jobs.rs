mod common;

use api::jobs::{self, Job};
use chrono::Utc;
use common::env;
use sqlx::PgPool;
use uuid::Uuid;

const UNREACHABLE: &str = "http://127.0.0.1:9";

async fn make_user(pool: &PgPool, player_id: i64) -> Uuid {
    sqlx::query_scalar("insert into users (chesscom_player_id, username) values ($1, $2) returning id")
        .bind(player_id)
        .bind(format!("user{player_id}"))
        .fetch_one(pool)
        .await
        .expect("insert user")
}

#[tokio::test]
async fn migrations_create_the_whole_schema() {
    let e = env(UNREACHABLE).await;
    let tables: i64 = sqlx::query_scalar(
        "select count(*) from information_schema.tables \
         where table_schema = 'public' and table_name <> '_sqlx_migrations'",
    )
    .fetch_one(&e.pool)
    .await
    .unwrap();
    assert_eq!(tables, 22);
}

#[tokio::test]
async fn enqueue_reports_an_already_queued_job() {
    let e = env(UNREACHABLE).await;
    let uid = make_user(&e.pool, 1).await;
    assert!(jobs::enqueue(&e.pool, "sync_full", uid).await.unwrap());
    assert!(!jobs::enqueue(&e.pool, "sync_full", uid).await.unwrap());
}

#[tokio::test]
async fn concurrent_claims_never_return_the_same_job() {
    let e = env(UNREACHABLE).await;
    for i in 0..20 {
        let uid = make_user(&e.pool, i).await;
        assert!(jobs::enqueue(&e.pool, "compute_stats", uid).await.unwrap());
    }
    let mut handles = Vec::new();
    for _ in 0..8 {
        let pool = e.pool.clone();
        handles.push(tokio::spawn(async move {
            let mut claimed = Vec::new();
            while let Some(job) = jobs::claim(&pool).await.unwrap() {
                claimed.push(job.id);
            }
            claimed
        }));
    }
    let mut ids = Vec::new();
    for handle in handles {
        ids.extend(handle.await.unwrap());
    }
    assert_eq!(ids.len(), 20, "every queued job is claimed exactly once");
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), 20, "no job is claimed twice");
}

#[tokio::test]
async fn failed_job_backs_off_then_gives_up() {
    let e = env(UNREACHABLE).await;
    let uid = make_user(&e.pool, 2).await;
    jobs::enqueue(&e.pool, "compute_stats", uid).await.unwrap();
    let job = jobs::claim(&e.pool).await.unwrap().expect("a due job");
    jobs::fail(&e.pool, &job, "boom").await.unwrap();
    let (status, run_after): (String, chrono::DateTime<Utc>) =
        sqlx::query_as("select status, run_after from jobs where id = $1")
            .bind(job.id)
            .fetch_one(&e.pool)
            .await
            .unwrap();
    assert_eq!(status, "queued");
    assert!(run_after > Utc::now() + chrono::Duration::minutes(1), "2^1 minutes of backoff");

    let exhausted = Job { attempts: jobs::MAX_ATTEMPTS, ..job };
    jobs::fail(&e.pool, &exhausted, "boom again").await.unwrap();
    let status: String = sqlx::query_scalar("select status from jobs where id = $1")
        .bind(exhausted.id)
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert_eq!(status, "failed");
}

#[tokio::test]
async fn startup_recovery_requeues_stale_running_jobs() {
    let e = env(UNREACHABLE).await;
    let uid = make_user(&e.pool, 3).await;
    jobs::enqueue(&e.pool, "compute_stats", uid).await.unwrap();
    sqlx::query("update jobs set status = 'running', locked_at = now() - interval '20 minutes'")
        .execute(&e.pool)
        .await
        .unwrap();
    assert_eq!(jobs::recover_stale(&e.pool).await.unwrap(), 1);
    let status: String = sqlx::query_scalar("select status from jobs")
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert_eq!(status, "queued");
}

#[tokio::test]
async fn scheduler_queues_stale_users_once() {
    let e = env(UNREACHABLE).await;
    make_user(&e.pool, 4).await;
    assert_eq!(jobs::scheduler::tick_once(&e.state).await.unwrap(), 1);
    assert_eq!(jobs::scheduler::tick_once(&e.state).await.unwrap(), 0);
}

#[tokio::test]
async fn housekeeping_removes_expired_rows_and_old_usage() {
    let e = env(UNREACHABLE).await;
    let uid = make_user(&e.pool, 61).await;
    sqlx::query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() - interval '1 minute'), ($3, $2, now() + interval '1 day')")
        .bind(vec![1u8; 32])
        .bind(uid)
        .bind(vec![2u8; 32])
        .execute(&e.pool)
        .await
        .unwrap();
    sqlx::query("insert into verifications (username, player_id, code, expires_at) values ('old', 1, 'climb-aaaaaa', now() - interval '1 minute'), ('new', 2, 'climb-bbbbbb', now() + interval '1 day')")
        .execute(&e.pool)
        .await
        .unwrap();
    sqlx::query("insert into engine_cache (fen, depth, best_uci, pv_uci, created_at) values ('old', 10, 'e2e4', '{}', now() - interval '31 days'), ('new', 10, 'e2e4', '{}', now() - interval '29 days')")
        .execute(&e.pool)
        .await
        .unwrap();
    sqlx::query("insert into llm_usage (day, user_id, kind, count) values (current_date - 31, $1, 'explain', 1), (current_date - 29, $1, 'explain', 1)")
        .bind(uid)
        .execute(&e.pool)
        .await
        .unwrap();

    jobs::prune::run(&e.pool).await.unwrap();

    let count = |sql: &'static str| {
        let pool = e.pool.clone();
        async move { sqlx::query_scalar::<_, i64>(sql).fetch_one(&pool).await.unwrap() }
    };
    assert_eq!(count("select count(*) from sessions").await, 1);
    assert_eq!(count("select count(*) from verifications").await, 1);
    assert_eq!(count("select count(*) from engine_cache").await, 1);
    assert_eq!(count("select count(*) from engine_cache where fen = 'new'").await, 1);
    assert_eq!(count("select count(*) from llm_usage").await, 1);
    assert_eq!(count("select count(*) from llm_usage where day = current_date - 29").await, 1);
}

#[tokio::test]
async fn deleting_a_user_also_deletes_their_llm_usage() {
    use api::llm::usage;
    let e = env(UNREACHABLE).await;
    let uid = make_user(&e.pool, 62).await;
    let other = make_user(&e.pool, 63).await;
    usage::bump(&e.pool, uid, "explain").await.unwrap();
    usage::bump(&e.pool, other, "explain").await.unwrap();

    api::user::delete(&e.pool, uid).await.unwrap();

    let left: i64 = sqlx::query_scalar("select count(*) from llm_usage where user_id = $1")
        .bind(uid)
        .fetch_one(&e.pool)
        .await
        .unwrap();
    assert_eq!(left, 0);
    assert_eq!(usage::read(&e.pool, other, "explain").await.unwrap(), 1);
}
