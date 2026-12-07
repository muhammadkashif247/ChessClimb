'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Item = { href: string; label: string; match: string[] };

// Train and Learn group several routes; the first href is the tab target.
export const NAV_ITEMS: Item[] = [
  { href: '/today', label: 'Today', match: ['/today', '/ladder', '/insights', '/games', '/review'] },
  { href: '/puzzles', label: 'Puzzles', match: ['/puzzles'] },
  { href: '/train', label: 'Train', match: ['/train', '/drill', '/scenarios', '/openings'] },
  { href: '/learn', label: 'Learn', match: ['/learn', '/lessons', '/coach'] },
  { href: '/me', label: 'Me', match: ['/me', '/onboarding'] },
];

export function isActive(item: Item, pathname: string): boolean {
  return item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

export function NavBar() {
  const pathname = usePathname();

  return (
    <>
      <nav aria-label="Main tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface lg:hidden">
        <ul className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive(item, pathname) ? 'page' : undefined}
                className={`flex min-h-14 items-center justify-center text-sm font-semibold ${
                  isActive(item, pathname) ? 'text-accent' : 'text-subtle'
                }`}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <aside className="fixed inset-y-0 left-0 hidden w-56 border-r border-line bg-surface p-5 lg:block">
        <p className="mb-6 text-lg font-bold">ChessClimb</p>
        <nav aria-label="Sidebar">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item, pathname) ? 'page' : undefined}
                  className={`block rounded-lg px-3 py-2 font-semibold ${
                    isActive(item, pathname) ? 'bg-canvas text-accent' : 'text-subtle hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}
