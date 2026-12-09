import { OnboardingProgress } from './OnboardingProgress';
import { Page, PageHeader } from '@/components/ui';

export default function OnboardingPage() {
  return (
    <Page>
      <PageHeader
        title="Importing your games"
        subtitle="We download every game you have played, then analyse your latest 100. You can keep this tab open or come back later."
      />
      <OnboardingProgress />
    </Page>
  );
}
