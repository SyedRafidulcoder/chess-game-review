import React from 'react';
import type { ScoreValue } from '../types/chess';
import { formatScore, scoreToWhiteWinPct } from '../utils/chessHelpers';

interface EvalBarProps {
  score: ScoreValue | null | undefined;
  flipped: boolean;
  height?: number | string;
}

export const EvalBar: React.FC<EvalBarProps> = ({ score, flipped, height = '100%' }) => {
  const effectiveScore: ScoreValue = score ?? { cp: 0, mate: null };
  const whiteWinPct = scoreToWhiteWinPct(effectiveScore);
  // Slightly soften extremes so both sides remain visible unless mate
  const visualWhitePct =
    effectiveScore.mate !== null
      ? effectiveScore.mate > 0
        ? 100
        : 0
      : Math.max(4, Math.min(96, whiteWinPct));

  const label = formatScore(effectiveScore);
  const whiteAdvantage =
    effectiveScore.mate !== null
      ? effectiveScore.mate > 0
      : (effectiveScore.cp ?? 0) >= 0;

  // When not flipped: White is at bottom, Black at top
  // When flipped: White is at top, Black at bottom
  const whiteAtBottom = !flipped;
  const labelOnWhite = whiteAdvantage;
  const showLabelAtBottom = whiteAtBottom ? labelOnWhite : !labelOnWhite;

  return (
    <div
      className="relative w-7 shrink-0 overflow-hidden rounded-sm bg-[#2b2926] ring-1 ring-white/10 select-none"
      style={{ height }}
      title={`Evaluation: ${label} (${whiteWinPct.toFixed(1)}% White win probability)`}
      aria-label={`Evaluation ${label}`}
    >
      {/* White portion */}
      <div
        className="eval-fill absolute left-0 right-0 bg-[#eeece6]"
        style={{
          height: `${visualWhitePct}%`,
          bottom: whiteAtBottom ? 0 : undefined,
          top: whiteAtBottom ? undefined : 0,
        }}
      />

      {/* Midline tick */}
      <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px bg-[#81b64c]/40" />

      {/* Score label */}
      <span
        className={`pointer-events-none absolute left-0 right-0 text-center font-mono text-[10px] font-bold leading-none tracking-tight ${
          showLabelAtBottom ? 'bottom-1.5' : 'top-1.5'
        } ${labelOnWhite ? 'text-[#262421]' : 'text-[#f0eee9]'}`}
      >
        {label.replace('+', '')}
      </span>
    </div>
  );
};
