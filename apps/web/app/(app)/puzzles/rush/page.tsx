import { RushClient } from '@/components/rush/RushClient';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Puzzle rush</h1>
      <RushClient />
    </div>
  );
}
