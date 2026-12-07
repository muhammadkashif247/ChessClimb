import { PuzzleTrainer } from '@/components/PuzzleTrainer';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Puzzles</h1>
      <PuzzleTrainer />
    </div>
  );
}
