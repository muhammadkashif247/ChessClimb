import { Button } from '@/components/ui';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      <h1 className="text-h1">Page not found</h1>
      <Button href="/" variant="primary" block className="min-h-14 text-lg">
        Back to ChessClimb
      </Button>
    </main>
  );
}
