// Rule zero for LLM text: every SAN-like token must be a move the engine supplied (spec 03).
// Port of apps/api/src/coach/validate.rs.

const PATTERN =
  /\b((?:[KQRBNkqrbn][a-h]?[1-8]?x?|[a-h]?[1-8]?x?)[a-h][1-8](?:=[QRBN])?[+#]?|O-O(?:-O)?|0-0(?:-0)?)\b/g;

/** A move without its check or mate mark: `Qxf6#` becomes `Qxf6`. */
export function bare(san: string): string {
  return san.replace(/[+#]+$/, '');
}

/** The SAN-like tokens in `text`, in order. */
export function tokens(text: string): string[] {
  return [...text.matchAll(PATTERN)].map((m) => m[1]);
}

/** Engine-style spellings of a token: no check marks, `0` read as `O`, and a lowercase piece letter also read uppercase. */
function spellings(token: string): string[] {
  const plain = bare(token).replaceAll('0', 'O');
  const first = plain.charAt(0);
  if ('kqrbn'.includes(first)) return [first.toUpperCase() + plain.slice(1), plain];
  return [plain];
}

/** True when every token in `texts` is one of `allowed` (check and mate marks ignored). */
export function allMovesAllowed(texts: string[], allowed: string[]): boolean {
  const known = new Set(allowed.map(bare));
  return texts.every((text) =>
    tokens(text).every((token) => spellings(token).some((spelling) => known.has(spelling))),
  );
}

const NUMBER = /\d+(?:\.\d+)?/g;

/** Rule zero for numbers: every number in `texts` must also appear in the JSON of `facts`. */
export function numbersFromFacts(texts: string[], facts: unknown): boolean {
  const allowed = new Set(JSON.stringify(facts).match(NUMBER) ?? []);
  return texts.every((t) => (t.match(NUMBER) ?? []).every((n) => allowed.has(n)));
}
