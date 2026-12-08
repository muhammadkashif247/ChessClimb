// Endgames passed on this device (cc:endgames:done, a list of ids). Nothing is sent to the server.
const KEY = 'cc:endgames:done';

export function loadDone(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function markDone(id: string): void {
  const done = loadDone();
  if (done.includes(id)) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...done, id]));
  } catch {
    // Storage blocked: the pass is not kept, the endgame just shows as not done.
  }
}
