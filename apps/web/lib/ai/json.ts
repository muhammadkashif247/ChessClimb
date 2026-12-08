// Models sometimes wrap JSON in prose or a code fence: take the first {...} span (port of client.rs parse_json).

export function firstJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end < start) return null;
  return text.slice(start, end + 1);
}
