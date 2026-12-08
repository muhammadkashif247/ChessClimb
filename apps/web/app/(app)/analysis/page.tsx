import { AnalysisBoard } from '@/components/analysis/AnalysisBoard';
import { validFen } from '@/lib/analysis-board';

// ?fen= sets the start position. An invalid FEN is ignored and the start position is used.
export default async function Page({ searchParams }: { searchParams: Promise<{ fen?: string }> }) {
  const { fen } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Analysis board</h1>
        <p className="text-subtle">Play out any line and see what the engine thinks at each step.</p>
      </header>
      <AnalysisBoard key={fen ?? 'start'} initialFen={validFen(fen)} />
    </div>
  );
}
