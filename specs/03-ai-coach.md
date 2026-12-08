# 03 — AI: LLM client, explanations, lessons, chat

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

## Rule zero
**Stockfish supplies every chess fact. The LLM only turns supplied facts into plain words.**
Free models misread boards and invent moves, so:
- never ask the LLM to evaluate a position or choose a move;
- every prompt includes the facts (FEN, ASCII board, SAN moves, PV, evals, tags);
- every response is validated (see below). If validation fails, use the template.

## Client (`llm/`)
- OpenAI-compatible `POST {base}/chat/completions` with `model`, `messages`, `max_tokens`,
  `temperature: 0.3`, and `response_format: {type:"json_schema", json_schema:{name, strict:true, schema}}`
  for structured kinds.
- **Provider chain:** every model in `GROQ_MODELS` with `GROQ_API_KEY`, then every model in
  `OPENROUTER_MODELS` with `OPENROUTER_API_KEY`. Skip a provider whose key is empty.
- **Per call:** 30 s timeout. 429 or 5xx → mark that model down for 60 s (in memory), then try the
  next. Invalid JSON → one retry on the same model with "Return only valid JSON." appended, then the
  next model.
- **Budget:** before a call, increment `llm_usage(day, GLOBAL_UUID, 'all')`. If it is over
  `LLM_DAILY_BUDGET`, return `Err(Budget)` and the caller uses the template.
- **Cache:** `llm_cache.key = sha256(kind + canonical JSON of the input facts)`. Check it before
  calling. Explanations and lessons are cached forever; chat is never cached.
- Test hook: when `APP_ENV=test`, the base URLs point at `e2e/mock-llm`, which answers by `json_schema.name`.

## Kinds

### 1. `explain_move` (game review, on demand, then cached)
- **Source:** the facts come from the live review analysis in the browser (`lib/review/facts.ts`), built from the same Stockfish evals as the review page. Nothing is fetched from the server for them. Stockfish supplies every number; the mover's view is used for the evals and the rating band. `tags` are not produced live and are left out of the facts.
- Cache: the explanation cache is keyed by game and ply (`ExplainCard`), and by facts for the grounded cache.

Input facts:
```json
{"fen":"…","board_ascii":"…","side":"white","move_number":8,
 "played_san":"e5","best_san":"Bxf6","pv_san":["Bxf6","Qxf6","Nd5"],
 "eval_before":"+0.4","eval_after":"-3.1","label":"blunder","tags":["hung_piece"],
 "player_band":"400-600"}
```
- System prompt: "You are a friendly chess coach for a {band} player. Explain ONLY using the facts
  given. Do not mention any move that is not in played_san, best_san or pv_san. Short, simple words."
- Schema `move_explanation`: `{summary: string(≤200), what_went_wrong: string(≤300), better_idea: string(≤300), habit_tip: string(≤160)}`.
- **Validation:**
  - Extract SAN-like tokens with `\b([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?|O-O(-O)?)\b`.
  - Every token must appear in `{played_san, best_san} ∪ pv_san` (compare with `+#` stripped).
  - If any token fails, use the template.
- **Template:** "You played {played}. That changed the evaluation from {before} to {after}.
  Better was {best} (line: {pv}). Habit: before moving, ask what your opponent's last move attacks."

### 2. `scenario_debrief`
- Input: theme, objective, start eval, final eval, user moves (SAN), engine moves (SAN), result.
- Schema `scenario_debrief`: `{verdict, key_moment, tip}`. Same validation and template rule.

### 3. `lesson` (generated once per lesson id, stored in `lessons`)
- Input: the topic object from `data/lesson-topics.json` (title, band, objectives, theme).
- Schema `lesson`:
  `{title, summary, sections:[{heading, body_md, fen?: string}], quiz:[{fen, prompt, solution_uci: string[], explanation}]}`.
- The prompt asks for 3–5 sections and 3–5 quiz positions built from well-known textbook patterns
  for the theme.
- **Validation (engine-backed):**
  - each `fen` must parse with shakmaty, otherwise drop that FEN (keep the text);
  - each quiz item: `solution_uci[0]` must be legal in the FEN, and the engine at depth 12 must rate
    it within 5 win% of the best move, otherwise drop the item;
  - require ≥ 2 surviving quiz items, else regenerate once, else store with `quiz: []`.
- Store `model` = the model id used. Generate on the first `GET /v1/lessons/{id}` (job
  `generate_lesson`; return 202 `{status:'generating'}` until ready). A CLI subcommand
  `api generate-lessons` pre-generates them all.

### 4. `coach_chat`
- **Context:** weakness `top`, current ladder target, active goals with progress, the last 5 games
  (result, opening, tags), and an optional `fen`. If a FEN is given, run the engine at depth 12 and
  pass `{best_san, eval, pv_san}` as facts.
- History: the last 6 `coach_messages`. `max_tokens: 400`. Plain text, not JSON.
- System rules: coach for the player's band; no invented lines; if asked for analysis without a FEN,
  suggest opening the game review.
- **Limit:** `COACH_DAILY_LIMIT` per user per UTC day (`llm_usage(day, user, 'chat')`). Over the limit
  → 429 `coach_limit`. If every provider fails → 503 `coach_unavailable`, and the UI shows a friendly
  message.

## Token discipline (Groq free ≈ 8K TPM)
- Prompts ≤ 1,500 tokens. `max_tokens`: explain 350, debrief 250, lesson 1,800, chat 400.
- The board is passed as an 8-line ASCII grid plus FEN. Never send whole PGNs.
