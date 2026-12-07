//! Coach: blunder explanations, scenario debriefs and chat. Stockfish facts go in, validated words come out (spec 03).
pub mod board;
pub mod chat;
mod chat_context;
mod chat_position;
pub mod debrief;
pub mod explain;
pub mod facts;
pub mod format;
pub mod grounded;
pub mod profile;
pub mod validate;

pub use debrief::{scenario_debrief, Debrief, DebriefFacts};
