//! Lesson generation (spec 03, `lesson`): the LLM writes a lesson for a topic, the engine checks it,
//! and it is stored. Used by the `generate_lesson` job and by `api generate-lessons`.
use anyhow::{ensure, Context, Result};
use serde_json::{json, Value};

use super::{draft::LessonDraft, quiz, store, topics::{self, Topic}};
use crate::{llm::schemas, state::AppState};

/// Fewer surviving quiz items than this and the lesson is regenerated, then stored with no quiz.
const MIN_QUIZ: usize = 2;
const TOKENS: u32 = 1800;

/// Generates and stores the lesson for `topic`.
pub async fn generate(state: &AppState, topic: &Topic) -> Result<()> {
    let (draft, model) = draft_checked(state, topic).await?;
    store::save(&state.db, topic, &draft, &model).await
}

/// The `generate_lesson` job: `payload` carries `lesson_id`. Does nothing when the lesson exists.
pub async fn run_job(state: &AppState, payload: &Value) -> Result<()> {
    let id = payload["lesson_id"].as_str().context("generate_lesson payload has no lesson_id")?;
    let topic = topics::find(id).with_context(|| format!("unknown lesson {id}"))?;
    if store::content(&state.db, id).await?.is_some() {
        return Ok(());
    }
    generate(state, topic).await
}

/// `api generate-lessons`: every topic without a stored lesson, one after another.
pub async fn generate_missing(state: &AppState) -> Result<()> {
    let mut failed = 0;
    for topic in topics::all() {
        if store::content(&state.db, &topic.id).await?.is_some() {
            continue;
        }
        match generate(state, topic).await {
            Ok(()) => println!("generated {}", topic.id),
            Err(err) => {
                failed += 1;
                eprintln!("failed {}: {err:#}", topic.id);
            }
        }
    }
    ensure!(failed == 0, "{failed} lesson(s) failed");
    Ok(())
}

/// Up to two drafts: the first with enough checked quiz items wins. Otherwise the last draft is
/// stored with an empty quiz.
async fn draft_checked(state: &AppState, topic: &Topic) -> Result<(LessonDraft, String)> {
    let mut answer = None;
    for _ in 0..2 {
        let (draft, model) = ask(state, topic).await?;
        let checked = quiz::check(state, draft).await?;
        let enough = checked.quiz.len() >= MIN_QUIZ;
        answer = Some((checked, model));
        if enough {
            break;
        }
    }
    let (mut draft, model) = answer.context("no lesson draft")?;
    if draft.quiz.len() < MIN_QUIZ {
        draft.quiz.clear();
    }
    Ok((draft, model))
}

async fn ask(state: &AppState, topic: &Topic) -> Result<(LessonDraft, String)> {
    let facts = json!({
        "title": topic.title,
        "band": topic.band,
        "theme": topic.theme,
        "objectives": topic.objectives,
    });
    let system = format!(
        "You write short, friendly chess lessons for a {} player. Teach the theme with well-known textbook \
         patterns only. Write 3 to 5 sections and 3 to 5 quiz positions. Each quiz item has a FEN, a prompt that \
         says whose move it is, solution_uci (the best move first, in UCI such as e2e4), and a one-sentence \
         explanation. Keep every section short.",
        topic.band
    );
    let user = format!("Lesson topic: {facts}");
    let answer = state
        .llm
        .json::<LessonDraft>("lesson", schemas::lesson(), &system, &user, TOKENS)
        .await
        .context("lesson call failed")?;
    Ok(answer)
}
