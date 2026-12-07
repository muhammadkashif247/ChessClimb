use shakmaty::{Chess, Color, Move, Position, Role};

/// Material value used by the tags: P=1, N=3, B=3, R=5, Q=9. The king never counts.
pub fn value(role: Role) -> u8 {
    match role {
        Role::Pawn => 1,
        Role::Knight | Role::Bishop => 3,
        Role::Rook => 5,
        Role::Queen => 9,
        Role::King => 0,
    }
}

/// `after` is the position after the user's blunder and `reply` is the opponent's best reply in it.
/// The reply hangs a user piece (worth at least 3) when that piece is captured and either no user
/// piece can recapture on the square, or the capturing piece is worth less than the captured one.
pub fn hung_piece(after: &Chess, reply: Move, user: Color) -> bool {
    let Some(captured) = reply.capture() else {
        return false;
    };
    let captured_value = value(captured);
    if captured_value < 3 {
        return false;
    }
    let square = reply.to();
    let capturer_value = value(reply.role());
    let mut next = after.clone();
    next.play_unchecked(reply);
    let recapturable = !next.board().attacks_to(square, user, next.board().occupied()).is_empty();
    !recapturable || capturer_value < captured_value
}
