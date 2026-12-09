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

const LIGHT = '#e8ecef';
const DARK = '#8ca2ad';
const LAST_MOVE = { backgroundColor: 'rgb(22 101 52 / 0.22)' };
const TARGET = { background: 'radial-gradient(circle, rgba(0,0,0,0.28) 22%, transparent 24%)' };
const SELECTED = { backgroundColor: 'rgb(22 101 52 / 0.35)' };
const HIGHLIGHT = { backgroundColor: 'rgb(37 99 235 / 0.35)' };
// Coordinates: small and faint, tucked into the square corners (rank top-left, file bottom-right) so they
// never sit beside a piece. The position must be set here too, because these styles replace react-chessboard's.
const NOTATION_BASE: CSSProperties = { fontSize: '0.6875rem', lineHeight: 1, fontWeight: 500, userSelect: 'none' };
const RANK_NOTATION: CSSProperties = { ...NOTATION_BASE, position: 'absolute', top: 2, left: 3 };
const FILE_NOTATION: CSSProperties = { ...NOTATION_BASE, position: 'absolute', bottom: 2, right: 3 };
const LIGHT_NOTATION = '#64748b';
const DARK_NOTATION = '#334155';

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
    color: a.color ?? 'rgb(22 101 52 / 0.85)',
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
          alphaNotationStyle: FILE_NOTATION,
          numericNotationStyle: RANK_NOTATION,
          darkSquareNotationStyle: { color: DARK_NOTATION },
          lightSquareNotationStyle: { color: LIGHT_NOTATION },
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
