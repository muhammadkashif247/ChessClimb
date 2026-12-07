import Link from 'next/link';

// Shown until the first analysis finishes: insights answer 404 not_ready, or weakness is still null.
export function AnalysingNote() {
  return (
    <p className="text-subtle">
      Your games are being analysed.{' '}
      <Link href="/onboarding" className="font-semibold text-accent underline underline-offset-4">
        Check progress
      </Link>
    </p>
  );
}
