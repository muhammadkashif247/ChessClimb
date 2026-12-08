//! Coach data. The server supplies the facts (stored analysis, the player context) and the browser
//! writes the words with the user's own AI key (spec 09). No model runs here.
pub mod board;
pub mod context;
pub mod facts;
pub mod format;
pub mod profile;
