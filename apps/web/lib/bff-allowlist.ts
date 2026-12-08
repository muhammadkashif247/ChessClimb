// Paths the generic BFF proxy (app/api/[...path]) may forward, mirrored from specs/api-contract.md.
// /auth/* and /healthz are excluded: they have dedicated route handlers that manage the cookie.
// The one exception is POST /auth/device-code (issuing a code needs the signed-in user's Bearer token).
// Ids are `[\w-]+` so a segment can never hold a slash or a dot-dot. Opening line ids are `band:side:index`
// and drill ids are `<uuid>:<ply>`, so those routes also allow colons (still no dots or slashes).
// Next decodes route params, so a colon usually arrives raw; a literal `%3A` (encodeURIComponent) is allowed too.
const ID = '[\\w-]+';
const COLON_ID = '(?:[\\w:-]|%3A)+';

type Rule = { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: RegExp };

const RULES: Rule[] = [
  { method: 'POST', path: /^\/auth\/device-code$/ },
  { method: 'GET', path: /^\/me$/ },
  { method: 'DELETE', path: /^\/me$/ },
  { method: 'POST', path: /^\/sync\/step$/ },
  { method: 'GET', path: /^\/sync\/status$/ },
  { method: 'GET', path: /^\/analysis\/queue$/ },
  { method: 'POST', path: new RegExp(`^/analysis/${ID}$`) },
  { method: 'GET', path: /^\/insights$/ },
  { method: 'GET', path: /^\/insights\/deep$/ },
  { method: 'GET', path: /^\/games$/ },
  { method: 'GET', path: new RegExp(`^/games/${ID}/moves$`) },
  { method: 'GET', path: /^\/ladder$/ },
  { method: 'GET', path: /^\/goals$/ },
  { method: 'GET', path: /^\/plan\/today$/ },
  { method: 'GET', path: /^\/puzzles\/next$/ },
  { method: 'GET', path: /^\/puzzles\/batch$/ },
  { method: 'GET', path: /^\/puzzles\/rush$/ },
  { method: 'POST', path: new RegExp(`^/puzzles/${ID}/attempt$`) },
  { method: 'POST', path: /^\/puzzles\/attempts\/bulk$/ },
  { method: 'GET', path: /^\/drill\/next$/ },
  { method: 'POST', path: new RegExp(`^/drill/${COLON_ID}/answer$`) },
  { method: 'GET', path: /^\/scenarios$/ },
  { method: 'POST', path: new RegExp(`^/scenarios/${ID}/runs$`) },
  { method: 'POST', path: new RegExp(`^/scenario-runs/${ID}/finish$`) },
  { method: 'GET', path: /^\/openings\/repertoire$/ },
  { method: 'GET', path: /^\/openings\/drill$/ },
  { method: 'POST', path: new RegExp(`^/openings/drill/${COLON_ID}$`) },
  { method: 'GET', path: /^\/openings\/deviations$/ },
  { method: 'GET', path: /^\/lessons$/ },
  { method: 'GET', path: new RegExp(`^/lessons/${ID}$`) },
  { method: 'PUT', path: new RegExp(`^/lessons/${ID}$`) },
  { method: 'POST', path: new RegExp(`^/lessons/${ID}/complete$`) },
  { method: 'GET', path: /^\/coach\/context$/ },
];

// Every method any rule uses. The route module must export a handler for each (see route.test.ts).
export function allowedMethods(): string[] {
  return [...new Set(RULES.map((r) => r.method))];
}

export function isAllowedPath(method: string, pathname: string): boolean {
  const m = method.toUpperCase();
  return RULES.some((r) => r.method === m && r.path.test(pathname));
}
