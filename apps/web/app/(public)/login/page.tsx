import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Sign in</h1>
      <p className="text-subtle">Enter your chess.com username. We will ask you to prove it is yours.</p>
      <LoginForm />
    </>
  );
}
