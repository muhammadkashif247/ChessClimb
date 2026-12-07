// Waits for the web app (through its BFF health route) and resets both mocks before any journey.
const WEB = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const MOCKS = [
  process.env.MOCK_CHESSCOM_URL ?? 'http://localhost:8090',
  process.env.MOCK_LLM_URL ?? 'http://localhost:8091',
];

async function waitFor(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = 'no response yet';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      last = `status ${res.status}`;
    } catch (err) {
      last = String(err);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${url} not ready after ${timeoutMs} ms (${last})`);
}

export default async function globalSetup(): Promise<void> {
  await waitFor(`${WEB}/api/healthz`, 180_000);
  for (const base of MOCKS) {
    const res = await fetch(`${base}/__control/reset`, { method: 'POST' });
    if (!res.ok) throw new Error(`reset ${base} failed: ${res.status}`);
  }
}
