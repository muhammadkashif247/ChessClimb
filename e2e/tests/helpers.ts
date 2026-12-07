import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

export const MOCK_CHESSCOM = process.env.MOCK_CHESSCOM_URL ?? 'http://localhost:8090';
export const PLAYER = 'e2e_player';

// The Rust API rate-limits auth per client IP (burst 10). Every test gets its own IP, sent as the
// X-Forwarded-For hop the web BFF forwards, so the production limit stays unchanged. Browser pages
// get it through the context's extraHTTPHeaders; the `request` fixture is rebuilt with the same headers.
let testSeq = 0;

export const test = base.extend<{ forwardedFor: string }>({
  forwardedFor: async ({}, use, testInfo) => {
    testSeq += 1;
    await use(`10.${testInfo.workerIndex}.${Math.floor(testSeq / 256) % 256}.${testSeq % 256}`);
  },
  extraHTTPHeaders: async ({ forwardedFor }, use) => {
    await use({ 'X-Forwarded-For': forwardedFor });
  },
  request: async ({ playwright, baseURL, extraHTTPHeaders }, use) => {
    const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders });
    await use(request);
    await request.dispose();
  },
});

// Sets the chess.com profile location on the mock (the place the verification code is checked).
export async function setLocation(request: APIRequestContext, username: string, location: string) {
  const res = await request.post(`${MOCK_CHESSCOM}/__control/location`, { data: { username, location } });
  expect(res.ok()).toBeTruthy();
}

// Signs in through the BFF without the UI. Used by journeys that are not about sign-in.
export async function signInViaApi(page: Page, username: string): Promise<void> {
  const start = await page.request.post('/api/auth/start', { data: { username } });
  expect(start.ok()).toBeTruthy();
  const { verification_id, code } = await start.json();
  await setLocation(page.request, username, code);
  const verify = await page.request.post('/api/auth/verify', { data: { verification_id } });
  expect(verify.ok()).toBeTruthy();
}
