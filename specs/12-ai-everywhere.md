# 12 · More AI coaching

Four features where the AI explains the user's chess. Same rules as specs/03 and 11:
- **Stockfish supplies every chess fact.** The AI only words them. It never evaluates or chooses a move.
- **BYOK only.** The key and the AI calls go browser to provider only, never through `/api/*`.
- **Every output is validated.** Invalid output, no key or any error gives a deterministic template, labelled "Built from your stats" or "Built from the engine". AI output is labelled "Written by your AI".
- **Token discipline:** prompts at most 1,500 tokens; send the board as ASCII plus FEN; never send a PGN.
- **No new API routes and no server storage.** Everything runs in the browser.

Reuse, don't rebuild:
- `lib/ai/client.ts` `chat`;
- `lib/ai/grounded.ts` (flat string schemas) or the hand-rolled flow of `lib/ai/note.ts`;
- `lib/ai/validate.ts` `allMovesAllowed`;
- `lib/ai/cache.ts`;
- `lib/ai/prompts.ts` system builders;
- `components/train-engine.ts` (`coachFacts`, `pvToSan`);
- `lib/engine` `getEngine`, `winDrop`.

Each feature keeps its own schema, prompt and template in its own file. The shared `schemas.ts`, `templates.ts` and `prompts.ts` are imported, not edited. Each JSON-schema kind adds an e2e mock fixture `e2e/mock-llm/responses/<schema_name>.json` that passes its validator.

## 1. Game story (review page)
- **When:** only once `analysis.complete`. It's a card in the review summary called "Game story".
- **Facts** (all deterministic):
  - result, the user's colour, both players' names, ratings and accuracy, label counts per side;
  - the top 3 key moments, each with move number, `played_san`, `best_san`, label, and eval before and after via `evalText`. Note the ply offset: a key moment's ply is a position index, so the move index is ply−1.
  - the user's rating band.
- **Output, `game_story` schema with flat strings:**
  - `headline` (≤ 60 chars);
  - `story` (2 to 3 sentences, ≤ 400 chars: how the game went and the turning point);
  - `lesson` (one takeaway, ≤ 160 chars).
- **Validation:**
  - every SAN must be in the facts' SANs (`allMovesAllowed`);
  - every number must appear in the facts (the `note.ts` check);
  - the length caps above.
- **Cache:** forever per game, through `grounded`'s facts key.
- **Template:** the headline comes from the result and accuracy; the story names the biggest swing ("Move N: you played X; Y was stronger"); the lesson comes from the most common mistake label.

## 2. Ask about any position (review board, puzzles)
- **What it is:** a compact chat panel ("Ask about this position") with the current FEN attached automatically. On review it uses the current ply; in puzzles the current puzzle position. It's added to puzzles in feature 3's wave.
- **Facts for each question:** `coachFacts(fen)` (best move, eval, PV in SAN). If the question names a SAN that is legal in this position, the engine also evaluates that move (its eval, the engine's reply line in SAN, and the win drop from `winDrop`).
- **Reply:** plain text, max_tokens 400. History is per panel (last 6 turns), kept in memory only. The global `ccai:chat` is not touched.
- **Validation (new; coach chat never had it):**
  - every SAN in the reply must be in {best and PV SANs, the asked move and its reply line};
  - otherwise show the template.
- **Template:** "The engine's best move here is X (eval). [If a move was asked:] Y loses about N% winning chances after Z."
- **No key:** show the engine facts as text plus a link to set a key in AI settings.

## 3. Smart puzzle hints and "why did my move fail"
- **Hints, three steps** shown by a "Hint" button. The steps are deterministic:
  1. the idea, from the puzzle's themes (reuse `training-labels` / `habitQuestion` wording);
  2. the piece and square to move, from `puzzle.moves[next]`;
  3. the move itself, in SAN.
- **Using a hint:**
  - With a key, the AI words steps 1 and 2 in one short sentence. Facts: the themes, the piece and square, the band. Validation: no SAN allowed at steps 1 and 2.
  - Using any hint marks the attempt as "hinted". This is sent as today's attempt result, as a failure, so the spaced-repetition schedule stays honest. If the attempt API has no hint field, a hinted solve is recorded as a miss.
- **Why it failed:** after a wrong move, `useTrainer` keeps the wrong UCI.
  - The engine evaluates the position after the wrong move. Facts: the played SAN, the solution SAN, the engine's refutation line in SAN, and the win drop.
  - A "Why didn't that work?" card on the failure status explains it through `grounded`, with the `explainMove`-style schema `puzzle_miss` (`what_went_wrong`, `better_idea`).
  - Allowed SANs: played, solution, refutation line.
- **Ask about this position:** the feature 2 panel is also mounted under the puzzle trainer.

## 4. Weekly AI report (Today)
- **What it is:** a card on Today called "Your week".
  - It shows the template at once and swaps in the AI version, like `CoachNoteCard`.
  - It's cached per week through the `note.ts` week key (`weekStart()`), stored as `ccai:cache:`-indexed entries.
  - `clearAiData` must also clear the existing `ccai:note:*` keys (fix the gap).
- **Facts:**
  - weekly streak (days this week and target);
  - XP level and the gain shown by `since_start`;
  - all trend metrics (recent, previous, better);
  - the top 3 weaknesses (key and evidence);
  - goals with their progress and target;
  - `mistakes_due`, rating and target.
- **Output, `weekly_report` schema with flat strings:**
  - `went_well` (≤ 200);
  - `work_on` (≤ 200);
  - `plan` (≤ 300: 2 to 3 concrete steps naming app sections such as Mistakes, Puzzles or Lessons);
  - `action_id` (enum from `ACTIONS`).
- **Validation:** no SAN at all; every number must appear in the facts; the length caps.
- **Tone:** weekly framing only, never daily loss-aversion (spec 11).

## Tests
- **Unit tests per feature:** no key gives the template; a valid AI reply is used; an invented SAN or number gives the template; the cache hit.
- **Position chat:** a reply naming a move outside the facts gets the template.
- **Puzzles:** a hint marks the attempt as a miss.
- **Every AI fetch targets the provider origin only.**
- **E2E with the mock provider:**
  - the story card on a reviewed game;
  - position chat on review;
  - a hint and the why-card in puzzles;
  - the weekly card on Today;
  - each journey asserts `watchKeyLeaks` returns `[]`.
