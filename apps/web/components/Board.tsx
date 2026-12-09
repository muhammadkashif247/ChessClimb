'use client';

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Chessboard, type Arrow, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard';
import { legalMoves, parseUci, type PromotionPiece } from '@/lib/chess';
import { PromotionPicker } from './PromotionPicker';
import { useBoardArrowColor } from './useBoardArrowColor';

export type BoardArrow = { from: string; to: string; color?: string };

type Props = {
  fen: string;
  orientation?: 'white' | 'black';
  // Called only with legal UCI moves, promotions included (e.g. e7e8q). Returns false if the caller rejects it.
  onMove: (uci: string) => boolean;
  lastMove?: string | null;
  arrows?: BoardArrow[];
  // When given, every square click goes here instead of tap-to-move (used by the vision trainer).
  onSquareClick?: (square: string) => void;
  showCoordinates?: boolean;
  // A square to mark, e.g. the piece to move in a puzzle hint.
  highlight?: string | null;
  // A small note above the board that you play Black. Defaults to on for a black orientation.
  sideNote?: boolean;
  // A badge (the move's annotation glyph) in the top-right corner of a square, e.g. the move's destination.
  badge?: { square: string; glyph: ReactNode };
  // The review's larger board (640px max instead of 560px).
  wide?: boolean;
};

type Pending = { from: string; to: string; pieces: PromotionPiece[] };

// Square colours come from the theme tokens in app/globals.css (light and dark).
const LIGHT = 'var(--color-board-light)';
const DARK = 'var(--color-board-dark)';
const LAST_MOVE = { backgroundColor: 'var(--color-board-last)' };
const TARGET = {
  background: 'radial-gradient(circle, var(--color-board-target) 22%, transparent 24%)',
};
const SELECTED = { backgroundColor: 'var(--color-board-selected)' };
const HIGHLIGHT = { backgroundColor: 'var(--color-board-hint)' };
// Coordinates: small and faint, tucked into the square corners (rank top-left, file bottom-right) so they
// never sit beside a piece. The position must be set here too, because these styles replace react-chessboard's.
const NOTATION_BASE: CSSProperties = {
  fontSize: '0.6875rem',
  lineHeight: 1,
  fontWeight: 500,
  userSelect: 'none',
};
const RANK_NOTATION: CSSProperties = {
  ...NOTATION_BASE,
  position: 'absolute',
  top: 2,
  left: 3,
};
const FILE_NOTATION: CSSProperties = {
  ...NOTATION_BASE,
  position: 'absolute',
  bottom: 2,
  right: 3,
};
const LIGHT_NOTATION = 'var(--color-board-notation-light)';
const DARK_NOTATION = 'var(--color-board-notation-dark)';

// Top-right corner of a square as a CSS position on the board, 40% of a square big (the glyph is 5cqw). The
// board's wrapper is the size container, so cqw is the board width. Orientation flips the files and ranks.
function badgePosition(square: string, orientation: 'white' | 'black'): CSSProperties {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const column = orientation === 'black' ? 7 - file : file;
  const row = orientation === 'black' ? rank : 7 - rank;
  return {
    left: `calc(${(column + 1) * 12.5}cqw - 5.5cqw)`,
    top: `calc(${row * 12.5}cqw + 0.5cqw)`,
  };
}

// chess.js rejects some positions (the empty vision board has no kings). Those have no moves to offer.
function movesFor(fen: string): string[] {
  try {
    return legalMoves(fen);
  } catch {
    return [];
  }
}

export function Board({
  fen,
  orientation = 'white',
  onMove,
  lastMove,
  arrows,
  onSquareClick,
  showCoordinates = true,
  highlight,
  sideNote = orientation === 'black',
  badge,
  wide = false,
}: Props) {
  const arrowColor = useBoardArrowColor();
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const legal = useMemo(() => movesFor(fen), [fen]);
  const placement = fen.split(' ')[0];

  // A promotion waits for the picker. The drop returns false, so the piece snaps back until a piece is chosen.
  function playMove(from: string, to: string): boolean {
    const promotions = legal
      .filter((m) => m.length === 5 && m.startsWith(from + to))
      .map((m) => m[4] as PromotionPiece);
    if (promotions.length > 0) {
      setPending({ from, to, pieces: promotions });
      return false;
    }
    return legal.includes(from + to) && onMove(from + to);
  }

  // A new position (after any move) cancels a promotion that was waiting.
  useEffect(() => setPending(null), [fen]);

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean {
    if (!targetSquare) return false;
    setSelected(null);
    return playMove(sourceSquare, targetSquare);
  }

  function handleSquareClick({ square }: SquareHandlerArgs): void {
    if (onSquareClick) {
      onSquareClick(square);
      return;
    }
    if (selected && square !== selected && playMove(selected, square)) {
      setSelected(null);
      return;
    }
    setSelected(legal.some((m) => m.startsWith(square)) ? square : null);
  }

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    const parsed = parseUci(lastMove);
    if (parsed) {
      squareStyles[parsed.from] = LAST_MOVE;
      squareStyles[parsed.to] = LAST_MOVE;
    }
  }
  if (highlight) squareStyles[highlight] = HIGHLIGHT;
  if (selected) {
    squareStyles[selected] = SELECTED;
    for (const m of legal) {
      if (m.startsWith(selected)) squareStyles[m.slice(2, 4)] = TARGET;
    }
  }

  const boardArrows: Arrow[] = (arrows ?? []).map((a) => ({
    startSquare: a.from,
    endSquare: a.to,
    color: a.color ?? arrowColor,
  }));

  return (
    <div className={`mx-auto w-full ${wide ? 'max-w-[640px]' : 'max-w-[560px]'}`}>
      {sideNote && <p className="mb-2 text-sm font-semibold text-subtle">You play Black</p>}
      <div className="relative @container">
        <Chessboard
          options={{
            id: 'chessclimb-board',
            animationDurationInMs: 180,
            position: placement,
            boardOrientation: orientation,
            lightSquareStyle: { backgroundColor: LIGHT },
            darkSquareStyle: { backgroundColor: DARK },
            squareStyles,
            arrows: boardArrows,
            onPieceDrop,
            onSquareClick: handleSquareClick,
            showNotation: showCoordinates,
            alphaNotationStyle: FILE_NOTATION,
            numericNotationStyle: RANK_NOTATION,
            darkSquareNotationStyle: { color: DARK_NOTATION },
            lightSquareNotationStyle: { color: LIGHT_NOTATION },
          }}
        />
        {badge && (
          <span className="pointer-events-none absolute z-10" style={badgePosition(badge.square, orientation)}>
            {badge.glyph}
          </span>
        )}
      </div>
      {pending && (
        <PromotionPicker
          pieces={pending.pieces}
          onPick={(piece) => {
            const { from, to } = pending;
            setPending(null);
            onMove(`${from}${to}${piece}`);
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
