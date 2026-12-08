import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="pt-6 text-center text-sm text-faint">
      <Link href="/licenses" className="inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-4">
        Licences
      </Link>
    </footer>
  );
}
