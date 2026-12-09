import type { CSSProperties } from 'react';
import { GLYPH_TEXT, GLYPH_WORDS, type GlyphKind } from '@/lib/review/glyph';

// Background token per glyph. Best uses the accent so it matches the rest of the app.
const FILL: Record<GlyphKind, string> = {
  brilliant: 'bg-glyph-brilliant',
  best: 'bg-accent-solid',
  good: '',
  inaccuracy: 'bg-glyph-inaccuracy',
  mistake: 'bg-glyph-mistake',
  blunder: 'bg-glyph-blunder',
};

type Props = {
  kind: GlyphKind;
  // Width and height of the round badge: px, or any CSS length such as 5cqw for the board overlay.
  size?: number | string;
};

// The universal annotation symbol (!! ! ?! ? ??) in a round badge. Good moves get an empty spacer so rows line up.
export function MoveGlyph({ kind, size = 20 }: Props) {
  const text = GLYPH_TEXT[kind];
  const box: CSSProperties = { width: size, height: size };
  if (text === null) {
    return <span aria-hidden="true" className="inline-block shrink-0" style={box} />;
  }
  return (
    <span
      role="img"
      aria-label={GLYPH_WORDS[kind]}
      title={GLYPH_WORDS[kind]}
      style={{
        ...box,
        fontSize: typeof size === 'number' ? size * 0.5 : `calc(${size} * 0.5)`,
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none text-white tabular-nums ${FILL[kind]}`}
    >
      {text}
    </span>
  );
}
