//! The lesson topics in `data/lesson-topics.json`. Tutorial links are limited to the allowlist in
//! spec 05: Lichess learn, practice, theme training pages and YouTube search pages. Never a
//! specific video or study.
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
pub struct Tutorial {
    pub title: String,
    pub url: String,
    pub kind: String,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
pub struct Topic {
    pub id: String,
    pub band: String,
    pub title: String,
    pub theme: String,
    pub objectives: Vec<String>,
    pub tutorials: Vec<Tutorial>,
}

/// Every topic, in file order.
pub fn all() -> &'static [Topic] {
    static TOPICS: OnceLock<Vec<Topic>> = OnceLock::new();
    TOPICS.get_or_init(|| {
        serde_json::from_str(include_str!("../../../../data/lesson-topics.json"))
            .expect("data/lesson-topics.json is valid JSON")
    })
}

pub fn find(id: &str) -> Option<&'static Topic> {
    all().iter().find(|t| t.id == id)
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;
    use crate::lessons::band::BANDS;

    const FIXED_PAGES: [&str; 3] = [
        "https://lichess.org/learn",
        "https://lichess.org/practice",
        "https://lichess.org/training/themes",
    ];
    const SEARCH_PREFIX: &str = "https://www.youtube.com/results?search_query=";
    const THEME_PREFIX: &str = "https://lichess.org/training/";
    const THEME_KEYS: [&str; 13] = [
        "piece_safety",
        "time_use",
        "resigning",
        "conversion",
        "opening",
        "tactics_vision",
        "transfer",
        "endgame",
        "checkmate",
        "strategy",
        "planning",
        "prophylaxis",
        "opponent_prep",
    ];

    /// A URL the allowlist accepts: a fixed page, a Lichess training theme, or a YouTube search.
    fn allowed(url: &str) -> bool {
        if FIXED_PAGES.contains(&url) {
            return true;
        }
        if let Some(theme) = url.strip_prefix(THEME_PREFIX) {
            return !theme.is_empty() && theme.chars().all(|c| c.is_ascii_alphanumeric());
        }
        if let Some(query) = url.strip_prefix(SEARCH_PREFIX) {
            return !query.is_empty() && query.chars().all(|c| c.is_ascii_alphanumeric() || "+%_-".contains(c));
        }
        false
    }

    #[test]
    fn ids_are_unique_and_every_band_has_four_to_six_topics() {
        let ids: HashSet<&str> = all().iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids.len(), all().len(), "topic ids must be unique");
        for band in BANDS {
            let n = all().iter().filter(|t| t.band == band).count();
            assert!((4..=6).contains(&n), "band {band} has {n} topics");
        }
    }

    #[test]
    fn every_tutorial_url_is_on_the_allowlist() {
        for topic in all() {
            for tutorial in &topic.tutorials {
                assert!(allowed(&tutorial.url), "{} links to {}", topic.id, tutorial.url);
            }
        }
        assert!(!allowed("https://www.youtube.com/watch?v=abc"));
        assert!(!allowed("https://lichess.org/study/abc123"));
    }

    #[test]
    fn shape_and_themes_are_valid() {
        for topic in all() {
            assert!((2..=4).contains(&topic.objectives.len()), "{} objectives", topic.id);
            assert!(!topic.tutorials.is_empty(), "{} has no tutorial", topic.id);
            assert!(BANDS.contains(&topic.band.as_str()), "{} band {}", topic.id, topic.band);
            assert!(THEME_KEYS.contains(&topic.theme.as_str()), "{} theme {}", topic.id, topic.theme);
        }
    }
}
