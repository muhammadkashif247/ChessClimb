'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

type Item = { href: string; label: string; match: string[] };

// Train, Progress and More group several routes; the first href is the tab target.
export const NAV_ITEMS: Item[] = [
  { href: '/today', label: 'Today', match: ['/today'] },
  {
    href: '/train',
    label: 'Train',
    match: [
      '/train',
      '/puzzles',
      '/practice',
      '/scenarios',
      '/endgames',
      '/openings',
      '/drill',
      '/rush',
      '/vision',
      '/play',
    ],
  },
  { href: '/games', label: 'Games', match: ['/games', '/review'] },
  { href: '/insights', label: 'Progress', match: ['/insights', '/ladder'] },
  {
    href: '/me',
    label: 'More',
    match: ['/me', '/learn', '/lessons', '/coach', '/analysis', '/settings', '/onboarding'],
  },
];

// Longest matching prefix wins, so a route listed under two tabs goes to the more specific match.
function matchLength(item: Item, pathname: string): number {
  const hits = item.match.filter((m) => pathname === m || pathname.startsWith(`${m}/`));
  return hits.reduce((longest, m) => Math.max(longest, m.length), 0);
}

export function isActive(item: Item, pathname: string): boolean {
  let best: Item | undefined;
  let bestLength = 0;
  for (const candidate of NAV_ITEMS) {
    const length = matchLength(candidate, pathname);
    if (length > bestLength) {
      best = candidate;
      bestLength = length;
    }
  }
  return best === item;
}

const svgProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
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
  Train: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  Games: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <rect x="13" y="3" width="8" height="8" rx="1" />
      <rect x="3" y="13" width="8" height="8" rx="1" />
      <rect x="13" y="13" width="8" height="8" rx="1" />
    </>
  ),
  Progress: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </>
  ),
  More: (
    <>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item, pathname);
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                    active ? 'font-semibold text-accent' : 'font-medium text-faint'
                  }`}
                >
                  {active && (
                    <span aria-hidden="true" className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent" />
                  )}
                  <Icon label={item.label} size={24} />
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <aside className="fixed inset-y-0 left-0 hidden w-56 border-r border-line bg-surface p-5 lg:block">
        <p className="mb-6 px-3 font-display text-xl font-semibold text-accent">ChessClimb</p>
        <nav aria-label="Sidebar">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex h-11 items-center gap-3 rounded-md px-3 transition-colors ${
                      active ? 'font-semibold text-accent' : 'font-medium text-subtle hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
                    {active && (
                      <span aria-hidden="true" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" />
                    )}
                    <Icon label={item.label} size={22} />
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
