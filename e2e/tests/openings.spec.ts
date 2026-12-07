import { Chess } from '../../apps/web/node_modules/chess.js/dist/esm/chess.js';
import { expect, legalUci, PLAYER_STATE, playUci, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Line = { line_id: string; side: 'white' | 'black'; moves_san: string[] };

const bare = (san: string) => san.replace(/[+#]/g, '');
const userPlays = (side: Line['side'], i: number) => (i % 2 === 0) === (side === 'white');

// Waits until the opponent's move (played by the app after a short delay) shows on the board.
async function waitForPiece(page: import('@playwright/test').Page, chess: Chess, san: string) {
  const move = chess.move(san);
  const colour = move.color;
  await expect(
    page.locator(`[data-square="${move.to}"] [data-piece="${colour}${(move.promotion ?? move.piece).toUpperCase()}"]`).first(),
  ).toBeVisible();
}

test('openings: a drill line plays through; a wrong move is flagged; deviations are listed', async ({ page }) => {
  let line!: Line;
  await page.route('**/api/openings/drill', async (route) => {
    const res = await route.fetch();
    line = (await res.json()) as Line;
    await route.fulfill({ response: res });
  });
  await page.goto('/openings');
  await expect(page.getByRole('heading', { name: 'Openings', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'As White' })).toBeVisible();

  // 1. Play the whole line.
  await page.getByRole('button', { name: 'Start a line' }).click();
  await expect(page.getByText(/^You play (white|black)\.$/)).toBeVisible();
  const chess = new Chess();
  for (let i = 0; i < line.moves_san.length; i++) {
    if (userPlays(line.side, i)) {
      const m = new Chess(chess.fen()).move(line.moves_san[i]);
      await playUci(page, m.from + m.to + (m.promotion ?? ''));
    }
    await waitForPiece(page, chess, line.moves_san[i]);
  }
  await expect(page.getByText(/^Line passed\./)).toBeVisible();

  // 2. Next line: play a legal move that is not the book move.
  await page.getByRole('button', { name: 'Next line' }).click();
  await expect(page.getByText(/^You play (white|black)\.$/)).toBeVisible();
  const board = new Chess();
  let i = 0;
  for (; !userPlays(line.side, i); i++) await waitForPiece(page, board, line.moves_san[i]);
  const wrong = legalUci(board.fen()).find((u) => {
    const m = new Chess(board.fen()).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    return bare(m.san) !== bare(line.moves_san[i]);
  })!;
  await playUci(page, wrong);
  await expect(page.getByText(/Not this time\. The move was/)).toBeVisible();
  await expect(page.locator('p', { hasText: 'Not this time.' }).locator('span.font-semibold')).toHaveText(line.moves_san[i]);

  // 3. Deviations from the API are listed on the page.
  const dev = await (await page.request.get('/api/openings/deviations')).json();
  expect(dev.items.length, 'fixture games leave the repertoire at least once').toBeGreaterThan(0);
  const section = page.locator('section[aria-labelledby="dev-title"]');
  await expect(section.getByRole('listitem')).toHaveCount(dev.items.length);
  await expect(section.getByRole('listitem').first()).toContainText(`you played ${dev.items[0].played_san}`);
});
