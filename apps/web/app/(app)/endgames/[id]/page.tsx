import { notFound } from 'next/navigation';
import { EndgamePlayer } from '@/components/endgames/EndgamePlayer';
import { endgameById } from '@/lib/endgames';

export default async function EndgamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const endgame = endgameById(id);
  if (!endgame) notFound();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{endgame.title}</h1>
      <EndgamePlayer endgame={endgame} />
    </div>
  );
}
