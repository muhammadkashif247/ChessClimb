import { AnalysisBoard } from '@/components/analysis/AnalysisBoard';
import { validFen } from '@/lib/analysis-board';
import { Page, PageHeader } from '@/components/ui';

// ?fen= sets the start position. An invalid FEN is ignored and the start position is used.
export default async function AnalysisPage({ searchParams }: { searchParams: Promise<{ fen?: string }> }) {
  const { fen } = await searchParams;
  return (
    <Page>
      <PageHeader title="Analysis board" subtitle="Play out any line and see the best move at each step." />
      <AnalysisBoard key={fen ?? 'start'} initialFen={validFen(fen)} />
    </Page>
  );
}
