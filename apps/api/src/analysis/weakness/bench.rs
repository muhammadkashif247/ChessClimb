use std::{collections::BTreeMap, sync::OnceLock};

use serde::Deserialize;

/// Coaching targets for one metric in one rating band. `good` scores 0 and `bad` scores 1; when
/// `good` is above `bad`, the metric is better when higher.
#[derive(Debug, Clone, Copy, Deserialize, PartialEq)]
pub struct Bench {
    pub good: f64,
    pub bad: f64,
}

/// band → metric → target.
pub type Bands = BTreeMap<String, BTreeMap<String, Bench>>;

static BANDS: OnceLock<Bands> = OnceLock::new();

/// `data/band-benchmarks.json`, compiled in and parsed once.
pub fn benchmarks() -> &'static Bands {
    BANDS.get_or_init(|| {
        serde_json::from_str(include_str!("../../../../../data/band-benchmarks.json"))
            .expect("data/band-benchmarks.json is valid JSON")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_band_has_every_scored_metric() {
        let bands = benchmarks();
        assert_eq!(bands.len(), 9, "400-600 … 1800-2000 plus 2000+");
        for (band, metrics) in bands {
            assert_eq!(metrics.len(), 10, "band {band}");
        }
    }

    #[test]
    fn each_band_is_tighter_than_the_one_below() {
        // Lower-is-better metrics: the "good" target drops as the rating rises.
        let bands = benchmarks();
        let good = |band: &str| bands[band]["hung_pieces_per_game"].good;
        assert!(good("400-600") > good("1400-1600"));
        assert!(good("1400-1600") > good("2000+"));
    }
}
