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
};

type Pending = { from: string; to: string; pieces: PromotionPiece[] };

const LIGHT = '#f3e7d3';
const DARK = '#7fa88a';
const LAST_MOVE = { backgroundColor: 'rgb(255 194 51 / 0.45)' };
const TARGET = { background: 'radial-gradient(circle, rgba(0,0,0,0.28) 22%, transparent 24%)' };
const SELECTED = { backgroundColor: 'rgb(34 197 94 / 0.35)' };

export function Board({ fen, orientation = 'white', onMove, lastMove, arrows }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const legal = useMemo(() => legalMoves(fen), [fen]);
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

  function onSquareClick({ square }: SquareHandlerArgs): void {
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
          onSquareClick,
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
