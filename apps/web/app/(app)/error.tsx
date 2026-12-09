'use client';

import { Button, Notice, Page, PageHeader } from '@/components/ui';

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Page>
      <PageHeader title="Something went wrong" />
      <Notice tone="error" action={<Button variant="primary" onClick={reset}>Try again</Button>}>
        This page could not load. Check your connection and try again.
      </Notice>
    </Page>
  );
}
