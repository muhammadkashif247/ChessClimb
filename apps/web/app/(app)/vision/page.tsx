import { VisionTrainer } from '@/components/VisionTrainer';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Board vision</h1>
        <p className="text-subtle">The board is empty. Click the square named above as fast as you can.</p>
      </header>
      <VisionTrainer />
    </div>
  );
}
