'use client';

import type { GameAnswer } from '@/lib/ai/game-chat';
import type { HistoryTurn } from '@/lib/ai/position-chat';
import { parseMarkdownLite, type Inline } from '@/lib/markdown-lite';
import { moveParts, plyAfterMove } from '@/lib/review/move-links';

// One question and the ply the board was on when it was asked.
export type Pair = { question: string; answer: GameAnswer; ply: number };
export type Jump = {
  color: 'white' | 'black';
  lastPly: number;
  onJump: (ply: number) => void;
};

const SOURCE_NOTE = {
  ai: 'Written by your AI',
  engine: 'Engine analysis',
} as const;

// The pairs as the plain user and assistant turns the model sees.
export function historyOf(pairs: Pair[]): HistoryTurn[] {
  return pairs.flatMap((p) => [
    { role: 'user' as const, content: p.question },
    { role: 'assistant' as const, content: p.answer.text },
  ]);
}

// Where the board was when the question was asked: the start, or after full move N.
export function boardNote(ply: number): string {
  if (ply === 0) return 'About the start position';
  return `About the board after move ${Math.floor((ply - 1) / 2) + 1}`;
}

// One run of text, with each "move N" that names a game move turned into a jump button.
function Run({ inline, jump }: { inline: Inline; jump: Jump }) {
  const body = moveParts(inline.text).map((part, i) => {
    const ply = part.move === undefined ? null : plyAfterMove(part.move, jump.color, jump.lastPly);
    if (ply === null) return <span key={i}>{part.text}</span>;
    return (
      <button key={i} type="button" className="font-semibold text-accent underline" onClick={() => jump.onJump(ply)}>
        {part.text}
      </button>
    );
  });
  return inline.bold ? <strong>{body}</strong> : <>{body}</>;
}

// The coach's reply, laid out as MarkdownLite does, with move links.
export function Reply({ text, jump }: { text: string; jump: Jump }) {
  return (
    <div className="flex flex-col gap-3 leading-relaxed">
      {parseMarkdownLite(text).map((block, i) =>
        block.kind === 'paragraph' ? (
          <p key={i}>
            {block.inlines.map((inline, j) => (
              <Run key={j} inline={inline} jump={jump} />
            ))}
          </p>
        ) : (
          <ul key={i} className="list-disc pl-5">
            {block.items.map((item, j) => (
              <li key={j}>
                {item.map((inline, k) => (
                  <Run key={k} inline={inline} jump={jump} />
                ))}
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

// A question bubble and its coach reply (two list items), with the board label and any discarded-reply note.
export function PairView({ pair, jump }: { pair: Pair; jump: Jump }) {
  return (
    <>
      <li className="max-w-[90%] break-words self-end rounded-2xl bg-accent-solid px-4 py-3 text-accent-ink">
        <span className="whitespace-pre-wrap">{pair.question}</span>
      </li>
      <li className="card max-w-[90%] break-words self-start">
        <span className="mb-1 block text-xs font-semibold text-subtle">Coach</span>
        <Reply text={pair.answer.text} jump={jump} />
        <span className="mt-1 block text-xs text-subtle">{SOURCE_NOTE[pair.answer.source]}</span>
        <span className="mt-1 block text-xs text-subtle">{boardNote(pair.ply)}</span>
        {pair.answer.discarded && (
          <span role="status" className="mt-1 block text-xs text-subtle">
            The AI answer named a move the engine didn&apos;t give, so this is the engine&apos;s answer.
          </span>
        )}
      </li>
    </>
  );
}
