import Link from 'next/link';

type Props = { reason: string };

// Shown in place of an AI feature when no key is saved. The key stays in this browser (spec 09).
export function NoKeyNotice({ reason }: Props) {
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="nokey-title">
      <h2 id="nokey-title" className="text-lg font-semibold">
        Add your own AI key
      </h2>
      <p>
        {reason} ChessClimb uses your own Groq or OpenRouter key. It stays in this browser and is sent only to your
        provider.
      </p>
      <Link href="/settings/ai" className="btn btn-primary w-fit">
        AI settings
      </Link>
    </section>
  );
}
