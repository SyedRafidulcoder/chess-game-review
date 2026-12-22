import { MoveFx } from './MoveFx';
import React, { useMemo } from 'react';
import { Chessboard, type Arrow, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard';
import {
  BOARD_THEMES,
  CLASSIFICATION_META,
  type BoardThemeId,
  type EngineLine,
  type MoveAnalysis,
  type MoveRecord,
} from '../types/chess';
import { getCheckedKingSquare } from '../utils/chessHelpers';
import { ClassificationIcon } from './ClassificationIcon';

interface BoardAreaProps {
  fen: string;
  lastMove: MoveRecord | null;
  currentAnalysis: MoveAnalysis | null;
  flipped: boolean;
  themeId: BoardThemeId;
  showTop3Arrows: boolean;
  activeEngineLines: EngineLine[];
  hoveredPreviewArrow: { from: string; to: string } | null;
  isRetrying: boolean;
  retryFeedback: 'none' | 'correct' | 'wrong';
  onRetryDrop: (source: string, target: string) => boolean;
  selectedSquare: string | null;
  onSquareClick?: (square: string) => void;
  isPreviewingLine: boolean;
}

export const BoardArea: React.FC<BoardAreaProps> = ({
  fen,
  lastMove,
  currentAnalysis,
  flipped,
  themeId,
  showTop3Arrows,
  activeEngineLines,
  hoveredPreviewArrow,
  isRetrying,
  retryFeedback,
  onRetryDrop,
  selectedSquare,
  onSquareClick,
  isPreviewingLine,
}) => {
  const theme = BOARD_THEMES[themeId];
  const checkedKingSq = useMemo(() => getCheckedKingSquare(fen), [fen]);

  // Build arrows array
  const arrows = useMemo<Arrow[]>(() => {
    const list: Arrow[] = [];

    // Hovered PV line preview takes top visual priority
    if (hoveredPreviewArrow) {
      list.push({
        startSquare: hoveredPreviewArrow.from,
        endSquare: hoveredPreviewArrow.to,
        color: 'rgba(27, 172, 166, 0.92)',
      });
      return list;
    }

    if (isRetrying && retryFeedback !== 'correct') {
      // Hide spoiler arrow while user is trying to find the best move
      return list;
    }

    // Top 3 Engine Lines overlay toggle
    if (showTop3Arrows && activeEngineLines.length > 0) {
      const colors = [
        'rgba(129, 182, 76, 0.88)', // #1 green
        'rgba(92, 139, 176, 0.72)', // #2 blue
        'rgba(168, 136, 101, 0.60)', // #3 warm sand
      ];
      activeEngineLines.slice(0, 3).forEach((line, idx) => {
        const uci = line.pv[0];
        if (uci && uci.length >= 4) {
          list.push({
            startSquare: uci.slice(0, 2),
            endSquare: uci.slice(2, 4),
            color: colors[idx],
          });
        }
      });
      return list;
    }

    // Automatic Best Move arrow on Inaccuracy, Mistake, or Blunder
    if (
      !isPreviewingLine &&
      currentAnalysis &&
      (currentAnalysis.classification === 'inaccuracy' ||
        currentAnalysis.classification === 'mistake' ||
        currentAnalysis.classification === 'miss' ||
        currentAnalysis.classification === 'blunder') &&
      currentAnalysis.bestMoveUci &&
      currentAnalysis.bestMoveUci.length >= 4
    ) {
      list.push({
        startSquare: currentAnalysis.bestMoveUci.slice(0, 2),
        endSquare: currentAnalysis.bestMoveUci.slice(2, 4),
        color: 'rgba(129, 182, 76, 0.92)',
      });
    }

    return list;
  }, [
    hoveredPreviewArrow,
    isRetrying,
    retryFeedback,
    showTop3Arrows,
    activeEngineLines,
    isPreviewingLine,
    currentAnalysis,
  ]);

  // Square highlights (last move, selected square, retry feedback)
  const squareStyles = useMemo<Record<string, React.CSSProperties>>(() => {
    const styles: Record<string, React.CSSProperties> = {};

    const isLightSquare = (sq: string) => {
      const file = sq.charCodeAt(0) - 97;
      const rank = parseInt(sq[1], 10) - 1;
      return (file + rank) % 2 === 1;
    };

    if (!isPreviewingLine && lastMove && !isRetrying) {
      const clsColor = currentAnalysis
        ? CLASSIFICATION_META[currentAnalysis.classification].color
        : null;

      // Subtle tint for mistakes/blunders/brilliant, standard yellow/green for normal moves
      const highlightFrom = isLightSquare(lastMove.from)
        ? theme.lastMoveLight
        : theme.lastMoveDark;
      const highlightTo = isLightSquare(lastMove.to)
        ? theme.lastMoveLight
        : theme.lastMoveDark;

      styles[lastMove.from] = { backgroundColor: highlightFrom };
      styles[lastMove.to] = {
        backgroundColor:
          clsColor &&
          ['brilliant', 'great', 'tricky', 'blunder', 'mistake', 'miss'].includes(currentAnalysis!.classification)
            ? `${clsColor}66`
            : highlightTo,
      };
    }

    if (selectedSquare) {
      styles[selectedSquare] = {
        ...(styles[selectedSquare] || {}),
        boxShadow: 'inset 0 0 0 3px rgba(129, 182, 76, 0.9)',
      };
    }

    return styles;
  }, [isPreviewingLine, lastMove, isRetrying, currentAnalysis, theme, selectedSquare]);

  // Destination square badge overlay via react-chessboard v5 squareRenderer
  const badgeSquare =
    !isPreviewingLine && !isRetrying && lastMove && currentAnalysis ? lastMove.to : null;

  return (
    <div className="relative w-full aspect-square rounded-md overflow-hidden shadow-2xl ring-1 ring-white/10">
      <Chessboard
        options={{
          id: 'game-review-board',
          position: fen,
          boardOrientation: flipped ? 'black' : 'white',
          darkSquareStyle: { backgroundColor: theme.dark },
          lightSquareStyle: { backgroundColor: theme.light },
          darkSquareNotationStyle: { color: theme.light, fontWeight: 700, fontSize: '10px' },
          lightSquareNotationStyle: { color: theme.dark, fontWeight: 700, fontSize: '10px' },
          squareStyles,
          arrows,
          arrowOptions: {
            colors: {
              default: 'rgba(129, 182, 76, 0.9)',
              shift: 'rgba(92, 139, 176, 0.78)',
              ctrl: 'rgba(168, 136, 101, 0.65)',
              alt: 'rgba(247, 198, 49, 0.8)',
              meta: 'rgba(250, 65, 45, 0.8)',
            },
            color: 'rgba(129, 182, 76, 0.9)',
            secondaryColor: 'rgba(92, 139, 176, 0.78)',
            tertiaryColor: 'rgba(168, 136, 101, 0.65)',
            arrowLengthReducerDenominator: 8,
            sameTargetArrowLengthReducerDenominator: 4,
            arrowWidthDenominator: 5.5,
            activeArrowWidthMultiplier: 1.15,
            opacity: 0.92,
            activeOpacity: 1,
            arrowStartOffset: 0,
          },
          showNotation: true,
          showAnimations: true,
          animationDurationInMs: document.documentElement.dataset.motion === 'off' ? 0 : 260,
          allowDragging: isRetrying,
          allowDrawingArrows: true,
          onPieceDrop: ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
            if (!isRetrying || !targetSquare) return false;
            return onRetryDrop(sourceSquare, targetSquare);
          },
          onSquareClick: ({ square }: SquareHandlerArgs) => {
            onSquareClick?.(square);
          },
          squareRenderer: ({ square, children }) => {
            const isChecked = square === checkedKingSq;
            const showBadge = square === badgeSquare && currentAnalysis;

            return (
              <div
                className="relative flex h-full w-full items-center justify-center"
                data-square={square}
              >
                {isChecked && (
                  <div className="check-square-glow pointer-events-none absolute inset-0 z-0" />
                )}
                <div className="relative z-10 h-full w-full">{children}</div>
                {showBadge && <MoveFx key={`fx-${lastMove!.ply}-${currentAnalysis.classification}`} kind={currentAnalysis.classification} />}
                {showBadge && (
                  <div
                    key={`${lastMove!.ply}-${currentAnalysis.classification}`}
                    className="animate-badge-pop pointer-events-none absolute right-[2%] top-[2%] z-20"
                    title={`${CLASSIFICATION_META[currentAnalysis.classification].label}: ${currentAnalysis.coachHeadline}`}
                  >
                    <ClassificationIcon
                      classification={currentAnalysis.classification}
                      size={22}
                      withShadow
                    />
                  </div>
                )}
              </div>
            );
          },
        }}
      />

      {/* Preview line indicator banner */}
      {isPreviewingLine && (
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-30 -translate-x-1/2 rounded-full bg-[#1baca6]/95 px-3 py-1 text-[11px] font-bold text-white shadow-lg ring-1 ring-white/25">
          Previewing Engine Line
        </div>
      )}

      {/* Retry mode overlay badge */}
      {isRetrying && (
        <div
          className={`pointer-events-none absolute left-1/2 top-2.5 z-30 -translate-x-1/2 rounded-full px-3.5 py-1 text-xs font-bold shadow-lg ring-1 ring-white/20 ${
            retryFeedback === 'correct'
              ? 'bg-[#81b64c] text-white'
              : retryFeedback === 'wrong'
                ? 'bg-[#fa412d] text-white'
                : 'bg-[#262421]/95 text-[#f0eee9]'
          }`}
        >
          {retryFeedback === 'correct'
            ? 'Correct! You found the best move!'
            : retryFeedback === 'wrong'
              ? 'Not quite — try another move!'
              : 'Find the best move!'}
        </div>
      )}
    </div>
  );
};
