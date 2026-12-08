'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getSettings } from '@/lib/ai/settings';

// Shown only when no AI key is stored. Starts hidden so the server render and first paint match.
export function AddKeyCard() {
  const [hasKey, setHasKey] = useState(true);

  useEffect(() => {
    setHasKey(getSettings() !== null);
  }, []);

  if (hasKey) return null;
  return (
    <section aria-labelledby="key-title" className="card flex flex-col gap-3">
      <h2 id="key-title" className="text-h2">
        Get personal coaching with a free AI key
      </h2>
      <p className="text-subtle">Add a Groq or OpenRouter key. It stays in this browser.</p>
      <Link href="/settings/ai" className="btn w-fit">
        Add your AI key
      </Link>
    </section>
  );
}
