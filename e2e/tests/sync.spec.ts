import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { PLAYER, signInViaApi, test } from './helpers';

// Total games in the fixture, so the expected count follows the fixture files.
function countGames(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      total += countGames(path);
    } else if (name.endsWith('.json')) {
      total += JSON.parse(readFileSync(path, 'utf8')).games.length;
    }
  }
  return total;
}

const FIXTURE_GAMES = countGames(
  fileURLToPath(new URL('../fixtures/chesscom/e2e_player/games', import.meta.url)),
);

test('onboarding syncs every month and analyses, then continues to /today', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  await signInViaApi(page, PLAYER);
  await page.goto('/onboarding');

  await expect(page.getByText(new RegExp(`\\b${FIXTURE_GAMES}\\s+games\\b`))).toBeVisible({ timeout: 180_000 });

  const cont = page.getByRole('button', { name: /continue/i }).or(page.getByRole('link', { name: /continue/i }));
  await expect(cont).toBeEnabled({ timeout: 18 * 60_000 });
  await cont.click();
  await expect(page).toHaveURL(/\/today$/);
});
