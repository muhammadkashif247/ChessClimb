import Link from 'next/link';

export default function LandingPage() {
  return (
    <>
      <h1 className="text-display text-accent">ChessClimb</h1>
      <p className="text-lg text-subtle">
        Find out why you lose, then climb the rating ladder one measured goal at a time.
      </p>
      <Link href="/login" className="btn btn-primary min-h-14 w-full text-lg">
        Start with your chess.com username
      </Link>
      <p className="text-sm text-faint">Free and ad-free. No trackers.</p>
    </>
  );
}
