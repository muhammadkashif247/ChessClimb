/// Parses `h:mm:ss(.f)` into seconds.
pub fn parse_clock(text: &str) -> Option<f64> {
    let parts: Vec<&str> = text.trim().split(':').collect();
    let [h, m, s] = parts.as_slice() else {
        return None;
    };
    Some(h.parse::<f64>().ok()? * 3600.0 + m.parse::<f64>().ok()? * 60.0 + s.parse::<f64>().ok()?)
}

/// Reads `[%clk h:mm:ss]` from a PGN comment body.
pub fn clock_in_comment(comment: &str) -> Option<f64> {
    let rest = comment.split("%clk").nth(1)?;
    parse_clock(rest.trim().split(']').next()?)
}

/// `"600+5"` → (600.0, 5.0). Daily time controls (`"1/86400"`) give (0, 0).
pub fn time_control(tc: &str) -> (f64, f64) {
    let mut parts = tc.split('+');
    let base = parts.next().and_then(|b| b.parse::<f64>().ok()).unwrap_or(0.0);
    let inc = parts.next().and_then(|i| i.parse::<f64>().ok()).unwrap_or(0.0);
    (base, inc)
}

/// The user's own clocks. `clocks[ply]` is the clock after that ply; `my_side` is 0 for white,
/// 1 for black. Returns (my_clocks, my_times), where `my_times = prev - clock + increment`.
pub fn my_series(clocks: &[Option<f64>], my_side: usize, base: f64, inc: f64) -> (Vec<f32>, Vec<f32>) {
    if base <= 0.0 {
        return (vec![], vec![]);
    }
    let mut prev = base;
    let (mut left, mut spent) = (Vec::new(), Vec::new());
    for (ply, clock) in clocks.iter().enumerate() {
        if ply % 2 != my_side {
            continue;
        }
        let Some(c) = clock else { continue };
        spent.push((prev - c + inc) as f32);
        left.push(*c as f32);
        prev = *c;
    }
    (left, spent)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_clock_comments_and_time_controls() {
        assert_eq!(parse_clock("0:09:52.4"), Some(592.4));
        assert_eq!(clock_in_comment("[%clk 0:09:53]"), Some(593.0));
        assert_eq!(clock_in_comment("no clock here"), None);
        assert_eq!(time_control("600+5"), (600.0, 5.0));
        assert_eq!(time_control("1/86400"), (0.0, 0.0));
    }

    #[test]
    fn my_times_count_increment_and_skip_opponent_plies() {
        // White moves on plies 0, 2, 4. Black's clocks are at odd plies and must be ignored.
        let clocks = [Some(595.0), Some(596.0), Some(590.0), Some(580.0), Some(588.0)];
        let (left, spent) = my_series(&clocks, 0, 600.0, 5.0);
        assert_eq!(left, vec![595.0, 590.0, 588.0]);
        assert_eq!(spent, vec![10.0, 10.0, 7.0]);
    }
}
