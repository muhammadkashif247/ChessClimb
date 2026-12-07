//! Rating bands used by lessons and prompts. Same bands as the weakness benchmarks.

/// Every band, lowest first.
pub const BANDS: [&str; 9] = [
    "400-600",
    "600-800",
    "800-1000",
    "1000-1200",
    "1200-1400",
    "1400-1600",
    "1600-1800",
    "1800-2000",
    "2000+",
];

/// The band of a rating. No rating counts as 400, below 400 counts as 400.
pub fn band_for(rating: Option<i32>) -> String {
    let rating = rating.unwrap_or(400);
    if rating >= 2000 {
        return "2000+".into();
    }
    let low = (rating.max(400) / 200) * 200;
    format!("{low}-{}", low + 200)
}

/// The band after `band`, if there is one.
pub fn next_band(band: &str) -> Option<&'static str> {
    let at = BANDS.iter().position(|b| *b == band)?;
    BANDS.get(at + 1).copied()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ratings_map_to_bands() {
        assert_eq!(band_for(None), "400-600");
        assert_eq!(band_for(Some(300)), "400-600");
        assert_eq!(band_for(Some(488)), "400-600");
        assert_eq!(band_for(Some(600)), "600-800");
        assert_eq!(band_for(Some(1999)), "1800-2000");
        assert_eq!(band_for(Some(2000)), "2000+");
    }

    #[test]
    fn next_band_walks_up_and_stops_at_the_top() {
        assert_eq!(next_band("400-600"), Some("600-800"));
        assert_eq!(next_band("2000+"), None);
        assert_eq!(next_band("unknown"), None);
    }
}
