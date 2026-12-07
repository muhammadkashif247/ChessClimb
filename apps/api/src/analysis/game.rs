use anyhow::Result;
use shakmaty::Color;
use uuid::Uuid;

use super::{evals, moves, san, store, store::GameRow, tags};
use crate::{engine::EngineUnavailable, state::AppState, sync::clock};

/// Analyses one stored game at `depth`. A failure retries once; a game that fails twice is marked
/// `failed` and the job carries on. A failure to start an engine process propagates, so the whole job
/// is retried later. A game that no longer exists is skipped.
pub async fn analyse_stored(state: &AppState, game_id: Uuid, depth: u32) -> Result<()> {
    let Some(game) = store::load_game(&state.db, game_id).await? else {
        return Ok(());
    };
    for attempt in 0..2 {
        match analyse(state, &game, depth).await {
            Ok(()) => return Ok(()),
            Err(err) if err.is::<EngineUnavailable>() => return Err(err),
            Err(err) => tracing::warn!(%game_id, attempt, error = %err, "game analysis failed"),
        }
    }
    store::mark_failed(&state.db, game_id).await
}

/// Each engine search leases a process on its own (see `evals::evaluate_pooled`).
async fn analyse(state: &AppState, game: &GameRow, depth: u32) -> Result<()> {
    let user = if game.color == "white" { Color::White } else { Color::Black };
    let positions = san::replay(&game.moves_uci)?;
    let evals = evals::evaluate_pooled(&state.db, &state.engine_pool, &positions, depth).await?;
    let rows = moves::build(&game.moves_uci, &game.my_times, user, &positions, &evals)?;
    let (base_seconds, _) = clock::time_control(&game.time_control);
    let facts = tags::GameFacts {
        user,
        positions: &positions,
        evals: &evals,
        moves: &rows,
        result: &game.result,
        my_result_code: &game.my_result_code,
        base_seconds,
        my_clocks: &game.my_clocks,
    };
    let game_tags = tags::compute(&facts);
    store::save(&state.db, game.id, depth, &rows, &game_tags).await
}
