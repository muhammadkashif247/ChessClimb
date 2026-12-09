import { Button, Notice, Page, PageHeader } from '@/components/ui';

type Props = {
  reason: 'not_found' | 'unavailable' | 'engine' | 'other';
  url?: string;
  onRetry: () => void;
};

const MESSAGES: Record<Exclude<Props['reason'], 'not_found'>, string> = {
  unavailable: 'chess.com did not answer, so this game cannot load right now. Try again in a moment.',
  engine: 'This device could not start the analysis engine. Try again.',
  other: 'Something went wrong loading this game. Try again.',
};

// Friendly states for a review that cannot load. A game that is not in the account gets no retry.
export function ReviewError({ reason, url, onRetry }: Props) {
  if (reason === 'not_found') {
    return (
      <Page>
        <PageHeader title="Game not found" subtitle="This game is not in your account." />
        <Button variant="primary" href="/games" className="w-fit">
          Back to your games
        </Button>
      </Page>
    );
  }
  return (
    <Page>
      <PageHeader title="Game review unavailable" />
      <Notice
        tone="error"
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={onRetry}>
              Try again
            </Button>
            {url && (
              <Button href={url} external>
                Open on chess.com
              </Button>
            )}
          </div>
        }
      >
        {MESSAGES[reason]}
      </Notice>
    </Page>
  );
}
