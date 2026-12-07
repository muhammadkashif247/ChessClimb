//! The 8-line ASCII board that goes into prompts: rank 8 first, `.` for an empty square.
use shakmaty::{Chess, File, Position, Rank, Square};

pub fn ascii(pos: &Chess) -> String {
    Rank::ALL
        .iter()
        .rev()
        .map(|&rank| {
            File::ALL
                .iter()
                .map(|&file| pos.board().piece_at(Square::from_coords(file, rank)).map_or('.', |p| p.char()))
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::analysis::san::{from_fen, START_FEN};

    #[test]
    fn start_position_has_eight_lines_with_both_armies() {
        let lines: Vec<String> = ascii(&from_fen(START_FEN).unwrap()).lines().map(str::to_string).collect();
        assert_eq!(lines.len(), 8);
        assert_eq!(lines[0], "rnbqkbnr");
        assert_eq!(lines[3], "........");
        assert_eq!(lines[7], "RNBQKBNR");
    }
}
