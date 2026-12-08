import { EndgameList } from '@/components/endgames/EndgameList';
import { loadEndgames } from './load';

export default async function EndgamesPage() {
  const items = await loadEndgames();

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Your endgames</h1>
        <p className="text-subtle">
          Endgame positions from your last 100 games where Stockfish found a better move. Play them again from just before
          the mistake.
        </p>
      </header>
      {items === null ? (
        <p role="alert" className="card">
          Could not load your endgames. Try again in a moment.
        </p>
      ) : (
        <EndgameList items={items} />
      )}
    </div>
  );
}
