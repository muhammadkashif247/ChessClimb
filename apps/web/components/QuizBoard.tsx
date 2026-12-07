'use client';

import { useState } from 'react';
import { Board } from './Board';
import { MarkdownLite } from './MarkdownLite';
import { applyUci, sideToMove, uciToSan } from '@/lib/chess';
import type { LessonDetail } from '@/lib/types';

type Item = LessonDetail['quiz'][number];

type Props = {
  item: Item;
  number: number;
  onAnswer: (correct: boolean) => void;
};

// One quiz position. The user's first move decides it: correct when it matches solution_uci[0].
export function QuizBoard({ item, number, onAnswer }: Props) {
  const [played, setPlayed] = useState<string | null>(null);
  const correct = played !== null && played === item.solution_uci[0];
  const boardFen = played ? (applyUci(item.fen, played) ?? item.fen) : item.fen;
  const bestSan = uciToSan(item.fen, item.solution_uci[0] ?? '');

  function onMove(uci: string): boolean {
    if (played !== null) return false;
    setPlayed(uci);
    onAnswer(uci === item.solution_uci[0]);
    return true;
  }

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Board fen={boardFen} orientation={sideToMove(item.fen)} onMove={onMove} />
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-subtle">Position {number}</p>
        <p className="text-lg font-semibold">{item.prompt}</p>
        {played === null && <p className="text-subtle">Play your move on the board.</p>}
        {played !== null && (
          <p role="status" className="font-semibold">
            {correct ? 'Correct.' : `Not the best move. The best move was ${bestSan ?? 'shown in the explanation'}.`}
          </p>
        )}
        {played !== null && <MarkdownLite source={item.explanation} />}
      </div>
    </div>
  );
}
