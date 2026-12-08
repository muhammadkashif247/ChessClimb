'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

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

const svgProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

// Inline SVG glyphs keyed by tab label (24-unit viewBox).
const icons: Record<string, ReactNode> = {
  Today: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  Puzzles: (
    <path d="M4 7h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4h-4a2 2 0 1 0-4 0H4v-4a2 2 0 1 0 0-4V7z" />
  ),
  Train: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  Learn: <path d="M4 19.5V5a2 2 0 0 1 2-2h13v15H6.5A2.5 2.5 0 0 0 4 19.5z" />,
  Me: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </>
  ),
};

function Icon({ label, size }: { label: string; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...svgProps}
      aria-hidden="true"
      focusable="false"
    >
      {icons[label]}
    </svg>
  );
}

export function NavBar() {
  const pathname = usePathname();

  return (
    <>
      <nav
        aria-label="Main tabs"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                    active ? 'text-ink' : 'text-subtle'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-full bg-accent"
                    />
                  )}
                  <Icon label={item.label} size={22} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <aside className="fixed inset-y-0 left-0 hidden w-56 border-r border-line bg-surface p-5 lg:block">
        <p className="mb-6 font-display text-xl font-bold tracking-tight">ChessClimb</p>
        <nav aria-label="Sidebar">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex h-10 items-center gap-3 rounded-lg px-3 font-semibold transition-colors ${
                      active ? 'bg-surface-2 text-ink' : 'text-subtle hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-full bg-accent"
                      />
                    )}
                    <Icon label={item.label} size={20} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
    </>
  );
}
