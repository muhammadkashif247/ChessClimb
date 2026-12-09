import { DeviceCodeCard } from '@/components/DeviceCodeCard';
import { DeleteAccount, MeActions } from '@/components/MeActions';
import { SiteFooter } from '@/components/SiteFooter';
import { ThemeSetting } from '@/components/ThemeSetting';
import { ListRow, Page, PageHeader, Section } from '@/components/ui';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { InstallRow } from './InstallRow';

// More: account, the learning tools, settings and your data. Delete account is the last action.
export default async function MePage() {
  const user = await api<User>('/me');
  return (
    <Page>
      <PageHeader title="More" subtitle="Account, learning and settings" />
      <MeActions user={user} />
      <Section title="Learn">
        <ListRow href="/lessons" title="Lessons" meta="Short lessons for your rating" />
        <ListRow href="/coach" title="AI coach" meta="Ask about your games and your plan" />
        <ListRow href="/analysis" title="Analysis board" meta="Play out a line and check the best move" />
      </Section>
      <Section title="Settings">
        <ThemeSetting />
        <ListRow href="/settings/ai" title="AI coach settings" meta="Use your own key" />
        <DeviceCodeCard />
        <InstallRow />
      </Section>
      <Section title="Your data">
        <p className="text-subtle">
          We store your game summaries, analysis of your newest 100 games, puzzles from your mistakes and your
          progress. To remove it all, use Delete account below.
        </p>
        <DeleteAccount />
      </Section>
      <SiteFooter />
    </Page>
  );
}
