import { RushClient } from '@/components/rush/RushClient';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Timed puzzles</h1>
        <p className="text-subtle">Puzzles from other players&apos; games</p>
      </div>
      <RushClient />
    </div>
  );
}
