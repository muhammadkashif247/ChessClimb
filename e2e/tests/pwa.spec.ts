import { expect } from '@playwright/test';
import { test } from './helpers';

test('the manifest loads and every icon it lists returns 200', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest.name).toBe('ChessClimb');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of manifest.icons) {
    const iconRes = await request.get(icon.src);
    expect(iconRes.status(), icon.src).toBe(200);
  }
});

test('the service worker file is served and registers on the landing page', async ({ page, request }) => {
  expect((await request.get('/sw.js')).status()).toBe(200);
  await page.goto('/');
  await expect.poll(
    () => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? null),
    { timeout: 30_000 },
  ).toBe('activated');
});
