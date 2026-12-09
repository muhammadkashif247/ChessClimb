# 18 — Game assistant

Goal: from any game review, one "Assistant" button opens an AI chat about that game: ask where you went wrong,
about a move, or about the board on screen. Same rules as every AI feature: BYOK (the key stays in the browser and
goes only to the provider), Stockfish supplies every fact, the reply is validated (spec 03, spec 12 §2).

## Button and panel
- "Assistant" button in the review page header, visible on the summary and in step mode. Disabled with
  "Ready when the analysis finishes" until `analysis.complete`.
- Opens a non-modal panel so the board stays usable: right-side column on desktop (lg+), full-height bottom
  sheet on mobile with a Close button. Esc closes; focus goes to the input on open and back to the button on close.
- Header "Assistant · your game vs {opponent}". Empty state shows 4 suggestion chips:
  "Where did I go wrong?", "What was my best moment?", "Explain the board on screen", "What should I practise
  from this game?". Tapping one sends it.
- Replaces "Ask about this position" on the review page (PositionChat stays on puzzles).
- History lives in the panel for the page's life (closing and reopening keeps it); the last 6 turns are sent.

## Facts sent (all from the live analysis already on the page; nothing new is fetched)
- Game: players and ratings, user colour, result, date; both accuracies; the user's label counts;
  the 3 key moments (move number, SAN, side).
- The user's inaccuracies, mistakes and blunders (worst 12 by win drop): move number, played SAN, best SAN,
  first 4 PV SANs, eval before/after as text.
- The whole game as numbered SAN.
- The board on screen: "after move N" plus `positionFacts(fen, mentionedMove(fen, question))` from
  lib/ai/position-chat.ts (one engine evaluation, plus the asked move if the question names a legal one).
- System prompt: coach for the user's rating band; answer only from these facts; cite move numbers as "move N";
  short and plain.

## Validation and fallback
- Allowed SANs = best and PV SANs and played SANs of the cited worst errors, key-moment SANs, `allowedSans(positionFacts)`, and game SANs the question itself names; a reply naming any other move is discarded.
- No key, a provider error or a discarded reply → the engine template for the board on screen
  (`templateText`), marked "Built from the engine", with the provider notice when there was an error, and an
  "Add your AI key" link when there is no key.

## Move links
- "move N" in an assistant reply renders as a button that jumps the review (step mode) to the position after the
  user's move N. Numbers past the game's end stay plain text.

## Done when
- Unit tests: facts builder (worst-12 cap, SAN numbering), allowed-SAN validation and fallback, move-link
  parsing, panel open/close/focus, chips send, disabled until complete.
- E2E with the mock LLM: open a review, press Assistant, ask a chip, see the AI reply; the key never reaches the
  app (same pattern as the existing ai-position-chat test, which moves to the Assistant).
