'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { clearCurrent, loadCurrent, saveCurrent, type SavedGame } from '@/lib/play/storage';
import { GameView } from './GameView';
import { SetupCard } from './SetupCard';

// Reads the saved game after mount (localStorage is not on the server), then shows setup or the game.
export function PlayClient({ defaultRating }: { defaultRating: number | null }) {
  const [saved, setSaved] = useState<SavedGame | null | undefined>(undefined);

  useEffect(() => {
    setSaved(loadCurrent());
  }, []);

  if (saved === undefined) return <PageSkeleton label="Loading your game" heights={[420]} />;
  if (saved === null) {
    return (
      <SetupCard
        defaultRating={defaultRating}
        onStart={(game) => {
          saveCurrent(game);
          setSaved(game);
        }}
      />
    );
  }
  return (
    <GameView
      key={saved.started_at}
      saved={saved}
      onNew={() => {
        clearCurrent();
        setSaved(null);
      }}
    />
  );
}
