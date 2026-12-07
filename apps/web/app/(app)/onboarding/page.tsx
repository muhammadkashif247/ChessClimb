import { OnboardingProgress } from '@/components/OnboardingProgress';

export default function OnboardingPage() {
  return (
    <section className="flex max-w-xl flex-col gap-4">
      <h1 className="text-2xl font-bold">Importing your games</h1>
      <p className="text-subtle">
        We download every game you have played, then analyse your latest 100. You can keep this tab open or come
        back later.
      </p>
      <OnboardingProgress />
    </section>
  );
}
