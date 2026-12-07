//! chess.com fixtures and mock helpers for the sync tests.
use chrono::{Datelike, Utc};
use serde_json::{json, Value};
use wiremock::MockServer;

pub const PGN: &str = "[Event \"Live Chess\"]\n[White \"KashifRB\"]\n[Black \"bob\"]\n[Result \"1-0\"]\n\
[ECOUrl \"https://www.chess.com/openings/Italian-Game-Giuoco-Piano-4.c3\"]\n\n\
1. e4 {[%clk 0:09:55.0]} 1... e5 {[%clk 0:09:56.0]} 2. Nf3 {[%clk 0:09:50.0]} 2... Nc6 {[%clk 0:09:51.0]} \
3. Bc4 {[%clk 0:09:40.0]} 3... Bc5 {[%clk 0:09:45.0]} 1-0";

pub fn game(uuid: &str, end_time: i64) -> Value {
    json!({
        "url": format!("https://www.chess.com/game/live/{uuid}"),
        "pgn": PGN,
        "time_control": "600+5",
        "end_time": end_time,
        "rated": true,
        "uuid": uuid,
        "time_class": "rapid",
        "rules": "chess",
        "white": {"username": "KashifRB", "rating": 941, "result": "win"},
        "black": {"username": "bob", "rating": 717, "result": "resigned"},
        "eco": "https://www.chess.com/openings/Italian-Game-Giuoco-Piano-4.c3"
    })
}

/// (year, month) of the month before the current UTC month.
pub fn previous_month() -> (i32, u32) {
    let now = Utc::now();
    if now.month() == 1 {
        (now.year() - 1, 12)
    } else {
        (now.year(), now.month() - 1)
    }
}

pub fn month_path((y, m): (i32, u32)) -> String {
    format!("/pub/player/kashifrb/games/{y}/{m:02}")
}

/// Number of times the mock server saw a request for `path` whose header matched.
pub async fn requests_to(server: &MockServer, path_suffix: &str) -> Vec<wiremock::Request> {
    server
        .received_requests()
        .await
        .unwrap_or_default()
        .into_iter()
        .filter(|r| r.url.path() == path_suffix)
        .collect()
}
