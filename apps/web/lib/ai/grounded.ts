// One grounded kind (explain, debrief): cache, then the provider, then validation, else the template.
// Any failure (no key, network, HTTP, bad JSON, bad SAN) gives the template (spec 03 / 09).
import { chat } from './client';
import { cacheGet, cacheKey, cachePut } from './cache';
import { factsMessage } from './prompts';
import { getSettings } from './settings';

export type Grounded<T> = { value: T; source: 'ai' | 'template' };

export type GroundedSpec<T extends Record<string, string>> = {
  kind: string;
  facts: unknown;
  // Optional: the cache key uses these instead of `facts` (e.g. only the fields that should change the answer).
  cacheFacts?: unknown;
  system: string;
  schemaName: string;
  schema: unknown;
  maxTokens: number;
  fields: readonly (keyof T & string)[];
  valid: (value: T) => boolean;
  // Optional: checks a cached value instead of `valid`, for checks that do not apply to stored answers.
  validCached?: (value: T) => boolean;
  template: () => T;
};

function isAnswer<T extends Record<string, string>>(value: unknown, fields: readonly string[]): value is T {
  if (value === null || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return fields.every((f) => typeof obj[f] === 'string');
}

export async function grounded<T extends Record<string, string>>(spec: GroundedSpec<T>): Promise<Grounded<T>> {
  const template: Grounded<T> = { value: spec.template(), source: 'template' };
  if (!getSettings()) return template;
  try {
    const key = await cacheKey(spec.kind, spec.cacheFacts ?? spec.facts);
    const cached = cacheGet<unknown>(key);
    if (isAnswer<T>(cached, spec.fields) && (spec.validCached ?? spec.valid)(cached)) {
      return { value: cached, source: 'ai' };
    }

    const text = await chat({
      messages: [
        { role: 'system', content: spec.system },
        { role: 'user', content: factsMessage(spec.facts) },
      ],
      maxTokens: spec.maxTokens,
      schema: { name: spec.schemaName, schema: spec.schema },
    });
    const parsed: unknown = JSON.parse(text);
    if (!isAnswer<T>(parsed, spec.fields) || !spec.valid(parsed)) return template;
    cachePut(key, parsed);
    return { value: parsed, source: 'ai' };
  } catch {
    return template;
  }
}
