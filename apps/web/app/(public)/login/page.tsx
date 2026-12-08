import Link from 'next/link';
import { DeviceCodeLogin } from '@/components/DeviceCodeLogin';
import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <>
      <h1 className="text-h1">Sign in</h1>
      <p className="text-lg text-subtle">Enter your chess.com username. We will ask you to prove it is yours.</p>
      <LoginForm />
      <section className="card flex flex-col gap-2">
        <h2 className="text-lg font-extrabold">What ChessClimb uses</h2>
        <ul className="list-disc space-y-1 pl-5 text-subtle">
          <li>Your public chess.com games and profile.</li>
          <li>No password.</li>
          <li>Your training data is stored to coach you.</li>
          <li>You can delete everything from Me at any time.</li>
        </ul>
        <Link href="/how-it-works" className="inline-flex min-h-11 items-center font-bold text-accent underline">
          How ChessClimb works
        </Link>
      </section>
      <DeviceCodeLogin />
    </>
  );
}
