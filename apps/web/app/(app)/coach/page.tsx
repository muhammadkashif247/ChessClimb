import { ChatBox } from '@/components/ChatBox';

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">AI coach</h1>
        <p className="text-subtle">Ask about your games and your plan. The coach only uses facts from your data.</p>
      </header>
      <ChatBox />
    </div>
  );
}
