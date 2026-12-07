'use client';

import { useEffect, useRef } from 'react';
import type { PromotionPiece } from '@/lib/chess';

const NAMES: Record<PromotionPiece, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
const GLYPHS: Record<PromotionPiece, string> = { q: '♕', r: '♖', b: '♗', n: '♘' };
const ORDER: PromotionPiece[] = ['q', 'r', 'b', 'n'];

type Props = {
  // Only the pieces the position allows for this promotion.
  pieces: PromotionPiece[];
  onPick: (piece: PromotionPiece) => void;
  onCancel: () => void;
};

// Shown under the board when a pawn reaches the last rank. Each button has text, not only a glyph.
export function PromotionPicker({ pieces, onPick, onCancel }: Props) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);

  const choices = ORDER.filter((p) => pieces.includes(p));
  return (
    <div
      role="group"
      aria-label="Choose a piece to promote to"
      className="card mx-auto mt-3 flex w-full max-w-[560px] flex-col gap-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <p className="font-semibold">Promote to:</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {choices.map((piece, i) => (
          <button
            key={piece}
            ref={i === 0 ? first : undefined}
            type="button"
            aria-label={`Promote to ${NAMES[piece]}`}
            className="btn flex-col gap-1"
            onClick={() => onPick(piece)}
          >
            <span aria-hidden="true" className="text-3xl leading-none">
              {GLYPHS[piece]}
            </span>
            <span>{NAMES[piece]}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn w-fit" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
