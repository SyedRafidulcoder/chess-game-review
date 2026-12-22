import { Chess } from 'chess.js';
import type {
  Classification,
  ClassificationCounts,
  GameMeta,
  MoveAnalysis,
  MoveRecord,
  PlayerSummary,
  PositionEval,
  ReviewSummary,
  ScoreValue,
} from '../types/chess';
import { isBookMove, matchOpening } from '../data/openings';
import { PIECE_VALUES, getMaterialBalanceForColor, scoreToWinPct } from './chessHelpers';
import { generateCoachCommentary } from './coach';

/**
 * Computes per-move accuracy (0..100) using Chess.com's published exponential retention formula.
 */
export function moveAccuracyFromWinLoss(winPctLoss: number): number {
  const loss = Math.max(0, winPctLoss);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Checks whether `move` offers a real material sacrifice (hanging a piece or trading down materially
 * relative to the mover's balance immediately prior or via immediate opponent recapture).
 */
function detectSacrifice(move: MoveRecord, evalAfterWhite: ScoreValue): boolean {
  // Ignore pure pawn moves or king moves
  if (move.piece === 'p' || move.piece === 'k') return false;
  // Immediate checkmate isn't a sacrifice to analyze, it's just mate
  if (move.isCheckmate) return false;

  const movedValue = PIECE_VALUES[move.piece] ?? 0;
  const capturedValue = move.captured ? PIECE_VALUES[move.captured] ?? 0 : 0;

  // Did the player give up material immediately (e.g., Qxe5 where e5 is defended by pawn, or Bxf7+, Rxd7)?
  const fenAfter = move.fenAfter;
  try {
    const chessAfter = new Chess(fenAfter);
    const opponentMoves = chessAfter.moves({ verbose: true });
    const recaptures = opponentMoves.filter((m) => m.to === move.to);

    if (recaptures.length > 0) {
      // Find cheapest attacker that can take the moved piece
      let minAttackerVal = 99;
      for (const r of recaptures) {
        const val = r.piece === 'k' ? 10 : PIECE_VALUES[r.piece] ?? 9;
        if (val < minAttackerVal) minAttackerVal = val;
      }

      // A true sacrifice: the piece moved onto an attacked square where we lose >= 2 points of material
      // OR the piece is left completely hanging and worth >= 3
      const netImmediateDrop = movedValue - capturedValue;
      const isMaterialDrop =
        netImmediateDrop >= 2 &&
        (minAttackerVal <= movedValue || !chessAfter.isAttacked(move.to as never, move.color));

      if (isMaterialDrop) {
        const winPctAfter = scoreToWinPct(evalAfterWhite, move.color);
        if (winPctAfter >= 45) return true;
      }
    }

    // Also check if another valuable piece was left hanging on a different square intentionally
    const balBefore = getMaterialBalanceForColor(move.fenBefore, move.color);
    const balAfter = getMaterialBalanceForColor(move.fenAfter, move.color);
    if (balAfter <= balBefore - 2 && scoreToWinPct(evalAfterWhite, move.color) >= 50) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Detects whether the mover missed a forced mate that was available before their move.
 */
function detectMissedMate(evalBeforeWhite: ScoreValue, evalAfterWhite: ScoreValue, color: 'w' | 'b'): boolean {
  const mateBefore = evalBeforeWhite.mate;
  const mateAfter = evalAfterWhite.mate;

  if (color === 'w') {
    if (mateBefore !== null && mateBefore > 0 && (mateAfter === null || mateAfter <= 0)) {
      return true;
    }
  } else {
    if (mateBefore !== null && mateBefore < 0 && (mateAfter === null || mateAfter >= 0)) {
      return true;
    }
  }
  return false;
}

/**
 * Classifies a single move given the position evaluations BEFORE and AFTER the move.
 */
export function classifyMove(
  move: MoveRecord,
  evalBefore: PositionEval,
  evalAfter: PositionEval,
  sanHistoryUpToMove: string[],
  isOpeningPhase: boolean
): MoveAnalysis {
  const color = move.color;
  const isMateDelivered = move.isCheckmate;

  const effectiveScoreAfter: ScoreValue = isMateDelivered
    ? { cp: null, mate: color === 'w' ? 0 : 0 }
    : evalAfter.score;

  const winPctBefore = scoreToWinPct(evalBefore.score, color);
  const winPctAfter = isMateDelivered ? 100 : scoreToWinPct(effectiveScoreAfter, color);
  const winPctLoss = isMateDelivered ? 0 : Math.max(0, winPctBefore - winPctAfter);

  const isTopEngineMove =
    isMateDelivered ||
    (evalBefore.bestMove !== null && evalBefore.bestMove.toLowerCase() === move.uci.toLowerCase());

  // Compute gap between #1 engine line and #2 engine line for "Great Move" detection
  let secondBestWinPctGap = 0;
  if (evalBefore.lines.length >= 2) {
    const line1 = scoreToWinPct(evalBefore.lines[0].score, color);
    const line2 = scoreToWinPct(evalBefore.lines[1].score, color);
    secondBestWinPctGap = Math.max(0, line1 - line2);
  }

  const bookEntry = isOpeningPhase ? isBookMove(sanHistoryUpToMove) : null;
  const isMissedMate = detectMissedMate(evalBefore.score, evalAfter.score, color);
  const isSacrifice = detectSacrifice(move, evalAfter.score);

  let classification: Classification;

  if (bookEntry && winPctLoss < 6 && !isMissedMate) {
    classification = 'book';
  } else if (isMissedMate && !isMateDelivered) {
    // Missing a forced mate is always a Blunder per requirements
    classification = 'blunder';
  } else if (
    isSacrifice &&
    winPctLoss < 5 &&
    winPctAfter >= 48 &&
    (isTopEngineMove || secondBestWinPctGap >= 5 || winPctAfter >= 70)
  ) {
    classification = 'brilliant';
  } else if (
    isTopEngineMove &&
    secondBestWinPctGap >= 11 &&
    winPctBefore >= 20 &&
    winPctAfter >= 40
  ) {
    classification = 'great';
  } else if (isTopEngineMove || winPctLoss < 0.8) {
    classification = 'best';
  } else if (winPctLoss < 2.2) {
    classification = 'excellent';
  } else if (winPctLoss < 5) {
    classification = 'good';
  } else if (winPctLoss < 10) {
    classification = 'inaccuracy';
  } else if (winPctLoss < 20) {
    classification = 'mistake';
  } else {
    classification = 'blunder';
  }

  const accuracy =
    classification === 'book' || classification === 'brilliant' || classification === 'great'
      ? Math.max(96, moveAccuracyFromWinLoss(winPctLoss))
      : moveAccuracyFromWinLoss(winPctLoss);

  const openingMatch = matchOpening(sanHistoryUpToMove);
  const commentary = generateCoachCommentary({
    move,
    classification,
    winPctBefore,
    winPctAfter,
    winPctLoss,
    evalBefore: evalBefore.score,
    evalAfter: evalAfter.score,
    bestMoveUci: evalBefore.bestMove,
    bestMoveSan: evalBefore.bestMoveSan,
    isSacrifice,
    isMissedMate,
    openingName: bookEntry?.name || openingMatch?.name,
    openingEco: bookEntry?.eco || openingMatch?.eco,
    secondBestWinPctGap,
  });

  return {
    ply: move.ply,
    classification,
    winPctBefore,
    winPctAfter,
    winPctLoss,
    accuracy,
    evalBefore: evalBefore.score,
    evalAfter: isMateDelivered ? { cp: null, mate: color === 'w' ? 1 : -1 } : evalAfter.score,
    bestMoveUci: evalBefore.bestMove,
    bestMoveSan: evalBefore.bestMoveSan,
    secondBestWinPctGap,
    isSacrifice,
    isMissedMate,
    coachHeadline: commentary.headline,
    coachText: commentary.text,
    linesBefore: evalBefore.lines,
    linesAfter: evalAfter.lines,
    openingName: bookEntry?.name || openingMatch?.name,
    openingEco: bookEntry?.eco || openingMatch?.eco,
  };
}

function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

/**
 * Estimates a CAPS-style Game Rating from player accuracy and average opponent/base rating.
 */
function estimateGameRating(accuracy: number, ownElo?: number, oppElo?: number): number {
  const baseElo =
    ownElo && oppElo
      ? (ownElo + oppElo) / 2
      : ownElo || oppElo || 1500;

  // Map accuracy smoothly onto Chess.com-inspired performance rating curve
  // ~50% -> ~600, ~70% -> ~1150, ~80% -> ~1600, ~90% -> ~2200, ~96% -> ~2700, ~99% -> ~3000
  const accCurve = Math.max(
    400,
    Math.min(3100, 350 + Math.pow(Math.max(0, accuracy) / 100, 2.35) * 2650)
  );

  // Blend slightly with actual Elo context if available (like Chess.com's game rating estimate)
  const blended = ownElo || oppElo ? accCurve * 0.72 + baseElo * 0.28 : accCurve;
  return Math.round(blended / 25) * 25;
}

function summarizePlayer(
  analyses: MoveAnalysis[],
  ownElo?: number,
  oppElo?: number
): PlayerSummary {
  const counts = emptyCounts();
  if (analyses.length === 0) {
    return {
      accuracy: 0,
      estimatedRating: ownElo || 1500,
      counts,
      avgWinPctLoss: 0,
    };
  }

  let accSum = 0;
  let invAccSum = 0;
  let lossSum = 0;
  let nonBookCount = 0;

  for (const a of analyses) {
    counts[a.classification]++;
    if (a.classification !== 'book') {
      accSum += a.accuracy;
      invAccSum += 1 / Math.max(5, a.accuracy);
      lossSum += a.winPctLoss;
      nonBookCount++;
    }
  }

  if (nonBookCount === 0) {
    return {
      accuracy: 100,
      estimatedRating: estimateGameRating(99, ownElo, oppElo),
      counts,
      avgWinPctLoss: 0,
    };
  }

  // Blend arithmetic and harmonic mean (similar to Lichess / Chess.com volatility weighting)
  const arithMean = accSum / nonBookCount;
  const harmMean = nonBookCount / invAccSum;
  const accuracy = Number(((arithMean * 0.55 + harmMean * 0.45)).toFixed(1));
  const avgWinPctLoss = Number((lossSum / nonBookCount).toFixed(2));

  return {
    accuracy,
    estimatedRating: estimateGameRating(accuracy, ownElo, oppElo),
    counts,
    avgWinPctLoss,
  };
}

export function buildReviewSummary(
  moves: MoveRecord[],
  analyses: Map<number, MoveAnalysis>,
  meta: GameMeta
): ReviewSummary {
  const whiteMoves: MoveAnalysis[] = [];
  const blackMoves: MoveAnalysis[] = [];

  for (const move of moves) {
    const a = analyses.get(move.ply);
    if (!a) continue;
    if (move.color === 'w') whiteMoves.push(a);
    else blackMoves.push(a);
  }

  const openingMatch = matchOpening(moves.map((m) => m.san));
  const opening = openingMatch
    ? { eco: openingMatch.eco, name: openingMatch.name }
    : meta.eco || meta.opening
      ? { eco: meta.eco || '', name: meta.opening || '' }
      : undefined;

  return {
    white: summarizePlayer(whiteMoves, meta.whiteElo, meta.blackElo),
    black: summarizePlayer(blackMoves, meta.blackElo, meta.whiteElo),
    opening,
  };
}
