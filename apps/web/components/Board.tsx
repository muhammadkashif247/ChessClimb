'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Chessboard, type Arrow, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard';
import { legalMoves, parseUci, type PromotionPiece } from '@/lib/chess';
import { PromotionPicker } from './PromotionPicker';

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
};

type Pending = { from: string; to: string; pieces: PromotionPiece[] };

const LIGHT = '#f3e7d3';
const DARK = '#7fa88a';
const LAST_MOVE = { backgroundColor: 'rgb(255 194 51 / 0.45)' };
const TARGET = { background: 'radial-gradient(circle, rgba(0,0,0,0.28) 22%, transparent 24%)' };
const SELECTED = { backgroundColor: 'rgb(34 197 94 / 0.35)' };
const HIGHLIGHT = { backgroundColor: 'rgb(25 113 194 / 0.4)' };
// Coordinates: bigger and bold in the page ink, readable on both square colours.
const NOTATION: CSSProperties = { color: '#2B2A33', fontSize: '0.95rem', fontWeight: 800 };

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
}: Props) {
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
    color: a.color ?? 'rgb(255 194 51 / 0.9)',
  }));

  return (
    <div className="mx-auto w-full max-w-[560px]">
      {sideNote && <p className="mb-2 text-sm font-semibold text-subtle">You play Black</p>}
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
          alphaNotationStyle: NOTATION,
          numericNotationStyle: NOTATION,
          darkSquareNotationStyle: NOTATION,
          lightSquareNotationStyle: NOTATION,
        }}
      />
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
