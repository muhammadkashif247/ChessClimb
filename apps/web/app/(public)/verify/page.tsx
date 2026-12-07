import { Suspense } from 'react';
import { VerifyForm } from '@/components/VerifyForm';

export default function VerifyPage() {
  return (
    <Suspense fallback={<p className="text-subtle">Loading…</p>}>
      <VerifyForm />
    </Suspense>
  );
}
