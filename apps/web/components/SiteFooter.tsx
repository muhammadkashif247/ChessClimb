import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="pt-6 text-center text-sm text-subtle">
      <Link href="/licenses" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Licences
      </Link>
    </footer>
  );
}
