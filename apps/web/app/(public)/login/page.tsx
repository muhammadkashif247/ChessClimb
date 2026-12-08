import { DeviceCodeLogin } from '@/components/DeviceCodeLogin';
import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <>
      <h1 className="text-h1">Sign in</h1>
      <p className="text-lg text-subtle">Enter your chess.com username. We will ask you to prove it is yours.</p>
      <LoginForm />
      <DeviceCodeLogin />
    </>
  );
}
