// Lessons and coach.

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
    tutorials: { title: string; url: string }[];
  }[];
};

// Shapes from specs/03 (lesson schema); the API stores and returns them as generated.
export type LessonDetail = {
  id: string;
  title: string;
  summary: string;
  sections: { heading: string; body_md: string; fen?: string }[];
  quiz: { fen: string; prompt: string; solution_uci: string[]; explanation: string }[];
  tutorials: { title: string; url: string }[];
};

// 200 returns LessonDetail; 202 returns { status: 'generating' }.
export type LessonResponse = LessonDetail | { status: 'generating' };

export type LessonCompleteRequest = { quiz_score: number };

// ---- Coach ----
export type CoachMessagesResponse = {
  items: { role: 'user' | 'assistant'; content: string; created_at: string }[];
  remaining_today: number;
};

export type CoachPostRequest = { content: string; fen?: string };
export type CoachPostResponse = { reply: string; remaining_today: number };
