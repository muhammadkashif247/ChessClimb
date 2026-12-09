import Link from 'next/link';
import { PuzzleTrainer } from '@/components/PuzzleTrainer';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">Puzzle practice</h1>
          <p className="text-subtle">
            Extra puzzles from other players&apos; games, picked for your weak themes and rating. Not from your games.
          </p>
        </div>
        <Link href="/puzzles/rush" className="btn w-fit">
          Timed puzzles
        </Link>
      </div>
      <PuzzleTrainer source="library" />
    </div>
  );
}
