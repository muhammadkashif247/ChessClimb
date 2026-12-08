// json_schema documents for structured kinds (spec 03). Port of apps/api/src/llm/schemas.rs.
// Strict: every property required, no extra keys.

type Json = Record<string, unknown>;

function object(props: Record<string, Json>): Json {
  return {
    type: 'object',
    properties: props,
    required: Object.keys(props),
    additionalProperties: false,
  };
}

const STRING = { type: 'string' };

export const explanationSchema = object({
  summary: STRING,
  what_went_wrong: STRING,
  better_idea: STRING,
  habit_tip: STRING,
});

export const debriefSchema = object({
  verdict: STRING,
  key_moment: STRING,
  tip: STRING,
});

export const lessonSchema = object({
  title: STRING,
  summary: STRING,
  sections: {
    type: 'array',
    items: object({ heading: STRING, body_md: STRING, fen: { type: ['string', 'null'] } }),
  },
  quiz: {
    type: 'array',
    items: object({
      fen: STRING,
      prompt: STRING,
      solution_uci: { type: 'array', items: STRING },
      explanation: STRING,
    }),
  },
});
