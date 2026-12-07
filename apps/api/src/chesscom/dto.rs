use serde::Deserialize;

/// `GET /pub/player/{username}`
#[derive(Debug, Deserialize)]
pub struct Profile {
    pub player_id: i64,
    pub username: String,
    #[serde(default)]
    pub avatar: Option<String>,
    #[serde(default)]
    pub location: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct Last {
    pub rating: i32,
}

#[derive(Debug, Deserialize)]
pub struct ClassStats {
    pub last: Option<Last>,
}

#[derive(Debug, Deserialize)]
pub struct Tactics {
    pub highest: Option<Last>,
}

/// `GET /pub/player/{username}/stats`
#[derive(Debug, Default, Deserialize)]
pub struct StatsDoc {
    #[serde(default)]
    pub chess_rapid: Option<ClassStats>,
    #[serde(default)]
    pub chess_blitz: Option<ClassStats>,
    #[serde(default)]
    pub chess_bullet: Option<ClassStats>,
    #[serde(default)]
    pub chess_daily: Option<ClassStats>,
    #[serde(default)]
    pub tactics: Option<Tactics>,
}

impl StatsDoc {
    /// Current rating for a time class (`rapid`, `blitz`, `bullet`, `daily`).
    pub fn class_rating(&self, time_class: &str) -> Option<i32> {
        let class = match time_class {
            "rapid" => &self.chess_rapid,
            "blitz" => &self.chess_blitz,
            "bullet" => &self.chess_bullet,
            "daily" => &self.chess_daily,
            _ => return None,
        };
        class.as_ref()?.last.as_ref().map(|l| l.rating)
    }

    pub fn tactics_rating(&self) -> Option<i32> {
        self.tactics.as_ref()?.highest.as_ref().map(|h| h.rating)
    }
}

/// `GET /pub/player/{username}/games/archives`
#[derive(Debug, Deserialize)]
pub struct ArchivesDoc {
    pub archives: Vec<String>,
}

/// `GET {archive month url}`
#[derive(Debug, Deserialize)]
pub struct MonthDoc {
    pub games: Vec<MonthGame>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MonthGame {
    pub url: String,
    #[serde(default)]
    pub pgn: Option<String>,
    pub time_control: String,
    pub end_time: i64,
    pub rated: bool,
    pub uuid: String,
    pub time_class: String,
    pub rules: String,
    pub white: Side,
    pub black: Side,
    #[serde(default)]
    pub eco: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Side {
    pub username: String,
    pub rating: i32,
    pub result: String,
}
