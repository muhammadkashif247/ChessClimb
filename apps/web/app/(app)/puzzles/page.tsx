import { PuzzleTrainer } from '@/components/PuzzleTrainer';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Your puzzles</h1>
        <p className="text-subtle">Every puzzle is a position from your own games where Stockfish found a better move.</p>
      </div>
      <PuzzleTrainer source="own" />
    </div>
  );
}
