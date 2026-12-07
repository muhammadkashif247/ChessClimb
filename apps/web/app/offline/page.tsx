import Link from 'next/link';

export default function OfflinePage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      <h1 className="text-2xl font-bold">You are offline</h1>
      <p className="text-subtle">ChessClimb needs a connection to sync and analyse your games. Reconnect and try again.</p>
      <Link href="/today" className="btn btn-primary">
        Try again
      </Link>
    </main>
  );
}
