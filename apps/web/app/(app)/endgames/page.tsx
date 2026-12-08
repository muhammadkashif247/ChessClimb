import { EndgameList } from '@/components/endgames/EndgameList';

export default function EndgamesPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Endgame practice</h1>
      <p className="text-subtle">Twelve positions. Win the winning ones, hold the drawn ones.</p>
      <EndgameList />
    </div>
  );
}
