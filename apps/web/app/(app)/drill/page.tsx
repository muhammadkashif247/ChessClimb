import { DrillQuestion } from '@/components/DrillQuestion';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Safety-check drill</h1>
        <p className="text-subtle">Before each move, ask what your opponent&apos;s last move attacks.</p>
      </header>
      <DrillQuestion />
    </div>
  );
}
