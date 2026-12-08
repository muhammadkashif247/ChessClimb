// Who wrote a puzzle hint or explanation: the user's AI, or the template built from the engine (spec 12).
export function SourceNote({ source }: { source: 'ai' | 'template' }) {
  return <p className="text-sm font-semibold text-subtle">{source === 'ai' ? 'Written by your AI' : 'Built from the engine'}</p>;
}
