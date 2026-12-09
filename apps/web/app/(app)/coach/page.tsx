import { ChatBox } from '@/components/ChatBox';
import { api } from '@/lib/api';
import { loadOrNull } from '@/lib/load';
import type { CoachContext } from '@/lib/types';
import { Page, PageHeader } from '@/components/ui';

export default async function CoachPage() {
  const context = await loadOrNull(api<CoachContext>('/coach/context'));
  return (
    <Page>
      <PageHeader title="AI coach" subtitle="Ask about your games and your plan. The coach only uses facts from your data." />
      <ChatBox context={context} />
    </Page>
  );
}
