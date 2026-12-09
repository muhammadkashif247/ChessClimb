import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="flex flex-wrap justify-center gap-x-6 pt-6 text-center text-sm text-faint">
      <Link href="/how-it-works" className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-4">
        How it works
      </Link>
      <Link href="/licenses" className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-4">
        Licences
      </Link>
    </footer>
  );
}
