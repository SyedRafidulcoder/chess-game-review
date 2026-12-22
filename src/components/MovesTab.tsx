import React, { useEffect, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER, type Classification, type MoveAnalysis, type MoveRecord, type ReviewSummary } from '../types/chess';
import { formatScore } from '../utils/chessHelpers';
import { ClassificationIcon } from './ClassificationIcon';

interface MovesTabProps {
  moves: MoveRecord[];
  analyses: Map<number, MoveAnalysis>;
  currentPly: number;
  summary: ReviewSummary;
  onSelectPly: (ply: number) => void;
}

export const MovesTab: React.FC<MovesTabProps> = ({
  moves,
  analyses,
  currentPly,
  summary,
  onSelectPly,
}) => {
  const activeRowRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [currentPly]);

  const [filter, setFilter] = useState<Classification | null>(null);
  const present = CLASSIFICATION_ORDER.filter((c) => [...analyses.values()].some((a) => a.classification === c));
  const active = filter && present.includes(filter) ? filter : null;

  // Pair moves into full-move rows
  const rows: Array<{ moveNumber: number; white?: MoveRecord; black?: MoveRecord }> = [];
  for (const move of moves) {
    let row = rows[rows.length - 1];
    if (!row || row.moveNumber !== move.moveNumber) {
      row = { moveNumber: move.moveNumber };
      rows.push(row);
    }
    if (move.color === 'w') row.white = move;
    else row.black = move;
  }

  const renderMoveCell = (move: MoveRecord | undefined) => {
    if (!move) return <div className="flex-1" />;
    const analysis = analyses.get(move.ply);
    const isActive = currentPly === move.ply;

    return (
      <button
        ref={isActive ? activeRowRef : null}
        onClick={() => onSelectPly(move.ply)}
        className={`${active && analysis?.classification !== active ? 'opacity-25' : ''} flex flex-1 items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-left transition cursor-pointer ${
          isActive
            ? 'bg-[#46433e] text-white ring-1 ring-[#81b64c]/60'
            : 'text-[#dedbd4] hover:bg-[#35332f]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {analysis ? (
            <ClassificationIcon
              classification={analysis.classification}
              size={16}
              className="shrink-0"
            />
          ) : (
            <span className="h-4 w-4 shrink-0" />
          )}
          <span className="truncate font-mono text-[13px] font-semibold">
            {move.san}
          </span>
        </div>
        {analysis && (
          <span className="shrink-0 font-mono text-[10px] text-[#9a968f]">
            {formatScore(analysis.evalAfter)}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-2 pb-4">
      {summary.opening && (
        <div className="flex items-center gap-2 rounded-lg bg-[#302e2b] px-3 py-2 ring-1 ring-white/5">
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#a88865]" />
          <div className="min-w-0 truncate text-xs text-[#d4d1ca]">
            {summary.opening.eco && (
              <span className="mr-1.5 font-mono font-bold text-[#a88865]">
                {summary.opening.eco}
              </span>
            )}
            <span>{summary.opening.name}</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {present.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={active === c}
            onClick={() => {
              setFilter(active === c ? null : c);
              const first = [...analyses.values()].find((a) => a.classification === c);
              if (active !== c && first) onSelectPly(first.ply);
            }}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${active === c ? 'bg-[#46433e] ring-1 ring-white/40' : 'bg-[#302e2b]'}`}
          >
            <ClassificationIcon classification={c} size={14} />
            {CLASSIFICATION_META[c].label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="flex h-32 items-center justify-center rounded-lg bg-[#302e2b] text-xs text-[#8d8982]">
          No moves yet — import a PGN or Chess.com game to begin.
        </div>
      ) : (
        <div className="rounded-xl bg-[#201f1c] p-1.5 ring-1 ring-white/5">
          {rows.map((row, idx) => (
            <div
              key={row.moveNumber}
              className={`grid grid-cols-[32px_1fr_1fr] items-center gap-1 rounded-md px-1 py-0.5 ${
                idx % 2 === 1 ? 'bg-white/[0.02]' : ''
              }`}
            >
              <span className="select-none text-center font-mono text-xs font-medium text-[#76726c]">
                {row.moveNumber}.
              </span>
              {renderMoveCell(row.white)}
              {renderMoveCell(row.black)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
