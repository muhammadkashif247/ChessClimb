import { Button, PageHeader, Section } from '@/components/ui';

type Item = { title: string; body: string };

// Three visible sections, each grouping related facts. Every item keeps its own heading.
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'What we read and analyse',
    items: [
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
    ],
  },
  {
    title: 'AI coach',
    items: [
      {
        title: 'AI coach',
        body: 'Optional. You use your own key. It stays in your browser and goes only to your provider. The AI explains engine facts and never invents moves.',
      },
    ],
  },
  {
    title: 'Your data and sign-in',
    items: [
      {
        title: 'Your data',
        body: 'We store game summaries, analysis of your newest 100 games, puzzles from your mistakes and your progress. To delete everything, go to More and choose Delete account.',
      },
      {
        title: 'Signing in on another device',
        body: 'Use a device code from More.',
      },
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHeader title="How ChessClimb works" />
      {GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          {group.items.map((s) => (
            <div key={s.title} className="flex flex-col gap-1">
              <h3 className="font-semibold text-ink">{s.title}</h3>
              <p className="text-subtle">{s.body}</p>
            </div>
          ))}
        </Section>
      ))}
      <Button href="/login" variant="primary" block>
        Start with your chess.com username
      </Button>
    </>
  );
}
