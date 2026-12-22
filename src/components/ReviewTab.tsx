import React from 'react';
import { RotateCcw, SkipForward, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
  type GameMeta,
  type MoveAnalysis,
  type MoveRecord,
  type PositionEval,
  type ReviewSummary,
} from '../types/chess';
import { formatScore } from '../utils/chessHelpers';
import { ClassificationIcon } from './ClassificationIcon';
import { EvalChart } from './EvalChart';

interface ReviewTabProps {
  meta: GameMeta;
  moves: MoveRecord[];
  evaluations: Map<number, PositionEval>;
  analyses: Map<number, MoveAnalysis>;
  summary: ReviewSummary;
  currentPly: number;
  currentMove: MoveRecord | null;
  currentAnalysis: MoveAnalysis | null;
  onSelectPly: (ply: number) => void;
  isRetrying: boolean;
  retryFeedback: 'none' | 'correct' | 'wrong';
  onStartRetry: () => void;
  onCancelRetry: () => void;
  onNextMistake: () => void;
  isAnalyzing: boolean;
  hasMistakes: boolean;
}

export const ReviewTab: React.FC<ReviewTabProps> = ({
  meta,
  moves,
  evaluations,
  analyses,
  summary,
  currentPly,
  currentMove,
  currentAnalysis,
  onSelectPly,
  isRetrying,
  retryFeedback,
  onStartRetry,
  onCancelRetry,
  onNextMistake,
  isAnalyzing,
  hasMistakes,
}) => {
  const canRetry =
    !!currentAnalysis &&
    !!currentAnalysis.bestMoveUci &&
    ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(currentAnalysis.classification);

  const clsMeta = currentAnalysis
    ? CLASSIFICATION_META[currentAnalysis.classification]
    : null;

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {/* Simulated Plain-English Coach Box */}
      <div
        key={`${currentPly}-${isRetrying}-${retryFeedback}`}
        className="animate-coach-slide rounded-xl bg-[#302e2b] p-3.5 ring-1 ring-white/8"
      >
        <div className="flex items-start gap-3">
          {/* Coach Avatar */}
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#24221f] ring-1 ring-white/10">
            <Sparkles className="h-5 w-5 text-[#81b64c]" />
            {currentAnalysis && !isRetrying && (
              <div className="absolute -bottom-1 -right-1">
                <ClassificationIcon
                  classification={currentAnalysis.classification}
                  size={19}
                  withShadow
                />
              </div>
            )}
          </div>

          {/* Commentary Bubble */}
          <div className="min-w-0 flex-1">
            {isRetrying ? (
              <>
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#f0eee9]">
                  {retryFeedback === 'correct' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[#81b64c]" />
                      <span className="text-[#81b64c]">Nailed it!</span>
                    </>
                  ) : retryFeedback === 'wrong' ? (
                    <>
                      <AlertTriangle className="h-4 w-4 text-[#ffa459]" />
                      <span className="text-[#ffa459]">Give it another shot</span>
                    </>
                  ) : (
                    <span>Can you find the best move?</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#bdb9b0]">
                  {retryFeedback === 'correct'
                    ? `${currentAnalysis?.bestMoveSan} keeps the position on track (${formatScore(currentAnalysis?.evalBefore)}).`
                    : retryFeedback === 'wrong'
                      ? `That's not Stockfish's strongest reply here. Drag another piece on the board to try again!`
                      : `Instead of ${currentMove?.san}, make a move on the board to find the engine's top choice.`}
                </p>
              </>
            ) : currentAnalysis && currentMove ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    className="text-sm font-bold leading-tight"
                    style={{ color: clsMeta?.color ?? '#f0eee9' }}
                  >
                    {currentAnalysis.coachHeadline}
                  </h3>
                  <span className="rounded bg-[#22201d] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#d4d1ca]">
                    {formatScore(currentAnalysis.evalAfter)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#c9c6be]">
                  {currentAnalysis.coachText}
                </p>

                {currentAnalysis.bestMoveSan &&
                  currentAnalysis.bestMoveSan !== currentMove.san &&
                  ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(currentAnalysis.classification) && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#81b64c]/15 px-2 py-1 text-[11px] font-semibold text-[#a7d674] ring-1 ring-[#81b64c]/30">
                      <span>Best move:</span>
                      <span className="font-mono font-bold text-white">
                        {currentAnalysis.bestMoveSan}
                      </span>
                    </div>
                  )}
              </>
            ) : (
              <>
                <h3 className="text-sm font-bold text-[#f0eee9]">
                  {meta.isFenOnly
                    ? 'Position Analysis Mode'
                    : isAnalyzing
                      ? 'Analyzing every move locally…'
                      : currentPly === 0
                        ? 'Ready to review this game'
                        : `Move ${currentMove?.moveNumber}${currentMove?.color === 'w' ? '.' : '...'} ${currentMove?.san}`}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#a8a49e]">
                  {meta.isFenOnly
                    ? 'Inspect the top 3 Stockfish lines in the Engine tab or step through candidate moves.'
                    : summary.opening
                      ? `Opening: ${summary.opening.eco} — ${summary.opening.name}. Step forward with arrow keys or click any move.`
                      : 'Stockfish WASM is evaluating every ply in the background with MultiPV = 3. Navigate freely anytime!'}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Coach Action Buttons */}
        {(canRetry || hasMistakes || isRetrying) && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-white/8 pt-2.5">
            {isRetrying ? (
              <button
                onClick={onCancelRetry}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3c3a36] px-3 py-1.5 text-xs font-semibold text-[#eae8e3] transition hover:bg-[#4a4742] cursor-pointer"
              >
                {retryFeedback === 'correct' ? 'Back to Review' : 'Show Solution'}
              </button>
            ) : (
              <>
                {canRetry && (
                  <button
                    onClick={onStartRetry}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#81b64c] px-3 py-1.5 text-xs font-bold text-[#141d0b] transition hover:bg-[#93c95c] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Mistake
                  </button>
                )}
                {hasMistakes && (
                  <button
                    onClick={onNextMistake}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#3c3a36] px-3 py-1.5 text-xs font-semibold text-[#eae8e3] transition hover:bg-[#4a4742] cursor-pointer"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Next Mistake
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Live Evaluation Graph */}
      <div>
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9a968f]">
            Advantage Graph
          </span>
          <span className="text-[10px] text-[#76726c]">Click any point to jump</span>
        </div>
        <EvalChart
          moves={moves}
          evaluations={evaluations}
          analyses={analyses}
          currentPly={currentPly}
          onSelectPly={onSelectPly}
        />
      </div>

      {/* Accuracy & Estimated Game Rating Card */}
      <div className="rounded-xl bg-[#302e2b] p-3.5 ring-1 ring-white/8">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9a968f]">
            Game Summary
          </span>
          {summary.opening && (
            <span
              className="max-w-[200px] truncate rounded bg-[#22201d] px-2 py-0.5 text-[10px] font-medium text-[#c9c6be]"
              title={`${summary.opening.eco} ${summary.opening.name}`}
            >
              {summary.opening.eco} · {summary.opening.name}
            </span>
          )}
        </div>

        {/* Accuracy row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex flex-col items-center rounded-lg bg-[#eceae4] py-2.5 text-[#1f1e1b] shadow-inner">
            <span className="font-mono text-2xl font-extrabold leading-none">
              {analyses.size > 0 ? summary.white.accuracy.toFixed(1) : '—'}
            </span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#5a5650]">
              White Accuracy
            </span>
          </div>

          <span className="text-[10px] font-bold uppercase text-[#76726c]">vs</span>

          <div className="flex flex-col items-center rounded-lg bg-[#191816] py-2.5 text-[#f0eee9] ring-1 ring-white/10">
            <span className="font-mono text-2xl font-extrabold leading-none">
              {analyses.size > 0 ? summary.black.accuracy.toFixed(1) : '—'}
            </span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#9a968f]">
              Black Accuracy
            </span>
          </div>
        </div>

        {/* CAPS-style Game Rating row */}
        <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg bg-[#252320] px-3 py-2">
          <div className="text-center font-mono text-sm font-bold text-[#eceae4]">
            {analyses.size > 0 ? summary.white.estimatedRating : '—'}
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8d8982]">
            Game Rating
          </span>
          <div className="text-center font-mono text-sm font-bold text-[#eceae4]">
            {analyses.size > 0 ? summary.black.estimatedRating : '—'}
          </div>
        </div>

        {/* Classification breakdown table */}
        <div className="mt-3 divide-y divide-white/5">
          {CLASSIFICATION_ORDER.map((cls) => {
            const cm = CLASSIFICATION_META[cls];
            const wCount = summary.white.counts[cls];
            const bCount = summary.black.counts[cls];
            const dimmed = wCount === 0 && bCount === 0;

            const jump = (color: 'w' | 'b') => {
              const plies = moves
                .filter((m) => m.color === color && analyses.get(m.ply)?.classification === cls)
                .map((m) => m.ply);
              if (plies.length) onSelectPly(plies.find((p) => p > currentPly) ?? plies[0]);
            };
            const count = (color: 'w' | 'b', n: number) => (
              <button
                type="button"
                disabled={!n}
                onClick={() => jump(color)}
                aria-label={`Show ${color === 'w' ? 'White' : 'Black'}'s ${cm.label} moves`}
                className="rounded-md py-1.5 font-mono font-bold enabled:cursor-pointer enabled:hover:bg-white/10 enabled:active:bg-white/20"
                style={{ color: n ? cm.color : '#8d8982' }}
              >
                {n}
              </button>
            );

            return (
              <div
                key={cls}
                title={cm.description}
                className={`grid grid-cols-[1fr_auto_1fr] items-center py-0.5 text-xs ${
                  dimmed ? 'opacity-45' : ''
                }`}
              >
                {count('w', wCount)}
                <div className="flex w-32 items-center justify-center gap-1.5">
                  <ClassificationIcon classification={cls} size={18} />
                  <span className="text-[11px] font-medium text-[#d4d1ca]">{cm.label}</span>
                </div>
                {count('b', bCount)}
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-center text-[11px] text-[#8d8982]">Tap a number to step through those moves.</p>
      </div>
    </div>
  );
};
