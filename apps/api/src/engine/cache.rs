use anyhow::Result;
use sqlx::PgPool;

use super::Eval;

/// The FEN without its halfmove and fullmove counters: the cache key.
pub fn cache_key(fen: &str) -> String {
    fen.split_whitespace().take(4).collect::<Vec<_>>().join(" ")
}

/// The cached eval of `fen` at `depth` or deeper. The deepest entry wins.
pub async fn lookup(db: &PgPool, fen: &str, depth: u32) -> Result<Option<Eval>> {
    let eval = sqlx::query_as::<_, Eval>(
        "select best_uci, cp, mate, pv_uci from engine_cache \
         where fen = $1 and depth >= $2 order by depth desc limit 1",
    )
    .bind(cache_key(fen))
    .bind(depth as i32)
    .fetch_optional(db)
    .await?;
    Ok(eval)
}

pub async fn store(db: &PgPool, fen: &str, depth: u32, eval: &Eval) -> Result<()> {
    sqlx::query(
        "insert into engine_cache (fen, depth, best_uci, cp, mate, pv_uci) values ($1, $2, $3, $4, $5, $6) \
         on conflict (fen, depth) do nothing",
    )
    .bind(cache_key(fen))
    .bind(depth as i32)
    .bind(&eval.best_uci)
    .bind(eval.cp)
    .bind(eval.mate)
    .bind(&eval.pv_uci)
    .execute(db)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::cache_key;

    #[test]
    fn key_drops_the_two_counters() {
        assert_eq!(
            cache_key("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"),
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3"
        );
    }
}
