import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonLoader } from './LessonLoader';
import { clientApi, ClientApiError } from '@/lib/client-api';
import { generateLesson } from '@/lib/ai/lesson';
import { getSettings } from '@/lib/ai/settings';
import type { LessonContent, LessonDetail } from '@/lib/types';

vi.mock('./Board', () => ({ Board: () => null }));
vi.mock('@/lib/client-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/client-api')>()),
  clientApi: vi.fn(),
}));
vi.mock('@/lib/ai/settings', () => ({ getSettings: vi.fn() }));
vi.mock('./train-engine', () => ({ quizMoveSound: vi.fn() }));
vi.mock('@/lib/ai/lesson', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/lesson')>()),
  generateLesson: vi.fn(),
}));

const DETAIL: LessonDetail = {
  id: '400-piece-safety',
  topic: {
    title: 'Piece safety: the 3-question check',
    band: '400-600',
    theme: 'piece_safety',
    objectives: ['Ask what the last move attacks'],
  },
  tutorials: [{ title: 'Lichess Learn', url: 'https://lichess.org/learn' }],
  content: null,
};
const CONTENT: LessonContent = {
  title: 'Your lesson on safety',
  summary: 'Check every piece.',
  sections: [{ heading: 'Look first', body_md: 'Ask what attacks.' }],
  quiz: [],
};

// The save goes through clientApi (PUT /lessons/{id}); a 400 bad_lesson is a ClientApiError with that code.
const badLesson = () => new ClientApiError(400, 'bad_lesson', 'no');

// clientApi calls that were PUTs to the lesson, in order.
function puts() {
  return vi.mocked(clientApi).mock.calls.filter(([, opts]) => opts?.method === 'PUT');
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(clientApi).mockResolvedValue(DETAIL);
});

describe('LessonLoader', () => {
  it('shows the topic, objectives and tutorials with the key notice when there is no key', async () => {
    vi.mocked(getSettings).mockReturnValue(null);
    render(<LessonLoader lessonId="400-piece-safety" />);
    expect(await screen.findByRole('heading', { name: DETAIL.topic.title })).toBeInTheDocument();
    expect(screen.getByText('Ask what the last move attacks')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Lichess Learn/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AI settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generate this lesson/ })).toBeNull();
  });

  it('writes, saves and shows the lesson after one bad_lesson retry', async () => {
    vi.mocked(getSettings).mockReturnValue({ provider: 'groq', key: 'k', model: 'the-model' });
    vi.mocked(generateLesson).mockResolvedValue({ content: CONTENT, model: 'the-model' });
    // First call is the page load (DETAIL), then the first PUT is rejected and the second is saved.
    vi.mocked(clientApi)
      .mockResolvedValueOnce(DETAIL)
      .mockRejectedValueOnce(badLesson())
      .mockResolvedValueOnce(undefined);

    render(<LessonLoader lessonId="400-piece-safety" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Generate this lesson with your AI key' }));

    expect(await screen.findByRole('heading', { name: CONTENT.title })).toBeInTheDocument();
    expect(generateLesson).toHaveBeenCalledTimes(2);
    expect(puts()).toHaveLength(2);
    const [path, opts] = puts()[1];
    expect(path).toBe('/lessons/400-piece-safety');
    expect(opts).toEqual({ method: 'PUT', body: { content: CONTENT, model: 'the-model' } });
  });

  it('shows an error when the second draft is rejected too', async () => {
    vi.mocked(getSettings).mockReturnValue({ provider: 'groq', key: 'k', model: 'm' });
    vi.mocked(generateLesson).mockResolvedValue({ content: CONTENT, model: 'm' });
    // Page load succeeds; every PUT after it is rejected with bad_lesson.
    vi.mocked(clientApi).mockResolvedValueOnce(DETAIL).mockRejectedValue(badLesson());

    render(<LessonLoader lessonId="400-piece-safety" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Generate this lesson with your AI key' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be written'));
    expect(generateLesson).toHaveBeenCalledTimes(2);
    expect(puts()).toHaveLength(2);
  });
});
