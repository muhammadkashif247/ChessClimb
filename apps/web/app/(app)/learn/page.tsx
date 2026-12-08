import Link from 'next/link';

const CARDS = [
  { href: '/lessons', title: 'Lessons', text: 'Short lessons with boards, quizzes and free tutorials.' },
  { href: '/coach', title: 'AI coach', text: 'Ask questions about your games and your plan.' },
  { href: '/analysis', title: 'Analysis board', text: 'Set up any position and see what the engine thinks.' },
];

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Learn</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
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
