import Link from 'next/link';

const CARDS = [
  { href: '/drill', title: 'Safety drill', text: 'Check what your opponent threatens before you move.' },
  { href: '/scenarios', title: 'Game scenarios', text: 'Replay critical moments from your games.' },
  { href: '/openings', title: 'Openings', text: 'Your repertoire, opening drills and where games left it.' },
];

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Train</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((card) => (
          <li key={card.href}>
            <Link href={card.href} className="card flex h-full flex-col gap-2 hover:border-accent">
              <span className="text-lg font-semibold">{card.title}</span>
              <span className="text-subtle">{card.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
