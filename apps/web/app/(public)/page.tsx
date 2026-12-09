import { Button } from '@/components/ui';

export default function LandingPage() {
  return (
    <>
      <h1 className="text-display text-accent">ChessClimb</h1>
      <p className="text-lg text-subtle">
        Find out why you lose, then climb to your next rating target one measured goal at a time.
      </p>
      <Button href="/login" variant="primary" block className="min-h-14 text-lg">
        Start with your chess.com username
      </Button>
      <p className="text-sm text-faint">Free and ad-free. No trackers.</p>
    </>
  );
}
