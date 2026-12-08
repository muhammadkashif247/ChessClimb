import Link from 'next/link';
import { PuzzleTrainer } from '@/components/PuzzleTrainer';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Puzzles</h1>
        <Link href="/puzzles/rush" className="btn w-fit">
          Puzzle rush
        </Link>
      </div>
      <PuzzleTrainer />
    </div>
  );
}
