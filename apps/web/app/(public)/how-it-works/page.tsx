import Link from 'next/link';

const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Your games',
    body: 'We read your public chess.com games through the official public API. We fetch one month at a time, as chess.com asks.',
  },
  {
    title: 'Analysis',
    body: 'Stockfish runs on your device. We keep move-by-move results only for your newest 100 games.',
  },
  {
    title: 'Training',
    body: 'Everything in “From your games” comes from that analysis.',
  },
  {
    title: 'AI coach',
    body: 'Optional. You use your own key. It stays in your browser and goes only to your provider. The AI explains engine facts and never invents moves.',
  },
  {
    title: 'Your data',
    body: 'We store game summaries, analysis of your newest 100 games, puzzles from your mistakes and your progress. To delete everything, go to Me and choose Delete account.',
  },
  {
    title: 'Signing in on another device',
    body: 'Use a device code from Me.',
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <h1 className="text-h1">How ChessClimb works</h1>
      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-1">
          <h2 className="text-lg font-extrabold">{s.title}</h2>
          <p className="text-subtle">{s.body}</p>
        </section>
      ))}
      <Link href="/login" className="btn btn-primary w-full">
        Start with your chess.com username
      </Link>
    </>
  );
}
