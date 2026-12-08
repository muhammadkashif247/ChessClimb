//! `POST /v1/analysis/{game_id}`: checks the posted evals, stores the game's analysis and tags, then
//! runs the inline refresh when one is owed (spec 09). Re-posting a done game stores nothing, but still
//! runs a refresh that is owed, so a refresh lost to an earlier failure heals on the next post.
use anyhow::Result;
use shakmaty::Color;
use uuid::Uuid;

use super::{eval_type::Eval, moves, refresh, san, store, tags, validate};
use crate::{state::AppState, sync::clock};

/// What the route answers with.
pub enum Outcome {
    /// The game does not exist, belongs to another user, or is not queued for standard chess analysis.
    NotFound,
    /// The evals fail a check; the message names the first problem.
    BadEvals(String),
    Done { refreshed: bool },
}

pub async fn submit(state: &AppState, user_id: Uuid, game_id: Uuid, evals: Vec<Eval>) -> Result<Outcome> {
    let db = &state.db;
    let Some(game) = store::load_game(db, user_id, game_id).await? else {
        return Ok(Outcome::NotFound);
    };
    if game.analysis_status != "done" {
        // A queued game whose moves were pruned cannot be analysed any more.
        let (Some(moves_uci), Some(my_times), Some(my_clocks)) = (&game.moves_uci, &game.my_times, &game.my_clocks)
        else {
            return Ok(Outcome::NotFound);
        };
        let positions = san::replay(moves_uci)?;
        let evals = match validate::normalise(&positions, evals) {
            Ok(evals) => evals,
            Err(message) => return Ok(Outcome::BadEvals(message)),
        };
        let user = if game.color == "white" { Color::White } else { Color::Black };
        let rows = moves::build(moves_uci, my_times, user, &positions, &evals)?;
        let (base_seconds, _) = clock::time_control(&game.time_control);
        let facts = tags::GameFacts {
            user,
            positions: &positions,
            evals: &evals,
            moves: &rows,
            result: &game.result,
            my_result_code: &game.my_result_code,
            base_seconds,
            my_clocks,
        };
        let game_tags = tags::compute(&facts);
        // false means a concurrent post stored the game first; the refresh check below still applies.
        store::save(db, game_id, &rows, &game_tags).await?;
    }
    let refreshed = refresh::heal(state, user_id).await?;
    Ok(Outcome::Done { refreshed })
}
