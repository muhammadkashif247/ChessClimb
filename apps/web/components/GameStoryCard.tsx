'use client';

import { useEffect, useMemo, useState } from 'react';
import { gameStory, storyFacts, storyTemplate, type GameStory, type StoryInput } from '@/lib/ai/story';

type Shown = { story: GameStory; source: 'ai' | 'template' };

// Shows the engine-built story at once, then swaps in the AI version when the provider answers.
export function GameStoryCard({ game, moves, series, sans }: StoryInput) {
  const facts = useMemo(() => storyFacts({ game, moves, series, sans }), [game, moves, series, sans]);
  const [shown, setShown] = useState<Shown>(() => ({ story: storyTemplate(facts), source: 'template' }));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setShown({ story: storyTemplate(facts), source: 'template' });
    setBusy(true);
    void gameStory({ game, moves, series, sans }).then((res) => {
      if (!live) return;
      setShown(res);
      setBusy(false);
    });
    return () => {
      live = false;
    };
  }, [facts, game, moves, series, sans]);

  return (
    <section aria-labelledby="story-title" aria-busy={busy} className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="story-title" className="text-lg font-semibold">
          Game story
        </h2>
        <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold">
          {shown.source === 'ai' ? 'Written by your AI' : 'Built from the engine'}
        </span>
      </div>
      <div aria-live="polite" className="flex flex-col gap-3">
        <p className="font-display text-xl font-black">{shown.story.headline}</p>
        <p>{shown.story.story}</p>
        <p className="rounded-md bg-accent-soft p-3">
          <span className="font-semibold">Lesson: </span>
          {shown.story.lesson}
        </p>
      </div>
      {busy && <p className="text-xs text-subtle">Writing the story…</p>}
    </section>
  );
}
