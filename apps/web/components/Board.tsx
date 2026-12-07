'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { Chessboard, type Arrow, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard';
import { legalMoves, parseUci } from '@/lib/chess';

export type BoardArrow = { from: string; to: string; color?: string };

type Props = {
  fen: string;
  orientation?: 'white' | 'black';
  // Called only with legal UCI moves. Returns false if the caller rejects the move.
  onMove: (uci: string) => boolean;
  lastMove?: string | null;
  arrows?: BoardArrow[];
};

const LIGHT = '#eedfc4';
const DARK = '#b08862';
const LAST_MOVE = { backgroundColor: 'rgba(246, 230, 110, 0.55)' };
const TARGET = { background: 'radial-gradient(circle, rgba(0,0,0,0.28) 22%, transparent 24%)' };
const SELECTED = { backgroundColor: 'rgba(20, 85, 30, 0.45)' };

// Promotions always take a queen here: react-chessboard v5 has no promotion dialog.
// ponytail: auto-queen, add a piece picker if underpromotion puzzles matter.
function pickUci(legal: string[], from: string, to: string): string | undefined {
  return legal.find((m) => m.startsWith(from + to) && (m.length === 4 || m[4] === 'q'));
}

export function Board({ fen, orientation = 'white', onMove, lastMove, arrows }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const legal = useMemo(() => legalMoves(fen), [fen]);
  const placement = fen.split(' ')[0];

  function tryMove(from: string, to: string): boolean {
    const uci = pickUci(legal, from, to);
    return uci !== undefined && onMove(uci);
  }

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean {
    if (!targetSquare) return false;
    setSelected(null);
    return tryMove(sourceSquare, targetSquare);
  }

  function onSquareClick({ square }: SquareHandlerArgs): void {
    if (selected && square !== selected && tryMove(selected, square)) {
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
  if (selected) {
    squareStyles[selected] = SELECTED;
    for (const m of legal) {
      if (m.startsWith(selected)) squareStyles[m.slice(2, 4)] = TARGET;
    }
  }

  const boardArrows: Arrow[] = (arrows ?? []).map((a) => ({
    startSquare: a.from,
    endSquare: a.to,
    color: a.color ?? 'rgba(240, 180, 60, 0.9)',
  }));

  return (
    <div className="mx-auto w-full max-w-[560px]">
      <Chessboard
        options={{
          id: 'chessclimb-board',
          position: placement,
          boardOrientation: orientation,
          lightSquareStyle: { backgroundColor: LIGHT },
          darkSquareStyle: { backgroundColor: DARK },
          squareStyles,
          arrows: boardArrows,
          onPieceDrop,
          onSquareClick,
        }}
      />
    </div>
  );
}
