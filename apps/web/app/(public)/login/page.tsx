import { DeviceCodeLogin } from '@/components/DeviceCodeLogin';
import { LoginForm } from '@/components/LoginForm';
import { Button, PageHeader, Section } from '@/components/ui';

export default function LoginPage() {
  return (
    <>
      <PageHeader title="Sign in" subtitle="Enter your chess.com username. We will ask you to prove it is yours." />
      <LoginForm />
      <Section title="What ChessClimb uses">
        <ul className="list-disc space-y-1 pl-5 text-subtle">
          <li>Your public chess.com games and profile.</li>
          <li>No password.</li>
          <li>Your training data is stored to coach you.</li>
          <li>You can delete everything from More at any time.</li>
        </ul>
        <Button href="/how-it-works" className="self-start">
          How ChessClimb works
        </Button>
      </Section>
      <DeviceCodeLogin />
    </>
  );
}
