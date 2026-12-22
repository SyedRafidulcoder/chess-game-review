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
import { PIECE_VALUES, scoreToWinPct } from './chessHelpers';
import { generateCoachCommentary } from './coach';

/**
 * Computes per-move accuracy (0..100) using Chess.com's published exponential retention formula.
 */
export function moveAccuracyFromWinLoss(winPctLoss: number): number {
  const loss = Math.max(0, winPctLoss);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/** Material the side to move can win by capturing on `square` (static exchange). */
function exchangeGain(chess: Chess, square: string): number {
  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.to === square && m.captured)
    .sort((x, y) => (PIECE_VALUES[x.piece] || 10) - (PIECE_VALUES[y.piece] || 10));
  if (!captures.length) return 0;
  const m = captures[0];
  chess.move(m);
  const gain = (PIECE_VALUES[m.captured!] ?? 0) - exchangeGain(chess, square);
  chess.undo();
  return Math.max(0, gain);
}

/** Most material each of `color`'s pieces (not pawns or king) can lose, by square. */
function hangingPieces(fen: string, color: 'w' | 'b'): Map<string, number> {
  const result = new Map<string, number>();
  try {
    const parts = fen.split(' ');
    const opponent = color === 'w' ? 'b' : 'w';
    if (parts[1] !== opponent) {
      parts[1] = opponent;
      parts[3] = '-';
    }
    const chess = new Chess(parts.join(' '));
    for (const piece of chess.board().flat()) {
      if (!piece || piece.color !== color || piece.type === 'p' || piece.type === 'k') continue;
      const gain = exchangeGain(chess, piece.square);
      if (gain > 0) result.set(piece.square, gain);
    }
  } catch {
    // Flipping the turn is illegal when in check: treat as nothing hanging.
  }
  return result;
}

/** A piece sacrifice: the move newly offers a piece for at least 2 points less than it gets. */
function detectSacrifice(move: MoveRecord): boolean {
  if (move.isCheckmate || move.promotion) return false;
  const captured = move.captured ? PIECE_VALUES[move.captured] ?? 0 : 0;
  const before = hangingPieces(move.fenBefore, move.color);
  for (const [square, loss] of hangingPieces(move.fenAfter, move.color)) {
    const isNew = square === move.to || !before.has(square);
    if (isNew && loss - captured >= 2) return true;
  }
  return false;
}

function isTricky(move: MoveRecord, after: PositionEval, sacrifice: boolean, winPct: number): boolean {
  const [first, second] = after.lines;
  if (!first || !second || winPct < 25) return false;
  const them = move.color === 'w' ? 'b' : 'w';
  const onlyReply = scoreToWinPct(first.score, them) - scoreToWinPct(second.score, them) >= 15;
  const threat = sacrifice || move.isCheck || hangingPieces(move.fenAfter, them).size > 0;
  // a plain recapture is not hard to find
  const obvious = !sacrifice && after.bestMove?.slice(2, 4) === move.uci.slice(2, 4);
  return onlyReply && threat && !obvious;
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
  isOpeningPhase: boolean,
  previous?: { move: MoveRecord; analysis: MoveAnalysis }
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
  const isSacrifice = detectSacrifice(move);

  // Chess.com "Expected Points" bands, with winning chances on a 0..100 scale.
  const nearlyBest = isTopEngineMove || winPctLoss <= 2;
  const second = evalBefore.lines[1] ? scoreToWinPct(evalBefore.lines[1].score, color) : null;
  // 0 = losing, 1 = equal, 2 = winning
  const outcome = (w: number) => (w >= 70 ? 2 : w > 30 ? 1 : 0);
  const isRecapture = !!previous && !!move.captured && !!previous.move.captured && previous.move.to === move.to;
  const onlyGoodMove =
    second !== null &&
    secondBestWinPctGap >= 10 &&
    (outcome(winPctBefore) > outcome(second) || secondBestWinPctGap >= 20);
  // Miss: the opponent slipped, and this move gives the chance back without making things
  // much worse than before their error. A lost forced mate also counts if still not worse.
  const gaveBackChance =
    !!previous &&
    previous.analysis.winPctLoss >= 10 &&
    winPctBefore >= 60 &&
    winPctAfter >= 100 - previous.analysis.winPctBefore - 10;

  let classification: Classification;

  if (isMateDelivered) {
    classification = 'best';
  } else if (bookEntry && winPctLoss <= 5 && !isMissedMate) {
    classification = 'book';
  } else if (
    isSacrifice &&
    nearlyBest &&
    winPctAfter >= 45 &&
    (second === null || second < 95) // not already completely winning without it
  ) {
    classification = 'brilliant';
  } else if (isTopEngineMove && onlyGoodMove && !isRecapture) {
    classification = 'great';
  } else if (isTopEngineMove || winPctLoss <= 0.2) {
    classification = 'best';
  } else if ((isMissedMate && winPctAfter >= 50) || (winPctLoss > 10 && gaveBackChance)) {
    classification = 'miss';
  } else if (winPctLoss > 2 && winPctLoss <= 10 && isTricky(move, evalAfter, isSacrifice, winPctAfter)) {
    classification = 'tricky';
  } else if (winPctLoss <= 2) {
    classification = 'excellent';
  } else if (winPctLoss <= 5) {
    classification = 'good';
  } else if (winPctLoss <= 10) {
    classification = 'inaccuracy';
  } else if (winPctLoss <= 20) {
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
    tricky: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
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
