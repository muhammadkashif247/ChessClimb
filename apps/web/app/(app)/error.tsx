'use client';

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="card flex flex-col gap-3">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="text-subtle">This page could not load. Check your connection and try again.</p>
      <button type="button" className="btn btn-primary w-fit" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
