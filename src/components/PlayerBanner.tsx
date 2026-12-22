import React from 'react';
import type { Color } from '../types/chess';

const PIECE_UNICODE: Record<string, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

interface PlayerBannerProps {
  name: string;
  elo?: number;
  color: Color;
  capturedPieces: string[];
  materialAdvantage: number; // positive means THIS player is ahead
  isTurn: boolean;
  accuracy?: number;
  estimatedRating?: number;
  isAnalyzing?: boolean;
}

export const PlayerBanner: React.FC<PlayerBannerProps> = ({
  name,
  elo,
  color,
  capturedPieces,
  materialAdvantage,
  isTurn,
  accuracy,
}) => {
  // Group identical captured pieces cleanly like Chess.com
  const order = ['q', 'r', 'b', 'n', 'p'];
  const sortedCaptured = [...capturedPieces].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b)
  );

  return (
    <div className="flex items-center justify-between gap-3 px-1 py-1.5 min-h-[42px]">
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Piece avatar tile */}
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-xl font-bold ring-1 ring-white/10 ${
            color === 'w'
              ? 'bg-[#e8e5dd] text-[#262421]'
              : 'bg-[#1a1917] text-[#e8e5dd]'
          }`}
        >
          {color === 'w' ? '♔' : '♚'}
        </div>

        <div className="min-w-0 flex flex-col">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-sm font-semibold text-[#f0eee9]">
              {name}
            </span>
            {elo ? (
              <span className="font-mono text-xs font-medium text-[#9a968f] shrink-0">
                ({elo})
              </span>
            ) : null}
            {isTurn && (
              <span
                className="h-2 w-2 rounded-full bg-[#81b64c] shrink-0"
                title="To move"
              />
            )}
          </div>

          {/* Captured pieces & material advantage */}
          <div className="flex items-center gap-1 min-h-[16px] leading-none">
            {sortedCaptured.length > 0 && (
              <div className="flex items-center text-[13px] tracking-[-2px] text-[#bdb9b0] pr-1">
                {sortedCaptured.map((p, idx) => (
                  <span key={`${p}-${idx}`} className={idx > 0 && sortedCaptured[idx - 1] !== p ? 'ml-1.5' : ''}>
                    {PIECE_UNICODE[p] || ''}
                  </span>
                ))}
              </div>
            )}
            {materialAdvantage > 0 && (
              <span className="font-mono text-[11px] font-semibold text-[#a8a49e]">
                +{materialAdvantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right side: compact accuracy pill once computed */}
      {typeof accuracy === 'number' && accuracy > 0 && (
        <div
          className={`shrink-0 rounded-md px-2.5 py-1 font-mono text-xs font-bold ring-1 ${
            color === 'w'
              ? 'bg-[#e8e5dd] text-[#262421] ring-white/20'
              : 'bg-[#171614] text-[#f0eee9] ring-white/15'
          }`}
          title={`${color === 'w' ? 'White' : 'Black'} Accuracy`}
        >
          {accuracy.toFixed(1)}%
        </div>
      )}
    </div>
  );
};
