'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

type Item = { href: string; label: string; match: string[] };

// Train, Insights and Learn group several routes; the first href is the tab target.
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
  { href: '/insights', label: 'Insights', match: ['/insights', '/ladder'] },
  { href: '/learn', label: 'Learn', match: ['/learn', '/lessons', '/coach', '/analysis'] },
  { href: '/me', label: 'Me', match: ['/me', '/onboarding'] },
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
  Insights: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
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
        className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-extrabold transition-colors ${
                    active ? 'text-accent' : 'text-faint'
                  }`}
                >
                  <span
                    className={`flex h-8 w-10 items-center justify-center rounded-full ${active ? 'bg-accent-soft' : ''}`}
                  >
                    <Icon label={item.label} size={26} />
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <aside className="fixed inset-y-0 left-0 hidden w-56 border-r-2 border-line bg-surface p-5 lg:block">
        <p className="mb-6 px-3 font-display text-2xl font-black text-accent">ChessClimb</p>
        <nav aria-label="Sidebar">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex h-12 items-center gap-3 rounded-md px-3 font-extrabold transition-colors ${
                      active ? 'bg-accent-soft text-accent' : 'text-subtle hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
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
