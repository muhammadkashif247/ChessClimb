//! `data/repertoire.json`: opening lines per rating band, as SAN from the start position (spec 05).
//! A line id is `band:tree:index`, for example `400-1000:black_vs_e4:0`.
use std::{collections::BTreeMap, sync::OnceLock};

use anyhow::Result;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

const RAW: &str = include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/repertoire.json"));

/// The trees of a band, in display order. `white` holds the user's own lines.
pub const TREES: [&str; 4] = ["white", "black_vs_e4", "black_vs_d4", "black_vs_other"];

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
pub struct Band {
    pub white: Vec<Vec<String>>,
    pub black_vs_e4: Vec<Vec<String>>,
    pub black_vs_d4: Vec<Vec<String>>,
    pub black_vs_other: Vec<Vec<String>>,
}

#[derive(Deserialize)]
struct File {
    bands: BTreeMap<String, Band>,
}

/// One line, looked up from its id.
pub struct Line {
    pub tree: &'static str,
    pub moves: Vec<String>,
}

pub fn bands() -> &'static BTreeMap<String, Band> {
    static BANDS: OnceLock<BTreeMap<String, Band>> = OnceLock::new();
    BANDS.get_or_init(|| serde_json::from_str::<File>(RAW).expect("data/repertoire.json is valid").bands)
}

pub fn band(name: &str) -> Option<&'static Band> {
    bands().get(name)
}

/// The lines of one tree of a band.
pub fn tree<'a>(band: &'a Band, key: &str) -> Option<&'a [Vec<String>]> {
    match key {
        "white" => Some(&band.white),
        "black_vs_e4" => Some(&band.black_vs_e4),
        "black_vs_d4" => Some(&band.black_vs_d4),
        "black_vs_other" => Some(&band.black_vs_other),
        _ => None,
    }
}

/// The band for a rating: under 1000, then 1000 to 1599, then 1600 and up. No rating is the lowest band.
pub fn band_for(rating: Option<i32>) -> &'static str {
    match rating {
        Some(r) if r >= 1600 => "1600+",
        Some(r) if r >= 1000 => "1000-1600",
        _ => "400-1000",
    }
}

pub async fn band_of_user(db: &PgPool, user_id: Uuid) -> Result<&'static str> {
    let rating: Option<i32> = sqlx::query_scalar("select game_rating from users where id = $1")
        .bind(user_id)
        .fetch_one(db)
        .await?;
    Ok(band_for(rating))
}

/// Every line id of a band, tree by tree.
pub fn ids_for_band(name: &str) -> Vec<String> {
    let Some(band) = band(name) else {
        return Vec::new();
    };
    TREES
        .iter()
        .flat_map(|key| {
            let count = tree(band, key).map_or(0, <[_]>::len);
            (0..count).map(move |i| format!("{name}:{key}:{i}"))
        })
        .collect()
}

/// The line behind `id`, or None when the id names no line.
pub fn lookup(id: &str) -> Option<Line> {
    let parts: Vec<&str> = id.split(':').collect();
    let [name, key, index] = parts[..] else {
        return None;
    };
    let band = band(name)?;
    let key = TREES.iter().copied().find(|t| *t == key)?;
    let moves = tree(band, key)?.get(index.parse::<usize>().ok()?)?.clone();
    Some(Line { tree: key, moves })
}

#[cfg(test)]
mod tests {
    use super::*;
    use shakmaty::{san::SanPlus, Chess, Position};

    /// Replays `line` from the start and fails on the first SAN that is not a legal move.
    fn check_legal(line: &[String]) -> Result<()> {
        let mut pos = Chess::default();
        for san in line {
            let parsed = SanPlus::from_ascii(san.as_bytes()).map_err(|e| anyhow::anyhow!("bad SAN {san}: {e}"))?;
            let mv = parsed.san.to_move(&pos).map_err(|e| anyhow::anyhow!("illegal {san}: {e}"))?;
            pos.play_unchecked(mv);
        }
        Ok(())
    }

    #[test]
    fn every_line_replays_legally_from_the_start() {
        for name in ["400-1000", "1000-1600", "1600+"] {
            let band = band(name).unwrap_or_else(|| panic!("band {name} missing"));
            let total: usize = TREES.iter().map(|k| tree(band, k).unwrap().len()).sum();
            assert!((8..=12).contains(&total), "{name} has {total} lines");
            for key in TREES {
                let lines = tree(band, key).unwrap();
                assert!(!lines.is_empty(), "{name} {key} has no lines");
                for line in lines {
                    check_legal(line).unwrap_or_else(|e| panic!("{name} {key} {line:?}: {e:#}"));
                }
            }
        }
    }

    #[test]
    fn bands_are_chosen_by_rating() {
        assert_eq!(band_for(None), "400-1000");
        assert_eq!(band_for(Some(488)), "400-1000");
        assert_eq!(band_for(Some(1000)), "1000-1600");
        assert_eq!(band_for(Some(1599)), "1000-1600");
        assert_eq!(band_for(Some(1600)), "1600+");
    }

    #[test]
    fn line_ids_round_trip() {
        let ids = ids_for_band("400-1000");
        assert!(ids.contains(&"400-1000:white:0".to_string()));
        let line = lookup("400-1000:black_vs_d4:1").unwrap();
        assert_eq!(line.tree, "black_vs_d4");
        assert_eq!(line.moves[0], "d4");
        assert!(lookup("400-1000:white:99").is_none());
        assert!(lookup("nope:white:0").is_none());
        assert!(lookup("400-1000:white").is_none());
    }
}
