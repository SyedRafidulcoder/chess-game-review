import { Chess } from 'chess.js';
import type { Classification, MoveRecord, ScoreValue } from '../types/chess';
import { PIECE_VALUES, formatScore } from './chessHelpers';

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

interface CoachInput {
  move: MoveRecord;
  classification: Classification;
  winPctBefore: number;
  winPctAfter: number;
  winPctLoss: number;
  evalBefore: ScoreValue;
  evalAfter: ScoreValue;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  isSacrifice: boolean;
  isMissedMate: boolean;
  openingName?: string;
  openingEco?: string;
  secondBestWinPctGap: number;
}

/**
 * Inspects the position after the move to detect hanging pieces or forks/threats.
 */
function findHangingPiece(fenAfter: string, moverColor: 'w' | 'b'): string | null {
  try {
    const chess = new Chess(fenAfter);
    const opponent = moverColor === 'w' ? 'b' : 'w';
    const board = chess.board();

    let worstHanging: { piece: string; square: string; value: number } | null = null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (!sq || sq.color !== moverColor || sq.type === 'k' || sq.type === 'p') continue;
        const val = PIECE_VALUES[sq.type] ?? 0;
        const attackedByOpp = chess.isAttacked(sq.square as never, opponent);
        const defendedBySelf = chess.isAttacked(sq.square as never, moverColor);

        if (attackedByOpp && !defendedBySelf) {
          if (!worstHanging || val > worstHanging.value) {
            worstHanging = { piece: PIECE_NAMES[sq.type], square: sq.square, value: val };
          }
        }
      }
    }

    if (worstHanging) {
      return `your ${worstHanging.piece} on ${worstHanging.square}`;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Checks if a piece moved by `move` attacks 2+ valuable opponent pieces (a fork!).
 */
function detectForkTargetCount(move: MoveRecord): number {
  try {
    const opp = move.color === 'w' ? 'b' : 'w';
    const cloned = new Chess(move.fenAfter);
    const board = cloned.board();
    // Flip turn to mover to inspect attacks from `move.to`
    const parts = cloned.fen().split(' ');
    parts[1] = move.color;
    parts[3] = '-';
    const moverTurnFen = parts.join(' ');
    const temp = new Chess(moverTurnFen);
    const attacks = temp.moves({ square: move.to as never, verbose: true });

    let valuableTargets = 0;
    for (const att of attacks) {
      if (att.captured) {
        const target = board
          .flat()
          .find((sq) => sq && sq.square === att.to && sq.color === opp);
        if (target && (target.type === 'k' || target.type === 'q' || target.type === 'r' || target.type === 'b' || target.type === 'n')) {
          valuableTargets++;
        }
      }
    }
    return valuableTargets;
  } catch {
    return 0;
  }
}

export function generateCoachCommentary(input: CoachInput): { headline: string; text: string } {
  const {
    move,
    classification,
    winPctLoss,
    evalBefore,
    evalAfter,
    bestMoveSan,
    isSacrifice,
    isMissedMate,
    openingName,
    openingEco,
    secondBestWinPctGap,
  } = input;

  const pieceName = PIECE_NAMES[move.piece] || 'piece';
  const evalAfterStr = formatScore(evalAfter);
  const evalBeforeStr = formatScore(evalBefore);
  const isCenterPawn = (move.piece === 'p') && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(move.to);
  const isDeveloping = ['n', 'b'].includes(move.piece) && move.ply <= 18;
  const forkCount = detectForkTargetCount(move);

  if (move.isCheckmate) {
    return {
      headline: `Checkmate! ${move.san}`,
      text: `Game over! ${move.color === 'w' ? 'White' : 'Black'} delivers a decisive checkmate with ${move.san}.`,
    };
  }

  switch (classification) {
    case 'book': {
      const openingLabel = openingName
        ? `${openingEco ? `${openingEco}: ` : ''}${openingName}`
        : 'standard opening theory';
      return {
        headline: `${move.san} is a Book Move`,
        text: `Following ${openingLabel}. This develops smoothly and stays in well-tested theory.`,
      };
    }

    case 'brilliant': {
      return {
        headline: `${move.san} is Brilliant! (!!)`,
        text: `An extraordinary ${pieceName} sacrifice on ${move.to}! Even though material is offered, the position stays ${evalAfterStr} because your opponent faces devastating tactical threats.`,
      };
    }

    case 'tricky': {
      return {
        headline: `${move.san} is Tricky! (!?)`,
        text: 'Not the strongest move, but it sets a real problem: your opponent has to find one precise reply.',
      };
    }

    case 'great': {
      if (move.isCheck) {
        return {
          headline: `${move.san} is a Great Move! (!)`,
          text: `A sharp, forcing check—and virtually the only move that holds the edge (${Math.round(secondBestWinPctGap)}% better than the next alternative).`,
        };
      }
      return {
        headline: `${move.san} is a Great Move! (!)`,
        text: `Clutch decision! Finding ${move.san} stands out sharply from every alternative (saving/keeping ${Math.round(secondBestWinPctGap)}% winning chances).`,
      };
    }

    case 'best': {
      if (forkCount >= 2) {
        return {
          headline: `${move.san} is the Best Move`,
          text: `Strong tactic! Your ${pieceName} lands on ${move.to} creating multiple simultaneous threats (forking ${forkCount} pieces).`,
        };
      }
      if (move.isCastle) {
        return {
          headline: `${move.san} is the Best Move`,
          text: `Smart king safety—tucking the king away and bringing the rook into the center.`,
        };
      }
      if (move.promotion) {
        return {
          headline: `${move.san} is the Best Move`,
          text: `Clean pawn promotion! Converting into a new piece locks in the position (${evalAfterStr}).`,
        };
      }
      if (move.captured) {
        const capName = PIECE_NAMES[move.captured] || 'piece';
        return {
          headline: `${move.san} is the Best Move`,
          text: `Precision capture—taking the ${capName} on ${move.to} keeps the position at ${evalAfterStr}.`,
        };
      }
      if (isCenterPawn) {
        return {
          headline: `${move.san} is the Best Move`,
          text: `Best move—fights directly for central space and opens lines for your pieces.`,
        };
      }
      if (isDeveloping) {
        return {
          headline: `${move.san} is the Best Move`,
          text: `Best move—develops your ${pieceName} to an active square and controls the center.`,
        };
      }
      return {
        headline: `${move.san} is the Best Move`,
        text: `Matches Stockfish’s #1 choice, maintaining the evaluation at ${evalAfterStr}.`,
      };
    }

    case 'excellent': {
      return {
        headline: `${move.san} is Excellent`,
        text: bestMoveSan && bestMoveSan !== move.san
          ? `Very strong move! Almost indistinguishable from the engine’s top pick ${bestMoveSan} (only ${winPctLoss.toFixed(1)}% drop).`
          : `Strong, accurate play keeping the position right around ${evalAfterStr}.`,
      };
    }

    case 'good': {
      return {
        headline: `${move.san} is a Good Move`,
        text: bestMoveSan && bestMoveSan !== move.san
          ? `A solid move with a small drop (${winPctLoss.toFixed(1)}%). ${bestMoveSan} was slightly sharper.`
          : `Reasonable choice that maintains a playable position at ${evalAfterStr}.`,
      };
    }

    case 'inaccuracy': {
      const hanging = findHangingPiece(move.fenAfter, move.color);
      if (hanging) {
        return {
          headline: `${move.san} is an Inaccuracy`,
          text: `This loosens control and leaves ${hanging} vulnerable. ${bestMoveSan ? `Playing ${bestMoveSan} was stronger.` : ''}`,
        };
      }
      return {
        headline: `${move.san} is an Inaccuracy`,
        text: `A slight slip dropping ${winPctLoss.toFixed(1)}% winning chances (${evalBeforeStr} → ${evalAfterStr}). ${bestMoveSan ? `${bestMoveSan} kept tighter pressure.` : ''}`,
      };
    }

    case 'mistake': {
      const hanging = findHangingPiece(move.fenAfter, move.color);
      if (hanging) {
        return {
          headline: `${move.san} is a Mistake`,
          text: `This drops significant chances (${evalBeforeStr} → ${evalAfterStr}) and leaves ${hanging} exposed. ${bestMoveSan ? `Better was ${bestMoveSan}.` : ''}`,
        };
      }
      if (isSacrifice) {
        return {
          headline: `${move.san} is a Mistake`,
          text: `This sacrifice falls short tactically, conceding ${winPctLoss.toFixed(1)}% winning chances. ${bestMoveSan ? `${bestMoveSan} was the sounder path.` : ''}`,
        };
      }
      return {
        headline: `${move.san} is a Mistake`,
        text: `This gives away ${winPctLoss.toFixed(1)}% winning chances (${evalBeforeStr} → ${evalAfterStr}). ${bestMoveSan ? `Look at ${bestMoveSan} instead to keep the game on track.` : ''}`,
      };
    }

    case 'miss':
      return {
        headline: `${move.san} is a miss`,
        text: `There was a chance to take control here${input.bestMoveSan ? ` with ${input.bestMoveSan}` : ''}, and it slipped by.`,
      };
    case 'blunder': {
      if (isMissedMate) {
        return {
          headline: `${move.san} is a Blunder — Missed Mate!`,
          text: `You had a forced checkmate (${evalBeforeStr})! ${bestMoveSan ? `Playing ${bestMoveSan} would have kept the mating net closed.` : ''} After ${move.san}, the evaluation swings to ${evalAfterStr}.`,
        };
      }
      const hanging = findHangingPiece(move.fenAfter, move.color);
      if (hanging) {
        return {
          headline: `${move.san} is a Blunder`,
          text: `Uh oh—this hangs ${hanging} and swings the evaluation from ${evalBeforeStr} to ${evalAfterStr}! ${bestMoveSan ? `Retry the position to find ${bestMoveSan}.` : ''}`,
        };
      }
      return {
        headline: `${move.san} is a Blunder`,
        text: `A costly mistake dropping ${winPctLoss.toFixed(1)}% winning chances (${evalBeforeStr} → ${evalAfterStr}). ${bestMoveSan ? `The strongest move was ${bestMoveSan}.` : ''}`,
      };
    }
  }
}
