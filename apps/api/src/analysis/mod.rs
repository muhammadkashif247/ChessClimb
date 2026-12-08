//! Analysis of games. The browser runs the engine and posts the evals; the server checks them, then
//! stores the move labels, game tags, review views and the weakness profile.
pub mod detail;
pub mod eval_type;
pub mod evals;
pub mod list;
pub mod moves;
pub mod pending;
pub mod queue;
pub mod refresh;
pub mod san;
pub mod store;
pub mod submit;
pub mod tags;
pub mod validate;
pub mod weakness;
pub mod win;
