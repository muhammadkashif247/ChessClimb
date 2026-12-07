import { expect, PLAYER_STATE, playUci, test } from './player';

test.use({ storageState: PLAYER_STATE });

type Lesson = {
  sections: { heading: string; fen?: string }[];
  quiz: { fen: string; solution_uci: string[] }[];
};

test('lessons: recommended first; open one, it generates, then sections, quiz and complete', async ({ page }, testInfo) => {
  const list = await (await page.request.get('/api/lessons')).json();
  const recommended = list.items.filter((t: { recommended: boolean }) => t.recommended);
  expect(recommended.length).toBeGreaterThan(0);
  // Recommended topics come first on the page (and each project opens its own topic, so one of them
  // still sees the 202 "generating" response).
  const topic = recommended[testInfo.project.name === 'mobile' ? 0 : Math.min(1, recommended.length - 1)];

  await page.goto('/lessons');
  await expect(page.getByRole('heading', { name: 'Recommended for you' })).toBeVisible();
  const cards = page.locator('main ul > li.card');
  await expect(cards.first().getByText('Recommended', { exact: true })).toBeVisible();
  await expect(cards.first().getByRole('heading')).toHaveText(list.items[0].title);

  let lesson: Lesson | undefined;
  await page.route(`**/api/lessons/${topic.id}`, async (route) => {
    const res = await route.fetch();
    if (res.status() === 200) lesson = (await res.json()) as Lesson;
    await route.fulfill({ response: res });
  });
  await cards.filter({ hasText: topic.title }).getByRole('link', { name: 'Open lesson' }).click();
  await expect(page).toHaveURL(new RegExp(`/lessons/${topic.id}$`));

  // Generating (or loading) first, then the lesson itself.
  await expect(page.getByRole('status', { name: 'Lesson loading' }).or(page.getByRole('heading', { level: 2 }).first())).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Quiz' })).toBeVisible({ timeout: 60_000 });
  expect(lesson).toBeTruthy();
  for (const s of lesson!.sections) await expect(page.getByRole('heading', { name: s.heading })).toBeVisible();

  // Quiz boards come after the section boards on the page.
  const sectionBoards = lesson!.sections.filter((s) => s.fen).length;
  for (let i = 0; i < lesson!.quiz.length; i++) {
    await playUci(page, lesson!.quiz[i].solution_uci[0], sectionBoards + i);
    await expect(page.getByText(`Position ${i + 1}`).locator('xpath=..').getByText('Correct.')).toBeVisible();
  }

  await page.getByRole('button', { name: 'Mark lesson complete' }).click();
  await expect(page.getByText('Lesson completed. Nice work.')).toBeVisible();

  const after = await (await page.request.get('/api/lessons')).json();
  expect(after.items.find((t: { id: string }) => t.id === topic.id).completed).toBe(true);
});
