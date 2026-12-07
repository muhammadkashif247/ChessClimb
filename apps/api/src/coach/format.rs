//! Eval text for prompts and templates: pawns with a sign (`+0.4`), or `#N` / `-#N` for mate.

pub fn eval(cp: Option<i32>, mate: Option<i32>) -> String {
    match (mate, cp) {
        (Some(m), _) if m < 0 => format!("-#{}", -m),
        (Some(m), _) => format!("#{m}"),
        (None, Some(cp)) => format!("{:+.1}", f64::from(cp) / 100.0),
        (None, None) => "unknown".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::eval;

    #[test]
    fn pawns_and_mates_read_naturally() {
        assert_eq!(eval(Some(40), None), "+0.4");
        assert_eq!(eval(Some(-310), None), "-3.1");
        assert_eq!(eval(Some(0), None), "+0.0");
        assert_eq!(eval(None, Some(3)), "#3");
        assert_eq!(eval(None, Some(-2)), "-#2");
        assert_eq!(eval(None, None), "unknown");
    }
}
