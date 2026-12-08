import { MistakesSession } from '@/components/mistakes/MistakesSession';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Fix your mistakes</h1>
      <MistakesSession />
    </div>
  );
}
