use shakmaty::{Chess, Move, Position};

/// True when `mv` in `pos` is a capture or gives check.
pub fn is_tactical(pos: &Chess, mv: Move) -> bool {
    if mv.is_capture() {
        return true;
    }
    let mut next = pos.clone();
    next.play_unchecked(mv);
    next.is_check()
}
