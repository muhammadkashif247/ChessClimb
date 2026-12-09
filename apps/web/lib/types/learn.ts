// Lessons and coach (api-contract.md: Lessons, Coach; spec 09 for the BYOK lesson flow).

export type Tutorial = { title: string; url: string };

// ---- Lessons ----
export type LessonsResponse = {
  band: string;
  items: {
    id: string;
    band: string;
    title: string;
    theme: string;
    recommended: boolean;
    completed: boolean;
    generated: boolean;
    tutorials: Tutorial[];
  }[];
};

export type LessonSection = { heading: string; body_md: string; fen?: string };
export type LessonQuizItem = { fen: string; prompt: string; solution_uci: string[]; explanation: string };

// The user's own generated lesson. The user's first move must equal solution_uci[0].
export type LessonContent = {
  title: string;
  summary: string;
  sections: LessonSection[];
  quiz: LessonQuizItem[];
};

// GET /lessons/{id}: topic comes from data/lesson-topics.json; content is null until generated.
export type LessonDetail = {
  id: string;
  topic: { title: string; band: string; theme: string; objectives: string[] };
  tutorials: Tutorial[];
  content: LessonContent | null;
};

// PUT /lessons/{id}: the server re-checks FENs, legality and size limits (400 bad_lesson).
export type LessonPutRequest = { content: LessonContent; model: string };

export type LessonCompleteRequest = { quiz_score: number };

// ---- Coach (chat history and AI calls live in the browser) ----
export type CoachContext = {
  band: string;
  rating: number | null;
  target: number | null;
  weakness_top: { key: string; score: number; evidence: string }[];
  goals: { title: string; progress: number; target: number; status: string }[];
  recent_games: { result: string; opening: string | null; tags: string[] }[];
  worst_moves: {
    game_id: string;
    opp_username: string;
    end_time: string;
    move_no: number;
    played_san: string;
    best_san: string;
    win_before: number;
    win_after: number;
    tags: string[];
  }[];
  opening_mistakes: { opening: string | null; color: 'white' | 'black'; played_san: string; best_san: string; count: number }[];
};
