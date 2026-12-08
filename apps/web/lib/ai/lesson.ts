// Lesson generation (spec 03 `lesson`). The model writes; chess.js checks FENs and move legality; the
// caller's checkQuiz (browser engine) checks soundness. The result is saved with PUT /lessons/{id}.
import type { LessonContent, LessonQuizItem, LessonSection } from '@/lib/types';
import { AiError, chat } from './client';
import { fenIsLegal, uciIsLegal } from './legal';
import { lessonMessage, lessonSystem } from './prompts';
import { lessonSchema } from './schemas';
import { getSettings } from './settings';

export type LessonTopic = { title: string; band: string; theme: string; objectives: string[] };

/** Engine check for one quiz move: true when `uci` is within 5 win% of the best move at the lesson's depth. */
export type CheckQuiz = (fen: string, uci: string) => Promise<boolean>;

const MIN_QUIZ = 2;
const MAX_ITEMS = 8;
const MAX_TEXT = 2000; // server limit per string, counted in characters
const MAX_TOKENS = 1800;
const ATTEMPTS = 2;

const isStr = (v: unknown): v is string => typeof v === 'string';

/** Caps a string at MAX_TEXT characters (code points, as the server counts them). */
const cap = (s: string): string => Array.from(s).slice(0, MAX_TEXT).join('');

/** Throws on malformed JSON or a wrong shape; the caller then tries again. */
function parseDraft(text: string): LessonContent {
  const d = JSON.parse(text) as Partial<Record<keyof LessonContent, unknown>>;
  const sections = Array.isArray(d.sections) ? d.sections : null;
  const quiz = Array.isArray(d.quiz) ? d.quiz : null;
  if (!isStr(d.title) || !isStr(d.summary) || !sections || !quiz) throw new AiError('bad_response');
  const parsedSections = sections.map((s: Record<string, unknown>): LessonSection => {
    if (!isStr(s.heading) || !isStr(s.body_md)) throw new AiError('bad_response');
    return {
      heading: cap(s.heading),
      body_md: cap(s.body_md),
      fen: isStr(s.fen) ? cap(s.fen) : undefined,
    };
  });
  const parsedQuiz = quiz.map((q: Record<string, unknown>): LessonQuizItem => {
    const uci = q.solution_uci;
    if (!isStr(q.fen) || !isStr(q.prompt) || !isStr(q.explanation) || !Array.isArray(uci) || !uci.every(isStr)) {
      throw new AiError('bad_response');
    }
    return {
      fen: cap(q.fen),
      prompt: cap(q.prompt),
      solution_uci: uci.map(cap),
      explanation: cap(q.explanation),
    };
  });
  return {
    title: cap(d.title),
    summary: cap(d.summary),
    sections: parsedSections.slice(0, MAX_ITEMS),
    quiz: parsedQuiz.slice(0, MAX_ITEMS),
  };
}

/** Drops section FENs that are not strictly legal (the section keeps its text), and quiz items that fail a check. */
async function checked(draft: LessonContent, checkQuiz: CheckQuiz): Promise<LessonContent> {
  const sections = draft.sections.map((s) => ({
    ...s,
    fen: s.fen !== undefined && fenIsLegal(s.fen) ? s.fen : undefined,
  }));
  const quiz: LessonQuizItem[] = [];
  for (const item of draft.quiz) {
    const first = item.solution_uci[0];
    if (!fenIsLegal(item.fen) || first === undefined || !uciIsLegal(item.fen, first)) continue;
    const sound = await checkQuiz(item.fen, first).catch(() => false);
    if (sound) quiz.push(item);
  }
  return { ...draft, sections, quiz };
}

/** One model call. An empty reply gives null (try again); HTTP, network and timeout errors throw. */
async function ask(topic: LessonTopic): Promise<string | null> {
  try {
    return await chat({
      messages: [
        { role: 'system', content: lessonSystem(topic.band) },
        { role: 'user', content: lessonMessage(topic) },
      ],
      maxTokens: MAX_TOKENS,
      schema: { name: 'lesson', schema: lessonSchema },
    });
  } catch (err) {
    if (err instanceof AiError && err.code === 'empty') return null;
    throw err;
  }
}

/** Generates a lesson for `topic`. Up to two drafts; the first with enough quiz items wins. */
export async function generateLesson(
  topic: LessonTopic,
  checkQuiz: CheckQuiz,
): Promise<{ content: LessonContent; model: string }> {
  const settings = getSettings();
  if (!settings) throw new AiError('no_key');
  const topicFacts: LessonTopic = {
    title: topic.title,
    band: topic.band,
    theme: topic.theme,
    objectives: topic.objectives,
  };
  let answer: LessonContent | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const text = await ask(topicFacts);
    if (text === null) continue;
    let draft: LessonContent;
    try {
      draft = parseDraft(text);
    } catch {
      continue; // malformed reply: the next attempt gets a fresh chance
    }
    answer = await checked(draft, checkQuiz);
    if (answer.quiz.length >= MIN_QUIZ) break;
  }
  if (!answer) throw new AiError('bad_response');
  if (answer.quiz.length < MIN_QUIZ) answer = { ...answer, quiz: [] };
  return { content: answer, model: settings.model };
}

/** True for the server's 400 `bad_lesson` on PUT /lessons/{id}: the caller should regenerate the lesson. */
export function isBadLessonError(e: unknown): boolean {
  const err = e as { status?: unknown; code?: unknown } | null;
  return err?.status === 400 && err.code === 'bad_lesson';
}
