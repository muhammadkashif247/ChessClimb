import { Button, Section } from '@/components/ui';

type Props = { reason: string };

// Shown in place of an AI feature when no key is saved. The key stays in this browser (spec 09).
export function NoKeyNotice({ reason }: Props) {
  return (
    <Section title="Add your own AI key">
      <p>
        {reason} ChessClimb uses your own Groq or OpenRouter key. It stays in this browser and is sent only to your
        provider.
      </p>
      <Button href="/settings/ai" variant="secondary" className="self-start">
        AI settings
      </Button>
    </Section>
  );
}
